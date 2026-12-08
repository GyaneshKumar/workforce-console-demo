import { describe, expect, it } from 'vitest';
import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { NORVIK_GROUP_MAPPING } from '../data/access/directory';
import { ROLES } from '../data/access/roles';
import { SOURCE_TO_PAY_ROSTER } from '../data/employeeRoster';
import { catalogueEntry, setupMatchedGroups, setupRecommendations, setupRoleHolderIds } from '../data/setupData';
import { LOG_ENTRIES_BASE } from '../data/mockData';
import { suggestGroups } from '../access/groupMapping';
import { NORVIK_DIRECTORY } from '../data/setup/norvikDirectory';
import { REPLAY_FOUND_BY_SEARCH, sampleJuneLogDrafts, sampleSetupReplay } from './replay';

/**
 * K19 / OP-01 rule 2 (limited form): the sample organisation's Organisation pages come from the
 * set-up replayed with default choices; `can()` reads the seed. These must agree, so drift fails
 * here instead of changing the sample silently.
 */
describe('The set-up replay with default choices equals the sample seed', () => {
  const { state, logs } = sampleSetupReplay();

  it('ends live, with June entries to start the sample log', () => {
    expect(state.goLive.carriedOutById).not.toBeNull();
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.every((l) => !l.timestamp || /Jun|Jul/.test(l.timestamp))).toBe(true);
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

  it('digital employee assignments: each one set-up can assign runs under the seeded role (one row differs: [decide])', () => {
    const replayed = state.digital.assignments.filter((a) => a.status === 'approved').map((a) => `${a.employeeId} -> ${a.roleId}`).sort();
    // The Supervisor is not in the set-up catalogue (catalogueEntry is undefined): set-up never assigns it.
    expect(catalogueEntry('emp-supervisor')).toBeUndefined();
    const seeded = SOURCE_TO_PAY_ROSTER.filter((p) => p.state === 'Live' && p.runsUnderRoleId && catalogueEntry(p.id))
      .map((p) => `${p.id} -> ${p.runsUnderRoleId}`)
      .sort();
    // The Next-only set-up tour proposes two; the sample (Rohan 2.3 to 2.9) also has the
    // Onboarding specialist live under Supplier master lead. Set-up recommends it, as live.
    expect(seeded.filter((r) => !replayed.includes(r))).toEqual(['emp-onboarding-assistant -> supplier-master-lead']);
    expect(replayed.filter((r) => !seeded.includes(r))).toEqual([]);
    expect(setupRecommendations(state).some((r) => r.employeeId === 'emp-onboarding-assistant' && r.roleId === 'supplier-master-lead')).toBe(true);
  });

  it('the sample log chain starts with the June set-up entries, then the November story', () => {
    const june = sampleJuneLogDrafts((id) => id);
    expect(june).toHaveLength(logs.length);
    expect(june.every((e) => (e.at ?? '').startsWith('2026-06') || (e.at ?? '').startsWith('2026-07'))).toBe(true);
    const latestJune = june.map((e) => e.at ?? '').sort().at(-1) ?? '';
    expect(LOG_ENTRIES_BASE.every((e) => !e.at || e.at > latestJune)).toBe(true);
  });
});
