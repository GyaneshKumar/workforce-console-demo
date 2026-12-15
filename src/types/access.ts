// Access model types (build spec, section 2, as amended by section 7 "K1 answers").
// All ids are lowercase kebab-case. Where section 7 differs from section 2, section 7 wins.
// Nothing outside src/data/access reads these yet; K2 and K4 do.

export type RoleId =
  | 'cfo' | 'controller' | 'trade-compliance-lead' | 'ap-lead' | 'category-manager'
  | 'supplier-master-lead' | 'procurement-operations-lead' | 'buyer' | 'receiving-clerk'
  | 'admin' | 'auditor'
  // Interim ruling K2 (Lead), confirmed by the architect (access spec section 8, K2): holder Sam Okafor.
  | 'platform-engineer'
  | 'requester' | 'budget-owner' | 'ap-clerk';        // defined, no holder: shown as gaps

export type S2PStage = 'need' | 'source' | 'order' | 'receive' | 'invoice' | 'pay';

export type Permission =
  | 'case.view' | 'case.claim' | 'case.decide' | 'case.takeover'
  | 'config.propose' | 'config.approve'
  | 'people.propose' | 'people.approve'
  | 'agent.assign.propose' | 'agent.assign.approve'
  // Access spec section 12: propose moving a digital employee up from "proposes only". Held through
  // the role it runs under or that role's owner role, never through a role's permission list.
  | 'agent.moveup.propose'
  | 'stop.all' | 'stop.process' | 'stop.agent'
  | 'log.view' | 'log.verify' | 'ask.use'
  // Access spec section 8, K3: who sees the Integrations page, and who may propose a change there.
  | 'integrations.view' | 'integrations.manage'
  // Access spec section 10, R14: complete a request addressed to a role the person holds, in scope.
  | 'request.complete'
  // Access spec section 14.2: enable or disable a digital employee for the organisation (enabling
  // grants nothing), and view, edit, propose and approve a process flow version.
  | 'agent.enable' | 'agent.disable'
  | 'flow.view' | 'flow.edit' | 'flow.publish.propose' | 'flow.publish.approve';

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
  directoryGroups: string[];          // ['SG-AP-Leads']; empty = gap
  decidesCases: boolean;              // false for admin, auditor, receiving-clerk (buyer: section 10.1, one row)
  readOnly?: boolean;                 // auditor
  /** Stages where the role does work that no step of the process names (AP clerk: Invoice). */
  supportsStages?: S2PStage[];
  /**
   * Access spec section 10.1: a role that holds the decide permissions only for these case
   * types (the Buyer confirms draft purchase orders and decides nothing else). Left out: the
   * authority table alone says what the role decides.
   */
  decidesOnlyCaseTypes?: CaseType[];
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
  | 'config-change' | 'access-request' | 'agent-assignment' | 'agent-move-up' | 'go-live'
  // Access spec section 10.1 and 10.3 a.
  | 'draft-po-confirmation' | 'agent-incident';

/**
 * Who decides a row (A2). Besides a role or a digital employee acting within its limit,
 * config-change, access-request, agent-assignment and agent-move-up cases are decided by
 * the owner of the role the case concerns (`concernsRoleId`), which is only known per case.
 */
export type DecidingParty = RoleId | 'digital-employee' | 'owner-of-role-concerned';

/**
 * The case types decided by the owner of the role concerned (A2, and section 10.3 a for
 * `agent-incident`). They carry `concernsRoleId`.
 */
export type OwnerDecidedCaseType = 'config-change' | 'access-request' | 'agent-assignment' | 'agent-move-up' | 'agent-incident';

export interface AuthorityRow {       // one row answers: who decides this?
  caseType: CaseType;
  /**
   * USD. A3: "up to" includes the edge. The lookup sorts a case type's rows by `max`
   * ascending (null last) and takes the first row where amount <= max or max is null.
   * `min` is the previous row's `max`, for display only ("above $1,000").
   */
  min: number; max: number | null;
  decidingRoleId: DecidingParty;
  secondApproverRoleId?: RoleId;
  secondApproverWhen?: 'always' | 'changed-bank-account';
  note?: string;                      // e.g. 'In practice: Treasury'
  /**
   * True on a band that never raises a case of this type (A3: a PO up to the buyer limit
   * is the Buyer's own; a case is raised only above it). The row exists so the edge is data.
   */
  noCaseRaised?: true;
}

export type CaseOutcome = 'approve' | 'reject' | 'send-back';

/**
 * Routing table row (A1). The role a case goes to after the time limit is the deciding
 * role's `roleAboveId`; there is no column for it.
 */
export interface RoutingRow {
  caseType: CaseType;
  /** 'category': informed Category manager is the one whose scope covers the case's category. */
  scopeFrom: 'category' | 'process';
  informedRoleIds: RoleId[];
  timeLimitHours: number;             // 24 unless stated, counted from raisedAt
  outcomes: CaseOutcome[];
  /**
   * Section 10.3 a: the holders of the role the case concerns (`concernsRoleId`) are informed
   * as well as `informedRoleIds` (an `agent-incident`: the role the digital employee runs under).
   */
  informsRoleConcerned?: true;
}

/** Section 10, R14: the three kinds of Inbox item. Decisions and requests count in the badge. */
export type InboxKind = 'decision' | 'request' | 'information';

/**
 * Section 10, R14: a task a digital employee or a person asks a role to do on an existing case.
 * Not a decision, no authority row. Held on the case (`OperationalCase.requests`).
 */
export interface CaseRequest {
  id: string;
  toRoleId: RoleId;
  text: string;
  raisedBy: { kind: 'digital' | 'person'; id: string; runningUnderRoleId?: RoleId };
  /** ISO local time "YYYY-MM-DDTHH:MM". */
  raisedAt: string;
  /** ISO local time. After it an open request also appears for the role above (R14). */
  dueAt: string;
  done?: { personId: string; at: string; outcome: 'done' | 'cannot'; reason?: string };
  /** The button that does the work, "Record the receipt". Left out: "Mark as done". */
  actionLabel?: string;
  /** IN-01 row 15: a request to name a cover for this role; its choices are a holder to name, or leave it open with a reason. */
  coverForRoleId?: RoleId;
  /** Access spec section 14.3 point 4: "Carry this out by hand", for this disabled digital employee (its id). */
  carryOutFor?: string;
}

export interface ConflictPair { a: RoleId | 'any-deciding-role' | 'any-other-role'; b: RoleId; reason: string; }

/** Accepted and compensated conflict (A5): flagged, not blocked, with the control that compensates. */
export interface AcceptedConflictPair extends ConflictPair { compensatingControl: string; }

/**
 * Case status (A8): one type, using the words on screen. Claim and second approval are
 * fields (`claimedBy`, `firstApproval`), not statuses.
 * Named so it does not collide with `CaseStatus` in src/types/console.ts, which K4 replaces
 * with this type.
 */
export type CaseStatusName =
  | 'Needs a person' | 'In progress' | 'Sent back' | 'Returned' | 'Waiting for refund' | 'Resolved';

/** The status names in section 2 of the access spec, kept only to map them (A8). */
export type Section2CaseStatus =
  | 'Waiting for a decision' | 'Claimed' | 'Sent back' | 'Returned' | 'Approved'
  | 'Waiting for second approver' | 'Completed';

/** How one section 2 status is expressed now (A8). */
export interface StatusMapping {
  status: CaseStatusName;
  /** Case types that take a different status, e.g. the duty case: 'Waiting for refund'. */
  statusByCaseType?: Partial<Record<CaseType, CaseStatusName>>;
  /** 'empty' or 'set': what `claimedBy` holds. Omitted: not determined by this status. */
  claimedBy?: 'empty' | 'set';
  /** Waiting for second approver: `decidingRoleId` moves to the second approver's role and `firstApproval` is filled. */
  firstApproval?: 'filled';
  note: string;
}

/** Rohan's case type names (rohan-s2p-process.md), kept only to map them to `CaseType` (A8). */
export type RohanCaseTypeName =
  | 'duty-refund-claim' | 'bank-detail-change' | 'po-approval' | 'supplier-activation'
  | 'duplicate-invoice' | 'no-decision';

/**
 * Access and routing fields of a case (section 2 "OperationalCase: add", as amended by A2
 * and A8). K4 adds these to `OperationalCase` in src/types/console.ts.
 */
export interface CaseAccessFields {
  caseType: CaseType;
  stage: S2PStage;
  amount?: number;
  category?: string;
  entity: string;
  raisedAt: string;
  raisedBy: { kind: 'digital' | 'person'; id: string; runningUnderRoleId?: RoleId };
  status: CaseStatusName;
  /**
   * A8. False: `route()` is not called for a decider, `decidingRoleId` is null, no decision
   * panel shows, and the informed role is the one the digital employee ran under.
   */
  needsDecision: boolean;
  /** Derived by route(), never typed by hand. Null exactly when `needsDecision` is false. */
  decidingRoleId: RoleId | null;
  /** A2: set on the four owner-decided case types (`OwnerDecidedCaseType`). */
  concernsRoleId?: RoleId;
  informedRoleIds: RoleId[];
  /** A claim is a field, not a status (A8). */
  claimedBy?: { personId: string; at?: string };
  /** Null when `needsDecision` is false: nothing waits on a person. */
  timeLimitAt: string | null;
  /** A8: filled when the first approver approves a case that needs a second approver. */
  firstApproval?: { personId: string; roleId: RoleId; at: string };
  /** The second approver's role once known by route(); person and time when they approve. */
  secondApproval?: { roleId: RoleId; personId?: string; at?: string };
}

// Runtime lists of the unions above. The Record keys make the compiler fail if a
// member is added to a union and not here.
const ROLE_ID_KEYS: Record<RoleId, true> = {
  cfo: true, controller: true, 'trade-compliance-lead': true, 'ap-lead': true,
  'category-manager': true, 'supplier-master-lead': true, 'procurement-operations-lead': true,
  buyer: true, 'receiving-clerk': true, admin: true, auditor: true, 'platform-engineer': true,
  requester: true, 'budget-owner': true, 'ap-clerk': true,
};
export const ALL_ROLE_IDS = Object.keys(ROLE_ID_KEYS) as RoleId[];

const CASE_TYPE_KEYS: Record<CaseType, true> = {
  'sourcing-recommendation': true, 'supplier-award': true, 'supplier-activation': true,
  'supplier-bank-change': true, 'po-above-buyer-cap': true, 'invoice-match-exception': true,
  'duplicate-invoice': true, 'invoice-without-po': true, 'duty-correction': true,
  'supplier-claim': true, 'payment-run-release': true, 'config-change': true,
  'access-request': true, 'agent-assignment': true, 'agent-move-up': true, 'go-live': true,
  'draft-po-confirmation': true, 'agent-incident': true,
};
export const ALL_CASE_TYPES = Object.keys(CASE_TYPE_KEYS) as CaseType[];

export const ALL_S2P_STAGES: S2PStage[] = ['need', 'source', 'order', 'receive', 'invoice', 'pay'];

const CASE_STATUS_KEYS: Record<CaseStatusName, true> = {
  'Needs a person': true, 'In progress': true, 'Sent back': true, Returned: true,
  'Waiting for refund': true, Resolved: true,
};
export const ALL_CASE_STATUSES = Object.keys(CASE_STATUS_KEYS) as CaseStatusName[];

export const OWNER_DECIDED_CASE_TYPES: readonly OwnerDecidedCaseType[] = [
  'config-change', 'access-request', 'agent-assignment', 'agent-move-up', 'agent-incident',
];

/**
 * What an access question is about (K2): the third argument of `can()` in src/access/can.ts.
 * Pass the facts of one case, change, log entry or digital employee. Fields a permission does
 * not use are ignored. To ask "may this person do this at all" (a page, menu entry or tab),
 * use `canAtAll()` instead: `can()` requires a resource for `case.claim`, `case.decide`,
 * `case.takeover`, `config.approve`, `people.approve`, `agent.assign.approve` and `stop.agent`.
 *
 * Escalation has ONE expression: `decidingRoleId` stays what `route()` returned, and
 * `escalatedToRoleId` names the role the case has moved to. The current deciding role is
 * `escalatedToRoleId ?? decidingRoleId` (`currentDecidingRoleId()` in src/access/can.ts).
 * Only holders of the current role may claim and decide; holders of `decidingRoleId` keep
 * view only once the case is escalated (K6). Do not move `decidingRoleId` to escalate.
 */
export interface AccessResource {
  /**
   * Access spec section 14.2: for `agent.disable`, whether the digital employee is assigned to a
   * role or live. False: only an Admin disables it. True or absent: Admin, CFO or Controller.
   */
  employeeAssigned?: boolean;
  /** Stage of Source to Pay the case is in. Checked against assignment scope. K4 passes the case's `stage`. */
  stage?: S2PStage;
  /** Purchasing category. Checked against assignment scope unless `caseType` is process-scoped (A7). K4 passes the case's `category`. */
  category?: string;
  /** Legal entity. Checked against assignment scope. K4 passes the case's `entity`. */
  entity?: string;
  /**
   * Case type. When the routing row's `scopeFrom` is 'process', only stage and entity must
   * match (A7); when 'category' or absent, category must match as well. K4 passes it.
   */
  caseType?: CaseType;
  /** Marks the resource as a case or a log entry about one. K4 and K7 pass it. */
  caseId?: string;
  /**
   * The role `route()` chose to decide the case. `null`: the case needs no decision (A8).
   * Needed by `case.claim`, `case.decide` and `case.takeover`; without it they are denied.
   * Escalation never changes it (see `escalatedToRoleId`). A8: once the first approver
   * approves a case that needs a second approver, K6 moves it to the second approver's role.
   * K4 sets it; K6 moves it for a second approval only.
   */
  decidingRoleId?: RoleId | null;
  /**
   * The role the case has moved to: the current deciding role's `roleAboveId`.
   * - K6 sets it when the time limit passes (and moves it again if the new role's limit passes).
   * - K5 sets it when a holder of the role above takes over before the time limit (access
   *   spec section 8, K6): from then on that role decides and the first role is read-only.
   * Absent: the case is still with `decidingRoleId`.
   */
  escalatedToRoleId?: RoleId;
  /**
   * Why the case moved to `escalatedToRoleId`, used only for the wording of reasons.
   * Default 'time-limit'. K5 passes 'take-over' when it sets `escalatedToRoleId` on a take-over.
   */
  escalatedBecause?: 'time-limit' | 'take-over' | 'no-holder';
  /**
   * The second approver's role for this case, from `route()` (A8 `secondApproval.roleId`).
   * K5 grant: its holders may view the case whatever their stage. K4 passes it.
   */
  secondApproverRoleId?: RoleId;
  /**
   * The roles informed about this case, from `route()` (`informedRoleIds`, A1).
   * K5 grant: their holders may view the case whatever their stage; they never decide it. K4 passes it.
   */
  informedRoleIds?: readonly RoleId[];
  /**
   * The person who raised the case, when a person raised it (`raisedBy.id` with kind 'person').
   * K5 grant (access spec section 8): the raiser may view the case. K4 passes it.
   */
  raisedByPersonId?: string;
  /**
   * R7 (K5): the person who prepared the case for decision, when a person did (for example the
   * AP lead preparing a payment run). Like the raiser, the preparer may never claim, decide or
   * take over the case.
   */
  preparedByPersonId?: string;
  /**
   * R7 (K6): the person who gave the first approval on a case that needs a second approver
   * (A8 `firstApproval.personId`). That person may not give the second approval.
   */
  firstApproverPersonId?: string;
  /**
   * The role a configuration, people or digital employee assignment change concerns
   * (`concernsRoleId`, A2). Required by `config.approve`, `people.approve` and
   * `agent.assign.approve`: without it they are denied. K9 and K10 pass it.
   */
  roleId?: RoleId;
  /** Roles held by whoever raised that change, for the A2 rule "the raiser holds the owner role". K9 and K10 pass it. Ignored when `decidingRoleId` is given. */
  raisedByRoleIds?: readonly RoleId[];
  /** `stop.agent` and `agent.moveup.propose`: the role the digital employee runs under (K3's `runsUnderRoleId`). Required by both. K8 passes it. */
  runsUnderRoleId?: RoleId;
  /**
   * `log.view`: true on a log entry about a connector or integration that is not about a case.
   * The Platform engineer and the oversight roles see those entries (access spec section 8, K7). K7 passes it.
   */
  integrationEntry?: boolean;
  /** `log.view`: the person who acted in the log entry. K7: the actor always sees the entry. K7 passes it. */
  actorPersonId?: string;
  /**
   * Section 10, R14: the roles open requests on this case are addressed to. The K5 view grant
   * extends to them for this case.
   */
  requestedRoleIds?: readonly RoleId[];
  /** `request.complete`: the role the request is addressed to. Required by `request.complete`. */
  requestToRoleId?: RoleId;
}
