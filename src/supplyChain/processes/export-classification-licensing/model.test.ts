import { describe, expect, it } from 'vitest';
import { canShip, classify, determineLicences, NEW_PART, PRECEDENTS, SHIPMENTS, type Licence } from './model';

const LICENCE: Licence = { id: 'LIC-22-017', covers: ['B'], groups: [2], balance: 400_000 };

describe('Export classification and licensing', () => {
  it('TC-1 proposes Class B for 256-bit encryption, with two agreeing precedents', () => {
    const c = classify(NEW_PART, PRECEDENTS);
    expect(c.controlClass).toBe('B');
    expect(c.tariffHeading).toBe('8517.62');
    expect(c.agreeingPrecedents).toEqual(['NX-800', 'NX-400S']);
    expect(c.confidence).toBe('High');
  });

  it('TC-1 proposes Class A at 56-bit keys or below, and Class C for extreme environments', () => {
    expect(classify({ ...NEW_PART, encryptionKeyBits: 56 }, PRECEDENTS)).toMatchObject({ controlClass: 'A', confidence: 'Medium' });
    expect(classify({ ...NEW_PART, extremeEnvironment: true }, PRECEDENTS)).toMatchObject({ controlClass: 'C', confidence: 'Low' });
  });

  it('TC-2 ships Group 1, draws down the licence for Group 2, and stops the embargoed order', () => {
    const checks = determineLicences('B', SHIPMENTS, [LICENCE]);
    expect(checks.map((c) => c.outcome)).toEqual([
      'No licence needed',
      'No licence needed',
      'Ship on licence',
      'Hold: licence balance short',
      'Prohibited',
    ]);
    expect(checks[2].balanceAfter).toBe(152_000);
  });

  it('TC-2 holds Group 2 when no licence covers the class', () => {
    const checks = determineLicences('C', SHIPMENTS, [LICENCE]);
    expect(checks[2].outcome).toBe('Hold: licence needed');
  });

  it('a Class A part needs no licence outside the embargo', () => {
    const checks = determineLicences('A', SHIPMENTS, [LICENCE]);
    expect(checks.filter(canShip)).toHaveLength(4);
    expect(checks[4].outcome).toBe('Prohibited');
  });
});
