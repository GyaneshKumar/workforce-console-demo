import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS, PEOPLE } from '../data/mockData';
import { FIRST_DAY_DECIDED_SENTENCE } from '../data/firstDayCase';
import { firstCycleSummary, firstDayCaseRecords, isSetupTourAction, MONTH_END_PASSED_CLOCK, startSetup, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import { welcomePerson } from '../data/setup/welcome';
import { decideFirstDayForTour, escalateFirstDay } from './firstDayCases';

// Lead ruling on the end of the set-up tour (prompt 14.3, part B).

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;

function firstDay(): SetupState {
  let s = startSetup();
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
    if (r.ok) s = r.next;
    if (s.goLive.firstCycleRan) break;
  }
  return s;
}

describe('the first day in the set-up tour and by hand (14.3 B)', () => {
  const s = firstDay();
  const records = firstDayCaseRecords(s);
  const personOf = (id: string) => welcomePerson(s, id);

  it('every first-day case has the time limit route() gives it, from when it was raised', () => {
    for (const r of records) expect(r.timeLimitAt, r.id).toBe(`2026-06-16T${(r.raisedAt ?? '').slice(11, 16)}`);
  });

  it('the tour decides the five, as the holders, on 15 and 16 June, each with its log line', () => {
    const decided = decideFirstDayForTour(s, records, personOf, PEOPLE);
    expect(decided.cases.filter((c) => c.status === 'Needs a person')).toEqual([]);
    const decisions = decided.events.filter((e) => e.actor && !/ took /.test(e.logEvent));
    expect([...new Set(decisions.map((e) => e.caseId))].sort()).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004', 'S2P-0005']);
    for (const e of decisions) expect(['2026-06-15', '2026-06-16']).toContain(e.atIso.slice(0, 10));
    for (const e of decisions) {
      const r = records.find((x) => x.id === e.caseId)!;
      expect(e.atIso < r.timeLimitAt!, e.caseId).toBe(true);
    }
    // The AP lead decides four, the Controller the invoice without a purchase order.
    expect(decisions.find((e) => e.caseId === 'S2P-0005')?.actor).toMatchObject({ personId: 'claire-bennett', roleId: 'controller' });
    expect(new Set(decisions.filter((e) => e.actor && 'personId' in e.actor && e.actor.personId === 'david-patel').map((e) => e.caseId)).size).toBe(4);
    // Nothing is left to move when the clock passes month-end.
    expect(escalateFirstDay(s, decided.cases, MONTH_END_PASSED_CLOCK, PEOPLE).events).toEqual([]);
    // The summary line stays true once the batch is confirmed.
    expect(firstCycleSummary(s, decided.cases).line).toContain('33 matched and confirmed');
  });

  it('by hand, a clock jump past the time limits moves the open cases up by the rule, with a log line each', () => {
    const moved = escalateFirstDay(s, records, MONTH_END_PASSED_CLOCK, PEOPLE);
    expect(moved.events.length).toBeGreaterThanOrEqual(5);
    for (const e of moved.events) expect(e.logEvent).toMatch(/escalated from .* to .*: time limit passed at/);
    for (const c of moved.cases) {
      expect(c.status, c.id).toBe('Needs a person');
      expect(c.escalatedToRoleId, c.id).toBeTruthy();
      expect(c.escalatedBecause, c.id).toBe('time-limit');
    }
  });

  it('the month-end card says so in one sentence', () => {
    const card = track.steps.find((st) => st.action === 'setup-pass-month-end')!;
    expect(card.body).toContain(FIRST_DAY_DECIDED_SENTENCE);
    expect(track.steps).toHaveLength(78);
  });
});
