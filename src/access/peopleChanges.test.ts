import { afterEach, describe, expect, it } from 'vitest';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { queueFor } from './queue';
import { applyLiveAccess, resetLiveAccess, seededAssignments } from './liveAccess';
import { NO_STOPS, isEmployeeStopped } from './stops';
import { completeRequest } from '../domain/caseRequests';
import { categoryChanges, personJoins, personLeaves, whatThisLeavesOpen, type PeopleChangeContext, type PeopleChangeResult } from './peopleChanges';

const ctx = (over: Partial<PeopleChangeContext> = {}): PeopleChangeContext => ({
  assignments: seededAssignments(),
  cases: POST_CYCLE_CASES,
  requests: [],
  stops: NO_STOPS,
  rows: [],
  people: PEOPLE,
  at: '2026-11-17T11:30',
  ...over,
});

function ok(r: ReturnType<typeof personJoins>): PeopleChangeResult {
  if (!r.ok) throw new Error(r.reason);
  return r;
}

afterEach(() => resetLiveAccess());

describe('EO-05: people changes after go-live', () => {
  it('a joiner gets no access from the sync, and the owner of the role gets an access-request case', () => {
    const r = ok(personJoins(ctx()));
    expect(r.assignments).toEqual(seededAssignments());
    const c = r.cases.find((x) => x.id === r.row.caseIds[0])!;
    expect(c.caseType).toBe('access-request');
    expect(c.peopleRequest?.requestId).toBe(r.requests[0].id);
    const owner = PEOPLE.find((p) => p.id === r.row.waitsOnId)!;
    expect(queueFor(owner, r.cases, '2026-11-17T11:31').toDecide.map((x) => x.id)).toContain(c.id);
    expect(r.logs.length).toBeGreaterThanOrEqual(2);
  });

  it('a leaver loses access at the sync; claims are released, cases stay in the role queue', () => {
    const claimed = POST_CYCLE_CASES.map((c) =>
      c.decidingRoleId === 'ap-lead' && c.status === 'Needs a person' ? { ...c, claimedBy: { personId: 'david-patel', at: '2026-11-17T10:00' } } : c,
    );
    const r = ok(personLeaves(ctx({ cases: claimed })));
    expect(r.leftId).toBe('david-patel');
    expect(r.assignments.some((a) => a.personId === 'david-patel')).toBe(false);
    expect(r.cases.some((c) => c.claimedBy?.personId === 'david-patel')).toBe(false);
    expect(r.row.consequence).not.toMatch(/moved to the cover/);
  });

  it('the last holder gone pauses the digital employee and sends open cases to the role above, logged', () => {
    const r = ok(personLeaves(ctx()));
    expect(isEmployeeStopped(r.stops, { id: 'emp-match-assistant', process: 'source-to-pay' })).toBe(true);
    expect(r.logs.some((l) => /paused: nobody holds AP lead/.test(l.event) && /Rule:/.test(l.event))).toBe(true);
    const open = r.cases.filter((c) => c.decidingRoleId === 'ap-lead' && c.status === 'Needs a person');
    for (const c of open) expect(c.escalatedToRoleId).toBe('controller');
    expect(whatThisLeavesOpen(r.assignments, r.stops).some((c) => !c.ok && /AP lead/.test(c.text))).toBe(true);
  });

  it('a role left without cover asks its owner one question: name a cover, or leave it open with a reason', () => {
    const second = { personId: 'owen-carter', roleId: 'ap-lead' as const, scope: seededAssignments().find((a) => a.roleId === 'ap-lead')!.scope, source: 'directory' as const };
    const r = ok(personLeaves(ctx({ assignments: [...seededAssignments(), second] })));
    applyLiveAccess(r.assignments, []);
    const info = r.cases.find((c) => c.requests?.some((q) => q.coverForRoleId === 'ap-lead'))!;
    const req = info.requests!.find((q) => q.coverForRoleId === 'ap-lead')!;
    expect(req.text).toBe('Who covers AP lead now?');
    const claire = PEOPLE.find((x) => x.id === 'claire-bennett')!;
    const at = '2026-11-17T11:40';
    const named = completeRequest(r.cases, info.id, req.id, claire, 'done', 'Owen Carter', at, PEOPLE);
    expect(named.ok && named.cases.find((c) => c.id === info.id)?.requests?.[0].done?.reason).toBe('Owen Carter');
    expect(named.ok && named.cases.find((c) => c.id === info.id)?.addedActivity?.some((l) => /named Owen Carter as cover for AP lead/.test(l.text))).toBe(true);
    expect(completeRequest(r.cases, info.id, req.id, claire, 'done', '  ', at, PEOPLE).ok).toBe(false);
    expect(completeRequest(r.cases, info.id, req.id, claire, 'cannot', '', at, PEOPLE).ok).toBe(false);
    const open = completeRequest(r.cases, info.id, req.id, claire, 'cannot', 'Recruiting a second AP lead', at, PEOPLE);
    expect(open.ok && open.cases.find((c) => c.id === info.id)?.addedActivity?.some((l) => /left AP lead without a cover for now/.test(l.text))).toBe(true);
  });

  it('a category change narrows at once and waits for the owner to widen', () => {
    const before = seededAssignments().find((a) => a.personId === 'hannah-brooks' && a.roleId === 'category-manager')!;
    const r = ok(categoryChanges(ctx()));
    const after = r.assignments.find((a) => a.personId === 'hannah-brooks' && a.roleId === 'category-manager')!;
    expect(before.scope.categories).toEqual(['Semiconductors']);
    expect(after.scope.categories).toEqual([]);
    expect(r.requests[0].scope.categories).toEqual(['Packaging and indirect']);
    const c = r.cases.find((x) => x.id === r.row.caseIds[0])!;
    expect(c.title).toMatch(/Widen Hannah Brooks's scope/);
    applyLiveAccess(r.assignments, []);
  });
});
