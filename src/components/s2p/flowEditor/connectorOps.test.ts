import { describe, expect, it } from 'vitest';
import { CONNECT_MESSAGES } from '../../../data/flowConnectionRules';
import { FlowBuilder } from '../../../data/flowTestKit';
import {
  addConnector,
  connectVerdict,
  connectVerdicts,
  insertBend,
  moveBend,
  outcomeForSide,
  reattachConnector,
  removeBend,
  setBends,
  setConnectorLabel,
  setLabelAt,
  setRouting,
  sideSlot,
  sideTags,
  sourceRefusal,
  straighten,
} from './connectorOps';
import { placeNext, defaultAddNextItems, ADD_NEXT_DEFAULT_IDS } from './AddNextMenu';
import { createEditorStore } from './editorStore';

function smallFlow() {
  const b = new FlowBuilder(5);
  const start = b.drop('start');
  const step = b.drop('person', { title: 'Check the invoice' });
  const cond = b.drop('condition', { title: 'Within tolerance?' });
  const fix = b.drop('person', { title: 'Fix the invoice' });
  const end = b.drop('end', { title: 'Paid' });
  b.link(start, step);
  return { b, wf: b.wf, start, step, cond, fix, end };
}

const ok = <T extends { ok: boolean }>(v: T): Extract<T, { ok: true }> => {
  if (!v.ok) throw new Error('expected ok');
  return v as Extract<T, { ok: true }>;
};

describe('outcome dots', () => {
  it('pre-labels a decision: the first outcome on the right, the second at the bottom', () => {
    const { cond, step } = smallFlow();
    expect(sideTags(cond)).toEqual({ right: 'Yes', bottom: 'No' });
    expect(outcomeForSide(cond, 'right')).toBe('Yes');
    expect(outcomeForSide(cond, 'bottom')).toBe('No');
    expect(outcomeForSide(cond, 'left')).toBeUndefined();
    expect(sideTags(step)).toEqual({});
  });
});

describe('verdicts (Ravi rules)', () => {
  it('refuses an End as a source and a box onto itself, with the exact messages', () => {
    const { wf, end, step } = smallFlow();
    expect(connectVerdict(wf, end, step)).toEqual({ ok: false, message: CONNECT_MESSAGES.startEnd });
    expect(connectVerdict(wf, step, step)).toEqual({ ok: false, message: CONNECT_MESSAGES.self });
    expect(sourceRefusal(wf, end)).toBe(CONNECT_MESSAGES.startEnd);
    expect(sourceRefusal(wf, step)).toBeNull();
  });

  it('gives every other box a verdict for the outline and dimming', () => {
    const { wf, step, start, cond, end } = smallFlow();
    const v = connectVerdicts(wf, step.id, 'target');
    expect(v.has(step.id)).toBe(false);
    expect(v.get(start.id)?.ok).toBe(false);
    expect(v.get(cond.id)?.ok).toBe(true);
    expect(v.get(end.id)?.ok).toBe(true);
  });

  it('turns a loop drawn from a decision into a back arrow, but refuses it from a plain step', () => {
    const { b, wf, step, cond, fix } = smallFlow();
    b.link(step, cond);
    b.link(cond, fix, { sourceBranch: 'yes', label: 'Yes' });
    const back = ok(connectVerdict(wf, cond, step, { outcome: 'No' }));
    expect(back.back).toBe(true);
    expect(back.label).toBe('No');
    expect(connectVerdict(wf, fix, step)).toEqual({ ok: false, message: CONNECT_MESSAGES.loop });
  });
});

describe('addConnector', () => {
  it('writes the sides, routing, branch and label of a decision outcome', () => {
    const { b, wf, step, cond, fix } = smallFlow();
    b.link(step, cond);
    const v = ok(connectVerdict(wf, cond, fix, { outcome: 'No' }));
    const r = addConnector(wf, { sourceId: cond.id, targetId: fix.id, sourceSide: 'bottom', targetSide: 'top', routing: 'right-angled', verdict: v });
    const c = r.stage.connectors.find((x) => x.id === r.connectorId);
    expect(c).toMatchObject({ sourceBranch: 'no', label: 'No', sourceSide: 'bottom', targetSide: 'top', routing: 'right-angled', dashed: false });
    expect(c?.outcome).toBeUndefined();
    // The same connector drawn again is not added twice.
    const again = addConnector(r.stage, { sourceId: cond.id, targetId: fix.id, sourceSide: 'right', targetSide: 'left', routing: 'curved', verdict: v });
    expect(again.stage).toBe(r.stage);
    expect(again.connectorId).toBe(r.connectorId);
  });

  it('leaves out routing when it is the default, curved', () => {
    const { wf, step, end } = smallFlow();
    const r = addConnector(wf, { sourceId: step.id, targetId: end.id, sourceSide: 'right', targetSide: 'left', routing: 'curved', verdict: ok(connectVerdict(wf, step, end)) });
    expect(r.stage.connectors.find((x) => x.id === r.connectorId)?.routing).toBeUndefined();
  });
});

describe('re-attach', () => {
  it('moves the end to another box and side, and the start to another side', () => {
    const { wf, step, fix, end } = smallFlow();
    const first = addConnector(wf, { sourceId: step.id, targetId: fix.id, sourceSide: 'right', targetSide: 'left', routing: 'curved', verdict: ok(connectVerdict(wf, step, fix)) });
    const id = first.connectorId ?? '';
    const v = connectVerdicts(first.stage, step.id, 'target', { ignoreConnectorId: id });
    const moved = reattachConnector(first.stage, id, 'target', end.id, 'top', ok(v.get(end.id) ?? { ok: false, message: '' }));
    expect(moved.connectors.find((c) => c.id === id)).toMatchObject({ sourceId: step.id, targetId: end.id, targetSide: 'top' });
    const side = reattachConnector(moved, id, 'source', step.id, 'bottom', { ok: true, back: false, label: '' });
    expect(side.connectors.find((c) => c.id === id)).toMatchObject({ sourceId: step.id, sourceSide: 'bottom' });
    // Nothing changes when dropped where it already is.
    expect(reattachConnector(side, id, 'source', step.id, 'bottom', { ok: true, back: false, label: '' })).toBe(side);
  });

  it('takes the new source outcome and label when the start moves to a decision', () => {
    const { wf, step, cond, end } = smallFlow();
    const first = addConnector(wf, { sourceId: step.id, targetId: end.id, sourceSide: 'right', targetSide: 'left', routing: 'curved', verdict: ok(connectVerdict(wf, step, end)) });
    const id = first.connectorId ?? '';
    const v = ok(connectVerdict(first.stage, cond, end, { ignoreConnectorId: id }));
    const moved = reattachConnector(first.stage, id, 'source', cond.id, 'right', v);
    expect(moved.connectors.find((c) => c.id === id)).toMatchObject({ sourceId: cond.id, sourceBranch: 'yes', label: 'Yes' });
  });
});

describe('bends, label, routing', () => {
  const { wf, step, end } = smallFlow();
  const r = addConnector(wf, { sourceId: step.id, targetId: end.id, sourceSide: 'right', targetSide: 'left', routing: 'curved', verdict: ok(connectVerdict(wf, step, end)) });
  const id = r.connectorId ?? '';
  const conn = (s: typeof wf) => s.connectors.find((c) => c.id === id);

  it('adds, moves and removes bend points; Straighten removes them all', () => {
    const one = setBends(r.stage, id, insertBend([], 0, { x: 10.4, y: 20.6 }));
    expect(conn(one)?.bends).toEqual([{ x: 10, y: 21 }]);
    const two = setBends(one, id, insertBend(conn(one)?.bends ?? [], 1, { x: 50, y: 60 }));
    expect(conn(two)?.bends).toHaveLength(2);
    const moved = setBends(two, id, moveBend(conn(two)?.bends ?? [], 0, { x: 0, y: 0 }));
    expect(conn(moved)?.bends?.[0]).toEqual({ x: 0, y: 0 });
    const removed = setBends(moved, id, removeBend(conn(moved)?.bends ?? [], 1));
    expect(conn(removed)?.bends).toEqual([{ x: 0, y: 0 }]);
    const straight = straighten(removed, id);
    expect(conn(straight) && 'bends' in (conn(straight) ?? {})).toBe(false);
    expect(straighten(straight, id)).toBe(straight);
  });

  it('types a label on the line (empty means no label) and places it along the line', () => {
    const labelled = setConnectorLabel(r.stage, id, '  credit note  ');
    expect(conn(labelled)?.label).toBe('credit note');
    expect(conn(setConnectorLabel(labelled, id, '   '))?.label).toBe('');
    const placed = setLabelAt(labelled, id, 0.8123);
    expect(conn(placed)?.labelAt).toBe(0.812);
    expect(conn(setLabelAt(placed, id, 0.5)) && 'labelAt' in (conn(setLabelAt(placed, id, 0.5)) ?? {})).toBe(false);
  });

  it('sets one connector routing; curved removes the field', () => {
    const angled = setRouting(r.stage, id, 'right-angled');
    expect(conn(angled)?.routing).toBe('right-angled');
    expect(conn(setRouting(angled, id, 'curved'))?.routing).toBeUndefined();
    expect(setRouting(angled, id, 'right-angled')).toBe(angled);
  });

  it('survives a save and reload (JSON) unchanged', () => {
    let s = setBends(r.stage, id, [{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    s = setLabelAt(setConnectorLabel(s, id, 'goes back'), id, 0.3);
    s = setRouting(s, id, 'straight');
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('each gesture is one undo step', () => {
    const editor = createEditorStore({ stage: r.stage });
    editor.apply('add a bend point', (s) => setBends(s, id, [{ x: 5, y: 5 }]));
    editor.apply('move a bend point', (s) => setBends(s, id, [{ x: 9, y: 9 }]));
    editor.apply('label a connector', (s) => setConnectorLabel(s, id, 'x'));
    editor.undo();
    expect(conn(editor.getState().stage)?.label).toBe('');
    expect(conn(editor.getState().stage)?.bends).toEqual([{ x: 9, y: 9 }]);
    editor.undo();
    editor.undo();
    expect(editor.getState().stage).toBe(r.stage);
    editor.redo();
    editor.redo();
    editor.redo();
    expect(conn(editor.getState().stage)).toMatchObject({ label: 'x', bends: [{ x: 9, y: 9 }] });
    editor.dispose();
  });
});

describe('"Add next"', () => {
  it('offers the six most used objects from the object list', () => {
    const { wf } = smallFlow();
    expect(defaultAddNextItems(wf).map((i) => i.id)).toEqual([...ADD_NEXT_DEFAULT_IDS]);
  });

  it('creates the box at the drop point, entered from the side facing the source, connected', () => {
    const { wf, step } = smallFlow();
    const item = defaultAddNextItems(wf).find((i) => i.id === 'end');
    if (!item) throw new Error('no End');
    const at = { x: 900, y: 300 };
    const r = placeNext(wf, { sourceId: step.id, sourceSide: 'right', sourcePoint: { x: 600, y: 300 }, at, routing: 'curved' }, item);
    if ('refused' in r) throw new Error(r.refused);
    const node = r.stage.nodes.find((n) => n.id === r.nodeId);
    expect(node?.objectKind).toBe('end');
    expect(node?.x).toBe(900);
    const c = r.stage.connectors.find((x) => x.id === r.connectorId);
    expect(c).toMatchObject({ sourceId: step.id, targetId: r.nodeId, sourceSide: 'right', targetSide: 'left' });
  });

  it('refuses what the rules refuse, with their message', () => {
    const { wf, end } = smallFlow();
    const item = defaultAddNextItems(wf)[0];
    const r = placeNext(wf, { sourceId: end.id, sourceSide: 'right', sourcePoint: { x: 0, y: 0 }, at: { x: 300, y: 0 }, routing: 'curved' }, item);
    expect(r).toEqual({ refused: CONNECT_MESSAGES.startEnd });
  });
});

describe('several connectors on one side', () => {
  it('fan out in the order of their other ends, and a single one stays in the middle', () => {
    const { b, wf, step, fix, end, cond } = smallFlow();
    step.x = 0;
    fix.x = -400;
    end.x = 400;
    cond.x = 0;
    const left = b.link(step, fix, { sourceSide: 'bottom' });
    const right = b.link(step, end, { sourceSide: 'bottom' });
    const alone = b.link(step, cond, { sourceSide: 'right' });
    expect(sideSlot(wf, left.id, 'source')).toEqual({ slot: -0.5, count: 2 });
    expect(sideSlot(wf, right.id, 'source')).toEqual({ slot: 0.5, count: 2 });
    expect(sideSlot(wf, alone.id, 'source')).toEqual({ slot: 0, count: 1 });
  });
});
