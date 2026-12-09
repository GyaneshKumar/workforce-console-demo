import { describe, expect, it } from 'vitest';
import { BRIEF_METRICS } from './briefMetrics';

describe('Brief lead figures (R9 step 4)', () => {
  it('reads as the spec', () => {
    expect(BRIEF_METRICS.map((m) => `${m.value} ${m.label} · ${m.note}`)).toEqual([
      '71% touchless rate · was 38% at go-live in June',
      '$3.10 cost per invoice · current run rate, was $9.40 at go-live',
      '1 duplicate invoices stopped · this week',
      '1 duty refund claims open · $10,500',
    ]);
  });
  it('has no metric about stock or plants', () => {
    expect(BRIEF_METRICS.some((m) => /stock|plant/i.test(`${m.label} ${m.note}`))).toBe(false);
  });
});
