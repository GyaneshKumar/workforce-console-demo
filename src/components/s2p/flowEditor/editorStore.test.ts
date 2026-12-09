import { describe, expect, it, vi } from 'vitest';
import { createDefaultS2PStageWorkflows } from '../../../data/s2pStageWorkflows';
import { createEditorStore, HISTORY_LIMIT } from './editorStore';
import type { DraftPersistence } from './draftStorage';
import {
  addNodes,
  connect,
  copyFragment,
  createBlankNode,
  deleteObjects,
  insertOnConnector,
  moveNodes,
  nextStepCode,
  pasteFragment,
  patchNode,
} from './stageOps';
import { alignToNeighbours } from './alignmentGuides';

const stage5 = () => createDefaultS2PStageWorkflows().find((s) => s.stageIndex === 5)!;

describe('editor store: undo and redo', () => {
  it('makes one step per apply, labelled for the tooltip, and restores the selection', () => {
    const editor = createEditorStore({ stage: stage5() });
    const first = editor.getState().stage.nodes[0];
    editor.select({ nodeIds: [first.id], connectorIds: [] });
    editor.apply('move 1 object', (s) => moveNodes(s, { [first.id]: { x: 500, y: 300 } }), {
      select: { nodeIds: [], connectorIds: [] },
    });
    expect(editor.getState().undoLabel).toBe('move 1 object');
    expect(editor.getState().selection.nodeIds).toEqual([]);
    editor.undo();
    expect(editor.getState().stage.nodes[0].x).toBe(first.x);
    expect(editor.getState().selection.nodeIds).toEqual([first.id]);
    expect(editor.getState().redoLabel).toBe('move 1 object');
    editor.redo();
    expect(editor.getState().stage.nodes[0].x).toBe(500);
  });

  it('undoes twenty mixed actions back to the start and redoes them all', () => {
    const start = stage5();
    const editor = createEditorStore({ stage: start });
    const snapshots = [editor.getState().stage];
    for (let i = 0; i < 20; i += 1) {
      const s = editor.getState().stage;
      if (i % 4 === 0) editor.apply('add', () => addNodes(s, [createBlankNode('process', s, i * 10, 400)]));
      else if (i % 4 === 1) editor.apply('move', () => moveNodes(s, { [s.nodes[0].id]: { x: i, y: i } }));
      else if (i % 4 === 2) editor.apply('rename', () => patchNode(s, s.nodes[1].id, { title: `T${i}` }));
      else editor.apply('delete', () => deleteObjects(s, [s.nodes[s.nodes.length - 1].id]));
      snapshots.push(editor.getState().stage);
    }
    for (let i = 0; i < 20; i += 1) editor.undo();
    expect(editor.getState().stage).toBe(start);
    expect(editor.getState().undoLabel).toBeNull();
    for (let i = 0; i < 20; i += 1) editor.redo();
    expect(editor.getState().stage).toBe(snapshots[20]);
  });

  it('keeps at least 100 steps', () => {
    const editor = createEditorStore({ stage: stage5() });
    const id = editor.getState().stage.nodes[0].id;
    for (let i = 1; i <= 150; i += 1) editor.apply('move', (s) => moveNodes(s, { [id]: { x: i, y: 0 } }));
    let undone = 0;
    while (editor.getState().undoLabel) {
      editor.undo();
      undone += 1;
    }
    expect(HISTORY_LIMIT).toBeGreaterThanOrEqual(100);
    expect(undone).toBe(150);
  });

  it('merges consecutive edits with the same coalesce key into one step', () => {
    const editor = createEditorStore({ stage: stage5() });
    const id = editor.getState().stage.nodes[0].id;
    for (const title of ['R', 'Re', 'Rec']) {
      editor.apply('rename', (s) => patchNode(s, id, { title }), { coalesce: `title:${id}` });
    }
    editor.undo();
    expect(editor.getState().undoLabel).toBeNull();
    editor.redo();
    expect(editor.getState().stage.nodes[0].title).toBe('Rec');
  });

  it('makes no step when nothing changed, and clears history on publish', () => {
    const editor = createEditorStore({ stage: stage5() });
    expect(editor.apply('nothing', (s) => s)).toBe(false);
    expect(editor.getState().undoLabel).toBeNull();
    editor.apply('move', (s) => moveNodes(s, { [s.nodes[0].id]: { x: 1, y: 1 } }));
    editor.clearHistory();
    expect(editor.getState().undoLabel).toBeNull();
  });

  it('autosaves the draft after a change and reports the time', () => {
    vi.useFakeTimers();
    const saved: unknown[] = [];
    const persistence: DraftPersistence = {
      load: () => null,
      loadResult: () => ({ draft: null, failed: false }),
      save: (s) => {
        saved.push(s);
        return '10:42';
      },
      clear: () => undefined,
    };
    const editor = createEditorStore({ stage: stage5(), persistence });
    editor.apply('move', (s) => moveNodes(s, { [s.nodes[0].id]: { x: 1, y: 1 } }));
    expect(editor.getState().save.state).toBe('saving');
    vi.runAllTimers();
    expect(saved).toHaveLength(1);
    expect(editor.getState().save).toEqual({ state: 'saved', savedAt: '10:42' });
    vi.useRealTimers();
  });
});

describe('stage operations', () => {
  it('gives a new box the next free code', () => {
    const s = stage5();
    expect(nextStepCode(s)).toBe(`5.${s.nodes.length + 1}`);
  });

  it('deletes a box with its connectors in one edit', () => {
    const s = stage5();
    const id = s.nodes[1].id;
    const next = deleteObjects(s, [id]);
    expect(next.nodes.some((n) => n.id === id)).toBe(false);
    expect(next.connectors.some((c) => c.sourceId === id || c.targetId === id)).toBe(false);
  });

  it('pastes copies with new ids and the connectors between them', () => {
    const s = stage5();
    const ids = [s.nodes[0].id, s.nodes[1].id];
    const fragment = copyFragment(s, ids)!;
    expect(fragment.connectors).toHaveLength(1);
    const result = pasteFragment(s, fragment, { x: 1000, y: 500 });
    expect(result.nodeIds).toHaveLength(2);
    expect(result.nodeIds.every((id) => id.startsWith('node-5-'))).toBe(true);
    const pasted = result.stage.connectors.find((c) => c.id === result.connectorIds[0])!;
    expect(result.nodeIds).toContain(pasted.sourceId);
    expect(result.nodeIds).toContain(pasted.targetId);
    expect(result.stage.nodes.find((n) => n.id === result.nodeIds[0])!.x).toBe(1000);
  });

  it('inserts a dropped box into a connector, wiring it in between', () => {
    const s = stage5();
    const conn = s.connectors[0];
    const node = createBlankNode('approval', s, 0, 0);
    const result = insertOnConnector(s, conn.id, node);
    const into = result.stage.connectors.find((c) => c.id === conn.id)!;
    expect(into.sourceId).toBe(conn.sourceId);
    expect(into.targetId).toBe(node.id);
    expect(result.stage.connectors.some((c) => c.sourceId === node.id && c.targetId === conn.targetId)).toBe(true);
  });

  it("labels a decision's first two connectors Yes and No and refuses a box onto itself", () => {
    let s = stage5();
    const d = createBlankNode('decision', s, 0, 0);
    s = addNodes(s, [d]);
    const a = connect(s, { sourceId: d.id, targetId: s.nodes[0].id });
    const b = connect(a.stage, { sourceId: d.id, targetId: s.nodes[1].id });
    const out = b.stage.connectors.filter((c) => c.sourceId === d.id);
    expect(out.map((c) => c.sourceBranch)).toEqual(['yes', 'no']);
    expect(connect(s, { sourceId: d.id, targetId: d.id }).connectorId).toBeNull();
  });
});

describe('alignment guides', () => {
  it('holds a box to a neighbour within the threshold and shows the guide', () => {
    const res = alignToNeighbours({ x: 104, y: 300, w: 200, h: 80 }, [{ x: 100, y: 0, w: 200, h: 80 }], 6);
    expect(res.dx).toBe(-4);
    expect(res.guides.some((g) => g.orientation === 'v' && g.pos === 100)).toBe(true);
  });

  it('does nothing beyond the threshold', () => {
    const res = alignToNeighbours({ x: 120, y: 300, w: 200, h: 80 }, [{ x: 100, y: 0, w: 210, h: 80 }], 6);
    expect(res.dx).toBe(0);
    expect(res.guides).toEqual([]);
  });
});
