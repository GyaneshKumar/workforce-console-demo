import { describe, expect, it } from 'vitest';
import { PEOPLE } from '../data/mockData';
import { workingAssignments } from '../data/setupData';
import { casesVisibleTo } from '../utils/visibleCases';
import { countNeedsAPerson } from '../utils/caseCounts';
import { DRY_RUN_INVOICE_COUNT, dryRunRehearsalCases } from './rehearsal';
import { sampleSetupReplay } from './replay';
import { closeRehearsal, goLiveClosesLine, openRehearsalCount, REHEARSAL_OUTCOME, rehearsalOnly, withoutRehearsal } from './workspace';

describe('K19 11.2: the new organisation rehearses, and go-live closes the rehearsal', () => {
  const { state } = sampleSetupReplay();
  const rehearsal = dryRunRehearsalCases(state);

  it('the dry run makes rehearsal cases, from the digital employees that ran, that decide nothing', () => {
    expect(rehearsal).toHaveLength(DRY_RUN_INVOICE_COUNT);
    expect(rehearsal.every((c) => c.rehearsal === true && c.needsDecision === false && c.listed === false)).toBe(true);
    const ran = new Set(workingAssignments(state).map((a) => a.employeeId));
    expect(rehearsal.every((c) => c.raisedBy && ran.has(c.raisedBy.id))).toBe(true);
    expect(openRehearsalCount(rehearsal)).toBe(DRY_RUN_INVOICE_COUNT);
    expect(goLiveClosesLine(openRehearsalCount(rehearsal), false)).toBe(
      '23 rehearsal cases will be closed. They came from the dry run and the proposes-only trial. Counts start from zero on the first day. Closed cases stay readable under Rehearsal on Cases and Logs.',
    );
  });

  it('go-live closes them, keeps them readable under Rehearsal, and leaves every Inbox and count', () => {
    const { state: after, closed, log } = closeRehearsal({ cases: rehearsal }, '2026-06-15T09:00');
    expect(closed).toBe(DRY_RUN_INVOICE_COUNT);
    expect(log.event).toBe('Go-live for Invoice. 23 rehearsal cases closed. Counts start from zero.');
    expect(rehearsalOnly(after.cases)).toHaveLength(DRY_RUN_INVOICE_COUNT);
    expect(after.cases.every((c) => c.closedOutcome === REHEARSAL_OUTCOME)).toBe(true);
    for (const person of PEOPLE) {
      expect(casesVisibleTo(person, withoutRehearsal(after.cases), 'source-to-pay')).toHaveLength(0);
      expect(countNeedsAPerson(withoutRehearsal(after.cases), 'source-to-pay')).toBe(0);
    }
  });

  it('no digital employee that was paused makes a rehearsal case; none ran, none made', () => {
    const allPaused = { ...state, digital: { ...state.digital, assignments: [] } };
    expect(dryRunRehearsalCases(allPaused)).toEqual([]);
  });
});
