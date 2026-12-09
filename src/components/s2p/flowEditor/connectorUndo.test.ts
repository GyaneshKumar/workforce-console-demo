import { describe, expect, it } from 'vitest';
import { createDefaultS2PStageWorkflows, type S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { createEditorStore } from './editorStore';
import { moveNodes, patchConnector } from './stageOps';
import { setRouting } from './connectorOps';
import { sourceSideOf, targetSideOf } from './flowMapping';
import { BOX_ESTIMATED_H, boxShape, boxWidth } from './boxGeometry';
import { connectorGeometry, sidePoint, type ShapedBox } from './connectorPath';

/**
 * QA (Tessa 04): "after undo, connector 5.2 to 5.3 came back right-angled instead of curved".
 *
 * Cause: the snapshot was right. Undo restores the stage object as it was, `routing` included
 * (a curved connector has no `routing` field; the toolbar's default routing only applies to new
 * connectors). What looked right-angled was the drawing: a curved connector whose plain curve
 * would cut through its own boxes (5.3 moved behind or under 5.2) was drawn along a right-angled
 * way round with 36-unit corners. Undoing a move or a re-attach back into such a layout brought
 * that shape back. A curved connector is now always drawn with curves.
 */

const stage5 = () => createDefaultS2PStageWorkflows().find((s) => s.stageIndex === 5)!;

/** The connector's drawn path, from the model alone (as the canvas draws it). */
function pathOf(stage: S2PStageWorkflow, connectorId: string, avoidOwnBoxes = true) {
  const c = stage.connectors.find((x) => x.id === connectorId)!;
  const box = (id: string): ShapedBox => {
    const n = stage.nodes.find((x) => x.id === id)!;
    return { x: n.x, y: n.y, w: boxWidth(n), h: n.h ?? BOX_ESTIMATED_H, shape: boxShape(n) };
  };
  const s = box(c.sourceId);
  const t = box(c.targetId);
  return connectorGeometry({
    source: sidePoint(s, sourceSideOf(c)),
    sourceSide: sourceSideOf(c),
    target: sidePoint(t, targetSideOf(c)),
    targetSide: targetSideOf(c),
    routing: c.routing ?? 'curved',
    bends: c.bends,
    avoid: avoidOwnBoxes ? [s, t] : [],
    sourceBox: s,
    targetBox: t,
  });
}

/** SVG commands used by a path ("M", "C", "L", "Q"). */
const commandsOf = (d: string) => new Set(d.match(/[MLCQ]/g));

describe('undo keeps a curved connector curved (QA: 5.2 to 5.3 came back right-angled)', () => {
  const find = (st: S2PStageWorkflow) => st.connectors.find((c) => c.sourceId === '5.2' && c.targetId === '5.3')!;

  it('the snapshot keeps the stored routing: undo after a routing change restores "curved"', () => {
    const editor = createEditorStore({ stage: stage5() });
    const id = find(editor.getState().stage).id;
    expect(find(editor.getState().stage).routing).toBeUndefined();
    editor.apply('edit connector', (s) => setRouting(s, id, 'right-angled'));
    editor.apply('edit connector', (s) => patchConnector(s, id, { routing: 'straight' }), { coalesce: `connector:${id}:routing` });
    editor.undo();
    editor.undo();
    expect(find(editor.getState().stage).routing ?? 'curved').toBe('curved');
    expect(commandsOf(pathOf(editor.getState().stage, id).d)).toEqual(new Set(['M', 'C']));
    // The toolbar's style for new connectors does not touch existing ones, before or after undo.
    editor.setDefaultRouting('right-angled');
    editor.redo();
    editor.undo();
    expect(find(editor.getState().stage).routing ?? 'curved').toBe('curved');
  });

  it('a curved connector that has to go round its boxes is drawn with curves, the same after undo and redo', () => {
    const editor = createEditorStore({ stage: stage5() });
    const id = find(editor.getState().stage).id;
    const before = pathOf(editor.getState().stage, id).d;
    const n52 = editor.getState().stage.nodes.find((n) => n.id === '5.2')!;
    // 5.3 under and behind 5.2: a plain curve would cut through 5.2, so the connector goes round.
    editor.apply('move 1 object', (s) => moveNodes(s, { '5.3': { x: n52.x + 100, y: n52.y + 150 } }));
    const moved = pathOf(editor.getState().stage, id);
    // It does go round (a plain curve would differ), and it is still drawn with curves only.
    expect(moved.d).not.toBe(pathOf(editor.getState().stage, id, false).d);
    expect(commandsOf(moved.d)).toEqual(new Set(['M', 'C']));
    editor.undo();
    expect(pathOf(editor.getState().stage, id).d).toBe(before);
    expect(find(editor.getState().stage).routing).toBeUndefined();
    editor.redo();
    expect(pathOf(editor.getState().stage, id).d).toBe(moved.d);
  });
});
