import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { workspaceStorageKey, type WorkspaceId } from '../../../workspace/workspace';
import { demoNow } from '../../../utils/demoClock';

/**
 * FE-04 autosave: the draft of one stage, kept per workspace (K19: storage keys carry the
 * workspace). A draft remembers the published version it started from; a draft whose base is no
 * longer the latest version is not offered again.
 */

export interface SavedDraft {
  baseVersion: number;
  stage: S2PStageWorkflow;
  /** "10:42", local wall-clock time of the last save. */
  savedAt: string;
}

/** FE-05 load failure: a kept draft that is there but cannot be read. */
export interface DraftLoad {
  draft: SavedDraft | null;
  failed: boolean;
}

export interface DraftPersistence {
  load(): SavedDraft | null;
  /** As load(), and says when a draft was kept but could not be read ("The draft could not be loaded."). */
  loadResult(): DraftLoad;
  save(stage: S2PStageWorkflow): string;
  clear(): void;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function draftStorageKey(workspaceId: WorkspaceId, stageIndex: number): string {
  return workspaceStorageKey(workspaceId, `flow_draft_stage${stageIndex}`);
}

/**
 * [decide] "saved 10:42" reads the demo clock, as every other time in the console does (a
 * published version is stamped "Today · 11:30" from it). The machine's own clock would show a
 * draft saved hours after the story's "now", or in another time zone.
 */
export function clockLabel(isoLocal: string = demoNow()): string {
  return isoLocal.slice(11, 16);
}

function isDraftShape(parsed: unknown, stageIndex: number): parsed is SavedDraft {
  if (!parsed || typeof parsed !== 'object') return false;
  const d = parsed as Partial<SavedDraft>;
  return (
    typeof d.baseVersion === 'number' &&
    Boolean(d.stage) &&
    d.stage!.stageIndex === stageIndex &&
    Array.isArray(d.stage!.nodes) &&
    Array.isArray(d.stage!.connectors) &&
    d.stage!.nodes.every((n) => n && typeof n.id === 'string' && Number.isFinite(n.x) && Number.isFinite(n.y))
  );
}

export function draftPersistence(workspaceId: WorkspaceId, stageIndex: number, baseVersion: number): DraftPersistence {
  const key = draftStorageKey(workspaceId, stageIndex);
  return {
    load() {
      return this.loadResult().draft;
    },
    loadResult() {
      let raw: string | null | undefined;
      try {
        raw = storage()?.getItem(key);
      } catch {
        return { draft: null, failed: true };
      }
      if (!raw) return { draft: null, failed: false };
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { draft: null, failed: true };
      }
      // A draft of an older published version is not offered again; that is not a failure.
      if (parsed && typeof parsed === 'object' && (parsed as Partial<SavedDraft>).baseVersion !== baseVersion) {
        return { draft: null, failed: false };
      }
      return isDraftShape(parsed, stageIndex) ? { draft: parsed, failed: false } : { draft: null, failed: true };
    },
    save(stage) {
      const savedAt = clockLabel();
      try {
        storage()?.setItem(key, JSON.stringify({ baseVersion, stage, savedAt } satisfies SavedDraft));
      } catch {
        // Storage full or blocked: the draft stays in memory for this visit.
      }
      return savedAt;
    },
    clear() {
      try {
        storage()?.removeItem(key);
      } catch {
        // Ignore
      }
    },
  };
}

/** Reset demo: forget every flow draft of a workspace. */
export function clearFlowDrafts(workspaceId: WorkspaceId, stageCount = 6): void {
  for (let i = 1; i <= stageCount; i += 1) draftPersistence(workspaceId, i, 0).clear();
}

// ---- "Editing" marker (polish round A): a reload while editing comes back to the editor ------

const EDITING_KEY = 'wc_flow_editing_v1';

/** Marks, for this browser tab only, that the editor is open on a stage. */
export function markEditing(workspaceId: WorkspaceId, stageIndex: number | null): void {
  try {
    if (stageIndex === null) window.sessionStorage.removeItem(EDITING_KEY);
    else window.sessionStorage.setItem(EDITING_KEY, JSON.stringify({ workspaceId, stageIndex }));
  } catch {
    // The marker is a convenience only.
  }
}

/** The stage the editor was open on in this tab, when it was not closed (a reload). */
export function editingMarker(workspaceId: WorkspaceId): number | null {
  try {
    const raw = window.sessionStorage.getItem(EDITING_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as { workspaceId?: unknown; stageIndex?: unknown };
    return m.workspaceId === workspaceId && typeof m.stageIndex === 'number' ? m.stageIndex : null;
  } catch {
    return null;
  }
}
