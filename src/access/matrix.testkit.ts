import { NORVIK_US } from '../data/access/assignments';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import type { AccessResource, Permission, RoleId, S2PStage } from '../types/access';
import { can, canAtAll, type AccessPerson } from './can';

// Test kit for the role and permission matrix (build spec, section 3, amended by A1 and A6).
// Used by can.test.ts (seeded people) and can.gaproles.test.ts (gap roles, test holders).
// Not a test file itself; nothing in the app imports it.

/** A fictional second legal entity, outside every entity-limited scope. Test data only. */
export const OTHER_ENTITY = 'Norvik Technologies GmbH (DE)';

/** The matrix columns, in the order of the table in section 3. */
export const MATRIX_COLUMNS = [
  'view cases',
  'claim and decide',
  'propose config',
  'approve config',
  'propose people or agent assignment',
  'approve those',
  'stop',
  'view log',
  'verify log',
] as const;
export type MatrixColumn = (typeof MATRIX_COLUMNS)[number];

/** A case in the holder's own scope: their first stage, Semiconductors, Norvik US. */
export function homeCase(stage: S2PStage): AccessResource {
  return { stage, category: 'Semiconductors', entity: NORVIK_US, caseId: 'TEST-1' };
}

/** A role the holder's role owns (A2 owner, no raiser rule), or null if it owns none. */
function ownedRole(roleId: RoleId): RoleId | null {
  return ROLES.find((r) => r.id !== roleId && r.ownerRoleId === roleId)?.id ?? null;
}

/** A deciding role that is not this one and not owned or decided by it, for "not own" probes. */
function otherDecidingRole(roleId: RoleId): RoleId {
  return roleId === 'ap-lead' ? 'supplier-master-lead' : 'ap-lead';
}

/** A deciding role whose roleAboveId is this role (its escalations come here), or null. */
function roleEscalatingTo(roleId: RoleId): RoleId | null {
  return ROLES.find((r) => r.decidesCases && r.roleAboveId === roleId)?.id ?? null;
}

/**
 * The probes behind one cell, each a labelled `can()` result. The expected table in the
 * tests lists the same labels with true or false, so one assertion checks one cell.
 */
export function probeCell(
  person: AccessPerson,
  roleId: RoleId,
  homeStage: S2PStage,
  column: MatrixColumn,
): Record<string, boolean> {
  const home = homeCase(homeStage);
  // No resource: the page-level question (canAtAll). A resource: the question about it (can).
  const allowed = (p: AccessPerson, permission: Permission, resource?: AccessResource) =>
    (resource ? can(p, permission, resource) : canAtAll(p, permission)).allowed;
  switch (column) {
    case 'view cases':
      return {
        'in scope': allowed(person, 'case.view', home),
        'other entity, other stage': allowed(person, 'case.view', {
          ...home,
          entity: OTHER_ENTITY,
          stage: homeStage === 'need' ? 'pay' : 'need',
        }),
      };
    case 'claim and decide': {
      // Access spec section 10.1: a role limited to some case types (the Buyer) is probed on one of them.
      const only = ROLES_BY_ID[roleId].decidesOnlyCaseTypes?.[0];
      const own = { ...home, decidingRoleId: roleId, ...(only ? { caseType: only } : {}) };
      const other = { ...home, decidingRoleId: otherDecidingRole(roleId) };
      const below = roleEscalatingTo(roleId);
      const cell: Record<string, boolean> = {
        'claim own row': allowed(person, 'case.claim', own),
        'decide own row': allowed(person, 'case.decide', own),
        "decide another role's row": allowed(person, 'case.decide', other),
      };
      if (below) {
        cell['decide an escalation'] = allowed(person, 'case.decide', {
          ...home,
          decidingRoleId: below,
          escalatedToRoleId: roleId,
        });
      }
      // K6: once its own row is escalated, the first role keeps view only.
      const above = ROLES_BY_ID[roleId].roleAboveId;
      if (ROLES_BY_ID[roleId].decidesCases && above) {
        const escalated = { ...own, escalatedToRoleId: above };
        cell['own row after escalation: view'] = allowed(person, 'case.view', escalated);
        cell['own row after escalation: claim'] = allowed(person, 'case.claim', escalated);
        cell['own row after escalation: decide'] = allowed(person, 'case.decide', escalated);
      }
      return cell;
    }
    case 'propose config':
      return { propose: allowed(person, 'config.propose') };
    case 'approve config': {
      const owned = ownedRole(roleId);
      const cell: Record<string, boolean> = {
        'role not owned': allowed(person, 'config.approve', { roleId: notOwned(roleId) }),
      };
      if (owned) cell['role owned'] = allowed(person, 'config.approve', { roleId: owned });
      return cell;
    }
    case 'propose people or agent assignment':
      return {
        people: allowed(person, 'people.propose'),
        'agent assignment': allowed(person, 'agent.assign.propose'),
      };
    case 'approve those': {
      const owned = ownedRole(roleId);
      const cell: Record<string, boolean> = {
        'people, role not owned': allowed(person, 'people.approve', { roleId: notOwned(roleId) }),
        'agent assignment, role not owned': allowed(person, 'agent.assign.approve', { roleId: notOwned(roleId) }),
      };
      if (owned) {
        cell['people, role owned'] = allowed(person, 'people.approve', { roleId: owned });
        cell['agent assignment, role owned'] = allowed(person, 'agent.assign.approve', { roleId: owned });
      }
      return cell;
    }
    case 'stop':
      return {
        all: allowed(person, 'stop.all'),
        process: allowed(person, 'stop.process', {}),
        'digital employee under own role': allowed(person, 'stop.agent', { runsUnderRoleId: roleId }),
        'digital employee under another role': allowed(person, 'stop.agent', { runsUnderRoleId: otherDecidingRole(roleId) }),
      };
    case 'view log':
      return {
        'open the log': allowed(person, 'log.view'),
        'entry on a case in scope': allowed(person, 'log.view', home),
        'entry on a case out of scope': allowed(person, 'log.view', { ...home, entity: OTHER_ENTITY }),
        'entry not about a case': allowed(person, 'log.view', { roleId }),
      };
    case 'verify log':
      return { verify: allowed(person, 'log.verify') };
  }
}

/** A role whose changes this role does not decide (A2): one owned by someone else. */
function notOwned(roleId: RoleId): RoleId {
  // The Controller decides changes to the CFO role (A2), so probe it with its own role, owned by the CFO.
  if (roleId === 'controller') return 'controller';
  return roleId === 'cfo' || roleId === 'trade-compliance-lead' ? 'ap-lead' : 'trade-compliance-lead';
}

// Expected cells. Keys are the probe labels above.
const T = true;
const F = false;

export type ExpectedRow = Record<MatrixColumn, Record<string, boolean>>;

const VIEW_ALL = { 'in scope': T, 'other entity, other stage': T };
const VIEW_SCOPE = { 'in scope': T, 'other entity, other stage': F };
const NO_DECIDE = { 'claim own row': F, 'decide own row': F, "decide another role's row": F };
const OWN_ROWS = { 'claim own row': T, 'decide own row': T, "decide another role's row": F };
const READ_ONLY_AFTER_ESCALATION = {
  'own row after escalation: view': T, 'own row after escalation: claim': F, 'own row after escalation: decide': F,
};
const NO_PROPOSE = { propose: F };
const NO_PROPOSE_PEOPLE = { people: F, 'agent assignment': F };
const NO_STOP = {
  all: F, process: F, 'digital employee under own role': F, 'digital employee under another role': F,
};
const STOP_ALL_LEVELS = {
  all: T, process: T, 'digital employee under own role': T, 'digital employee under another role': T,
};
const STOP_OWN_AGENT = {
  all: F, process: F, 'digital employee under own role': T, 'digital employee under another role': F,
};
const LOG_ALL = {
  'open the log': T, 'entry on a case in scope': T, 'entry on a case out of scope': T, 'entry not about a case': T,
};
const LOG_OWN_CASES = {
  'open the log': T, 'entry on a case in scope': T, 'entry on a case out of scope': F, 'entry not about a case': F,
};
const NO_APPROVE_CONFIG_NOT_OWNER = { 'role not owned': F };
const NO_APPROVE_THOSE_NOT_OWNER = { 'people, role not owned': F, 'agent assignment, role not owned': F };

/** "Other deciding roles" row. `escalation`: A1 sends a lower role's cases here after the time limit. */
function otherDeciding(owns: boolean, escalation: boolean): ExpectedRow {
  const decide = { ...OWN_ROWS, ...READ_ONLY_AFTER_ESCALATION };
  return {
    'view cases': VIEW_SCOPE,
    'claim and decide': escalation ? { ...decide, 'decide an escalation': T } : decide,
    'propose config': NO_PROPOSE,
    // Interim ruling K1 (Lead), confirmed in the access spec section 8: a role that owns
    // others (Procurement operations lead) approves changes concerning them.
    'approve config': owns ? { 'role not owned': F, 'role owned': T } : NO_APPROVE_CONFIG_NOT_OWNER,
    'propose people or agent assignment': NO_PROPOSE_PEOPLE,
    'approve those': owns
      ? { ...NO_APPROVE_THOSE_NOT_OWNER, 'people, role owned': T, 'agent assignment, role owned': T }
      : NO_APPROVE_THOSE_NOT_OWNER,
    stop: STOP_OWN_AGENT,
    'view log': LOG_OWN_CASES,
    'verify log': { verify: F },
  };
}

function viewOnly(owns: boolean): ExpectedRow {
  const row = otherDeciding(owns, false);
  return { ...row, 'claim and decide': NO_DECIDE, stop: NO_STOP };
}

const FINANCE_APPROVER = (escalation: boolean, roleAbove: boolean): ExpectedRow => ({
  'view cases': VIEW_ALL,
  'claim and decide': {
    ...OWN_ROWS,
    ...(escalation ? { 'decide an escalation': T } : {}),
    ...(roleAbove ? READ_ONLY_AFTER_ESCALATION : {}),
  },
  'propose config': NO_PROPOSE,
  'approve config': { 'role not owned': F, 'role owned': T },
  'propose people or agent assignment': NO_PROPOSE_PEOPLE,
  'approve those': {
    'people, role not owned': F, 'agent assignment, role not owned': F,
    'people, role owned': T, 'agent assignment, role owned': T,
  },
  stop: STOP_ALL_LEVELS,
  'view log': LOG_ALL,
  'verify log': { verify: T },
});

/** The expected matrix, one row per role in the Roles table. */
export const EXPECTED_MATRIX: Record<RoleId, ExpectedRow> = {
  cfo: FINANCE_APPROVER(true, false),
  // Controller: scope is all stages of one entity, so "view cases" is the scope cell.
  controller: { ...FINANCE_APPROVER(true, true), 'view cases': VIEW_SCOPE },
  'trade-compliance-lead': otherDeciding(false, false),
  'ap-lead': otherDeciding(false, false),
  'category-manager': otherDeciding(false, false),
  'supplier-master-lead': otherDeciding(false, false),
  'procurement-operations-lead': otherDeciding(true, true),
  // Access spec section 10.1: the Buyer decides its one row (draft-po-confirmation) and stops the
  // digital employees that run under it, like any other deciding role.
  buyer: otherDeciding(false, false),
  'receiving-clerk': viewOnly(false),
  admin: {
    'view cases': VIEW_ALL,
    'claim and decide': NO_DECIDE,
    'propose config': { propose: T },
    'approve config': NO_APPROVE_CONFIG_NOT_OWNER,
    'propose people or agent assignment': { people: T, 'agent assignment': T },
    'approve those': NO_APPROVE_THOSE_NOT_OWNER,
    stop: STOP_ALL_LEVELS,
    'view log': LOG_ALL,
    'verify log': { verify: T },
  },
  auditor: {
    ...viewOnly(false),
    'view cases': VIEW_ALL,
    'view log': LOG_ALL,
    'verify log': { verify: T },
  },
  // Interim ruling K2 (Lead), confirmed in the access spec section 8: no case.view, no
  // decisions, no stop; the log only for integration entries (probed in can.test.ts).
  'platform-engineer': {
    'view cases': { 'in scope': F, 'other entity, other stage': F },
    'claim and decide': NO_DECIDE,
    'propose config': NO_PROPOSE,
    'approve config': NO_APPROVE_CONFIG_NOT_OWNER,
    'propose people or agent assignment': NO_PROPOSE_PEOPLE,
    'approve those': NO_APPROVE_THOSE_NOT_OWNER,
    stop: NO_STOP,
    'view log': {
      'open the log': T, 'entry on a case in scope': F, 'entry on a case out of scope': F, 'entry not about a case': F,
    },
    'verify log': { verify: F },
  },
  // A6: Requester and AP clerk as Buyer; Budget owner a deciding role (escalates to the Controller, owns nothing).
  requester: viewOnly(false),
  'ap-clerk': viewOnly(false),
  'budget-owner': otherDeciding(false, false),
};
