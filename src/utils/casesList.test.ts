import { describe, expect, it } from 'vitest';
import { can } from '../access/can';
import { caseResource } from '../access/caseResource';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { caseFilterCounts, teamDecisionsFor } from '../data/s2pCases';
import { decisionRowLine, waitingOn } from '../data/cfoData';
import { advanceTo, decideCase } from '../domain/caseLifecycle';
import { claimCase, decidesCell, matchesSearch, questionSubline, sentBackSubLine, stagesOf, stateCell } from './casesList';
import { demoDayChip, demoTodayLabel } from './demoClock';
import { accessRowsFor, factsLine, getDecisionsForUser, inboxHeadline, informedCasesFor, raisedLine, waitingOnLabel } from './inboxDecisions';
import { casesVisibleTo } from './visibleCases';

const person = (id: string) => {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(`no person ${id}`);
  return p;
};
const caseById = (id: string) => {
  const c = POST_CYCLE_CASES.find((x) => x.id === id);
  if (!c) throw new Error(`no case ${id}`);
  return c;
};
const priya = person('priya-raman');
const rafael = person('rafael-costa');
const owen = person('owen-carter');

describe('Cases list cells (UI-05)', () => {
  it('Decides: role first, then the person or "Not claimed yet"', () => {
    expect(decidesCell(caseById('S2P-6105'), priya, PEOPLE)).toEqual({ role: 'Trade compliance lead', person: 'You', second: null });
    expect(decidesCell(caseById('S2P-3102'), priya, PEOPLE)).toMatchObject({ role: 'Procurement operations lead', person: 'Owen Carter' });
    expect(decidesCell(caseById('S2P-6104'), priya, PEOPLE)).toMatchObject({ role: 'Supplier master lead', person: 'Not claimed yet' });
    expect(decidesCell(caseById('S2P-6109'), priya, PEOPLE).second).toBe('Then Controller, second approver');
    expect(decidesCell(caseById('S2P-6107'), priya, PEOPLE)).toEqual({ role: 'Cleared within limit', person: null, second: null });
  });

  it('State: unclaimed, claimed by you, claimed by a named person, or the status', () => {
    expect(stateCell(caseById('S2P-6104'), priya, PEOPLE).label).toBe('Unclaimed');
    expect(stateCell(caseById('S2P-6105'), priya, PEOPLE).label).toBe('Claimed by you');
    expect(stateCell(caseById('S2P-3102'), priya, PEOPLE).label).toBe('Claimed by Owen Carter');
    expect(stateCell(caseById('S2P-6106'), priya, PEOPLE).label).toBe('In progress');
    expect(stateCell(caseById('S2P-6108'), priya, PEOPLE).label).toBe('Resolved');
  });

  it('Question line names the stage and who raised it', () => {
    expect(questionSubline(caseById('S2P-6105'))).toBe('Invoice 5.4 · PO-4471 · raised by Trade compliance analyst');
    expect(questionSubline(caseById('S2P-3102'))).toBe('Order 3.1 · raised by Nadia Reyes (Buyer)');
  });

  it('search finds cases by id, PO and supplier', () => {
    const hits = (q: string) => POST_CYCLE_CASES.filter((c) => c.listed !== false && matchesSearch(c, q)).map((c) => c.id);
    expect(hits('S2P-6109')).toEqual(['S2P-6109']);
    expect(hits('po-4502')).toEqual(['S2P-3102']);
    // Access spec section 10.3 a: the Supervisor incident S2P-6103 also names Kestrel Components.
    expect(hits('Kestrel')).toEqual(['S2P-6104', 'S2P-6103']);
  });

  it('every pill count equals the rows its filter holds, for each person', () => {
    for (const p of PEOPLE) {
      const listed = casesVisibleTo(p, POST_CYCLE_CASES, 'source-to-pay').filter((c) => c.listed !== false);
      const counts = caseFilterCounts(listed);
      expect(counts.all).toBe(listed.length);
      expect(counts.needsAPerson + counts.inProgress + counts.sentBack + counts.returned + counts.resolved).toBe(listed.length);
      for (const s of stagesOf(listed)) {
        expect(listed.some((c) => c.stage === s.id)).toBe(true);
      }
    }
  });
});

describe('Take this case (UI-07)', () => {
  it('claims an unclaimed case for the person and leaves claimed cases alone', () => {
    const c6104 = caseById('S2P-6104');
    expect(can(rafael, 'case.claim', caseResource(c6104)).allowed).toBe(true);
    const after = claimCase(POST_CYCLE_CASES, 'S2P-6104', rafael, '11:30');
    expect(after.find((c) => c.id === 'S2P-6104')?.claimedBy).toEqual({ personId: 'rafael-costa', at: '11:30' });
    expect(stateCell(after.find((c) => c.id === 'S2P-6104')!, rafael, PEOPLE).label).toBe('Claimed by you');
    // Another viewer sees the claimer by name.
    expect(stateCell(after.find((c) => c.id === 'S2P-6104')!, priya, PEOPLE).label).toBe('Claimed by Rafael Costa');
    const again = claimCase(after, 'S2P-6104', priya, '11:40');
    expect(again.find((c) => c.id === 'S2P-6104')?.claimedBy?.personId).toBe('rafael-costa');
  });
});

describe('Inbox (UI-07)', () => {
  it('Needs a decision equals the badge rule and is sorted by time left', () => {
    const rafaelDecisions = getDecisionsForUser({ currentUser: rafael, cycleRan: true, cases: POST_CYCLE_CASES });
    expect(rafaelDecisions.map((c) => c.id)).toEqual(['S2P-6109', 'S2P-6104']);
    expect(getDecisionsForUser({ currentUser: priya, cycleRan: true, cases: POST_CYCLE_CASES }).map((c) => c.id)).toEqual(['S2P-6105']);
  });

  it('an Admin sees no business cases; the CFO decides none of the seeded cases', () => {
    for (const id of ['morgan-ellis', 'elena-marsh']) {
      const p = person(id);
      expect(getDecisionsForUser({ currentUser: p, cycleRan: true, cases: POST_CYCLE_CASES })).toEqual([]);
    }
    // Access spec section 10.3 a: the Admin is informed of a Supervisor incident, and decides nothing.
    expect(informedCasesFor(person('morgan-ellis'), POST_CYCLE_CASES).map((c) => c.id)).toEqual(['S2P-6103']);
  });

  it('For information holds only cases the person sees, is informed of and does not decide', () => {
    for (const p of PEOPLE) {
      const visible = new Set(casesVisibleTo(p, POST_CYCLE_CASES, 'source-to-pay').map((c) => c.id));
      const deciding = new Set(getDecisionsForUser({ currentUser: p, cycleRan: true, cases: POST_CYCLE_CASES }).map((c) => c.id));
      for (const c of informedCasesFor(p, POST_CYCLE_CASES)) {
        expect(visible.has(c.id)).toBe(true);
        expect(deciding.has(c.id)).toBe(false);
      }
    }
  });

  it('headline, raised line and facts come from the case', () => {
    const decisions = getDecisionsForUser({ currentUser: priya, cycleRan: true, cases: POST_CYCLE_CASES });
    expect(inboxHeadline(decisions)).toBe('One case is waiting for a Trade compliance lead.');
    expect(inboxHeadline([])).toBe('Nothing needs a decision from you right now.');
    expect(inboxHeadline(getDecisionsForUser({ currentUser: rafael, cycleRan: true, cases: POST_CYCLE_CASES }))).toBe(
      'Two cases are waiting for a Supplier master lead.'
    );
    expect(raisedLine(caseById('S2P-6105'))).toBe(
      'S2P-6105 · Duty refund claim · raised 08:22 by Trade compliance analyst, running under Trade compliance lead'
    );
    expect(factsLine(caseById('S2P-6105'))).toBe('$10,500 · Duty paid Friday · Invoice 5.4 · PO-4471');
  });

  it('Your access reads the role assignment', () => {
    const [row] = accessRowsFor(priya);
    expect(row.role).toBe('Trade compliance lead');
    expect(row.scope).toBe('All stages · all categories');
  });
});

describe("Owen Carter's Home: waiting with others", () => {
  it('lists only cases he can see', () => {
    const visible = casesVisibleTo(owen, POST_CYCLE_CASES, 'source-to-pay');
    const waiting = teamDecisionsFor(owen, visible);
    for (const c of waiting) expect(visible.some((v) => v.id === c.id)).toBe(true);
    expect(waiting.map((c) => c.id)).toEqual([]);
  });
});

describe('QA fix round: return date and who decides now', () => {
  it('a Sent back case shows its return date from returnsAt, on any case type', () => {
    const r = decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'send-back-to-buyer', 'Need the quote.', '2026-11-17T11:30', PEOPLE);
    if (!r.ok) throw new Error(r.why);
    const c = r.cases.find((x) => x.id === 'S2P-3102')!;
    expect(c.returnsAt).toBe('2026-11-24T11:30');
    expect(stateCell(c, owen, PEOPLE).label).toBe('Sent back · returns by Tue 24 Nov');
    expect(sentBackSubLine(c)).toBe('Returns by Tue 24 Nov');
    expect(sentBackSubLine(c, 'Waiting for the quote')).toBe('Waiting for the quote · returns by Tue 24 Nov');
    expect(sentBackSubLine(caseById('S2P-6104'))).toBeUndefined();
  });

  it('after escalation, Inbox and Home name the Controller, and the day follows the demo clock', () => {
    const later = '2026-11-18T11:30';
    const { cases } = advanceTo(POST_CYCLE_CASES, later, PEOPLE);
    const claire = person('claire-bennett');
    const mine = getDecisionsForUser({ currentUser: claire, cycleRan: true, cases });
    expect(mine.length).toBeGreaterThan(0);
    for (const c of mine) {
      expect(c.escalatedToRoleId).toBe('controller');
      expect(waitingOnLabel(c)).toBe('Waiting on Controller');
      expect(waitingOn(c, PEOPLE)).toBe('Controller');
      expect(decisionRowLine(c, PEOPLE)).toContain('with Controller');
    }
    expect(inboxHeadline(mine)).toMatch(/waiting for the Controller\.$/);
    expect(demoTodayLabel('2026-11-17T11:30')).toBe('TUESDAY 17 NOVEMBER · SOURCE TO PAY');
    expect(demoTodayLabel(later)).toBe('WEDNESDAY 18 NOVEMBER · SOURCE TO PAY');
    expect(demoDayChip(1, '2026-11-17T11:30')).toBe('Day 1 - Tue 17 Nov');
    expect(demoDayChip(1, later)).toBe('Day 2 - Wed 18 Nov');
    expect(demoDayChip(2, '2026-11-17T11:30')).toBe('Day 2 - Wed 18 Nov');
  });
});
