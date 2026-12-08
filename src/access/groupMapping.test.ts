import { describe, expect, it } from 'vitest';
import { NORVIK_DIRECTORY, NORVIK_STORY_GROUPS } from '../data/setup/norvikDirectory';
import {
  choosePath,
  completeIamDirectoryStage,
  createScimToken,
  fillExampleValues,
  initialDirectoryConnection,
  publishRoles,
  receiveAssignments,
  testSavedConnection,
  type DirectoryConnectionState,
} from '../data/setup/directoryConfig';
import { ELENA, JUN_CONFLICT, MORGAN, mapAsStory, ok, settleJun } from '../data/setup/setupStory.testkit';
import {
  accessRequestRoleIds,
  approveMapping,
  completeDirectoryStage,
  foundGroups,
  groupMembers,
  keptGroups,
  leaveOutPerson,
  readChosenGroups,
  roleMapGaps,
  runSetupTourAction,
  runDirectorySync,
  sendMappingForApproval,
  sendMappingRefusal,
  setGroupKeep,
  setRolesStep,
  setupMapping,
  setupRecommendations,
  setupRoleHolderIds,
  startSetup,
  tourChooseGroups,
  translateGroup,
  type SetupState,
} from '../data/setupData';
import { conflictKey, suggestGroups } from './groupMapping';

/** Stage 1 approved on the Entra path: 240 groups found, nothing kept. */
function afterDirectory(): SetupState {
  return ok(completeDirectoryStage(runDirectorySync(startSetup()).next));
}

/** Stage 2 approved with the story's choices, then holders follow the proposal (stages 2 to 5). */
function approved(s: SetupState): SetupState {
  const sent = ok(sendMappingForApproval(s, MORGAN));
  return ok(approveMapping(sent, ELENA));
}

const names = (s: SetupState, roleId: Parameters<typeof groupMembers>[1]) => groupMembers(s, roleId).map((m) => m.name);

describe('Group suggestions (K15, Kiran 9.4)', () => {
  const suggestions = suggestGroups(NORVIK_DIRECTORY);

  it('finds about 240 groups and suggests 14, with the two traps and without the group found by search', () => {
    expect(NORVIK_DIRECTORY.groups).toHaveLength(240);
    expect(Object.keys(suggestions)).toHaveLength(14);
    expect(suggestions[NORVIK_STORY_GROUPS.supplierPortal]?.caution).toMatch(/not Norvik staff/);
    expect(suggestions[NORVIK_STORY_GROUPS.financeMailList]?.roleId).toBe('controller');
    expect(suggestions[NORVIK_STORY_GROUPS.financeMailList]?.caution).toMatch(/mail list/);
    expect(suggestions[NORVIK_STORY_GROUPS.foundBySearch]).toBeUndefined();
    expect(suggestions['SG-AP-Leads']?.why).toMatch(/3 of 3 members/);
  });

  it('keeps and maps nothing by itself: the Admin applies the suggestions', () => {
    const s = afterDirectory();
    expect(foundGroups(s)).toHaveLength(240);
    expect(s.groups).toEqual({});
    expect(keptGroups(s)).toEqual([]);
    expect(setupMapping(s).proposals).toEqual([]);
  });
});

describe('Members of left-out groups are never read', () => {
  it('reads only the kept groups, and the state holds no member of a left-out group', () => {
    const s = settleJun(mapAsStory(afterDirectory()));
    const keys = new Set(setupMapping(s).people.map((p) => p.key));
    // Treasury and the all-finance mail list are left out: their own members are absent.
    expect(keys.has('treasury-3')).toBe(false);
    expect(keys.has('ben-okoro')).toBe(false);
    const text = JSON.stringify(s);
    for (const name of ['Rami Aziz', 'Ben Okoro', 'Olivia Strand']) expect(text).not.toContain(name);
  });

  it('refuses to read before any group is kept', () => {
    expect(readChosenGroups(afterDirectory(), MORGAN).ok).toBe(false);
  });
});

describe('Translating groups to roles', () => {
  it('lets several groups give one role: both buyer groups give Buyer', () => {
    const s = settleJun(mapAsStory(afterDirectory()));
    const buyers = names(s, 'buyer');
    expect(buyers).toContain('Nadia Reyes');
    expect(buyers).toContain('Clara Hoffmann');
    expect(buyers).toHaveLength(14);
  });

  it('keeps people visible with "People only, no role", without giving a role', () => {
    const s = settleJun(mapAsStory(afterDirectory()));
    const m = setupMapping(s);
    expect(m.unassignedPeople.map((p) => p.key)).toContain('fp-1');
    const peopleOnly = translateGroup(s, 'SG-AP-Leads', 'people-only');
    expect(names(peopleOnly, 'ap-lead')).toEqual([]);
    expect(setupMapping(peopleOnly).gaps).toContain('ap-lead');
    // Jun no longer receives AP lead, so the conflict is gone.
    expect(setupMapping(peopleOnly).conflicts).toEqual([]);
  });

  it('finds the conflict from the conflict pairs, and it blocks sending until the sponsor settles it', () => {
    const s = mapAsStory(afterDirectory());
    const m = setupMapping(s);
    expect(m.conflicts.map((c) => c.key)).toEqual([JUN_CONFLICT]);
    expect(m.conflicts[0].rule).toBeGreaterThan(0);
    expect(m.conflicts[0].reason.length).toBeGreaterThan(0);
    expect(sendMappingRefusal(s, MORGAN)).toMatch(/conflict must be settled/);
    expect(sendMappingRefusal(settleJun(s), MORGAN)).toBeNull();
  });

  it('creates a conflict when the Admin maps a group that gives a second role in a pair', () => {
    const settled = settleJun(mapAsStory(afterDirectory()));
    expect(sendMappingRefusal(settled, MORGAN)).toBeNull();
    // The finance mail list mapped to Supplier master lead: David Patel would also hold AP lead.
    const s = translateGroup(settled, NORVIK_STORY_GROUPS.financeMailList, 'supplier-master-lead');
    const david = setupMapping(s).conflicts.find((c) => c.personKey === 'david-patel');
    expect(david?.key).toBe(conflictKey('david-patel', ['supplier-master-lead', 'ap-lead']));
    expect(conflictKey('x', ['ap-lead', 'supplier-master-lead'])).toBe(conflictKey('x', ['supplier-master-lead', 'ap-lead']));
    expect(sendMappingRefusal(s, MORGAN)).toMatch(/must be settled/);
  });
});

describe('Choices drive every later stage', () => {
  it('dropping a group removes its people from every later stage', () => {
    const story = approved(settleJun(mapAsStory(afterDirectory())));
    const dropped = approved(settleJun(setGroupKeep(mapAsStory(afterDirectory()), 'SG-Receiving', false)));
    expect(names(story, 'receiving-clerk')).toContain('Tom Gallagher');
    expect(names(dropped, 'receiving-clerk')).toEqual([]);
    expect(setupRoleHolderIds(dropped, 'receiving-clerk')).toEqual([]);
    expect(accessRequestRoleIds(story)).toContain('receiving-clerk');
    expect(accessRequestRoleIds(dropped)).not.toContain('receiving-clerk');
    expect(roleMapGaps(dropped)).toContain('receiving-clerk');
    expect(roleMapGaps(story)).not.toContain('receiving-clerk');
  });

  it('leaving a person out removes them from People and the role map, with the reason logged', () => {
    let s = setRolesStep(tourChooseGroups(afterDirectory()), 'choose');
    s = ok(readChosenGroups(s, MORGAN));
    expect(leaveOutPerson(s, MORGAN, 'nadia-reyes', ' ').ok).toBe(false);
    const step = leaveOutPerson(s, MORGAN, 'nadia-reyes', 'On leave until September');
    expect(step.ok && step.log.event).toMatch(/Nadia Reyes.*On leave until September/);
    s = ok(runSetupTourAction(ok(step), 'setup-translate-roles'));
    expect(setupMapping(s).proposals.some((h) => h.personKey === 'nadia-reyes')).toBe(false);
    expect(names(s, 'buyer')).not.toContain('Nadia Reyes');
    expect(names(s, 'buyer').length).toBeGreaterThan(0);
  });

  it('the sponsor and the first administrator cannot be left out, so set-up can still be approved', () => {
    const s = ok(readChosenGroups(setRolesStep(tourChooseGroups(afterDirectory()), 'choose'), MORGAN));
    const sponsor = leaveOutPerson(s, MORGAN, 'elena-marsh', 'Testing');
    expect(sponsor.ok).toBe(false);
    expect(!sponsor.ok && sponsor.reason).toMatch(/sponsor/);
    expect(leaveOutPerson(s, MORGAN, 'morgan-ellis', 'Testing').ok).toBe(false);
  });

  it('a different set of kept groups gives different people and recommendations', () => {
    const story = approved(settleJun(mapAsStory(afterDirectory())));
    let other = setGroupKeep(mapAsStory(afterDirectory()), 'SG-AP-Leads', false);
    other = approved(other);
    expect(names(other, 'ap-lead')).toEqual([]);
    expect(setupMapping(other).conflicts).toEqual([]);
    const group = (s: SetupState, id: string) => setupRecommendations(s).find((r) => r.employeeId === id)?.group;
    expect(group(story, 'emp-match-assistant')).not.toBe(group(other, 'emp-match-assistant'));
  });
});

describe('IAM path (path B)', () => {
  function step<T extends { next: DirectoryConnectionState } | { refused: string }>(r: T): DirectoryConnectionState {
    if ('refused' in r) throw new Error(r.refused);
    return r.next;
  }

  it('has no group steps: people and roles come from the accepted assignments', () => {
    let c = step(choosePath(initialDirectoryConnection(), 'iam'));
    c = fillExampleValues(c, 'iam');
    c = step(createScimToken(c));
    c = step(testSavedConnection(c, 'iam'));
    c = step(publishRoles(c));
    c = step(receiveAssignments(c));
    const s = ok(completeIamDirectoryStage(startSetup(), c));
    expect(foundGroups(s)).toEqual([]);
    expect(setupMapping(s).groupIds).toEqual([]);
    expect(s.iam?.people.length).toBeGreaterThan(0);
    const m = setupMapping(s);
    expect(m.proposals.length).toBeGreaterThan(0);
    // The conflicting assignment was refused in stage 1, so nothing waits on the sponsor.
    expect(m.conflicts).toEqual([]);
    expect(sendMappingRefusal(s, MORGAN)).toBeNull();
  });
});
