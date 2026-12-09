import { describe, expect, it } from 'vitest';
import { createDefaultS2PStageWorkflows, type S2PStageWorkflow } from '../data/s2pStageWorkflows';
import { isLayoutOnlyChange, isSameFlow } from './flowLayoutChange';

const stage5 = (): S2PStageWorkflow => JSON.parse(JSON.stringify(createDefaultS2PStageWorkflows().find((w) => w.stageIndex === 5)));

describe('isLayoutOnlyChange (Kiran 14.4)', () => {
  it('is true for the same flow', () => {
    expect(isLayoutOnlyChange(stage5(), stage5())).toBe(true);
    expect(isSameFlow(stage5(), stage5())).toBe(true);
  });

  it('is true when boxes move and are resized', () => {
    const b = stage5();
    b.nodes[0] = { ...b.nodes[0], x: b.nodes[0].x + 120, y: b.nodes[0].y - 40, w: 260, h: 110, compact: true };
    expect(isLayoutOnlyChange(stage5(), b)).toBe(true);
    expect(isSameFlow(stage5(), b)).toBe(false);
  });

  it('is true when connectors are bent, re-routed, moved to other sides or their label slides', () => {
    const b = stage5();
    b.connectors[0] = {
      ...b.connectors[0],
      bends: [{ x: 10, y: 20 }],
      routing: 'right-angled',
      sourceSide: 'bottom',
      targetSide: 'top',
      labelAt: 0.3,
    };
    expect(isLayoutOnlyChange(stage5(), b)).toBe(true);
  });

  it('ignores the order of boxes and connectors and keys left undefined', () => {
    const b = stage5();
    b.nodes.reverse();
    b.connectors.reverse();
    b.nodes[0] = { ...b.nodes[0], w: undefined };
    expect(isLayoutOnlyChange(stage5(), b)).toBe(true);
  });

  it('is false when a title, a role or a limit changes', () => {
    const b = stage5();
    b.nodes[1] = { ...b.nodes[1], title: `${b.nodes[1].title} (renamed)` };
    expect(isLayoutOnlyChange(stage5(), b)).toBe(false);
    const c = stage5();
    c.nodes[2] = { ...c.nodes[2], slaHours: c.nodes[2].slaHours + 1 };
    expect(isLayoutOnlyChange(stage5(), c)).toBe(false);
  });

  it('is false when a box is added or removed', () => {
    const b = stage5();
    b.nodes.push({ ...b.nodes[0], id: 'node-5-new', code: '5.9' });
    expect(isLayoutOnlyChange(stage5(), b)).toBe(false);
    const c = stage5();
    c.nodes.pop();
    expect(isLayoutOnlyChange(stage5(), c)).toBe(false);
  });

  it('is false when a connector goes to another box, changes its label or becomes a back arrow', () => {
    const a = stage5();
    const b = stage5();
    const other = b.nodes.find((n) => n.id !== b.connectors[0].targetId && n.id !== b.connectors[0].sourceId)!;
    b.connectors[0] = { ...b.connectors[0], targetId: other.id };
    expect(isLayoutOnlyChange(a, b)).toBe(false);
    const c = stage5();
    c.connectors[0] = { ...c.connectors[0], label: 'something else' };
    expect(isLayoutOnlyChange(a, c)).toBe(false);
    const d = stage5();
    d.connectors[0] = { ...d.connectors[0], dashed: !d.connectors[0].dashed };
    expect(isLayoutOnlyChange(a, d)).toBe(false);
  });
});
