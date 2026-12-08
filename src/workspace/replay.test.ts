import { describe, expect, it } from 'vitest';
import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { NORVIK_GROUP_MAPPING } from '../data/access/directory';
import { ROLES } from '../data/access/roles';
import { SOURCE_TO_PAY_ROSTER } from '../data/employeeRoster';
import { catalogueEntry, setupMatchedGroups, setupRoleHolderIds } from '../data/setupData';
import { LOG_ENTRIES_BASE } from '../data/mockData';
import { suggestGroups } from '../access/groupMapping';
import { NORVIK_DIRECTORY } from '../data/setup/norvikDirectory';
import { AFTER_GO_LIVE_DATES } from './afterGoLive';
import { REPLAY_FOUND_BY_SEARCH, sampleJuneLogDrafts, sampleSetupReplay } from './replay';

/**
 * K19 / OP-01 rule 2 (limited form): the sample organisation's Organisation pages come from the
 * set-up replayed with default choices; `can()` reads the seed. These must agree, so drift fails
 * here instead of changing the sample silently.
 */
describe('The set-up replay with default choices equals the sample seed', () => {
  const { state, logs, setUpLogCount } = sampleSetupReplay();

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

  it('the Onboarding specialist is assigned after go-live, approved by the Controller as owner of Supplier master lead, in the roster mode', () => {
    const c = state.digital.assignments.find((a) => a.employeeId === 'emp-onboarding-assistant');
    expect(c?.status).toBe('approved');
    expect(c?.decidedById).toBe('claire-bennett');
    expect(c?.moveUp?.status).toBe('approved');
    expect(SOURCE_TO_PAY_ROSTER.find((p) => p.id === 'emp-onboarding-assistant')?.mode).toBe('acts-within-limits');
    const after = logs.slice(setUpLogCount);
    expect(after.map((l) => l.timestamp?.split(' · ')[0])).toEqual([
      ...Array(4).fill(AFTER_GO_LIVE_DATES.onboardingAssignmentApproved),
      ...Array(3).fill(AFTER_GO_LIVE_DATES.sourceGoLive),
    ]);
    expect(after.at(-1)?.event).toMatch(/carried out go-live for Source/);
  });

  it('the sample log chain starts with the June set-up entries, then the events after go-live, then the November story', () => {
    const drafts = sampleJuneLogDrafts((id) => id);
    expect(drafts).toHaveLength(logs.length);
    const june = drafts.slice(0, setUpLogCount);
    const after = drafts.slice(setUpLogCount);
    expect(june.every((e) => (e.at ?? '').startsWith('2026-06') || (e.at ?? '').startsWith('2026-07'))).toBe(true);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((e) => (e.at ?? '').startsWith('2026-09'))).toBe(true);
    const latestJune = june.map((e) => e.at ?? '').sort().at(-1) ?? '';
    expect(after.every((e) => (e.at ?? '') > latestJune)).toBe(true);
    const afterAts = after.map((e) => e.at ?? '');
    expect([...afterAts].sort()).toEqual(afterAts);
    const latest = afterAts.at(-1) ?? '';
    expect(LOG_ENTRIES_BASE.every((e) => !e.at || e.at > latest)).toBe(true);
  });
});
