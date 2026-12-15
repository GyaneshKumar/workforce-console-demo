import { describe, expect, it } from 'vitest';
import { allSecondSource, OPEN_LINES, recover, withSlip } from './model';

describe('supplier collaboration and ASNs', () => {
  const plans = OPEN_LINES.map(recover);

  it('picks the cheapest recovery that closes each slip', () => {
    expect(plans.map((p) => [p.line.po, p.recovery, p.cost])).toEqual([
      ['PO-44120', 'Air freight', 4800],
      ['PO-44131', 'Resequence', 0],
      ['PO-44140', 'On track', 0],
      ['PO-44152', 'Chase confirmation', 0],
    ]);
  });

  it('goes to the second source only when air freight cannot close the gap', () => {
    const p = recover(withSlip(OPEN_LINES, 'PO-44120', 9)[0]);
    expect(p.recovery).toBe('Second source');
    expect(p.cost).toBe(8800);
  });

  it('a slip inside the float costs nothing', () => {
    expect(recover(withSlip(OPEN_LINES, 'PO-44120', 2)[0]).cost).toBe(0);
  });

  it('compares with sending every slip to the second source', () => {
    expect(allSecondSource(plans)).toBe(8800 + 3840);
  });
});
