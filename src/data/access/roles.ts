import type { Permission, Role, RoleId } from '../../types/access';

// Roles table and role and permission matrix (build spec, section 3, as amended by A6).
// Stage, category and entity limits ("own cases", "for roles it owns", "own digital
// employee") come from assignment scope and are enforced by can() in K2, not here.

const READ: Permission[] = ['case.view', 'log.view', 'ask.use'];
const DECIDE: Permission[] = ['case.claim', 'case.decide', 'case.takeover'];
const APPROVE_FOR_OWNED_ROLES: Permission[] = ['config.approve', 'people.approve', 'agent.assign.approve'];
/** A6: stop.all and stop.process are held by CFO, Controller and Admin only. */
const STOP_ALL_LEVELS: Permission[] = ['stop.all', 'stop.process', 'stop.agent'];
/**
 * A6: every other deciding role stops only digital employees that run under a role the
 * person holds (enforced by can() in K2).
 */
const STOP_OWN_AGENT: Permission[] = ['stop.agent'];

/** CFO and Controller: decide own rows and escalations, approve for roles they own, stop at all levels, verify log. */
const FINANCE_APPROVER: Permission[] = [...READ, ...DECIDE, ...APPROVE_FOR_OWNED_ROLES, ...STOP_ALL_LEVELS, 'log.verify'];
/** Other deciding roles: decide own rows, stop own digital employee, view log for own cases. */
const DECIDING: Permission[] = [...READ, ...DECIDE, ...STOP_OWN_AGENT];
/** Buyer, Receiving clerk, and (A6) Requester and AP clerk: view in scope, log for own cases. */
const NON_DECIDING: Permission[] = [...READ];

export const ROLES: Role[] = [
  {
    id: 'cfo',
    name: 'CFO',
    permissions: FINANCE_APPROVER,
    ownerRoleId: 'cfo', // sponsor
    roleAboveId: null,
    directoryGroup: 'SG-Finance-CFO',
    decidesCases: true,
  },
  {
    id: 'controller',
    name: 'Controller',
    permissions: FINANCE_APPROVER,
    ownerRoleId: 'cfo',
    roleAboveId: 'cfo',
    directoryGroup: 'SG-Finance-Controllers',
    decidesCases: true,
  },
  {
    id: 'trade-compliance-lead',
    name: 'Trade compliance lead',
    permissions: DECIDING,
    ownerRoleId: 'controller',
    roleAboveId: 'controller',
    directoryGroup: 'SG-TradeCompliance-Leads',
    decidesCases: true,
  },
  {
    id: 'ap-lead',
    name: 'AP lead',
    permissions: DECIDING,
    ownerRoleId: 'controller',
    roleAboveId: 'controller',
    directoryGroup: 'SG-AP-Leads',
    decidesCases: true,
  },
  {
    id: 'category-manager',
    name: 'Category manager',
    permissions: DECIDING,
    ownerRoleId: 'procurement-operations-lead',
    roleAboveId: 'procurement-operations-lead',
    directoryGroup: 'SG-Procurement-CategoryMgrs',
    decidesCases: true,
  },
  {
    id: 'supplier-master-lead',
    name: 'Supplier master lead',
    permissions: DECIDING,
    ownerRoleId: 'controller',
    roleAboveId: 'controller',
    directoryGroup: 'SG-SupplierMaster-Leads',
    decidesCases: true,
  },
  {
    id: 'procurement-operations-lead',
    name: 'Procurement operations lead',
    permissions: DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroup: 'SG-Procurement-OpsLeads',
    decidesCases: true,
  },
  {
    id: 'buyer',
    name: 'Buyer',
    permissions: NON_DECIDING,
    ownerRoleId: 'procurement-operations-lead',
    roleAboveId: 'procurement-operations-lead',
    directoryGroup: 'SG-Procurement-Buyers',
    decidesCases: false,
  },
  {
    id: 'receiving-clerk',
    name: 'Receiving clerk',
    permissions: NON_DECIDING,
    ownerRoleId: 'procurement-operations-lead',
    roleAboveId: 'procurement-operations-lead',
    directoryGroup: 'SG-Receiving',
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
    ],
    ownerRoleId: 'cfo',
    roleAboveId: 'cfo',
    directoryGroup: 'SG-WFC-Admins',
    decidesCases: false,
  },
  {
    id: 'auditor',
    name: 'Auditor',
    permissions: [...READ, 'log.verify'],
    ownerRoleId: 'cfo',
    roleAboveId: null,
    directoryGroup: 'SG-InternalAudit',
    decidesCases: false,
    readOnly: true,
  },
  // Defined with no holder and no directory group: shown as gaps.
  {
    id: 'requester',
    name: 'Requester',
    permissions: NON_DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroup: null,
    decidesCases: false,
  },
  {
    id: 'budget-owner',
    name: 'Budget owner',
    permissions: DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroup: null,
    decidesCases: true,
  },
  {
    id: 'ap-clerk',
    name: 'AP clerk',
    permissions: NON_DECIDING,
    ownerRoleId: 'cfo',
    roleAboveId: 'controller',
    directoryGroup: null,
    decidesCases: false,
  },
];

export const ROLES_BY_ID: Record<RoleId, Role> = Object.fromEntries(
  ROLES.map((role) => [role.id, role]),
) as Record<RoleId, Role>;
