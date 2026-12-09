import { describe, expect, it } from 'vitest';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { modeView, peopleOnlySteps } from './digitalEmployeeSteps';
import { assignmentMode, type AssignmentCase } from './setupData';

// Iris, 9 Dec, point 6: one mode chip, then a separate line for what always goes to a person,
// from one selector, for every digital employee, in the sample and in a new organisation.

const EIGHT = DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.id !== 'emp-supervisor');

describe('modeView: the mode chip and the line under it', () => {
  it('covers the eight digital employees of Source to Pay', () => {
    expect(EIGHT).toHaveLength(8);
  });

  it('the Onboarding specialist reads exactly as the designer wrote it', () => {
    expect(modeView('emp-onboarding-assistant', 'acts-within-limits')).toEqual({
      chip: 'Acts within limits',
      line: 'Runs its checks itself. Supplier activation and bank detail changes always go to a person.',
    });
  });

  it.each(EIGHT.map((p) => [p.name, p.id, p.mode] as const))('%s: one mode chip, never a second mode in the line', (_name, id, mode) => {
    const v = modeView(id, mode);
    expect(v.chip).toBe(mode === 'acts-within-limits' ? 'Acts within limits' : 'Proposes only');
    expect(v.line).not.toMatch(/proposes only|acts within limits/i);
    expect(v.line).not.toMatch(/—/);
    // Every people-only step from the step data is named in the line, whatever the mode.
    for (const s of peopleOnlySteps(id)) expect(v.line.toLowerCase()).toContain(s.label.toLowerCase());
    if (peopleOnlySteps(id).length) expect(v.line).toMatch(/always goe?s? to a person\.$/);
    else expect(v.line).not.toMatch(/always/);
  });

  it('the people-only steps come from the step data: onboarding and payments only', () => {
    const withPeopleOnly = EIGHT.filter((p) => peopleOnlySteps(p.id).length > 0).map((p) => p.id);
    expect(withPeopleOnly.sort()).toEqual(['emp-onboarding-assistant', 'emp-payment-assistant']);
    expect(modeView('emp-payment-assistant', 'proposes-only').line).toBe(
      'It prepares and proposes; a person decides each case. Payment run release always goes to a person.',
    );
  });
});

describe('a new organisation: the mode comes from the workspace assignment', () => {
  const base: Pick<AssignmentCase, 'moveUp' | 'actsWithinLimitsFor'> = { moveUp: null };
  const approved = (coversSteps: string[]): Pick<AssignmentCase, 'moveUp' | 'actsWithinLimitsFor'> => ({
    moveUp: { id: 'MU-1', proposedById: 'claire-bennett', decidingRoleId: 'cfo', status: 'approved', decidedById: 'elena-marsh', reason: '', coversSteps },
    actsWithinLimitsFor: coversSteps,
  });

  it('proposes only until a move-up is approved, whatever the profile seed says', () => {
    // The Onboarding specialist's profile seed is "acts within limits"; the workspace has not moved it up.
    const m = assignmentMode(base);
    expect(m).toEqual({ mode: 'proposes-only' });
    expect(modeView('emp-onboarding-assistant', m.mode, m.actsWithinLimitsFor).chip).toBe('Proposes only');
  });

  it('after a move-up, only the steps it covers run alone', () => {
    const m = assignmentMode(approved(['three-way-match', 'tolerance-duplicate-checks']));
    expect(modeView('emp-match-assistant', m.mode, m.actsWithinLimitsFor)).toEqual({
      chip: 'Acts within limits',
      line: 'Runs three-way match and tolerance and duplicate checks itself; proposes chasing receipts and preparing exceptions for a person to decide.',
    });
    const all = assignmentMode(approved(['supplier-documents', 'tax-id-check', 'sanctions-screening', 'weekly-rescreening']));
    expect(modeView('emp-onboarding-assistant', all.mode, all.actsWithinLimitsFor).line).toBe(
      'Runs its checks itself. Supplier activation and bank detail changes always go to a person.',
    );
  });
});
