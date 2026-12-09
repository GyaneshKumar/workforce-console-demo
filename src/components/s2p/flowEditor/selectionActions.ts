import { EMPTY_SELECTION, objectsPhrase, type EditorStore } from './editorStore';
import { copyFragment, deleteObjects, fragmentBounds, moveNodes, pasteFragment, type StageFragment } from './stageOps';

/** Copy, paste, duplicate, delete and nudge of the current selection, each one undo step. */

let clipboard: StageFragment | null = null;
let lastPaste: { x: number; y: number; count: number } | null = null;
const PASTE_OFFSET = 24;

export function copySelection(editor: EditorStore): boolean {
  const { stage, selection } = editor.getState();
  const fragment = copyFragment(stage, selection.nodeIds);
  if (!fragment) return false;
  clipboard = fragment;
  lastPaste = null;
  return true;
}

/** Pastes at the pointer; pasting again without moving the pointer steps 24 px down and right. */
export function pasteClipboard(editor: EditorStore, pointer: { x: number; y: number } | null): boolean {
  if (!clipboard) return false;
  const origin = fragmentBounds(clipboard);
  const base = pointer ? { x: Math.round(pointer.x), y: Math.round(pointer.y) } : { x: origin.x + PASTE_OFFSET, y: origin.y + PASTE_OFFSET };
  if (lastPaste && lastPaste.x === base.x && lastPaste.y === base.y) lastPaste.count += 1;
  else lastPaste = { ...base, count: 0 };
  const at = { x: base.x + lastPaste.count * PASTE_OFFSET, y: base.y + lastPaste.count * PASTE_OFFSET };
  const { stage } = editor.getState();
  const result = pasteFragment(stage, clipboard, at);
  return editor.apply(`paste ${objectsPhrase(result.nodeIds.length)}`, () => result.stage, {
    select: { nodeIds: result.nodeIds, connectorIds: [] },
  });
}

export function duplicateSelection(editor: EditorStore): boolean {
  const { stage, selection } = editor.getState();
  const fragment = copyFragment(stage, selection.nodeIds);
  if (!fragment) return false;
  const origin = fragmentBounds(fragment);
  const result = pasteFragment(stage, fragment, { x: origin.x + PASTE_OFFSET, y: origin.y + PASTE_OFFSET });
  return editor.apply(`duplicate ${objectsPhrase(result.nodeIds.length)}`, () => result.stage, {
    select: { nodeIds: result.nodeIds, connectorIds: [] },
  });
}

/** Deleting a box deletes its connectors in the same step. */
export function deleteSelection(editor: EditorStore): boolean {
  const { selection } = editor.getState();
  const count = selection.nodeIds.length + selection.connectorIds.length;
  if (count === 0) return false;
  const what =
    selection.nodeIds.length === 0
      ? selection.connectorIds.length === 1
        ? 'connector'
        : `${selection.connectorIds.length} connectors`
      : objectsPhrase(selection.nodeIds.length);
  return editor.apply(`delete ${what}`, (s) => deleteObjects(s, selection.nodeIds, selection.connectorIds), {
    select: EMPTY_SELECTION,
  });
}

export function selectAll(editor: EditorStore): void {
  const { stage } = editor.getState();
  editor.select({ nodeIds: stage.nodes.map((n) => n.id), connectorIds: stage.connectors.map((c) => c.id) });
}

/** Arrow keys: 8 px, 1 px with Shift. Repeated presses on the same selection are one step. */
export function nudgeSelection(editor: EditorStore, dx: number, dy: number): boolean {
  const { stage, selection } = editor.getState();
  if (!selection.nodeIds.length) return false;
  const ids = new Set(selection.nodeIds);
  const positions: Record<string, { x: number; y: number }> = {};
  for (const n of stage.nodes) if (ids.has(n.id)) positions[n.id] = { x: n.x + dx, y: n.y + dy };
  return editor.apply(`move ${objectsPhrase(selection.nodeIds.length)}`, (s) => moveNodes(s, positions), {
    coalesce: `nudge:${selection.nodeIds.join(',')}`,
  });
}
