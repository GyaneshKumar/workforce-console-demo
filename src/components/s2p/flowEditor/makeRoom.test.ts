import { describe, expect, it } from 'vitest';
import { emptyStage } from '../../../data/flowTestKit';
import type { S2PStageConnector, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { Rect } from './alignmentGuides';
import { FREE_SLOT_GAP, isClear } from './freeSlot';
import { labelRoom, makeRoom, placeAfter, snapOntoConnector } from './makeRoom';
import { createBlankNode, insertOnConnector } from './stageOps';

/** Every box is 216 by 100 in these tests (no canvas measures them). */
const H = 100;
const rectOf = (n: S2PStageNode): Rect => ({ x: n.x, y: n.y, w: n.w ?? 216, h: H });

function stageWith(xs: { id: string; x: number; y?: number }[], links: [string, string][]): S2PStageWorkflow {
  const stage = emptyStage(5);
  for (const b of xs) stage.nodes.push({ ...createBlankNode('process', stage, b.x, b.y ?? 0), id: b.id, w: 216 });
  links.forEach(([a, b], i) => {
    const c: S2PStageConnector = { id: `c${i}`, sourceId: a, targetId: b, sourceBranch: 'out', label: '' };
    stage.connectors.push(c);
  });
  return stage;
}

function gaps(stage: S2PStageWorkflow): boolean {
  const rects = stage.nodes.map(rectOf);
  return rects.every((r, i) => isClear([r], rects.filter((_, j) => j !== i), FREE_SLOT_GAP));
}

const at = (s: S2PStageWorkflow, id: string) => {
  const n = s.nodes.find((x) => x.id === id)!;
  return { x: n.x, y: n.y };
};

describe('insert on a connector makes room downstream', () => {
  // A row: a -> b -> c -> d, 300 apart (84 px gaps). A new box is dropped between a and b.
  const row = () => stageWith([{ id: 'a', x: 0 }, { id: 'b', x: 300 }, { id: 'c', x: 600 }, { id: 'd', x: 900 }], [['a', 'b'], ['b', 'c'], ['c', 'd']]);

  function drop(stage: S2PStageWorkflow, connectorId: string, point: { x: number; y: number }) {
    const conn = stage.connectors.find((c) => c.id === connectorId)!;
    const node = { ...createBlankNode('process', stage, 0, 0), id: 'new', w: 216 };
    const tl = snapOntoConnector(stage, connectorId, point, { w: 216, h: H }, rectOf);
    const inserted = insertOnConnector(stage, connectorId, { ...node, ...tl }).stage;
    return makeRoom(inserted, { newId: 'new', fromId: conn.sourceId, toId: conn.targetId, clearOfSource: true }, rectOf);
  }

  it('snaps the box onto the line and pushes every downstream box along by the same amount', () => {
    const r = drop(row(), 'c0', { x: 258, y: 30 });
    expect(r.fellBack).toBe(false);
    // On the line: its centre at the line's height (50).
    expect(at(r.stage, 'new').y).toBe(0);
    expect(gaps(r.stage)).toBe(true);
    expect(r.pushed.sort()).toEqual(['b', 'c', 'd']);
    // The source stays; the downstream keeps its own spacing.
    expect(at(r.stage, 'a')).toEqual({ x: 0, y: 0 });
    const shift = at(r.stage, 'b').x - 300;
    expect(shift).toBeGreaterThan(0);
    expect(shift % 8).toBe(0);
    expect(at(r.stage, 'c').x - 600).toBe(shift);
    expect(at(r.stage, 'd').x - 900).toBe(shift);
  });

  it('moves the new box along the line to clear the source, near the arrowhead or at the label alike', () => {
    for (const x of [130, 258, 380]) {
      const r = drop(row(), 'c0', { x, y: 50 });
      expect(r.fellBack).toBe(false);
      expect(gaps(r.stage)).toBe(true);
      expect(at(r.stage, 'new').x).toBeGreaterThanOrEqual(216 + FREE_SLOT_GAP);
    }
  });

  it('pushes the least needed: 48 px gaps on both sides of the new box', () => {
    const r = drop(row(), 'c0', { x: 216 + 48 + 108, y: 50 });
    const n = at(r.stage, 'new');
    expect(n.x).toBe(264);
    // b must reach 264 + 216 + 48 = 528 (from 300): 228, rounded up to the 8 px grid, 232.
    expect(at(r.stage, 'b').x).toBe(532);
  });

  it('keeps room for the connector label between the source and the new box', () => {
    const s = row();
    s.connectors = s.connectors.map((c) => (c.id === 'c0' ? { ...c, label: 'match exception' } : c));
    const conn = s.connectors[0];
    const node = { ...createBlankNode('process', s, 0, 0), id: 'new', w: 216 };
    const tl = snapOntoConnector(s, 'c0', { x: 258, y: 50 }, { w: 216, h: H }, rectOf);
    const inserted = insertOnConnector(s, 'c0', { ...node, ...tl }).stage;
    const room = labelRoom('match exception');
    expect(room).toBeGreaterThan(FREE_SLOT_GAP);
    const r = makeRoom(inserted, { newId: 'new', fromId: conn.sourceId, toId: conn.targetId, clearOfSource: true, sourceGap: room }, rectOf);
    expect(at(r.stage, 'new').x).toBeGreaterThanOrEqual(216 + room);
    expect(gaps(r.stage)).toBe(true);
    expect(labelRoom('')).toBe(FREE_SLOT_GAP);
  });

  it('leaves the rest alone when there is room already', () => {
    const wide = stageWith([{ id: 'a', x: 0 }, { id: 'b', x: 700 }], [['a', 'b']]);
    const r = drop(wide, 'c0', { x: 458, y: 50 });
    expect(r.pushed).toEqual([]);
    expect(at(r.stage, 'b')).toEqual({ x: 700, y: 0 });
  });

  it('does not follow a return arrow, so the earlier boxes stay', () => {
    const s = stageWith([{ id: 'a', x: 0 }, { id: 'b', x: 300 }, { id: 'c', x: 600 }], [['a', 'b'], ['b', 'c'], ['c', 'a']]);
    const r = drop(s, 'c0', { x: 258, y: 50 });
    expect(r.fellBack).toBe(false);
    expect(r.pushed.sort()).toEqual(['b', 'c']);
    expect(gaps(r.stage)).toBe(true);
  });

  it('falls back to the nearest free slot when a box beside the line, which does not move, would be too close', () => {
    const s = stageWith([{ id: 'a', x: 0 }, { id: 'b', x: 300 }, { id: 'x', x: 150, y: 130 }], [['a', 'b']]);
    const r = drop(s, 'c0', { x: 258, y: 50 });
    expect(r.fellBack).toBe(true);
    expect(r.pushed).toEqual([]);
    expect(at(r.stage, 'b')).toEqual({ x: 300, y: 0 });
    const n = r.stage.nodes.find((x) => x.id === 'new')!;
    expect(isClear([rectOf(n)], r.stage.nodes.filter((x) => x.id !== 'new').map(rectOf))).toBe(true);
  });

  it('falls back when pushing would push the source (the downstream wraps round in front of it)', () => {
    // b leads down to c, and c on to e, which stands right of the source a on the next row.
    const s = stageWith(
      [{ id: 'a', x: 0 }, { id: 'b', x: 300 }, { id: 'e', x: -300, y: 160 }],
      [['a', 'b'], ['b', 'e']]
    );
    // e is downstream of b only through an arrow drawn back: not followed, so e stays and a stays.
    const r = drop(s, 'c0', { x: 258, y: 50 });
    expect(at(r.stage, 'a')).toEqual({ x: 0, y: 0 });
    expect(at(r.stage, 'e')).toEqual({ x: -300, y: 160 });
  });

  it('pushes a box that is in the way of the pushed ones too', () => {
    // f is not downstream of b but stands right after d on the same row.
    const s = stageWith([{ id: 'a', x: 0 }, { id: 'b', x: 300 }, { id: 'd', x: 600 }, { id: 'f', x: 900 }], [['a', 'b'], ['b', 'd']]);
    const r = drop(s, 'c0', { x: 258, y: 50 });
    expect(r.fellBack).toBe(false);
    expect(r.pushed.sort()).toEqual(['b', 'd', 'f']);
    expect(gaps(r.stage)).toBe(true);
  });

  it('pushes down a column when the line runs down', () => {
    const col = stageWith([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: 200 }, { id: 'c', x: 0, y: 400 }], [['a', 'b'], ['b', 'c']]);
    col.connectors = col.connectors.map((c) => ({ ...c, sourceSide: 'bottom' as const, targetSide: 'top' as const }));
    const r = drop(col, 'c0', { x: 140, y: 150 });
    expect(r.fellBack).toBe(false);
    expect(at(r.stage, 'new').x).toBe(0);
    expect(at(r.stage, 'b').x).toBe(0);
    expect(at(r.stage, 'b').y).toBeGreaterThan(200);
    expect(gaps(r.stage)).toBe(true);
  });
});

describe('"Add next" and click-to-add between two connected boxes', () => {
  it('pushes the box the source leads to, and its downstream, instead of overlapping', () => {
    const s = stageWith([{ id: 'a', x: 0 }, { id: 'b', x: 300 }, { id: 'c', x: 600 }], [['a', 'b'], ['b', 'c']]);
    // The new box right of a, 80 px away, connected from a.
    s.nodes.push({ ...createBlankNode('process', s, 296, 0), id: 'new', w: 216 });
    s.connectors.push({ id: 'cn', sourceId: 'a', targetId: 'new', sourceBranch: 'out', label: '' });
    const r = placeAfter(s, 'new', 'a', rectOf);
    expect(r.fellBack).toBe(false);
    expect(at(r.stage, 'new')).toEqual({ x: 296, y: 0 });
    expect(r.pushed.sort()).toEqual(['b', 'c']);
    expect(gaps(r.stage)).toBe(true);
  });

  it('goes to the nearest free slot when the box in the way is not one the source leads to', () => {
    const s = stageWith([{ id: 'a', x: 0 }, { id: 'x', x: 300 }], []);
    s.nodes.push({ ...createBlankNode('process', s, 296, 0), id: 'new', w: 216 });
    const r = placeAfter(s, 'new', 'a', rectOf);
    expect(r.fellBack).toBe(true);
    expect(at(r.stage, 'x')).toEqual({ x: 300, y: 0 });
    expect(gaps(r.stage)).toBe(true);
  });

  it('changes nothing when the new box is clear', () => {
    const s = stageWith([{ id: 'a', x: 0 }], []);
    s.nodes.push({ ...createBlankNode('process', s, 400, 0), id: 'new', w: 216 });
    const r = placeAfter(s, 'new', 'a', rectOf);
    expect(r.stage).toBe(s);
  });
});
