// Access model types (build spec, section 2). All ids are lowercase kebab-case.
// K1 only adds these types and the data that uses them; nothing reads them yet.

export type RoleId =
  | 'cfo' | 'controller' | 'trade-compliance-lead' | 'ap-lead' | 'category-manager'
  | 'supplier-master-lead' | 'procurement-operations-lead' | 'buyer' | 'receiving-clerk'
  | 'admin' | 'auditor'
  | 'requester' | 'budget-owner' | 'ap-clerk';        // defined, no holder: shown as gaps

export type S2PStage = 'need' | 'source' | 'order' | 'receive' | 'invoice' | 'pay';

export type Permission =
  | 'case.view' | 'case.claim' | 'case.decide' | 'case.takeover'
  | 'config.propose' | 'config.approve'
  | 'people.propose' | 'people.approve'
  | 'agent.assign.propose' | 'agent.assign.approve'
  | 'stop.all' | 'stop.process' | 'stop.agent'
  | 'log.view' | 'log.verify' | 'ask.use';

export interface Scope {
  stages: S2PStage[] | 'all';
  categories: string[] | 'all';      // purchasing category, e.g. 'Semiconductors'
  entities: string[] | 'all';        // legal entity, e.g. 'Norvik Technologies Inc. (US)'
}

export interface Role {
  id: RoleId;
  name: string;                       // 'AP lead'
  permissions: Permission[];
  ownerRoleId: RoleId;                // decides who holds this role
  roleAboveId: RoleId | null;         // where a case goes after the time limit
  directoryGroup: string | null;      // 'SG-AP-Leads'; null = gap
  decidesCases: boolean;              // false for admin, auditor, buyer, receiving-clerk
  readOnly?: boolean;                 // auditor
}

export interface RoleAssignment {
  personId: string;
  roleId: RoleId;
  scope: Scope;
  cover?: boolean;
  source: 'directory' | 'exception';
  approvedBy?: string;
}

export type CaseType =
  | 'sourcing-recommendation' | 'supplier-award' | 'supplier-activation' | 'supplier-bank-change'
  | 'po-above-buyer-cap' | 'invoice-match-exception' | 'duplicate-invoice' | 'invoice-without-po'
  | 'duty-correction' | 'supplier-claim' | 'payment-run-release'
  | 'config-change' | 'access-request' | 'agent-assignment' | 'agent-move-up' | 'go-live';

/**
 * Who decides a row. Besides a role or a digital employee acting within its limit,
 * configuration, access and agent cases are decided by the owner of the role the
 * case concerns (authority table, section 3), which is only known per case.
 */
export type DecidingParty = RoleId | 'digital-employee' | 'owner-of-role-concerned';

export interface AuthorityRow {       // one row answers: who decides this?
  caseType: CaseType;
  min: number; max: number | null;    // USD, min inclusive, max exclusive; null = no upper bound
  decidingRoleId: DecidingParty;
  secondApproverRoleId?: RoleId;
  secondApproverWhen?: 'always' | 'changed-bank-account';
  note?: string;                      // e.g. 'In practice: Treasury'
}

export type CaseOutcome = 'approve' | 'reject' | 'send-back';

export interface RoutingRow {
  caseType: CaseType;
  scopeFrom: 'category' | 'process' | 'cost-centre';
  informedRoleIds: RoleId[];
  timeLimitHours: number;             // default 24, counted from raisedAt
  outcomes: CaseOutcome[];
}

export interface ConflictPair { a: RoleId | 'any-deciding-role' | 'any-other-role'; b: RoleId; reason: string; }

// Runtime lists of the unions above. The Record keys make the compiler fail if a
// member is added to a union and not here.
const ROLE_ID_KEYS: Record<RoleId, true> = {
  cfo: true, controller: true, 'trade-compliance-lead': true, 'ap-lead': true,
  'category-manager': true, 'supplier-master-lead': true, 'procurement-operations-lead': true,
  buyer: true, 'receiving-clerk': true, admin: true, auditor: true,
  requester: true, 'budget-owner': true, 'ap-clerk': true,
};
export const ALL_ROLE_IDS = Object.keys(ROLE_ID_KEYS) as RoleId[];

const CASE_TYPE_KEYS: Record<CaseType, true> = {
  'sourcing-recommendation': true, 'supplier-award': true, 'supplier-activation': true,
  'supplier-bank-change': true, 'po-above-buyer-cap': true, 'invoice-match-exception': true,
  'duplicate-invoice': true, 'invoice-without-po': true, 'duty-correction': true,
  'supplier-claim': true, 'payment-run-release': true, 'config-change': true,
  'access-request': true, 'agent-assignment': true, 'agent-move-up': true, 'go-live': true,
};
export const ALL_CASE_TYPES = Object.keys(CASE_TYPE_KEYS) as CaseType[];

export const ALL_S2P_STAGES: S2PStage[] = ['need', 'source', 'order', 'receive', 'invoice', 'pay'];
