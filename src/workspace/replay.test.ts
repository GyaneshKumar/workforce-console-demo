import { describe, expect, it } from 'vitest';
import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { NORVIK_GROUP_MAPPING } from '../data/access/directory';
import { ROLES } from '../data/access/roles';
import { SOURCE_TO_PAY_ROSTER } from '../data/employeeRoster';
import { FIRST_DAY_LOG_DAY, SETUP_TOUR_ALSO_EMPLOYEE_IDS, catalogueEntry, setupHolds, setupMatchedGroups, setupRoleHolderIds } from '../data/setupData';
import { LOG_ENTRIES_BASE } from '../data/mockData';
import { suggestGroups } from '../access/groupMapping';
import { NORVIK_DIRECTORY } from '../data/setup/norvikDirectory';
import { SAMPLE_HISTORY_DATES, SOURCE_STAGE_NAME, replayAfterGoLive } from './afterGoLive';
import { isoFromDateLabel } from '../audit/ledger';
import type { RoleId } from '../types/access';
import { REPLAY_FOUND_BY_SEARCH, caseDecision, replaySetUpOnly, sampleJuneLogDrafts, sampleSetupReplay } from './replay';

/**
 * K19 / OP-01 rule 2 (limited form): the sample organisation's Organisation pages come from the
 * set-up replayed with default choices; `can()` reads the seed. These must agree, so drift fails
 * here instead of changing the sample silently.
 */
describe('The set-up replay with default choices equals the sample seed', () => {
  const { state, logs, actorIds, setUpLogCount, laterGoLives } = sampleSetupReplay();
  const after = replayAfterGoLive(replaySetUpOnly().state);

  it('ends live, with June entries to start the sample log', () => {
    expect(state.goLive.carriedOutById).not.toBeNull();
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.slice(0, setUpLogCount).every((l) => !l.timestamp || /Jun|Jul/.test(l.timestamp))).toBe(true);
  });

  it('people assignments: who holds each role', () => {
    const replayed = ROLES.map((r) => [r.id, [...setupRoleHolderIds(state, r.id)].sort()] as const);
    const seeded = ROLES.map((r) => [r.id, [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.roleId === r.id).map((a) => a.personId))].sort()] as const);
    expect(replayed).toEqual(seeded);
  });

  it('group mapping: each kept group gives the role the seed maps it to', () => {
    const replayed = setupMatchedGroups(state).map((g) => `${g.groupId} -> ${g.roleId}`).sort();
    const seeded = NORVIK_GROUP_MAPPING.map((g) => `${g.group} -> ${g.roleId}`).sort();
    expect(replayed).toEqual(seeded);
  });

  it('the Buyer group found by search is never suggested; the replay keeps it explicitly', () => {
    expect(suggestGroups(NORVIK_DIRECTORY)[REPLAY_FOUND_BY_SEARCH.groupId]).toBeUndefined();
    expect(setupMatchedGroups(state).some((g) => g.groupId === REPLAY_FOUND_BY_SEARCH.groupId && g.roleId === 'buyer')).toBe(true);
  });

  it('digital employee assignments: each live one in the catalogue runs under the seeded role', () => {
    const replayed = state.digital.assignments.filter((a) => a.status === 'approved').map((a) => `${a.employeeId} -> ${a.roleId}`).sort();
    // The Supervisor is a platform control, not in the set-up catalogue: set-up never assigns it.
    expect(catalogueEntry('emp-supervisor')).toBeUndefined();
    const seeded = SOURCE_TO_PAY_ROSTER.filter((p) => p.state === 'Live' && p.runsUnderRoleId && catalogueEntry(p.id))
      .map((p) => `${p.id} -> ${p.runsUnderRoleId}`)
      .sort();
    expect(replayed).toEqual(seeded);
  });

  it('digital employee modes: each live one in the catalogue is in the roster mode, through its move-up case', () => {
    const replayed = state.digital.assignments
      .filter((a) => a.status === 'approved')
      .map((a) => `${a.employeeId} ${a.moveUp?.status === 'approved' ? 'acts-within-limits' : 'proposes-only'}`)
      .sort();
    const seeded = SOURCE_TO_PAY_ROSTER.filter((p) => p.state === 'Live' && p.runsUnderRoleId && catalogueEntry(p.id))
      .map((p) => `${p.id} ${p.mode}`)
      .sort();
    expect(replayed).toEqual(seeded);
  });

  /** Rohan section 10 (replaces section 9's table): each dated event, its raiser's role and its decider's role. */
  const D = SAMPLE_HISTORY_DATES;
  const HISTORY: { caseOf: string; kind: 'assignment' | 'move-up'; day: string; raiserRoleId: RoleId; deciderRoleId: RoleId }[] = [
    { caseOf: 'emp-match-assistant', kind: 'assignment', day: D.exceptionsAssigned, raiserRoleId: 'admin', deciderRoleId: 'controller' },
    { caseOf: 'emp-trade-compliance-analyst', kind: 'assignment', day: D.exceptionsAssigned, raiserRoleId: 'admin', deciderRoleId: 'controller' },
    { caseOf: 'emp-match-assistant', kind: 'move-up', day: D.exceptionsMovedUp, raiserRoleId: 'controller', deciderRoleId: 'cfo' },
    { caseOf: 'emp-onboarding-assistant', kind: 'assignment', day: D.onboardingAssigned, raiserRoleId: 'admin', deciderRoleId: 'controller' },
    { caseOf: 'emp-trade-compliance-analyst', kind: 'move-up', day: D.tradeComplianceMovedUp, raiserRoleId: 'controller', deciderRoleId: 'cfo' },
    { caseOf: 'emp-onboarding-assistant', kind: 'move-up', day: D.onboardingMovedUp, raiserRoleId: 'controller', deciderRoleId: 'cfo' },
  ];

  it.each(HISTORY)('$kind of $caseOf on $day: raised and decided by the roles of the history, who hold them on that date', (h) => {
    const a = state.digital.assignments.find((x) => x.employeeId === h.caseOf && x.status === 'approved')!;
    const c = h.kind === 'assignment' ? { id: a.id, by: a.proposedById, decidedById: a.decidedById } : { id: a.moveUp!.id, by: a.moveUp!.proposedById, decidedById: a.moveUp!.decidedById };
    expect(caseDecision({ logs, actorIds }, c.id, c.decidedById)?.day).toBe(h.day);
    const raisedAt = logs.findIndex((l, i) => actorIds[i] === c.by && l.event.startsWith(`${c.id}: `));
    const decidedAt = logs.findIndex((l, i) => actorIds[i] === c.decidedById && l.event.startsWith(`${c.id}: `) && i > raisedAt);
    expect(raisedAt).toBeGreaterThan(-1);
    expect(decidedAt).toBeGreaterThan(raisedAt);
    expect(logs[raisedAt].timestamp?.split(' · ')[0]).toBe(h.day);
    // The replay's state as of each entry: the raiser and the decider hold their roles then.
    const stepState = (i: number) => (i >= setUpLogCount ? after.steps[i - setUpLogCount].state : state);
    expect(setupHolds(stepState(raisedAt), c.by, h.raiserRoleId)).toBe(true);
    expect(setupHolds(stepState(decidedAt), c.decidedById!, h.deciderRoleId)).toBe(true);
    expect(c.decidedById).not.toBe(c.by);
  });

  it('the Exceptions and Trade compliance analysts are assigned at set-up, which made Invoice live on the history\'s go-live day; Source goes live on its day, nothing else', () => {
    expect(FIRST_DAY_LOG_DAY).toBe(D.invoiceGoLive);
    for (const id of ['emp-match-assistant', 'emp-trade-compliance-analyst']) {
      const asg = state.digital.assignments.find((a) => a.employeeId === id)!;
      expect(logs.slice(0, setUpLogCount).some((l) => l.event.startsWith(`${asg.id}: `) && l.timestamp?.startsWith(D.exceptionsAssigned)), id).toBe(true);
    }
    expect(SETUP_TOUR_ALSO_EMPLOYEE_IDS).toContain('emp-trade-compliance-analyst');
    expect(laterGoLives.map((r) => `${r.stage} ${r.day}`)).toEqual([`${SOURCE_STAGE_NAME} ${D.sourceGoLive}`]);
    expect(laterGoLives[0].steps.map((s) => s.personId)).toEqual(['claire-bennett', 'elena-marsh', 'morgan-ellis']);
    expect(logs.slice(setUpLogCount).filter((l) => /go-live for/.test(l.event))).toHaveLength(3);
    // Section 10: the 14 Aug and 17 Aug rows are gone.
    expect(logs.some((l) => /Aug/.test(l.timestamp ?? ''))).toBe(false);
  });

  it('the history lines: who a proposal goes to, who decided, the $1,000 limit, and the checks only', () => {
    const line = (re: RegExp) => logs.find((l) => re.test(l.event))?.event ?? '';
    const proposals = logs.filter((l) => /^MUP-\d+: .* proposed moving/.test(l.event));
    expect(proposals).toHaveLength(3);
    for (const p of proposals) {
      expect(p.event).toMatch(/Goes to Elena Marsh \(CFO\) to decide/);
      expect(p.event).not.toMatch(/Decided by/);
      expect(p.event).toMatch(/Claire Bennett \(Controller\) proposed/);
    }
    const trade = line(/approved moving the Trade compliance analyst up/);
    expect(trade).toMatch(/Elena Marsh \(CFO\) approved/);
    expect(trade).toMatch(/\$1,000/);
    expect(line(/proposed moving the Trade compliance analyst/)).toMatch(/\$1,000/);
    const onboarding = line(/approved moving the Onboarding specialist up/);
    expect(onboarding).toMatch(/for its checks only: supplier documents, tax ID check, sanctions screening and weekly re-screening/i);
    const ob = state.digital.assignments.find((a) => a.employeeId === 'emp-onboarding-assistant' && a.status === 'approved')!;
    expect(ob.actsWithinLimitsFor).toEqual(['supplier-documents', 'tax-id-check', 'sanctions-screening', 'weekly-rescreening']);
  });

  it('the dates after go-live are in order', () => {
    const days = logs.slice(setUpLogCount).map((l) => isoFromDateLabel(l.timestamp ?? '', '2026-06-01T00:00') ?? '');
    expect(days.every(Boolean)).toBe(true);
    expect([...days].sort()).toEqual(days);
    expect(Object.values(D).map((d) => isoFromDateLabel(`${d} · 00:00`, '2026-06-01T00:00')).every((x, i, all) => i === 0 || (x ?? '') > (all[i - 1] ?? ''))).toBe(true);
  });

  it('the sample log chain starts with the June set-up entries, then the events after go-live, then the November story', () => {
    const drafts = sampleJuneLogDrafts((id) => id);
    expect(drafts).toHaveLength(logs.length);
    const june = drafts.slice(0, setUpLogCount);
    const after = drafts.slice(setUpLogCount);
    expect(june.every((e) => (e.at ?? '').startsWith('2026-06') || (e.at ?? '').startsWith('2026-07'))).toBe(true);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((e) => /^2026-(07|08|09|10)/.test(e.at ?? ''))).toBe(true);
    const latestJune = june.map((e) => e.at ?? '').sort().at(-1) ?? '';
    expect(after.every((e) => (e.at ?? '') > latestJune)).toBe(true);
    const afterAts = after.map((e) => e.at ?? '');
    expect([...afterAts].sort()).toEqual(afterAts);
    const latest = afterAts.at(-1) ?? '';
    expect(LOG_ENTRIES_BASE.every((e) => !e.at || e.at > latest)).toBe(true);
  });
});
