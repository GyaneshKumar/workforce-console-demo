import { describe, expect, it } from 'vitest';
import { classify, countsPerYear, explain, ITEMS } from './model';

describe('cycle counts', () => {
  const classes = classify(ITEMS);

  it('classes items by their share of annual value', () => {
    expect(classes.map((i) => i.cls)).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'C', 'C']);
  });

  it('counts A items monthly, B quarterly and C yearly', () => {
    expect(countsPerYear(classes)).toBe(12 * 2 + 4 * 2 + 4);
  });

  it('explains a 120-wafer shortage with the transfer still in transit', () => {
    const v = explain(1330);
    expect(v.variance).toBe(-120);
    expect(v.explainedBy).toEqual(['TR-3318']);
    expect(v.unexplained).toBe(0);
    expect(v.needsApproval).toBe(false);
  });

  it('leaves the rest of a larger shortage for approval', () => {
    const v = explain(1320);
    expect(v.unexplained).toBe(-10);
    expect(v.adjustmentValue).toBe(31_500);
    expect(v.needsApproval).toBe(true);
  });

  it('cannot use the transfer to explain a smaller shortage', () => {
    expect(explain(1400).explainedBy).toEqual([]);
  });
});
