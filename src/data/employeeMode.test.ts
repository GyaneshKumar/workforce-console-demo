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

  it('the Onboarding specialist reads in the two-part pattern (PR 17 item 2)', () => {
    expect(modeView('emp-onboarding-assistant', 'acts-within-limits')).toEqual({
      chip: 'Acts within limits',
      chipText: 'Acts within limits',
      line: 'Runs its checks itself. Always goes to a person: supplier activation and bank detail changes.',
    });
  });

  it('PR 17 item 2: every one of the eight has an "Always goes to a person" line, truthful per mode', () => {
    const lines = Object.fromEntries(EIGHT.map((p) => [p.id, modeView(p.id, p.mode).line]));
    // PR 17 QA item 2: every kind of case it hands to a person in the story and the analyst's spec.
    expect(lines['emp-trade-compliance-analyst']).toBe(
      'Runs its steps itself. Always goes to a person: origin questions and duty refund claims above $1,000, and claims against a supplier for the duty.',
    );
    expect(lines['emp-match-assistant']).toBe('Runs its steps itself. Always goes to a person: invoice match exceptions and possible duplicate invoices.');
    for (const p of EIGHT) {
      expect(lines[p.id], p.name).toMatch(/Always goes to a person: .+\.$/);
      if (p.mode === 'proposes-only') expect(lines[p.id], p.name).toMatch(/^It prepares and proposes; a person decides every case it raises\. Always goes to a person: .+\.$/);
    }
    // In a new organisation every one starts in proposes only: the same pattern.
    for (const p of EIGHT) expect(modeView(p.id, 'proposes-only').line, p.name).toMatch(/^It prepares and proposes; a person decides every case it raises\. Always goes to a person: .+\.$/);
  });

  it('PR 17 QA item 1: designed, not live, reads in the mode it would start in', () => {
    const designed = EIGHT.filter((p) => p.state === 'Designed');
    expect(designed).toHaveLength(5);
    const lines = Object.fromEntries(designed.map((p) => [p.id, modeView(p.id, p.mode, undefined, { designed: true })]));
    for (const p of designed) {
      expect(lines[p.id].chipText, p.name).toBe('Would start in: Proposes only');
      expect(lines[p.id].line, p.name).toMatch(/Would always go to a person: .+\.$/);
      expect(lines[p.id].line, p.name).not.toMatch(/Always goes to a person/);
    }
    expect(lines['emp-payment-assistant'].line).toBe(
      'It would prepare and propose; a person would decide every case it raises. Would always go to a person: payment run release.',
    );
    expect(lines['emp-buying-assistant'].line).toMatch(/every draft purchase order and purchase orders above \$25,000\.$/);
  });

  it.each(EIGHT.map((p) => [p.name, p.id, p.mode] as const))('%s: one mode chip, never a second mode in the line', (_name, id, mode) => {
    const v = modeView(id, mode);
    expect(v.chip).toBe(mode === 'acts-within-limits' ? 'Acts within limits' : 'Proposes only');
    expect(v.line).not.toMatch(/proposes only|acts within limits/i);
    expect(v.line).not.toMatch(/—/);
    // Every people-only step from the step data is named in the line, whatever the mode.
    for (const s of peopleOnlySteps(id)) expect(v.line.toLowerCase()).toContain(s.label.toLowerCase());
    expect(v.line).toMatch(/Always goes to a person: .+\.$/);
  });

  it('the people-only steps come from the step data: onboarding and payments only', () => {
    const withPeopleOnly = EIGHT.filter((p) => peopleOnlySteps(p.id).length > 0).map((p) => p.id);
    expect(withPeopleOnly.sort()).toEqual(['emp-onboarding-assistant', 'emp-payment-assistant']);
    expect(modeView('emp-payment-assistant', 'proposes-only').line).toBe(
      'It prepares and proposes; a person decides every case it raises. Always goes to a person: payment run release.',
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
      chipText: 'Acts within limits',
      line: 'Runs three-way match and tolerance and duplicate checks itself; proposes chasing receipts and preparing exceptions for a person to decide. Always goes to a person: invoice match exceptions and possible duplicate invoices.',
    });
    const all = assignmentMode(approved(['supplier-documents', 'tax-id-check', 'sanctions-screening', 'weekly-rescreening']));
    expect(modeView('emp-onboarding-assistant', all.mode, all.actsWithinLimitsFor).line).toBe(
      'Runs its checks itself. Always goes to a person: supplier activation and bank detail changes.',
    );
  });
});
