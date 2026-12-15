import type { Permission, Role, RoleId } from '../../types/access';

// Roles table and role and permission matrix (build spec, section 3, as amended by A6).
// Stage, category and entity limits ("own cases", "for roles it owns", "own digital
// employee") come from assignment scope and are enforced by can() in K2, not here.

const READ: Permission[] = ['case.view', 'log.view', 'ask.use'];
const DECIDE: Permission[] = ['case.claim', 'case.decide', 'case.takeover'];
const APPROVE_FOR_OWNED_ROLES: Permission[] = ['config.approve', 'people.approve', 'agent.assign.approve'];
/**
 * Access spec section 14.2: publishing a process flow is approved by the owner of the roles whose
 * steps changed, derived like the other approve permissions (never the person who proposed).
 */
const APPROVE_FLOW_FOR_OWNED_ROLES: Permission[] = ['flow.publish.approve'];
/** Section 14.2: disabling a digital employee that is assigned or live: Admin, CFO or Controller, at once. */
const DISABLE_DIGITAL_EMPLOYEE: Permission[] = ['agent.disable'];
/** Section 14.2: every role sees the process flow, for the stages in its scope (the Auditor everywhere). */
const VIEW_FLOW: Permission[] = ['flow.view'];
/** A6: stop.all and stop.process are held by CFO, Controller and Admin only. */
const STOP_ALL_LEVELS: Permission[] = ['stop.all', 'stop.process', 'stop.agent'];
/**
 * A6: every other deciding role stops only digital employees that run under a role the
 * person holds (enforced by can() in K2).
 */
const STOP_OWN_AGENT: Permission[] = ['stop.agent'];

/**
 * CFO and Controller: decide own rows and escalations, stop at all levels, verify log. The
 * approve permissions are added below to every role that owns a role (K1).
 */
const FINANCE_APPROVER: Permission[] = [...READ, ...DECIDE, ...STOP_ALL_LEVELS, 'log.verify', ...DISABLE_DIGITAL_EMPLOYEE];
/** Other deciding roles: decide own rows, stop own digital employee, view log for own cases. */
const DECIDING: Permission[] = [...READ, ...DECIDE, ...STOP_OWN_AGENT];
/** Buyer, Receiving clerk, and (A6) Requester and AP clerk: view in scope, log for own cases. */
const NON_DECIDING: Permission[] = [...READ];
/**
 * Access spec section 10, R14: every role except Admin, Auditor and Platform engineer completes
 * requests addressed to a role it holds, in scope. Added below from this list.
 */
const NO_REQUEST_COMPLETE: readonly RoleId[] = ['admin', 'auditor', 'platform-engineer'];

const ROLE_TABLE: Role[] = [
  {
    id: 'cfo',
    name: 'CFO',
    permissions: FINANCE_APPROVER,
    ownerRoleId: 'cfo', // sponsor
    roleAboveId: null,
    directoryGroups: ['SG-Finance-CFO'],
    decidesCases: true,
  },
  {
    id: 'controller',
    name: 'Controller',
    permissions: FINANCE_APPROVER,
    ownerRoleId: 'cfo',
    roleAboveId: 'cfo',
    directoryGroups: ['SG-Finance-Controllers'],
    decidesCases: true,
  },
  {
    id: 'trade-compliance-lead',
    name: 'Trade compliance lead',
    permissions: DECIDING,
    ownerRoleId: 'controller',
    roleAboveId: 'controller',
    directoryGroups: ['SG-TradeCompliance-Leads'],
    decidesCases: true,
  },
  {
    id: 'ap-lead',
    name: 'AP lead',
    permissions: DECIDING,
    ownerRoleId: 'controller',
    roleAboveId: 'controller',
    directoryGroups: ['SG-AP-Leads'],
    decidesCases: true,
  },
  {
    id: 'category-manager',
    name: 'Category manager',
    permissions: DECIDING,
    ownerRoleId: 'procurement-operations-lead',
    roleAboveId: 'procurement-operations-lead',
    directoryGroups: ['SG-Procurement-CategoryMgrs'],
    decidesCases: true,
  },
  {
    id: 'supplier-master-lead',
    name: 'Supplier master lead',
    permissions: DECIDING,
    ownerRoleId: 'controller',
    roleAboveId: 'controller',
    directoryGroups: ['SG-SupplierMaster-Leads'],
    decidesCases: true,
  },
  {
    id: 'procurement-operations-lead',
    name: 'Procurement operations lead',
    permissions: DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroups: ['SG-Procurement-OpsLeads'],
    decidesCases: true,
  },
  {
    id: 'buyer',
    name: 'Buyer',
    // Access spec section 10.1: the Buyer decides draft purchase order confirmations and nothing
    // else, so it holds the deciding permissions limited to that case type (A6: it stops the
    // digital employees that run under it, the Buying assistant).
    permissions: DECIDING,
    decidesOnlyCaseTypes: ['draft-po-confirmation'],
    ownerRoleId: 'procurement-operations-lead',
    roleAboveId: 'procurement-operations-lead',
    // Kiran 11 ruling (8 Dec): the two buyer groups set-up maps; the North America one is found by search (9.4).
    directoryGroups: ['Procurement-Buyers-NA', 'SG-Procurement-Buyers-EU'],
    // Section 10.1: "Buyer becomes a deciding role for this row only".
    decidesCases: true,
  },
  {
    id: 'receiving-clerk',
    name: 'Receiving clerk',
    permissions: NON_DECIDING,
    ownerRoleId: 'procurement-operations-lead',
    roleAboveId: 'procurement-operations-lead',
    directoryGroups: ['SG-Receiving'],
    decidesCases: false,
  },
  {
    id: 'admin',
    name: 'Admin',
    // All, read-only for cases; never decides or approves; proposes configuration,
    // people and agent assignments; stops at all levels; views and verifies the log.
    permissions: [
      ...READ,
      'config.propose', 'people.propose', 'agent.assign.propose',
      ...STOP_ALL_LEVELS,
      'log.verify',
      // Access spec section 8, K3: Admin views and manages Integrations.
      'integrations.view', 'integrations.manage',
      // Access spec section 14.2: the Admin alone enables a digital employee for the organisation
      // (exempt from R11: enabling grants nothing), disables one, edits a draft flow and proposes publishing it.
      'agent.enable', ...DISABLE_DIGITAL_EMPLOYEE, 'flow.edit', 'flow.publish.propose',
    ],
    ownerRoleId: 'cfo',
    roleAboveId: 'cfo',
    directoryGroups: ['SG-WFC-Admins'],
    decidesCases: false,
  },
  {
    id: 'auditor',
    name: 'Auditor',
    // Access spec section 8, K3: the Auditor sees Integrations read-only.
    permissions: [...READ, 'log.verify', 'integrations.view'],
    ownerRoleId: 'cfo',
    roleAboveId: null,
    directoryGroups: ['SG-InternalAudit'],
    decidesCases: false,
    readOnly: true,
  },
  // Interim ruling K2 (Lead), confirmed by the architect in the access spec, section 8, K2.
  // Where the two differ, section 8 is built: directory group 'SG-WFC-Engineers' (the
  // ruling proposed 'SG-Platform-Engineers'), role above CFO (ruling: none), and
  // integrations.manage and log.view (for integration entries) besides integrations.view
  // and ask.use. No case.view: the role sees no cases. Holder: Sam Okafor.
  {
    id: 'platform-engineer',
    name: 'Platform engineer',
    permissions: ['integrations.view', 'integrations.manage', 'log.view', 'ask.use'],
    ownerRoleId: 'cfo',
    roleAboveId: 'cfo',
    directoryGroups: ['SG-WFC-Engineers'],
    decidesCases: false,
  },
  // Defined with no holder and no directory group: shown as gaps.
  {
    id: 'requester',
    name: 'Requester',
    permissions: NON_DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroups: [],
    decidesCases: false,
  },
  {
    id: 'budget-owner',
    name: 'Budget owner',
    permissions: DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroups: [],
    decidesCases: true,
  },
  {
    id: 'ap-clerk',
    name: 'AP clerk',
    permissions: NON_DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroups: [],
    decidesCases: false,
    // Prepares invoices for matching (describe.ts): Invoice-stage work outside the process steps.
    supportsStages: ['invoice'],
  },
];

/** True when at least one role names `roleId` as its owner. */
function ownsARole(roleId: RoleId): boolean {
  return ROLE_TABLE.some((r) => r.ownerRoleId === roleId);
}

/**
 * The Roles table with the permissions that follow from ownership:
 * - Interim ruling K1 (Lead), confirmed and generalised by the architect (access spec,
 *   section 8, K1): every role that owns at least one role holds config.approve,
 *   people.approve and agent.assign.approve; can() limits each to the roles it owns. Derived
 *   from ownerRoleId so a new owner never lacks them. Today: CFO, Controller and
 *   Procurement operations lead.
 * - Access spec section 8, K3: every role that owns a role holds integrations.view, because
 *   tool-access changes arrive for its approval. It is read-only there.
 * - Access spec section 10, R14: every role but Admin, Auditor and Platform engineer holds
 *   request.complete.
 * - Access spec section 14.2: every owner holds flow.publish.approve; every role holds flow.view.
 */
export const ROLES: Role[] = ROLE_TABLE.map((role) => {
  const owned = ownsARole(role.id) ? [...APPROVE_FOR_OWNED_ROLES, 'integrations.view' as const, ...APPROVE_FLOW_FOR_OWNED_ROLES] : [];
  const requests: Permission[] = NO_REQUEST_COMPLETE.includes(role.id) ? [] : ['request.complete'];
  return { ...role, permissions: [...role.permissions, ...owned, ...requests, ...VIEW_FLOW] };
});

export const ROLES_BY_ID: Record<RoleId, Role> = Object.fromEntries(
  ROLES.map((role) => [role.id, role]),
) as Record<RoleId, Role>;
