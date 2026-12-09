// QA: after any decision the step line shows only the steps that still apply given the choice.
// Every outcome of every case type in the daily story, the switched-on cases and the first-day
// case: no remaining step contradicts the choice.
import { describe, expect, it } from 'vitest';
import { getCaseDetail } from '../data/caseDetails';
import { S2P_SEEDED_CASES } from '../data/s2pCases';
import { SWITCH_ON_CASES } from '../data/switchOnCases';
import { FIRST_DAY_DUPLICATE } from '../data/firstDayCase';
import { caseTypeDef, FIRST_CYCLE_CASE_DEFS } from '../domain/decide';
import { AFTER_OUTCOME, stepLine } from './caseView';
import { decidedOutcome, statusWords } from './casesList';
import type { OperationalCase } from '../types/console';

// QA cycle fix 2: every first-cycle case (S2P-0001 to S2P-0005), each outcome.
const ids = [...S2P_SEEDED_CASES, ...SWITCH_ON_CASES].map((c) => c.id).concat(FIRST_DAY_DUPLICATE.caseId, ...Object.keys(FIRST_CYCLE_CASE_DEFS));

describe('steps after each outcome', () => {
  for (const id of ids) {
    const record = [...S2P_SEEDED_CASES, ...SWITCH_ON_CASES].find((c) => c.id === id);
    const detail = getCaseDetail(id, record);
    const def = FIRST_CYCLE_CASE_DEFS[id] ?? caseTypeDef(detail?.facts.caseType ?? record?.caseType);
    if (!detail?.laterSteps || !def) continue;
    for (const outcome of def.outcomes) {
      it(`${id}: ${outcome.label}`, () => {
        const steps = stepLine({ status: outcome.resultState, decidingRoleId: null, laterSteps: detail.laterSteps, decidedOutcomeId: outcome.id });
        // Nothing waits on a person once the choice is made.
        expect(steps.some((s) => s.state === 'current')).toBe(false);
        if (outcome.kind !== 'send-back') expect(steps[2].state).toBe('done');
        if (outcome.kind === 'return') {
          // A choice against the proposal says what happens to each later step.
          expect(AFTER_OUTCOME[outcome.id]).toBeDefined();
          for (const s of steps.slice(3)) {
            if (s.state === 'later') expect(s.detail).toMatch(/^After /);
          }
        }
        for (const s of steps) if (s.state === 'not-needed') expect(s.detail).toMatch(/^Not needed · /);
      });
    }
  }

  it('S2P-6109 after rejection: no second approval and no bank details update to come', () => {
    const steps = stepLine({
      status: 'Returned',
      decidingRoleId: 'supplier-master-lead',
      laterSteps: getCaseDetail('S2P-6109')?.laterSteps,
      decidedOutcomeId: 'reject-bank-change',
    });
    expect(steps.slice(3).map((s) => [s.label, s.state, s.detail])).toEqual([
      ['Second approval', 'not-needed', 'Not needed · the change was rejected'],
      ['Bank details updated', 'not-needed', 'Not needed · the change was rejected'],
    ]);
  });
});

describe('a decided case reads as the decision, never a bare "Returned"', () => {
  const found = S2P_SEEDED_CASES.find((c) => c.id === 'S2P-6105');
  if (!found) throw new Error('S2P-6105 is seeded');
  const base: OperationalCase = found;
  it('S2P-6105 after accepting China origin', () => {
    const c: OperationalCase = { ...base, status: 'Returned', decidedOutcomeId: 'accept-declared-origin' };
    expect(decidedOutcome(c)?.id).toBe('accept-declared-origin');
    expect(statusWords(c)).toBe('Decided: China origin accepted · closed');
  });
  it('a case that came back to decide no longer reads as decided', () => {
    const c: OperationalCase = { ...base, status: 'Needs a person', decidedOutcomeId: 'accept-declared-origin' };
    expect(decidedOutcome(c)).toBeUndefined();
  });
  it('a Returned case with no recorded outcome still never reads a bare "Returned"', () => {
    expect(statusWords({ ...base, status: 'Returned' })).toMatch(/^Decided: .* · closed$/);
  });
});
