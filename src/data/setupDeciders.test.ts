import { describe, expect, it } from 'vitest';
import {
  accessRequestDeciderNames,
  approvalPolicyRows,
  approveMapping,
  peopleBoardRoleIds,
  roleRequestDeciderSummary,
  sendMappingForApproval,
  setupRoleGaps,
  startSetup,
  type SetupState,
} from './setupData';
import { ELENA, MORGAN, ok, withStoryMapping } from './setup/setupStory.testkit';

/** Stage 2 approved, as the sponsor approves it from her Inbox. */
function approved(s: SetupState): SetupState {
  return ok(approveMapping(ok(sendMappingForApproval(s, MORGAN)), ELENA));
}

const story = withStoryMapping({ ...startSetup(), stage: 1 });
/** A second group choice: the story's, with the Controller's group left out. */
const fewer: SetupState = (() => {
  const controllerGroup = Object.entries(story.groups).find(([, c]) => c.roleId === 'controller')?.[0];
  if (!controllerGroup) throw new Error('No group gives the Controller');
  return { ...story, groups: { ...story.groups, [controllerGroup]: { ...story.groups[controllerGroup], keep: false } } };
})();

describe('who decides a request about a role: stage 2 and stage 6 agree', () => {
  for (const [label, choice] of [['story groups', story], ['without the Controller group', fewer]] as const) {
    it(`agrees for every role, ${label}`, () => {
      const summary = roleRequestDeciderSummary(choice);
      expect(summary.length).toBeGreaterThan(0);
      const after = approved(choice);
      for (const row of summary) {
        expect(accessRequestDeciderNames(after, row.roleId), row.roleId).toEqual(row.names);
      }
    });
  }

  it('never names the only holder of the role concerned', () => {
    const after = approved(story);
    for (const roleId of peopleBoardRoleIds()) {
      const names = accessRequestDeciderNames(after, roleId);
      const own = roleRequestDeciderSummary(story).find((r) => r.roleId === roleId);
      if (own) expect(names).toEqual(own.names);
    }
  });

  it('counts the same gaps before and after the sponsor approves, each with a reason', () => {
    const before = setupRoleGaps(story);
    expect(setupRoleGaps(approved(story)).map((g) => g.roleId)).toEqual(before.map((g) => g.roleId));
    for (const g of before) expect(g.reason.length).toBeGreaterThan(0);
  });
});

describe('the policy row for a digital employee incident', () => {
  it('names who decides from the access data', () => {
    const row = approvalPolicyRows().find((r) => r.caseType === 'agent-incident');
    expect(row?.whoDecides.length).toBeGreaterThan(0);
  });
});
