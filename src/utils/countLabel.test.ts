import { describe, expect, it } from 'vitest';
import { countLabel } from './countLabel';
import { BRIEF_METRICS } from '../data/briefMetrics';
import { S2P_STORY } from '../data/s2pStory';

describe('a label beside a count agrees with it (QA plurals)', () => {
  it('turns either form into the one the count needs', () => {
    expect(countLabel(1, 'duplicate invoices stopped')).toBe('duplicate invoice stopped');
    expect(countLabel(2, 'duplicate invoice stopped')).toBe('duplicate invoices stopped');
    expect(countLabel(0, 'supervisor incident open')).toBe('supervisor incidents open');
    expect(countLabel(1, 'touchless rate')).toBe('touchless rate');
  });
  it('the Brief figures and Home controls never read "1 ... invoices" or "1 ... claims"', () => {
    const shown = [
      ...BRIEF_METRICS.map((m) => `${m.value} ${m.label}`),
      ...S2P_STORY.controlsHeld.map((c) => `${c.count} ${countLabel(c.count, c.label)}`),
    ];
    for (const s of shown) expect(s).not.toMatch(/^1 \S*\s?\S*(invoices|claims|breaks|changes|incidents)\b/);
  });
});
