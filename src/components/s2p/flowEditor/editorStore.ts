import { useSyncExternalStore } from 'react';
import type { S2PConnectorRouting, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { DraftPersistence } from './draftStorage';

/**
 * The flow editor's one store: the draft stage, the selection, undo and redo, and autosave.
 *
 * The draft stage (`S2PStageWorkflow`) is the source of truth: it is what is saved, validated and
 * published. The canvas maps it to React Flow nodes and edges and back.
 *
 * API, for every part of the editor (connectors, auto arrange, validation, the object list):
 *
 *   editor.apply(label, fn, opts?)  Make one undoable step. `fn` gets the current stage and returns
 *                                   the next (use the pure helpers in stageOps.ts). `label` is what
 *                                   the Undo tooltip says, lower case: "move 3 objects".
 *                                   opts.select     selection after the step (undo restores the one before)
 *                                   opts.coalesce   a key: consecutive steps with the same key merge into
 *                                                   one (typing a title is one step, not one per letter)
 *                                   opts.animateMs  ask the canvas to glide boxes to their new places
 *                                                   (auto arrange uses 300, a drop 120)
 *                                   Returns false when fn returned the same stage (no step is made).
 *   editor.undo() / editor.redo()   One step back or forward; restores the selection of that moment.
 *   editor.select({ nodeIds, connectorIds })   Not undoable, not saved.
 *   editor.setDefaultRouting(r)     Routing for new connectors ("curved", "right-angled", "straight").
 *   editor.getState()               { stage, selection, defaultRouting, undoLabel, redoLabel, save, ... }
 *   useEditorState(editor, s => s.stage)       React hook.
 *
 * History holds at least 100 steps (HISTORY_LIMIT) and lasts for the draft: clearHistory() on
 * publish or discard.
 */

export interface FlowSelection {
  nodeIds: string[];
  connectorIds: string[];
}

export const EMPTY_SELECTION: FlowSelection = { nodeIds: [], connectorIds: [] };

export interface ApplyOptions {
  select?: FlowSelection;
  coalesce?: string;
  animateMs?: number;
  /** Put this box's title in edit mode with the step (FE-02: a dropped box is named by typing). */
  editTitle?: string;
}

export interface SaveStatus {
  state: 'clean' | 'saving' | 'saved' | 'off';
  savedAt: string | null;
}

export interface EditorState {
  stage: S2PStageWorkflow;
  selection: FlowSelection;
  defaultRouting: S2PConnectorRouting;
  undoLabel: string | null;
  redoLabel: string | null;
  save: SaveStatus;
  /** The box whose title is being typed on the canvas (FE-02: on drop the title is in edit mode). */
  editingTitleId: string | null;
  /** Bumps on every stage change; `transition` says whether the canvas should glide to it. */
  revision: number;
  transition: { revision: number; ms: number } | null;
  /** The last step made, undone or redone, for the screen reader's live region. */
  lastAction: { kind: 'apply' | 'undo' | 'redo'; label: string; revision: number } | null;
}

interface HistoryStep {
  label: string;
  before: S2PStageWorkflow;
  after: S2PStageWorkflow;
  selectionBefore: FlowSelection;
  selectionAfter: FlowSelection;
  coalesce?: string;
}

export const HISTORY_LIMIT = 200;
const AUTOSAVE_DELAY_MS = 350;
/** Undo and redo glide boxes back, so an undone auto arrange is seen to unwind. */
const UNDO_GLIDE_MS = 200;

export interface EditorStore {
  getState(): EditorState;
  subscribe(listener: () => void): () => void;
  apply(label: string, fn: (stage: S2PStageWorkflow) => S2PStageWorkflow, opts?: ApplyOptions): boolean;
  undo(): void;
  redo(): void;
  select(selection: FlowSelection): void;
  setDefaultRouting(routing: S2PConnectorRouting): void;
  setEditingTitle(nodeId: string | null): void;
  /** Ends the current coalescing run, so the next edit with the same key is a new step. */
  breakCoalescing(): void;
  clearHistory(): void;
  /** Writes a pending autosave now. */
  flushSave(): void;
  dispose(): void;
}

export interface CreateEditorStoreOptions {
  stage: S2PStageWorkflow;
  /** Null for a draft that must not be kept (the guided tour's). */
  persistence?: DraftPersistence | null;
  /** The time of the saved draft that was resumed, for "Draft · saved 10:42". */
  resumedSavedAt?: string | null;
  defaultRouting?: S2PConnectorRouting;
}

function sameSelection(a: FlowSelection, b: FlowSelection): boolean {
  return (
    a.nodeIds.length === b.nodeIds.length &&
    a.connectorIds.length === b.connectorIds.length &&
    a.nodeIds.every((id, i) => id === b.nodeIds[i]) &&
    a.connectorIds.every((id, i) => id === b.connectorIds[i])
  );
}

/** Drops ids that are not in the stage any more. */
function pruneSelection(stage: S2PStageWorkflow, sel: FlowSelection): FlowSelection {
  const nodes = new Set(stage.nodes.map((n) => n.id));
  const conns = new Set(stage.connectors.map((c) => c.id));
  const nodeIds = sel.nodeIds.filter((id) => nodes.has(id));
  const connectorIds = sel.connectorIds.filter((id) => conns.has(id));
  return nodeIds.length === sel.nodeIds.length && connectorIds.length === sel.connectorIds.length
    ? sel
    : { nodeIds, connectorIds };
}

export function createEditorStore(options: CreateEditorStoreOptions): EditorStore {
  const persistence = options.persistence ?? null;
  const past: HistoryStep[] = [];
  const future: HistoryStep[] = [];
  const listeners = new Set<() => void>();
  let coalescing = true;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  let state: EditorState = {
    stage: options.stage,
    selection: EMPTY_SELECTION,
    defaultRouting: options.defaultRouting ?? 'curved',
    undoLabel: null,
    redoLabel: null,
    save: persistence
      ? { state: options.resumedSavedAt ? 'saved' : 'clean', savedAt: options.resumedSavedAt ?? null }
      : { state: 'off', savedAt: null },
    editingTitleId: null,
    revision: 0,
    transition: null,
    lastAction: null,
  };

  const emit = () => listeners.forEach((l) => l());
  const set = (patch: Partial<EditorState>) => {
    state = { ...state, ...patch };
    emit();
  };
  const labels = () => ({
    undoLabel: past.length ? past[past.length - 1].label : null,
    redoLabel: future.length ? future[future.length - 1].label : null,
  });

  const writeSave = () => {
    saveTimer = null;
    if (!persistence || disposed) return;
    const savedAt = persistence.save(state.stage);
    set({ save: { state: 'saved', savedAt } });
  };
  const scheduleSave = () => {
    if (!persistence) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(writeSave, AUTOSAVE_DELAY_MS);
    if (state.save.state !== 'saving') set({ save: { ...state.save, state: 'saving' } });
  };

  const commitStage = (
    stage: S2PStageWorkflow,
    selection: FlowSelection,
    action: { kind: 'apply' | 'undo' | 'redo'; label: string },
    animateMs?: number,
    editTitle?: string
  ) => {
    const revision = state.revision + 1;
    const editing = editTitle ?? state.editingTitleId;
    state = {
      ...state,
      stage,
      selection: pruneSelection(stage, selection),
      revision,
      transition: animateMs ? { revision, ms: animateMs } : null,
      lastAction: { ...action, revision },
      editingTitleId: editing && stage.nodes.some((n) => n.id === editing) ? editing : null,
      ...labels(),
    };
    emit();
    scheduleSave();
  };

  const store: EditorStore = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    apply(label, fn, opts = {}) {
      const before = state.stage;
      const after = fn(before);
      if (after === before) {
        if (opts.select) store.select(opts.select);
        return false;
      }
      const selectionAfter = opts.select ?? state.selection;
      const last = past[past.length - 1];
      if (opts.coalesce && coalescing && last && last.coalesce === opts.coalesce) {
        last.after = after;
        last.selectionAfter = selectionAfter;
      } else {
        past.push({ label, before, after, selectionBefore: state.selection, selectionAfter, coalesce: opts.coalesce });
        if (past.length > HISTORY_LIMIT) past.shift();
      }
      coalescing = true;
      future.length = 0;
      commitStage(after, selectionAfter, { kind: 'apply', label }, opts.animateMs, opts.editTitle);
      return true;
    },
    undo() {
      const step = past.pop();
      if (!step) return;
      future.push(step);
      coalescing = false;
      commitStage(step.before, step.selectionBefore, { kind: 'undo', label: step.label }, UNDO_GLIDE_MS);
    },
    redo() {
      const step = future.pop();
      if (!step) return;
      past.push(step);
      coalescing = false;
      commitStage(step.after, step.selectionAfter, { kind: 'redo', label: step.label }, UNDO_GLIDE_MS);
    },
    select(selection) {
      const next = pruneSelection(state.stage, selection);
      if (sameSelection(next, state.selection)) return;
      coalescing = false;
      set({ selection: next });
    },
    setDefaultRouting(routing) {
      if (routing !== state.defaultRouting) set({ defaultRouting: routing });
    },
    setEditingTitle(nodeId) {
      if (nodeId !== state.editingTitleId) set({ editingTitleId: nodeId });
    },
    breakCoalescing() {
      coalescing = false;
    },
    clearHistory() {
      past.length = 0;
      future.length = 0;
      set(labels());
    },
    flushSave() {
      if (saveTimer) {
        clearTimeout(saveTimer);
        writeSave();
      }
    },
    dispose() {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      disposed = true;
      listeners.clear();
    },
  };
  return store;
}

/** `selector` must return a stable value (a field of the state), not a new object. */
export function useEditorState<T>(store: EditorStore, selector: (s: EditorState) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState())
  );
}

/** "move 3 objects", "move Receive the invoice". */
export function objectsPhrase(count: number): string {
  return count === 1 ? '1 object' : `${count} objects`;
}

const NO_SUBSCRIPTION = () => () => {};

/** As useEditorState, for a page that has no editor open yet (returns `fallback`). */
export function useOptionalEditorState<T>(store: EditorStore | null, selector: (s: EditorState) => T, fallback: T): T {
  return useSyncExternalStore(
    store ? store.subscribe : NO_SUBSCRIPTION,
    () => (store ? selector(store.getState()) : fallback),
    () => (store ? selector(store.getState()) : fallback)
  );
}
