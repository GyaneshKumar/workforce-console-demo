import { describe, expect, it } from 'vitest';
import { NORVIK_US } from '../data/access/assignments';
import { ownerDecidingRoleId } from '../data/access/authority';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import { S2P_STORY } from '../data/s2pStory';
import { ALL_ROLE_IDS, ALL_S2P_STAGES, type AccessResource, type Permission, type RoleId } from '../types/access';
import {
  can,
  canAtAll,
  holdersOf,
  isResourcePermission,
  RESOURCE_PERMISSIONS,
  RESOURCE_REQUIRED_REASON,
  type AccessPerson,
} from './can';
import { roleWithArticle, stageLabel } from './wording';

// Fix cycle on K2a: owner approvals (findings 2, 3, 8; rulings K1 and K4), the split between
// can() and canAtAll() (finding 8), the Platform engineer (ruling K2) and stage names (finding 7).

const APPROVE = ['config.approve', 'people.approve', 'agent.assign.approve'] as const;
const elena = { id: 'elena-marsh' };
const claire = { id: 'claire-bennett' };
const owen = { id: 'owen-carter' };
const morgan = { id: 'morgan-ellis' };
const sam = { id: 'sam-okafor' };

describe('finding 2 and interim ruling K1: the Procurement operations lead approves for the roles it owns', () => {
  it.each(['category-manager', 'buyer', 'receiving-clerk'] as const)('Owen Carter approves a change concerning %s', (roleId) => {
    for (const permission of APPROVE) {
      expect(can(owen, permission, { roleId }).allowed, permission).toBe(true);
      expect(can(claire, permission, { roleId }).allowed, permission).toBe(false);
      expect(can(elena, permission, { roleId }).allowed, permission).toBe(false);
    }
  });

  it('Owen Carter does not approve for roles he does not own', () => {
    for (const roleId of ALL_ROLE_IDS.filter((r) => ROLES_BY_ID[r].ownerRoleId !== 'procurement-operations-lead')) {
      expect(can(owen, 'config.approve', { roleId }).allowed, roleId).toBe(false);
    }
  });

  it('access spec section 8, K1: every role\'s owner can approve a change concerning it', () => {
    for (const role of ROLES) {
      const owner = ownerDecidingRoleId(role.id, []);
      const holders = holdersOf(owner);
      expect(holders.length, `${role.id}: owner ${owner} has a holder`).toBeGreaterThan(0);
      for (const permission of APPROVE) {
        expect(can({ id: holders[0] }, permission, { roleId: role.id }).allowed, `${role.id} ${permission}`).toBe(true);
      }
    }
  });

  it('a denied approval names the role A2 resolves to, for every role concerned and every raiser', () => {
    const raisers: RoleId[][] = [[], ['admin'], ...ALL_ROLE_IDS.map((r) => [r])];
    let checked = 0;
    for (const roleId of ALL_ROLE_IDS) {
      for (const raisedByRoleIds of raisers) {
        let approver: RoleId;
        try {
          approver = ownerDecidingRoleId(roleId, raisedByRoleIds);
        } catch {
          continue;
        }
        const reason = can(morgan, 'config.approve', { roleId, raisedByRoleIds }).reason;
        expect(reason, `${roleId} by ${raisedByRoleIds.join()}`).toContain(`Only ${roleWithArticle(approver)} can approve`);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(150);
    expect(can(morgan, 'config.approve', { roleId: 'buyer' }).reason).not.toMatch(/CFO|Controller/);
  });
});

describe('finding 3: the sentence after "Only X can approve" says who decides and why', () => {
  it.each<[AccessPerson, AccessResource, string]>([
    [
      elena, { roleId: 'ap-lead' },
      'Only the Controller can approve this configuration change. A change to the AP lead role is decided by its owner, the Controller.',
    ],
    [
      claire, { roleId: 'ap-lead', raisedByRoleIds: ['controller'] },
      'Only the CFO can approve this configuration change. A change to the AP lead role goes to the CFO because the person who raised it holds the Controller role.',
    ],
    [
      elena, { roleId: 'cfo' },
      'Only the Controller can approve this configuration change. A change to the CFO role goes to the Controller because the CFO cannot decide a change to its own role.',
    ],
    [
      owen, { roleId: 'category-manager', raisedByRoleIds: ['procurement-operations-lead'] },
      'Only the Controller can approve this configuration change. ' +
        'A change to the Category manager role goes to the Controller because the person who raised it holds the Procurement operations lead role.',
    ],
    [
      claire, { roleId: 'controller', raisedByRoleIds: ['admin'] },
      'Only the CFO can approve this configuration change. A change to the Controller role is decided by its owner, the CFO.',
    ],
  ])('%j on %j', (person, resource, reason) => {
    expect(can(person, 'config.approve', resource)).toEqual({ allowed: false, reason });
  });

  it('interim ruling K4: a change with no valid decider is refused for everyone', () => {
    // A change to the Controller role raised by a CFO holder: the owner (CFO) is held by the
    // raiser, the CFO has no role above, the Controller is the role concerned.
    const resource: AccessResource = { roleId: 'controller', raisedByRoleIds: ['cfo'] };
    expect(() => ownerDecidingRoleId('controller', ['cfo'])).toThrow();
    for (const person of [elena, claire, owen]) {
      expect(can(person, 'people.approve', resource)).toEqual({
        allowed: false,
        reason:
          'No role can approve this change: every role that could decide it is the Controller role itself or held by the person who raised it.',
      });
    }
  });
});

describe('finding 8: approvals fail closed, and resource permissions need a resource', () => {
  it('an approval about a change that does not name its role is refused', () => {
    for (const person of [elena, claire, owen]) {
      for (const permission of APPROVE) {
        for (const resource of [{}, { caseId: 'CFG-1' }, { decidingRoleId: 'cfo' as const }, { raisedByRoleIds: ['admin' as const] }]) {
          expect(can(person, permission, resource), `${person.id} ${permission} ${JSON.stringify(resource)}`).toEqual({
            allowed: false,
            reason: 'The role this change concerns is not known yet.',
          });
        }
      }
    }
  });

  // Access spec section 10, R14 adds request.complete, which is about one request; section 14.2
  // adds flow.publish.approve, derived like the other approve permissions.
  it('can() requires a resource for the ten resource permissions (compile error, and a runtime deny)', () => {
    expect([...RESOURCE_PERMISSIONS].sort()).toEqual(
      ['agent.assign.approve', 'agent.moveup.propose', 'case.claim', 'case.decide', 'case.takeover', 'config.approve', 'people.approve', 'stop.agent', 'request.complete', 'flow.publish.approve'].sort(),
    );
    // @ts-expect-error flow.publish.approve without a resource does not compile
    expect(can(elena, 'flow.publish.approve')).toEqual({ allowed: false, reason: RESOURCE_REQUIRED_REASON });
    // @ts-expect-error case.decide without a resource does not compile
    expect(can(elena, 'case.decide')).toEqual({ allowed: false, reason: RESOURCE_REQUIRED_REASON });
    // @ts-expect-error config.approve without a resource does not compile
    expect(can(elena, 'config.approve')).toEqual({ allowed: false, reason: RESOURCE_REQUIRED_REASON });
    // @ts-expect-error stop.agent without a resource does not compile
    expect(can(elena, 'stop.agent', undefined)).toEqual({ allowed: false, reason: RESOURCE_REQUIRED_REASON });
    for (const permission of RESOURCE_PERMISSIONS) {
      for (const id of ['elena-marsh', 'claire-bennett', 'priya-raman', 'morgan-ellis']) {
        // @ts-expect-error every resource permission needs a resource
        expect(can({ id }, permission).allowed, `${id} ${permission}`).toBe(false);
      }
    }
  });

  it('canAtAll() answers page, menu and tab visibility only', () => {
    expect(canAtAll(elena, 'case.decide').allowed).toBe(true);
    expect(canAtAll(elena, 'config.approve').allowed).toBe(true);
    expect(canAtAll(owen, 'config.approve').allowed).toBe(true);
    expect(canAtAll({ id: 'david-patel' }, 'stop.agent').allowed).toBe(true);
    expect(canAtAll(morgan, 'case.decide').reason).toBe(
      'An Admin configures the console and does not decide business cases, so cannot decide cases.',
    );
    expect(canAtAll({ id: 'nadia-reyes' }, 'config.approve').reason).toBe(
      'Only the CFO, the Controller or a Procurement operations lead can approve a configuration change.',
    );
    // For the general permissions can() with no resource gives the same answer as canAtAll().
    const general: Permission[] = ['case.view', 'log.view', 'log.verify', 'stop.all', 'ask.use', 'integrations.view'];
    expect(general.some(isResourcePermission)).toBe(false);
    for (const id of ['elena-marsh', 'nadia-reyes', 'sam-okafor', 'nobody']) {
      for (const permission of general) {
        if (isResourcePermission(permission)) continue; // narrows the type for can()
        expect(can({ id }, permission), `${id} ${permission}`).toEqual(canAtAll({ id }, permission));
      }
    }
  });
});

describe('interim ruling K2 and section 8, K3: the Platform engineer and Integrations', () => {
  it('Sam Okafor holds Platform engineer, sees and manages integrations, and sees no cases', () => {
    expect(holdersOf('platform-engineer')).toEqual(['sam-okafor']);
    expect(can(sam, 'integrations.view').allowed).toBe(true);
    expect(can(sam, 'integrations.manage').allowed).toBe(true);
    expect(can(sam, 'ask.use').allowed).toBe(true);
    expect(can(sam, 'case.view')).toEqual({
      allowed: false,
      reason: 'A Platform engineer does not see cases.',
    });
    const duty: AccessResource = { stage: 'invoice', entity: NORVIK_US, caseId: 'S2P-6105', decidingRoleId: 'trade-compliance-lead' };
    expect(can(sam, 'case.view', duty).allowed).toBe(false);
    expect(can(sam, 'case.decide', duty).reason).toBe(
      'A Platform engineer builds and runs the console and does not decide business cases, so cannot decide this case.',
    );
    expect(can(sam, 'config.propose').allowed).toBe(false);
    expect(can(sam, 'stop.agent', { runsUnderRoleId: 'ap-lead' }).allowed).toBe(false);
  });

  it('the Platform engineer sees integration log entries and no others (section 8, K7)', () => {
    expect(can(sam, 'log.view').allowed).toBe(true);
    expect(can(sam, 'log.view', { integrationEntry: true }).allowed).toBe(true);
    expect(can(sam, 'log.view', {}).allowed).toBe(false);
    expect(can(sam, 'log.view', { caseId: 'S2P-6105', stage: 'invoice', entity: NORVIK_US }).allowed).toBe(false);
    expect(can({ id: 'david-patel' }, 'log.view', { integrationEntry: true }).allowed).toBe(false);
  });

  it('QA finding 20: entries with no case go to the oversight roles, and integration entries to the Platform engineer too (K7)', () => {
    // Owen Carter holds log.view and integrations.view but is neither oversight nor Platform engineer.
    expect(can({ id: 'owen-carter' }, 'log.view', { integrationEntry: true })).toEqual({
      allowed: false,
      reason: 'Only the CFO, the Controller, an Admin, an Auditor or a Platform engineer can see log entries about integrations that are not about a case.',
    });
    expect(can({ id: 'owen-carter' }, 'log.view', {}).allowed).toBe(false);
    expect(can(sam, 'log.view', { integrationEntry: true }).allowed).toBe(true);
    expect(can(sam, 'log.view', { roleId: 'admin' }).allowed).toBe(false);
    for (const id of ['elena-marsh', 'claire-bennett', 'morgan-ellis', 'ingrid-larsen']) {
      expect(can({ id }, 'log.view', { integrationEntry: true }).allowed, id).toBe(true);
      expect(can({ id }, 'log.view', {}).allowed, id).toBe(true);
    }
  });

  it('QA finding 22: a person sees the log entry of their own action (K7)', () => {
    const otherStage = { caseId: 'S2P-0001', stage: 'source' as const, entity: NORVIK_US };
    expect(can({ id: 'david-patel' }, 'log.view', otherStage).allowed).toBe(false);
    expect(can({ id: 'david-patel' }, 'log.view', { ...otherStage, actorPersonId: 'david-patel' }).allowed).toBe(true);
    expect(can({ id: 'david-patel' }, 'log.view', { actorPersonId: 'david-patel' }).allowed).toBe(true);
    expect(can({ id: 'david-patel' }, 'log.view', { ...otherStage, actorPersonId: 'tom-gallagher' }).allowed).toBe(false);
  });

  it('integrations: view for Admin, Platform engineer, Auditor and role owners; manage for Admin and Platform engineer', () => {
    const view = ['elena-marsh', 'claire-bennett', 'owen-carter', 'morgan-ellis', 'ingrid-larsen', 'sam-okafor'];
    const manage = ['morgan-ellis', 'sam-okafor'];
    for (const id of ['elena-marsh', 'claire-bennett', 'priya-raman', 'david-patel', 'hannah-brooks', 'owen-carter', 'nadia-reyes', 'morgan-ellis', 'ingrid-larsen', 'sam-okafor']) {
      expect(can({ id }, 'integrations.view').allowed, id).toBe(view.includes(id));
      expect(can({ id }, 'integrations.manage').allowed, id).toBe(manage.includes(id));
    }
    expect(can({ id: 'priya-raman' }, 'integrations.view').reason).toBe(
      'Only the CFO, the Controller, a Procurement operations lead, an Admin, an Auditor or a Platform engineer can see integrations.',
    );
  });
});

describe('finding 7: stage names are Rohan\'s (rohan-s2p-process.md, section 2)', () => {
  it('match the six stage headings exactly, in order', () => {
    expect(ALL_S2P_STAGES.map(stageLabel)).toEqual(['Need', 'Source and onboard', 'Order', 'Receive', 'Invoice', 'Pay']);
  });

  it('are read from the story, not retyped', () => {
    expect(ALL_S2P_STAGES.map(stageLabel)).toEqual(S2P_STORY.stageStrip.map((row) => row.stage));
  });
});
