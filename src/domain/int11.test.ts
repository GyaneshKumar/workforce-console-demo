import { describe, expect, it } from 'vitest';
import { queueFor } from '../access/queue';
import { withPeopleRequestCases } from '../access/peopleRequestCases';
import { personLeaves, categoryChanges, type PeopleChangeContext } from '../access/peopleChanges';
import { seededAssignments } from '../access/liveAccess';
import { NO_STOPS } from '../access/stops';
import type { AccessRequest } from '../access/directorySync';
import { PEOPLE, POST_CYCLE_CASES, TOUR_TRACKS } from '../data/mockData';
import { isSetupTourAction, runDryRun, SETUP_TOUR_EMPLOYEE_ID, startSetup, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import { pauseJoining } from '../data/setup/joining';
import { caseTypeDef } from './decide';
import { setupInboxFor, setupInformationFor } from './setupInbox';

// INT-11: the join-up of the set-up tour, the Inbox, the joining record and the people changes.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
function walkUntil(until: (s: SetupState) => boolean): SetupState {
  let s = startSetup();
  for (const step of track.steps) {
    if (until(s)) return s;
    if (step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action))) {
      const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
      if (r.ok) s = r.next;
    }
  }
  return s;
}

describe('INT-11: a paused digital employee does not run in the dry run', () => {
  it('leaves it out of the dry run, its result and the first day', () => {
    const s = walkUntil((x) => x.stage === 7);
    const paused = pauseJoining(s, 'claire-bennett', SETUP_TOUR_EMPLOYEE_ID, 'Not before the month-end close.');
    if (!paused.ok) throw new Error(paused.reason);
    const run = runDryRun(paused.next, 'morgan-ellis');
    if (!run.ok) throw new Error(run.reason);
    expect(run.log.event).toMatch(/Paused, so not run: Exceptions analyst/);
    expect(run.log.event).not.toMatch(/Exceptions analyst and/);
    // The AP lead's dry-run result is not raised: the only digital employee under AP lead is paused.
    expect(setupInformationFor(run.next, 'david-patel').filter((i) => i.kind === 'dry-run-result')).toEqual([]);
  });
});

describe('INT-11: People and access requests are Inbox cases for the owner of the role', () => {
  const req: AccessRequest = {
    id: 'ACC-0101',
    kind: 'joiner',
    personId: 'leila-haddad',
    roleId: 'category-manager',
    scope: { entities: 'all', categories: ['Packaging and indirect'] } as AccessRequest['scope'],
    removeRoleIds: [],
    group: 'SG-Category-Managers',
    raisedById: 'morgan-ellis',
    raisedByRoleIds: ['admin'],
    raisedAt: '2026-11-17T09:00',
    deciderRoleId: 'procurement-operations-lead',
    status: 'waiting',
  };
  const nameOf = (id: string) => PEOPLE.find((p) => p.id === id)?.name ?? id;

  it('raises one case per waiting request, in the owner\'s Inbox, and closes it once decided elsewhere', () => {
    const raised = withPeopleRequestCases(POST_CYCLE_CASES, [req], nameOf);
    expect(raised).not.toBeNull();
    const c = raised!.find((x) => x.peopleRequest?.requestId === 'ACC-0101')!;
    expect(c.title).toBe('Give Leila Haddad the Category manager role?');
    expect(queueFor({ id: 'owen-carter' }, raised!, '2026-11-17T09:30').toDecide.map((x) => x.id)).toContain(c.id);
    expect(withPeopleRequestCases(raised!, [req], nameOf)).toBeNull();
    const closed = withPeopleRequestCases(raised!, [{ ...req, status: 'approved' }], nameOf)!;
    expect(closed.find((x) => x.id === c.id)?.status).toBe('Resolved');
  });

  it('never says an access change takes effect at once', () => {
    const text = caseTypeDef('access-request')!.outcomes.map((o) => o.sentence({} as never)).join(' ');
    expect(text).not.toMatch(/at once|immediately/);
  });
});

describe('INT-11: a leaver and a narrowed scope are "For your information" for the owner', () => {
  const ctx = (): PeopleChangeContext => ({
    assignments: seededAssignments(),
    cases: POST_CYCLE_CASES,
    requests: [],
    stops: NO_STOPS,
    rows: [],
    people: PEOPLE,
    at: '2026-11-17T10:00',
  });

  it('informs the Controller of an AP lead leaving, never counting it', () => {
    const r = personLeaves(ctx());
    if (!r.ok) throw new Error(r.reason);
    const before = queueFor({ id: 'claire-bennett' }, POST_CYCLE_CASES, '2026-11-17T10:30');
    const after = queueFor({ id: 'claire-bennett' }, r.cases, '2026-11-17T10:30');
    expect(after.information.length).toBe(before.information.length + 1);
    expect(after.toDecide.length).toBe(before.toDecide.length);
    expect(after.information.some((c) => /access to AP lead ended at the sync/.test(c.title))).toBe(true);
  });

  it('informs the owner of a narrowed scope and asks about the widening', () => {
    const r = categoryChanges(ctx());
    if (!r.ok) throw new Error(r.reason);
    expect(r.cases.some((c) => c.forInformationOf && /scope narrowed at the sync/.test(c.title))).toBe(true);
    expect(r.cases.some((c) => c.peopleRequest && /^Widen /.test(c.title))).toBe(true);
  });
});

describe('INT-11: the set-up tour ends with nothing left to decide for its people, but the second first review', () => {
  it('leaves only Claire Bennett\'s review of the second digital employee open', () => {
    const end = walkUntil(() => false);
    const open = ['morgan-ellis', 'claire-bennett', 'elena-marsh', 'owen-carter', 'ingrid-larsen'].flatMap((p) => setupInboxFor(end, p).map((i) => `${p}:${i.kind}`));
    expect(open).toEqual(['claire-bennett:first-review']);
  });
});
