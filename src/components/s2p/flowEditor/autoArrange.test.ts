import { describe, expect, it } from 'vitest';
import type { S2PNodeKind, S2PStageConnector, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { createDefaultS2PStageWorkflows } from '../../../data/s2pStageWorkflows';
import {
  alignRects,
  arrangeStage,
  ARRANGE_GAP_ACROSS,
  ARRANGE_GAP_DOWN,
  backConnectorIds,
  flowOrder,
  spaceRects,
  type BoxSize,
} from './autoArrange';

function node(id: string, kind: S2PNodeKind, x: number, y: number, extra: Partial<S2PStageNode> = {}): S2PStageNode {
  return { id, code: id, stageIndex: 5, nodeKind: kind, title: id, description: '', owner: '', slaHours: 0, x, y, live: false, ...extra };
}
function conn(id: string, sourceId: string, targetId: string, extra: Partial<S2PStageConnector> = {}): S2PStageConnector {
  return { id, sourceId, targetId, label: '', ...extra };
}

/** Start → A → Decision; Yes → B → End; No → C, which goes back to A. Boxes tangled on purpose. */
function tangled(): { stage: S2PStageWorkflow; sizes: Record<string, BoxSize> } {
  const nodes = [
    node('C', 'process', 40, 30),
    node('end', 'end', 600, 400, { objectId: 'end', objectKind: 'end' }),
    node('B', 'process', 10, 500, { w: 300 }),
    node('D', 'decision', 700, 10, { yesLabel: 'Yes', noLabel: 'No' }),
    node('A', 'process', 300, 300, { h: 120 }),
    node('start', 'start', 900, 600, { objectId: 'start', objectKind: 'start' }),
  ];
  const connectors = [
    conn('c1', 'start', 'A', { bends: [{ x: 5, y: 5 }] }),
    conn('c2', 'A', 'D'),
    conn('c4', 'D', 'C', { sourceBranch: 'no', label: 'No' }),
    conn('c3', 'D', 'B', { sourceBranch: 'yes', label: 'Yes', bends: [{ x: 1, y: 2 }] }),
    conn('c5', 'B', 'end'),
    conn('c6', 'C', 'A', { dashed: true }),
  ];
  const sizes: Record<string, BoxSize> = {
    start: { w: 120, h: 40 },
    A: { w: 216, h: 120 },
    D: { w: 232, h: 80 },
    B: { w: 300, h: 88 },
    C: { w: 216, h: 88 },
    end: { w: 120, h: 40 },
  };
  return { stage: { stageIndex: 5, name: 'Test', resultBeforeRun: '', resultAfterRun: '', nodes, connectors }, sizes };
}

const at = (s: S2PStageWorkflow, id: string) => s.nodes.find((n) => n.id === id)!;
const cy = (s: S2PStageWorkflow, sizes: Record<string, BoxSize>, id: string) => at(s, id).y + sizes[id].h / 2;
const cx = (s: S2PStageWorkflow, sizes: Record<string, BoxSize>, id: string) => at(s, id).x + sizes[id].w / 2;

describe('auto arrange: walking the flow', () => {
  it('finds the connector that goes back', () => {
    const { stage } = tangled();
    expect([...backConnectorIds(stage.nodes, stage.connectors)]).toEqual(['c6']);
  });
  it('orders boxes from Start, Yes before No', () => {
    const { stage } = tangled();
    expect(flowOrder(stage)).toEqual(['start', 'A', 'D', 'B', 'C', 'end']);
  });
});

describe('auto arrange: labels stay readable', () => {
  it('left to right, a labelled connector gets room for its label between the boxes', () => {
    const { stage, sizes } = tangled();
    stage.connectors = stage.connectors.map((c) => (c.id === 'c2' ? { ...c, label: 'captured invoice' } : c));
    const { stage: out } = arrangeStage(stage, sizes, 'LR');
    expect(at(out, 'D').x - (at(out, 'A').x + sizes.A.w)).toBeGreaterThanOrEqual(ARRANGE_GAP_ACROSS * 2);
  });
});

describe('auto arrange: left to right', () => {
  const { stage, sizes } = tangled();
  const { stage: out, moved } = arrangeStage(stage, sizes, 'LR');

  it('puts each step 80 px to the right of the one before', () => {
    expect(at(out, 'A').x - (at(out, 'start').x + sizes.start.w)).toBe(ARRANGE_GAP_ACROSS);
    expect(at(out, 'D').x - (at(out, 'A').x + sizes.A.w)).toBe(ARRANGE_GAP_ACROSS);
    expect(at(out, 'B').x).toBeGreaterThanOrEqual(at(out, 'D').x + sizes.D.w + ARRANGE_GAP_ACROSS);
    expect(at(out, 'end').x).toBeGreaterThan(at(out, 'B').x);
    expect(moved.length).toBe(6);
  });

  it('branches Yes above and No below, 48 px apart', () => {
    expect(cy(out, sizes, 'B')).toBeLessThan(cy(out, sizes, 'C'));
    expect(at(out, 'C').y - (at(out, 'B').y + sizes.B.h)).toBeGreaterThanOrEqual(ARRANGE_GAP_DOWN);
  });

  it('keeps manual sizes, clears bend points and keeps the top-left corner', () => {
    expect(at(out, 'B').w).toBe(300);
    expect(at(out, 'A').h).toBe(120);
    expect(out.connectors.every((c) => c.bends === undefined)).toBe(true);
    const minX = Math.min(...out.nodes.map((n) => n.x));
    const minY = Math.min(...out.nodes.map((n) => n.y));
    expect(minX).toBe(10);
    expect(minY).toBe(10);
  });

  it('attaches connectors to the sides that suit the direction', () => {
    const c2 = out.connectors.find((c) => c.id === 'c2')!;
    expect([c2.sourceSide, c2.targetSide]).toEqual(['right', 'left']);
    const back = out.connectors.find((c) => c.id === 'c6')!;
    expect(back.targetSide).toBe(back.sourceSide);
  });

  it('starts each branch at its outcome dot: Yes on the right, No at the bottom', () => {
    const yes = out.connectors.find((c) => c.id === 'c3')!;
    const no = out.connectors.find((c) => c.id === 'c4')!;
    expect(yes.sourceSide).toBe('right');
    expect(yes.targetSide).toBe('left');
    expect(no.sourceSide).toBe('bottom');
    expect(['left', 'top']).toContain(no.targetSide);
    expect(yes.routing).toBe(tangled().stage.connectors.find((c) => c.id === 'c3')!.routing);
  });

  it('does not change the input', () => {
    expect(at(stage, 'C').x).toBe(40);
    expect(stage.connectors[0].bends).toEqual([{ x: 5, y: 5 }]);
  });
});

describe('auto arrange: top to bottom', () => {
  const { stage, sizes } = tangled();
  const { stage: out } = arrangeStage(stage, sizes, 'TB');
  it('puts each step 48 px below the one before, Yes left of No 80 px apart', () => {
    expect(at(out, 'A').y - (at(out, 'start').y + sizes.start.h)).toBe(ARRANGE_GAP_DOWN);
    expect(at(out, 'D').y - (at(out, 'A').y + sizes.A.h)).toBe(ARRANGE_GAP_DOWN);
    expect(cx(out, sizes, 'B')).toBeLessThan(cx(out, sizes, 'C'));
    expect(at(out, 'C').x - (at(out, 'B').x + sizes.B.w)).toBeGreaterThanOrEqual(ARRANGE_GAP_ACROSS);
    const c2 = out.connectors.find((c) => c.id === 'c2')!;
    expect([c2.sourceSide, c2.targetSide]).toEqual(['bottom', 'top']);
  });
});

describe('auto arrange: tidy the selection', () => {
  it('arranges the selected boxes only, in their place, and leaves the rest', () => {
    const { stage, sizes } = tangled();
    const { stage: out, moved } = arrangeStage(stage, sizes, 'LR', ['A', 'D', 'B']);
    expect(moved.sort()).toEqual(['A', 'B', 'D'].filter((id) => moved.includes(id)).sort());
    for (const id of ['C', 'end', 'start']) expect(at(out, id)).toBe(at(stage, id));
    expect(Math.min(at(out, 'A').x, at(out, 'D').x, at(out, 'B').x)).toBe(10);
    expect(at(out, 'D').x - (at(out, 'A').x + sizes.A.w)).toBe(ARRANGE_GAP_ACROSS);
    // c1 touches a moved box: its bend points go; the sides of a half-moved connector stay.
    const c1 = out.connectors.find((c) => c.id === 'c1')!;
    expect(c1.bends).toBeUndefined();
    expect(c1.sourceSide).toBeUndefined();
  });

  it('moves an attached box with its host', () => {
    const { stage, sizes } = tangled();
    const withTimer = { ...stage, nodes: [...stage.nodes, node('T', 'process', 720, 0, { attachedTo: 'D' })] };
    const { stage: out } = arrangeStage(withTimer, sizes, 'LR');
    expect(at(out, 'T').x - at(out, 'D').x).toBe(720 - 700);
    expect(at(out, 'T').y - at(out, 'D').y).toBe(0 - 10);
  });
});

describe('auto arrange: every seeded stage', () => {
  it('leaves no two boxes overlapping, in both directions', () => {
    for (const stage of createDefaultS2PStageWorkflows()) {
      const sizes: Record<string, BoxSize> = {};
      for (const n of stage.nodes) sizes[n.id] = { w: 216, h: 88 };
      for (const dir of ['LR', 'TB'] as const) {
        const out = arrangeStage(stage, sizes, dir).stage;
        for (const a of out.nodes)
          for (const b of out.nodes) {
            if (a.id >= b.id) continue;
            const overlap = a.x < b.x + 216 && a.x + 216 > b.x && a.y < b.y + 88 && a.y + 88 > b.y;
            expect(overlap, `${stage.name} ${dir} ${a.id} ${b.id}`).toBe(false);
          }
      }
    }
  });
});

describe('align and space evenly', () => {
  const rects = {
    a: { x: 0, y: 0, w: 100, h: 40 },
    b: { x: 300, y: 50, w: 200, h: 80 },
    c: { x: 120, y: 200, w: 50, h: 20 },
  };
  it('aligns left, centre, right, top, middle and bottom', () => {
    expect(alignRects(rects, 'left')).toEqual({ a: { x: 0, y: 0 }, b: { x: 0, y: 50 }, c: { x: 0, y: 200 } });
    expect(alignRects(rects, 'right').c).toEqual({ x: 450, y: 200 });
    expect(alignRects(rects, 'centre').b).toEqual({ x: 150, y: 50 });
    expect(alignRects(rects, 'top').c).toEqual({ x: 120, y: 0 });
    expect(alignRects(rects, 'bottom').a).toEqual({ x: 0, y: 180 });
    expect(alignRects(rects, 'middle').b).toEqual({ x: 300, y: 70 });
  });
  it('needs two boxes to align and three to space', () => {
    expect(alignRects({ a: rects.a }, 'left')).toEqual({});
    expect(spaceRects({ a: rects.a, b: rects.b }, 'across')).toEqual({});
  });
  it('spaces evenly across and down, first and last stay', () => {
    const across = spaceRects(rects, 'across');
    // Span 0..500, widths 350: two gaps of 75.
    expect(across).toEqual({ a: { x: 0, y: 0 }, c: { x: 175, y: 200 }, b: { x: 300, y: 50 } });
    const down = spaceRects(rects, 'down');
    // Span 0..220, heights 140: two gaps of 40.
    expect(down).toEqual({ a: { x: 0, y: 0 }, b: { x: 300, y: 80 }, c: { x: 120, y: 200 } });
  });
});
