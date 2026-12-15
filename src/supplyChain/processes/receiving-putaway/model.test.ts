import { describe, expect, it } from 'vitest';
import { ASN, checkLine, withCount } from './model';

describe('receiving and putaway', () => {
  const checks = ASN.lines.map((l) => checkLine(l));

  it('accepts a count difference inside tolerance', () => {
    expect(checks[0].variance).toBe(-100);
    expect(checks[0].issues).toEqual([]);
    expect(checks[0].putaway).toBe('Stock');
  });

  it('sends cold and inspected lines to the right place', () => {
    expect(checks[1].putaway).toBe('Cold room');
    expect(checks[2].putaway).toBe('Quarantine: inspection');
  });

  it('flags a short reel and an origin that differs from the PO', () => {
    expect(checks[3].issues).toEqual(['Short', 'Origin TW, PO says MY']);
    expect(checks[3].putaway).toBe('Quarantine: trade check');
    expect(checks[3].shortValue).toBe(4625);
  });

  it('a full count leaves only the origin issue', () => {
    expect(checkLine(withCount(ASN.lines, 4, 25_000)[3]).issues).toEqual(['Origin TW, PO says MY']);
  });
});
