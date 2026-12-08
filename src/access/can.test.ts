import { describe, expect, it } from 'vitest';
import { NORVIK_US, S2P_PERSONA_IDS } from '../data/access/assignments';
import { ROLES } from '../data/access/roles';
import { PEOPLE } from '../data/mockData';
import type { PersonProfile } from '../types/console';
import {
  ALL_CASE_TYPES,
  ALL_ROLE_IDS,
  ALL_S2P_STAGES,
  type AccessResource,
  type Permission,
  type RoleId,
  type S2PStage,
} from '../types/access';
import {
  assignmentsOf,
  can,
  canAtAll,
  holdersOf,
  holdsRole,
  isChangingPermission,
  OUT_OF_SCOPE_REASON,
  rolesOf,
  type AccessDecision,
  type AccessPerson,
} from './can';
import { EXPECTED_MATRIX, MATRIX_COLUMNS, OTHER_ENTITY, probeCell } from './matrix.testkit';

const ALL_PERMISSIONS: Permission[] = [
  'case.view', 'case.claim', 'case.decide', 'case.takeover',
  'config.propose', 'config.approve', 'people.propose', 'people.approve',
  'agent.assign.propose', 'agent.assign.approve',
  'stop.all', 'stop.process', 'stop.agent', 'log.view', 'log.verify', 'ask.use',
  'integrations.view', 'integrations.manage',
];

/** `can()` about a resource, or `canAtAll()` when there is none (the page-level question). */
function ask(p: AccessPerson, permission: Permission, resource?: AccessResource): AccessDecision {
  return resource ? can(p, permission, resource) : canAtAll(p, permission);
}

const person = (id: string) => {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(`No seeded person ${id}`);
  return p;
};

const elena = person('elena-marsh');
const claire = person('claire-bennett');
const priya = person('priya-raman');
const david = person('david-patel');
const hannah = person('hannah-brooks');
const leila = person('leila-haddad');
const owen = person('owen-carter');
const nadia = person('nadia-reyes');
const morgan = person('morgan-ellis');
const ingrid = person('ingrid-larsen');

/** The seeded holder of each role in the Roles table, and the stage of their home case. */
const SEEDED_HOLDERS: [RoleId, string, S2PStage][] = [
  ['cfo', 'elena-marsh', 'pay'],
  ['controller', 'claire-bennett', 'pay'],
  ['trade-compliance-lead', 'priya-raman', 'invoice'],
  ['ap-lead', 'david-patel', 'invoice'],
  ['category-manager', 'hannah-brooks', 'source'],
  ['supplier-master-lead', 'rafael-costa', 'source'],
  ['procurement-operations-lead', 'owen-carter', 'order'],
  ['buyer', 'nadia-reyes', 'order'],
  ['receiving-clerk', 'tom-gallagher', 'receive'],
  ['admin', 'morgan-ellis', 'pay'],
  ['auditor', 'ingrid-larsen', 'pay'],
  ['platform-engineer', 'sam-okafor', 'pay'],
];

const semis = (stage: S2PStage = 'source'): AccessResource => ({
  stage, category: 'Semiconductors', entity: NORVIK_US, caseType: 'sourcing-recommendation', caseId: 'T-1',
});
const packaging = (stage: S2PStage = 'source'): AccessResource => ({
  stage, category: 'Packaging and indirect', entity: NORVIK_US, caseType: 'sourcing-recommendation', caseId: 'T-2',
});

/** A spread of resources for "never" checks: every deciding role, stage and escalation. */
function manyCaseResources(): AccessResource[] {
  const out: AccessResource[] = [];
  for (const stage of ALL_S2P_STAGES) {
    for (const roleId of ALL_ROLE_IDS) {
      const base = { stage, category: 'Semiconductors', entity: NORVIK_US, caseId: 'T' };
      out.push({ ...base, decidingRoleId: roleId });
      out.push({ ...base, decidingRoleId: 'trade-compliance-lead', escalatedToRoleId: roleId });
    }
  }
  return out;
}

describe('rolesOf and helpers', () => {
  it('reads roles from assignments, not from PersonProfile.role', () => {
    expect(rolesOf(elena)).toEqual(['cfo']);
    const elenaLabelledAdmin: PersonProfile = { ...elena, role: 'Admin' };
    const morganLabelledCfo: PersonProfile = { ...morgan, role: 'CFO' };
    expect(rolesOf(elenaLabelledAdmin)).toEqual(['cfo']);
    expect(can(morganLabelledCfo, 'case.decide', { ...semis('pay'), decidingRoleId: 'cfo' }).allowed).toBe(false);
    expect(rolesOf({ id: 'hannah-brooks' })).toEqual(['category-manager']);
  });

  it('every seeded Source to Pay person holds exactly the role in the Roles table', () => {
    for (const [roleId, personId] of SEEDED_HOLDERS) expect(rolesOf({ id: personId }), personId).toEqual([roleId]);
    expect(rolesOf({ id: 'leila-haddad' })).toEqual(['category-manager']);
    expect(S2P_PERSONA_IDS.every((id) => rolesOf({ id }).length > 0)).toBe(true);
  });

  it('holdersOf, holdsRole and assignmentsOf agree', () => {
    expect(holdersOf('category-manager')).toEqual(['hannah-brooks', 'leila-haddad']);
    expect(holdersOf('budget-owner')).toEqual([]);
    expect(holdsRole(david, 'ap-lead')).toBe(true);
    expect(holdsRole(david, 'controller')).toBe(false);
    expect(assignmentsOf({ id: 'nobody' })).toEqual([]);
  });
});

describe('role and permission matrix (section 3, with A1 and A6), one assertion per cell', () => {
  for (const [roleId, personId, homeStage] of SEEDED_HOLDERS) {
    describe(`${roleId} (${personId})`, () => {
      it.each(MATRIX_COLUMNS)('%s', (column) => {
        expect(probeCell({ id: personId }, roleId, homeStage, column)).toEqual(EXPECTED_MATRIX[roleId][column]);
      });
    });
  }

  it('covers every role in the Roles table (gap roles in can.gaproles.test.ts)', () => {
    const seeded = SEEDED_HOLDERS.map(([r]) => r);
    const gaps: RoleId[] = ['requester', 'budget-owner', 'ap-clerk'];
    expect([...seeded, ...gaps].sort()).toEqual(ROLES.map((r) => r.id).sort());
  });
});

describe('scope (R2)', () => {
  it('Hannah Brooks sees and decides Semiconductors sourcing, not Packaging and indirect', () => {
    expect(can(hannah, 'case.view', semis()).allowed).toBe(true);
    expect(can(hannah, 'case.decide', { ...semis(), decidingRoleId: 'category-manager' }).allowed).toBe(true);
    const view = can(hannah, 'case.view', packaging());
    expect(view.allowed).toBe(false);
    // Finding 5: a case the person cannot see is refused without naming its category.
    expect(view.reason).toBe(OUT_OF_SCOPE_REASON);
    const decide = can(hannah, 'case.decide', { ...packaging(), decidingRoleId: 'category-manager' });
    expect(decide).toEqual({ allowed: false, reason: OUT_OF_SCOPE_REASON });
  });

  it('Leila Haddad is the mirror image', () => {
    expect(can(leila, 'case.view', packaging()).allowed).toBe(true);
    expect(can(leila, 'case.claim', { ...packaging(), decidingRoleId: 'category-manager' }).allowed).toBe(true);
    expect(can(leila, 'case.view', semis()).allowed).toBe(false);
    expect(can(leila, 'case.decide', { ...semis(), decidingRoleId: 'category-manager' }).allowed).toBe(false);
  });

  it('a category-scoped resource that names no category is not covered by a category list', () => {
    const noCategory: AccessResource = { stage: 'source', entity: NORVIK_US, caseType: 'supplier-award' };
    expect(can(hannah, 'case.view', noCategory).allowed).toBe(false);
    expect(can(hannah, 'case.view', noCategory).reason).toBe(OUT_OF_SCOPE_REASON);
    expect(can({ id: 'rafael-costa' }, 'case.view', noCategory).allowed).toBe(true);
  });

  it('A7: process-scoped case types match on stage and entity only', () => {
    const activation: AccessResource = {
      stage: 'source', category: 'Packaging and indirect', entity: NORVIK_US, caseType: 'supplier-activation',
    };
    expect(can(hannah, 'case.view', activation).allowed).toBe(true);
    expect(can(hannah, 'case.view', { ...activation, caseType: 'supplier-award' }).allowed).toBe(false);
  });

  it('David Patel sees Invoice and Pay cases only, unless a case is routed to his role (K5)', () => {
    for (const stage of ALL_S2P_STAGES) {
      const resource: AccessResource = { stage, entity: NORVIK_US, category: 'Semiconductors' };
      const inside = stage === 'invoice' || stage === 'pay';
      expect(can(david, 'case.view', resource).allowed, stage).toBe(inside);
      // Interim ruling K5: a case routed to the AP lead is his to see and decide in any stage.
      const routed: AccessResource = { ...resource, decidingRoleId: 'ap-lead' };
      expect(can(david, 'case.view', routed).allowed, stage).toBe(true);
      expect(can(david, 'case.decide', routed).allowed, stage).toBe(true);
      expect(can(david, 'case.decide', { ...routed, entity: OTHER_ENTITY }).allowed, stage).toBe(false);
    }
    expect(can(david, 'case.view', { stage: 'order', entity: NORVIK_US }).reason).toBe(OUT_OF_SCOPE_REASON);
  });

  it('an entity outside the scope is refused, and not named in the reason', () => {
    const de: AccessResource = { stage: 'invoice', category: 'Semiconductors', entity: OTHER_ENTITY, decidingRoleId: 'ap-lead' };
    expect(can(david, 'case.view', de)).toEqual({ allowed: false, reason: OUT_OF_SCOPE_REASON });
    expect(can(david, 'case.decide', de).allowed).toBe(false);
    expect(can(claire, 'case.view', de).allowed).toBe(false);
    expect(can(priya, 'case.view', de).allowed).toBe(false);
    expect(can(elena, 'case.view', de).allowed).toBe(true);
    expect(can(ingrid, 'case.view', de).allowed).toBe(true);
    expect(can(morgan, 'case.view', de).allowed).toBe(true);
  });
});

describe('deciding (R5, matrix "claim and decide")', () => {
  it('the CFO sees every case read-only until it is a CFO row or escalated to the CFO', () => {
    const duty: AccessResource = { stage: 'invoice', entity: NORVIK_US, caseType: 'duty-correction', decidingRoleId: 'trade-compliance-lead' };
    expect(can(elena, 'case.view', duty).allowed).toBe(true);
    expect(can(elena, 'case.decide', duty)).toEqual({
      allowed: false,
      reason: 'The CFO sees this case read-only. Only a Trade compliance lead can decide this case.',
    });
    expect(can(elena, 'case.decide', { ...duty, decidingRoleId: 'cfo' }).allowed).toBe(true);
    expect(can(elena, 'case.decide', { ...duty, decidingRoleId: 'controller', escalatedToRoleId: 'cfo' }).allowed).toBe(true);
    expect(can(priya, 'case.decide', duty).allowed).toBe(true);
  });

  it('a case that needs no decision, or names no deciding role, cannot be decided', () => {
    const base: AccessResource = { stage: 'invoice', entity: NORVIK_US };
    expect(can(david, 'case.decide', { ...base, decidingRoleId: null })).toEqual({
      allowed: false,
      reason: 'This case needs no decision from a person.',
    });
    expect(can(david, 'case.claim', base)).toEqual({
      allowed: false,
      reason: 'The role that decides this case is not known yet, so no one can take this case.',
    });
  });

  it('take over (A6): own queue, or the queue of a role whose roleAboveId is theirs', () => {
    const cm: AccessResource = { ...semis('order'), decidingRoleId: 'category-manager' };
    expect(can(owen, 'case.takeover', cm).allowed).toBe(true);
    expect(can(owen, 'case.decide', cm).allowed).toBe(false);
    expect(can(hannah, 'case.takeover', { ...semis(), decidingRoleId: 'category-manager' }).allowed).toBe(true);
    expect(can(hannah, 'case.takeover', { ...semis(), decidingRoleId: 'procurement-operations-lead' }).allowed).toBe(false);
    expect(can(claire, 'case.takeover', { stage: 'invoice', entity: NORVIK_US, decidingRoleId: 'ap-lead' }).allowed).toBe(true);
    expect(can(elena, 'case.takeover', { stage: 'invoice', entity: NORVIK_US, decidingRoleId: 'ap-lead' }).allowed).toBe(false);
  });

  it('Morgan Ellis is never allowed case.decide or case.claim (or take over) on anything', () => {
    for (const permission of ['case.decide', 'case.claim', 'case.takeover'] as const) {
      const results = [undefined, ...manyCaseResources()].map((r) => ask(morgan, permission, r));
      expect(results.every((r) => !r.allowed), permission).toBe(true);
      expect(results[0].reason).toMatch(/^An Admin configures the console and does not decide business cases, so cannot .+ cases\.$/);
      expect(results[1].reason).toBe(
        `An Admin configures the console and does not decide business cases, so cannot ${permission === 'case.decide' ? 'decide' : permission === 'case.claim' ? 'take' : 'take over'} this case.`,
      );
    }
  });

  it('Buyer and Receiving clerk view in scope only and never decide', () => {
    const po: AccessResource = { stage: 'order', entity: NORVIK_US, decidingRoleId: 'procurement-operations-lead' };
    expect(can(nadia, 'case.view', po).allowed).toBe(true);
    expect(can(nadia, 'case.decide', po)).toEqual({
      allowed: false,
      reason: 'Only a Procurement operations lead can decide this case.',
    });
    expect(can({ id: 'tom-gallagher' }, 'case.view', po).allowed).toBe(false);
  });
});

describe('Auditor (R10)', () => {
  it('Ingrid Larsen is never allowed any changing permission', () => {
    const resources: (AccessResource | undefined)[] = [
      undefined,
      ...manyCaseResources(),
      ...ALL_ROLE_IDS.map((roleId) => ({ roleId })),
      ...ALL_ROLE_IDS.map((runsUnderRoleId) => ({ runsUnderRoleId })),
    ];
    const changing = ALL_PERMISSIONS.filter(isChangingPermission);
    expect(changing).toHaveLength(13);
    for (const permission of changing) {
      for (const resource of resources) {
        const result = ask(ingrid, permission, resource);
        expect(result.allowed, `${permission} ${JSON.stringify(resource)}`).toBe(false);
        expect(result.reason).toMatch(/^An Auditor reads everything and changes nothing, so cannot /);
      }
    }
  });

  it('Ingrid Larsen reads everything: cases, the whole log, verify and Ask', () => {
    expect(can(ingrid, 'case.view', { stage: 'need', entity: OTHER_ENTITY }).allowed).toBe(true);
    expect(can(ingrid, 'log.view', { roleId: 'admin' }).allowed).toBe(true);
    expect(can(ingrid, 'log.verify').allowed).toBe(true);
    expect(can(ingrid, 'ask.use').allowed).toBe(true);
    expect(can(ingrid, 'integrations.view').allowed).toBe(true);
    expect(can(ingrid, 'integrations.manage').allowed).toBe(false);
  });
});

describe('owner approvals (R11, A2: "for roles it owns")', () => {
  it('the owner of the role concerned approves; the raiser rule moves it to the role above', () => {
    expect(can(claire, 'config.approve', { roleId: 'ap-lead' }).allowed).toBe(true);
    expect(can(elena, 'config.approve', { roleId: 'ap-lead' }).allowed).toBe(false);
    // Raised by someone holding the owner role (Controller): the role above (CFO) decides.
    const raisedByController = { roleId: 'ap-lead' as const, raisedByRoleIds: ['controller' as const] };
    expect(can(claire, 'people.approve', raisedByController)).toEqual({
      allowed: false,
      reason:
        'Only the CFO can approve this change to people and access. ' +
        'A change to the AP lead role goes to the CFO because the person who raised it holds the Controller role.',
    });
    expect(can(elena, 'people.approve', raisedByController).allowed).toBe(true);
    // A change concerning the CFO role is decided by the Controller.
    expect(can(claire, 'agent.assign.approve', { roleId: 'cfo' }).allowed).toBe(true);
    expect(can(elena, 'agent.assign.approve', { roleId: 'cfo' }).allowed).toBe(false);
  });

  it("a deciding role from route() wins over the derived owner", () => {
    expect(can(elena, 'config.approve', { roleId: 'ap-lead', decidingRoleId: 'cfo' }).allowed).toBe(true);
    expect(can(claire, 'config.approve', { roleId: 'ap-lead', decidingRoleId: 'cfo' }).allowed).toBe(false);
  });

  it('Admin proposes and never approves', () => {
    expect(can(morgan, 'config.propose').allowed).toBe(true);
    expect(can(morgan, 'config.approve', { roleId: 'buyer' })).toEqual({
      allowed: false,
      reason:
        'An Admin proposes changes and never approves them. Only a Procurement operations lead can approve this configuration change. ' +
        'A change to the Buyer role is decided by its owner, a Procurement operations lead.',
    });
  });
});

describe('stop control (A6)', () => {
  it('David Patel may stop a digital employee running under AP lead and nothing else', () => {
    expect(can(david, 'stop.agent', { runsUnderRoleId: 'ap-lead' }).allowed).toBe(true);
    for (const roleId of ALL_ROLE_IDS.filter((r) => r !== 'ap-lead')) {
      expect(can(david, 'stop.agent', { runsUnderRoleId: roleId }).allowed, roleId).toBe(false);
    }
    expect(can(david, 'stop.agent', {}).allowed).toBe(false);
    expect(can(david, 'stop.process').allowed).toBe(false);
    expect(can(david, 'stop.all').allowed).toBe(false);
    expect(can(david, 'stop.agent', { runsUnderRoleId: 'trade-compliance-lead' }).reason).toBe(
      'Only the CFO, the Controller, an Admin or a Trade compliance lead can stop this digital employee.',
    );
  });

  it('Hannah Brooks cannot stop a process', () => {
    expect(can(hannah, 'stop.process')).toEqual({
      allowed: false,
      reason: 'Only the CFO, the Controller or an Admin can stop a process.',
    });
  });

  it('Elena, Claire and Morgan can stop at all levels', () => {
    for (const p of [elena, claire, morgan]) {
      expect(can(p, 'stop.all').allowed, p.id).toBe(true);
      expect(can(p, 'stop.process', {}).allowed, p.id).toBe(true);
      for (const roleId of ALL_ROLE_IDS) expect(can(p, 'stop.agent', { runsUnderRoleId: roleId }).allowed).toBe(true);
      expect(can(p, 'stop.agent', {}).allowed, p.id).toBe(true);
    }
  });

  it('nobody else can stop everything or a process', () => {
    for (const id of S2P_PERSONA_IDS) {
      const expected = ['elena-marsh', 'claire-bennett', 'morgan-ellis', 'yusuf-demir'].includes(id);
      expect(can({ id }, 'stop.all').allowed, id).toBe(expected);
      expect(can({ id }, 'stop.process').allowed, id).toBe(expected);
    }
  });
});

describe('reasons (R3)', () => {
  const probes: (AccessResource | undefined)[] = [
    undefined,
    {},
    semis(),
    packaging(),
    { stage: 'pay', entity: OTHER_ENTITY, caseId: 'T' },
    { stage: 'invoice', entity: NORVIK_US, decidingRoleId: 'ap-lead', caseId: 'T' },
    { stage: 'invoice', entity: NORVIK_US, decidingRoleId: null },
    { stage: 'invoice', entity: NORVIK_US },
    { roleId: 'buyer' },
    { roleId: 'ap-lead', raisedByRoleIds: ['controller'] },
    { runsUnderRoleId: 'ap-lead' },
    ...ALL_CASE_TYPES.map((caseType) => ({ stage: 'source' as const, entity: NORVIK_US, caseType })),
  ];

  it('every denied result has a plain sentence; every allowed result has an empty reason [decide]', () => {
    let denied = 0;
    for (const id of [...S2P_PERSONA_IDS, 'nobody']) {
      for (const permission of ALL_PERMISSIONS) {
        for (const resource of probes) {
          const { allowed, reason } = ask({ id }, permission, resource);
          const where = `${id} ${permission} ${JSON.stringify(resource)}`;
          if (allowed) {
            expect(reason, where).toBe('');
          } else {
            denied += 1;
            expect(reason.length, where).toBeGreaterThan(0);
            expect(reason, where).toMatch(/^[A-Z].*\.$/);
            expect(reason, where).not.toMatch(/\bI\b|\bmy\b|\bme\b|—|\bagent\b|\bbot\b|\bLLM\b|undefined|null/);
          }
        }
      }
    }
    expect(denied).toBeGreaterThan(100);
  });

  it('a person with no assignment is denied everything with a clear reason', () => {
    for (const p of [{ id: 'nobody' }, { id: 'dana-whitfield' }]) {
      for (const permission of ALL_PERMISSIONS) {
        for (const resource of probes) {
          const result = ask(p, permission, resource);
          expect(result.allowed, `${p.id} ${permission}`).toBe(false);
          expect(result.reason).toMatch(/^Only people who hold a role in Workforce Console can .+\. An Admin can propose a role for this person\.$/);
        }
      }
    }
    expect(can({ id: 'nobody' }, 'case.view').reason).toBe(
      'Only people who hold a role in Workforce Console can see cases. An Admin can propose a role for this person.',
    );
  });
});

describe('log (matrix "view log", "verify log")', () => {
  it('roles without oversight see the log for their own cases only', () => {
    expect(can(david, 'log.view').allowed).toBe(true);
    expect(can(david, 'log.view', { caseId: 'S2P-6105', stage: 'invoice', entity: NORVIK_US }).allowed).toBe(true);
    expect(can(david, 'log.view', { caseId: 'S2P-0001', stage: 'source', entity: NORVIK_US }).allowed).toBe(false);
    expect(can(david, 'log.view', { roleId: 'ap-lead' })).toEqual({
      allowed: false,
      reason: 'Only the CFO, the Controller, an Admin or an Auditor can see log entries that are not about a case.',
    });
  });

  it('Ingrid Larsen can verify; David Patel cannot', () => {
    expect(can(ingrid, 'log.verify').allowed).toBe(true);
    expect(can(david, 'log.verify')).toEqual({
      allowed: false,
      reason: 'Only the CFO, the Controller, an Admin or an Auditor can verify the log.',
    });
  });

  it('every role can use Ask (A6)', () => {
    for (const id of S2P_PERSONA_IDS) expect(can({ id }, 'ask.use').allowed, id).toBe(true);
  });
});
