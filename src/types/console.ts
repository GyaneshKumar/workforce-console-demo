import type { CaseRequest, CaseType, RoleId, S2PStage } from './access';
import type { CaseActivityLine } from './caseDetail';
import type { S2PStageWorkflow } from '../data/s2pStageWorkflows';
import type { SetupStageId, SetupTourAction, SetupTourView } from '../data/setupData';
import type { SetupTourMove } from '../data/setupTourMoves';

/** The demo runs one process, Source to Pay. */
export type FlowId = 'source-to-pay';

export type Department =
  | 'Procurement'
  | 'Accounts payable'
  | 'Finance'
  | 'Trade compliance'
  | 'Operations'
  | 'Oversight';

export type RouteId =
  | 'home'
  | 'value'
  | 'trust'
  | 'inbox'
  | 'ask'
  | 's2p-workflows'
  | 's2p-flow'
  | 's2p-cases'
  | 's2p-employees'
  | 's2p-brief'
  | 's2p-live'
  | 's2p-ask'
  | 'supply-chain'
  | 'supervisor'
  | 'directory'
  | 'governance'
  | 'integrations'
  | 'change-requests'
  | 'logs'
  | 'employee-profile'
  | 'setup'
  | 'welcome'
  | 'people-changes';

export type LlmMode = 'Off' | 'Recorded' | 'Live';

export interface PersonProfile {
  id: string;
  name: string;
  initials: string;
  role: string;
  scope: string;
  reportsToPersonId?: string;
  sees: string;
  does: string;
  avatarTone: 'navy' | 'sage' | 'tan' | 'blue';
  accessLevel: string;
  permissions: string;
  lastActive: string;
}

export type StepActorKind = 'digital' | 'person' | 'system';

export interface FlowStep {
  id: string;
  code: string;
  title: string;
  actorKind: StepActorKind;
  actorName: string;
  lane: 'Digital employee' | 'Person' | 'System job';
  live: boolean;
  handOffTo?: string;
  handOffLabel?: string;
  workings: string;
  note?: string;
}

export interface FlowStage {
  id: string;
  index: number;
  name: string;
  summary: string;
  steps: FlowStep[];
  notOnboardedChips: string[];
}

/** K3: a digital employee only proposes, or acts within its own limits. */
export type DigitalEmployeeMode = 'proposes-only' | 'acts-within-limits';

export interface DigitalEmployeeRecord {
  id: string;
  name: string;
  role: string;
  flowId: FlowId;
  process: FlowId;
  department: Department;
  stageName: string;
  oneLineJob: string;
  runsTodayBase: number;
  runsTodayAfterCycle: number;
  releasedWithoutPersonAfterCycle: number;
  sentToPeopleAfterCycle: number;
  whoWorkGoesTo: string;
  profileId?: string;
  // K3 (access spec section 2): the role it runs under, its mode and its catalogue facts.
  runsUnderRoleId: RoleId;
  mode: DigitalEmployeeMode;
  /**
   * Access spec section 10.2: the most it may ever be moved up to. Left out: derived by
   * `maxModeOf()` in src/access/peopleOnly.ts from the case types it raises.
   */
  maxMode?: DigitalEmployeeMode;
  catalogueStatus: 'live' | 'designed';
  coversSteps: string[];
  needsSystems: string[];
  neverDoes: string[];
  status: 'Active' | 'Paused' | 'Attention';
  autonomy: 'Acts within its limits' | 'Reports only';
  /** The mode as screens show it, per step (`modePhrase`): "Acts within limits for its checks; ...". */
  modeText?: string;
  healthNote: string;
  dailyLimit: string;
  escalationThreshold: string;
}

export interface DesignedEmployeeRecord {
  id: string;
  name: string;
  role: string;
  flowId: FlowId;
  process: FlowId;
  department: Department;
  stageName: string;
  plannedJob: string;
  projectedNote: string;
  profileId?: string;
  runsUnderRoleId: RoleId;
  mode: DigitalEmployeeMode;
  catalogueStatus: 'live' | 'designed';
}

export type CaseStatus = 'Needs a person' | 'In progress' | 'Sent back' | 'Returned' | 'Waiting for refund' | 'Resolved';

export interface OperationalCase {
  id: string;
  flowId: FlowId;
  process: FlowId;
  department: Department;
  title: string;
  scope: string;
  type: string;
  status: CaseStatus;
  severity: 'High' | 'Medium' | 'Low';
  assignedTo: string;
  digitalEmployee: string;
  summary: string;
  proposedAction: string;
  updatedAt: string;
  /** The outcome a person chose (decide.ts id), so a decided case reads as what was chosen. */
  decidedOutcomeId?: string;
  // R5 (rohan-s2p-process.md section 3.4). Optional so older rows still type-check; names
  // follow the architect's CaseAccessFields (src/types/access.ts) where they overlap.
  caseType?: CaseType;
  stage?: S2PStage;
  /** "Stage line" column, word for word, e.g. "Invoice 5.4 · PO-4471". */
  stageLine?: string;
  /** USD. Undefined: the case has no amount and the amount cell is empty. */
  amount?: number;
  /** Purchasing category, e.g. 'Semiconductors'. Left out on process-scoped case types. */
  category?: string;
  entity?: string;
  /** ISO local time, e.g. "2026-11-17T08:22". */
  raisedAt?: string;
  raisedBy?: { kind: 'digital' | 'person'; id: string; runningUnderRoleId?: RoleId };
  /** "Raised by" column, word for word: "Trade compliance analyst", "Nadia Reyes (Buyer)". */
  raisedByLabel?: string;
  /** False: nothing waits on a person, `decidingRoleId` is null. */
  needsDecision?: boolean;
  /** From the authority table (`findDecidingRow`), never typed by hand. */
  decidingRoleId?: RoleId | null;
  secondApproval?: { roleId: RoleId; personId?: string; at?: string };
  informedRoleIds?: RoleId[];
  /** "Decides" column, word for word. */
  decidesText?: string;
  /** A claim is a field, not a status. `at` is "HH:MM"; left out where the story gives no time. */
  claimedBy?: { personId: string; at?: string };
  /** ISO local time; null when no person is waited on. */
  timeLimitAt?: string | null;
  /** K5, K6: the role the case moved to (role above), by time limit or take-over. `decidingRoleId` is kept. */
  escalatedToRoleId?: RoleId;
  escalatedBecause?: 'time-limit' | 'take-over' | 'no-holder';
  /** Access spec section 10.3 c: "No one holds Budget owner. Sent to Controller." From route(). */
  noHolderLine?: string;
  /** Access spec section 10, R14: requests on this case to a role, counted in that role's Inbox. */
  requests?: CaseRequest[];
  /** A8, K6: the first approval on a case with a second approver; `decidingRoleId` then names the second approver's role. */
  firstApproval?: { personId: string; roleId: RoleId; at: string };
  /** R7: the person who prepared the case, when a person did. They may not decide it. */
  preparedByPersonId?: string;
  /** R6, K6: a Sent back case returns to its role queue at this ISO local time. */
  returnsAt?: string;
  /** "Business deadline" column; null where it says none. */
  businessDeadline?: string | null;
  relatedIds?: string[];
  /** The case whose decision raised this one: "S2P-6105" for the supplier claim S2P-6110. */
  raisedFromId?: string;
  /** False for closed history cases, reachable only from Related and left out of every count. */
  listed?: boolean;
  /** R6: the case type's evidence is on the case. Undefined: the seed in caseDetails.ts. */
  evidenceComplete?: boolean;
  /** R6: activity written after the seed by decisions and evidence, newest first. */
  addedActivity?: CaseActivityLine[];
  /** R8: the call-back a person confirmed on a bank change or a supplier activation. */
  callBack?: { personId: string; roleId: RoleId; spokeTo: string; time: string };
  /** A2, K9: the role a configuration change concerns; its owner decides (route()). */
  concernsRoleId?: RoleId;
  /** K9 (R11): what a configuration change case carries out once it is approved. */
  configChange?: ConfigChangePayload;
  /** EO-04: the 30-day first review of a digital employee's joining (an `agent-assignment` case). */
  firstReview?: { employeeId: string; assignmentId: string };
  /** EO-05: the K10 access request (People and access) this owner's case decides. */
  /** The People and access request the case decides; `reasonToApprove`: an exception, approved only with a reason (K10). */
  peopleRequest?: { requestId: string; reasonToApprove?: true };
  /**
   * INT-11, IN-01 row 16: a case that only informs the holders of this role (a leaver's access
   * removed, a scope narrowed at a sync). It is in their "For your information" and never counts.
   * Several roles (a disabled digital employee: the role it ran under and that role's owner): one
   * item, seen once by a person who holds more than one of them.
   */
  forInformationOf?: RoleId | RoleId[];
  /** K19 (Kiran 11.2): made in the new organisation before go-live (dry run, proposes-only trial). Never in an Inbox, badge or figure. */
  rehearsal?: boolean;
  /** K19: "Closed at go-live, rehearsal" once go-live closed it. Read only. */
  closedOutcome?: string;
  /**
   * Access spec section 14.3: a case about enabling a digital employee for the organisation: the
   * information item sent when it was disabled, or the `agent-assignment` case that resumes one of
   * its former assignments (in "proposes only") after it was enabled again, or "Ask to enable": a
   * request to the Admin from the flow editor, closed when the Admin enables it or declines.
   */
  enablement?: { employeeId: string; kind: 'disabled-notice' | 'resume' | 'ask'; assignmentId?: string; roleId?: RoleId };
}

/** K9: the proposed change a `config-change` case holds. Nothing takes effect until approval. */
export type ConfigChangePayload =
  | { kind: 'workflow'; stageIndex: number; workflow: S2PStageWorkflow }
  | { kind: 'tool-access'; employeeId: string; serverId: string; level: AccessLevel; reason: string }
  | { kind: 'connector'; serverId: string; nextStatus: McpLifecycleStatus; actionLabel: string; reason: string };

export interface InboxDecision {
  id: string;
  period: 'Today' | 'Earlier';
  flowName: string;
  process: FlowId;
  department: Department;
  caseTitle: string;
  decidedBy: string;
  outcome: string;
  timestamp: string;
}


export interface HandledAutoItem {
  id: string;
  process: FlowId;
  department: Department;
  title: string;
  detail: string;
  examplesRoute?: RouteId;
}

export interface AskExample {
  id: string;
  prompt: string;
  answer: string;
  sourceNote: string;
}

export interface SupervisorIncident {
  id: string;
  title: string;
  detail: string;
  process: FlowId;
  department: Department;
  severity: 'High' | 'Medium';
  owner: string;
  /** Access spec section 10.3 a: the `agent-incident` case where a person decides it. */
  caseId?: string;
}

export interface SupervisorRule {
  id: string;
  code: string;
  flow: string;
  process: FlowId;
  department: Department;
  condition: string;
  action: string;
  owner: string;
  state: 'Active' | 'Watch';
}

export interface ProposalDecision {
  id: string;
  employeeName: string;
  process: FlowId;
  department: Department;
  proposal: string;
  person: string;
  decision: 'Approved' | 'Adjusted' | 'Rejected' | 'Sent back' | 'Waiting on others';
  reason: string;
  time: string;
}

export interface ChangeRequestItem {
  id: string;
  title: string;
  flow: string;
  process: FlowId;
  department: Department;
  requestedBy: string;
  stage: 'Approved' | 'In delivery' | 'Deployed' | 'Verified';
  status: 'Open' | 'Finished';
  summary: string;
  updatedAt: string;
}

export interface LogEntry {
  id: string;
  tab: 'Activity' | 'Change history';
  timestamp: string;
  flow: string;
  process: FlowId;
  department: Department;
  actor: string;
  actorType: 'Digital' | 'Person' | 'System';
  /** The role a person acted in, shown in place of the actor type: "Priya Raman (Trade compliance lead)". */
  actorRole?: string;
  event: string;
  outcome: 'Completed' | 'Escalated' | 'Blocked' | 'Verified' | 'Approved' | 'Sent back' | 'Returned' | 'Needs a person' | 'In progress' | 'Waiting on others' | 'Being carried out' | 'Resolved';
  /** Short form of `hash`, shown in the Checksum column. Written by the ledger (K7). */
  checksum: string;
  /** K7: demo-clock time of the entry, ISO local "YYYY-MM-DDTHH:MM". The ledger stamps it when left out. */
  at?: string;
  /** K7: the case the entry belongs to. Section 8 K7: the entry is visible when the case is. */
  caseId?: string;
  /** K7: the person who acted, when a person did. They always see their own entries. */
  actorPersonId?: string;
  /** K7: an entry about a connector, tool access or mapping, with no case. */
  integrationEntry?: boolean;
  /** K8: a stop or resume, with its level, target and reason. */
  stop?: { action: 'stop' | 'resume'; level: 'all' | 'process' | 'employee'; target: string; reason: string };
  /** K19: an entry about a rehearsal item (dry run, proposes-only trial), shown under the Rehearsal filter. */
  rehearsal?: boolean;
  /** K7: position in the ledger, from 1. */
  seq?: number;
  /** K7: hash of the entry before (64 zeros for the first). */
  prevHash?: string;
  /** K7: SHA-256 of `prevHash` and the canonical JSON of this entry. */
  hash?: string;
}

/** K7: an entry before the ledger chains it: no checksum, sequence or hashes yet. */
export type LogDraft = Omit<LogEntry, 'checksum' | 'timestamp' | 'seq' | 'prevHash' | 'hash'> & {
  checksum?: string;
  timestamp?: string;
};

/** K7: an entry as the ledger stores it. */
export type ChainedLogEntry = LogEntry & Required<Pick<LogEntry, 'at' | 'seq' | 'prevHash' | 'hash'>>;

export interface ArchitectureLayer {
  id: string;
  layerNumber: string;
  title: string;
  purpose: string;
  boxes: {
    name: string;
    does: string;
  }[];
}

export interface TourStep {
  stepNumber: number;
  title: string;
  body: string;
  /**
   * A caption that states a count: worked out from the cases on screen when the step shows, with
   * the same selector the screen uses, so the caption and the screen never differ. Replaces
   * `title` and `body` where given (they keep the opening-state text).
   */
  liveText?: (cases: readonly OperationalCase[]) => { title?: string; body?: string };
  route: RouteId;
  targetId: string;
  targetLabel: string;
  /** Who is signed in for this step; omitted: the track's persona. */
  personaId?: string;
  /** The case page this step shows (route 's2p-cases'). */
  caseId?: string;
  /** When no element carries `targetId`: the card around the first heading found with one of these texts. */
  targetHeadings?: string[];
  /** Demo controls are open during this step. */
  demoControlsOpen?: boolean;
  /** Next does this step's action when the presenter has not (R7: the tour cannot get stuck). */
  action?: TourStepAction;
  /** Pre-filled in the decision card during this step. */
  prefill?: { choiceId: string; reason: string };
  /** Onboarding tour (UI-14), route 'setup': the set-up screen shown, null for the stage list. */
  setupStageId?: SetupStageId | null;
  /** Onboarding tour: what that set-up screen opens on (a request, a case or the list). */
  setupView?: SetupTourView;
  /** "A new person joins" (route 'directory'): the person whose panel People and access opens. */
  personId?: string;
  /** "A new person joins" (route 'ask'): the question Ask is asked on this step, as the signed-in person. */
  askQuestion?: string;
  /**
   * IN-01: the step is about a set-up Inbox item of the signed-in person: its row on the Inbox
   * (`at: 'inbox'`, Next opens the case from the row) or its case page (`at: 'case'`, Next makes
   * the decision there with `ops`, as a person would).
   */
  inbox?: TourInboxStep;
  /** INT-11, EO-04: the step shows the set-up tour digital employee's joining record (#/setup/digital-employees/<id>). */
  joiningRecord?: 'tour-employee';
  /**
   * INT-11: the daily case whose Inbox row the step highlights (the row's own `data-inbox-row`),
   * so a tour shows the new row and not the whole list. Next on this step opens the case from the row.
   */
  inboxRowId?: string;
  /** INT-11, "A new person joins": the step is about the case of the joiner's access request (its id is made when the sync raises it). */
  joinerCase?: true;
  /** SU-07: what Next does on the screen itself, as a person would (outside a set-up case). */
  uiOps?: TourUiOp[];
  /** CSS selector of the area `uiOps` act in; default the page's main area. */
  uiRoot?: string;
}

/** SU-07, IN-01: one thing a person does on a screen; Next repeats it visibly. */
export type TourUiOp =
  /** A radio button, by its value or the start of its label. */
  | { choose: string }
  /** A button, by the start of its text (or the whole text with `exact`); `nth` counts matches from 0. */
  | { click: string; nth?: number; exact?: boolean; optional?: true }
  /** Types into the reason field (the focused field, else the first empty one); "@name" is a text the runner takes from the data. */
  | { fill: string }
  /** Chooses an option of the first select inside `within`. */
  | { select: string; within?: string }
  /** The decision card's confirm button, once it is enabled. */
  | { confirm: true };

export interface TourInboxStep {
  /** inbox: the row, Next opens the case from it; row: the row only, Next moves on; case: the case page. */
  at: 'inbox' | 'row' | 'case';
  /** The item's kind (`SetupInboxItem.kind`, or a kind still to arrive in the Inbox). */
  kind: string;
  roleId?: RoleId;
  /** On the case page: what Next chooses and confirms. */
  ops?: TourUiOp[];
  /** Decide every item of this kind in the person's Inbox, one after another, from the Inbox. */
  all?: boolean;
  /** Where the step goes while this kind of item is not an Inbox case yet; Next then does `action`. */
  fallback?: { route: RouteId; setupStageId?: SetupStageId | null; setupView?: SetupTourView; targetId: string };
}

/** "A new person joins" (UI-14 second track): sync, the blocked second role, the owner's approval. */
export type JoinerTourAction = 'joiner-sync' | 'joiner-try-conflict' | 'joiner-approve';

/** 'switch-on' (D3): Demo controls' "Switch on three more digital employees", when the presenter has not. */
export type TourStepAction = 'wait-for-evidence' | 'evidence-received' | 'file-refund-claim' | 'switch-on' | 'disable-tour-employee' | SetupTourAction | SetupTourMove | JoinerTourAction;

export type TourTrackId = 'source-to-pay' | 'admin-workflow' | 'new-organisation' | 'new-person-joins' | 'more-digital-employees';

export interface TourTrackConfig {
  id: TourTrackId;
  name: string;
  description: string;
  duration: string;
  recommended?: boolean;
  personaId: string;
  completionTitle: string;
  completionBody: string;
  /** SU-07: every step can be done by hand ("Do it yourself, or Next"); the tour notices and moves on. */
  selfGuided?: boolean;
  steps: TourStep[];
}

export interface BriefContent {
  dayLabel: string;
  headline: string;
  authoredBy: string;
  highlights: string[];
  attentionItems: string[];
  plantOrSegmentNotes: { label: string; note: string }[];
}

export interface FlowConfig {
  id: FlowId;
  name: string;
  companyContext?: string;
  mission: string;
  scopes: string[];
  caseTypes: string[];
  whatYouCanSeeAndDo: string[];
  stages: FlowStage[];
  activeEmployees: DigitalEmployeeRecord[];
  designedEmployees: DesignedEmployeeRecord[];
  supervisorName: string;
  askCanAnswer: string[];
  askExamples: AskExample[];
  askBuilderOptions: {
    subjects: string[];
    scopes: string[];
    timeframes: string[];
  };
  briefByDay: Record<number, BriefContent>;
}

export type ConnectorKind =
  | 'ERP'
  | 'e-sign'
  | 'supplier portal'
  | 'bank'
  | 'ticketing'
  | 'data warehouse'
  | 'invoice intake'
  | 'customs broker feed';

export type ConnectorEnvironment = 'Production' | 'Sandbox' | 'Seeded demo data';

export type ConnectorAuthMethod = 'service account' | 'OAuth' | 'API key stored in vault' | 'API key held by the integration gateway';

export type ConnectorStatus = 'Connected' | 'Degraded' | 'Disconnected' | 'Not configured';

export interface SystemConnector {
  id: string;
  name: string;
  kind: ConnectorKind;
  environment: ConnectorEnvironment;
  authMethod: ConnectorAuthMethod;
  status: ConnectorStatus;
  lastSync: string;
  usedBy: FlowId[];
  process: FlowId;
  department: Department;
  owner: string;
  endpointLabel: string;
  scopesGranted: string[];
  uptimeSeries: number[];
  errorRate: string;
  callsToday: number;
  lastError: string;
}

export type McpTransport = 'remote' | 'local';
export type McpDataClassification = 'Public' | 'Internal' | 'Confidential';
export type McpLifecycleStatus = 'Proposed' | 'In review' | 'Approved' | 'Disabled' | 'Deprecated';

export interface McpToolItem {
  id: string;
  name: string;
  mode: 'read' | 'write';
  description: string;
  riskNote: string;
}

export interface McpApprovalEntry {
  id: string;
  action: string;
  actor: string;
  reason: string;
  timestamp: string;
}

export interface McpServerRecord {
  id: string;
  name: string;
  purpose: string;
  ownerTeam: string;
  transport: McpTransport;
  endpoint: string;
  tools: McpToolItem[];
  dataClassification: McpDataClassification;
  personalData: boolean;
  sodChecked: boolean;
  status: McpLifecycleStatus;
  version: string;
  lastUsed: string;
  process: FlowId;
  department: Department;
  approvalHistory: McpApprovalEntry[];
  uptimeSeries: number[];
  errorRate: string;
  callsToday: number;
  lastError: string;
}

export type AccessLevel = 'None' | 'Read' | 'Propose' | 'Write';

export interface ToolCallLogEntry {
  id: string;
  time: string;
  employee: string;
  server: string;
  tool: string;
  mode: 'read' | 'write';
  result: 'Success' | 'Blocked' | 'Error';
  linkedCase: string;
  process: FlowId;
  department: Department;
}

export interface DigitalEmployeeProfile {
  id: string;
  name: string;
  title: string;
  department: Department;
  process: FlowId;
  steps: string[];
  /** K3 (R9): the one role it runs under; it sees what that role sees and never decides. */
  runsUnderRoleId: RoleId;
  mode: DigitalEmployeeMode;
  /** Access spec section 12: set only where every step stays in "proposes only" (the Payments and close analyst). */
  maxMode?: DigitalEmployeeMode;
  /** The case types it may raise for a person, when live. */
  raisesCaseTypes: CaseType[];
  state: 'Live' | 'Designed';
  brief: string;
  responsibilities: string[];
  decisionTiers: {
    actsWithinPolicy: string[];
    recommendsPersonApproves: string[];
    peopleDecide: string[];
  };
  systems: {
    reads: string[];
    writes: string[];
  };
  neverDoes: string[];
  /**
   * Kiran 10.2: actions that always stay with people. Each shows under "Never does" as
   * "Stays in proposes only for {action}: a person always decides."
   */
  staysWithPeople?: string[];
  measures: {
    label: string;
    value: string;
    trend?: string;
  }[];
  /** "What it sends to people": every Inbox item it raises (rohan-digital-employees section 3). */
  inboxItems: DigitalEmployeeInboxItem[];
  healthStatus?: 'Healthy' | 'Attention' | 'Paused';
  healthNote?: string;
}

/** One kind of Inbox item a digital employee raises for a person. */
export interface DigitalEmployeeInboxItem {
  /** Left out for a designed digital employee whose case type does not exist yet. */
  caseType?: CaseType;
  /** The question pattern, with placeholders in braces. */
  question: string;
  /** The question as a person would read it, with example values (rohan-digital-employees section 4). Shown, marked as an example. */
  example: string;
  goesToRoleId: RoleId;
  /** Text after the role name where more than one role decides, e.g. ", then Controller". */
  goesToNote?: string;
  when: string;
}

export type NativeConnectorCategory =
  | 'ERP'
  | 'Procurement and supplier'
  | 'Trade compliance'
  | 'Data platforms'
  | 'Work and documents'
  | 'Banking and payments';

/** Live sandbox: connected today through the gateway. Next in plan: the next build slices. */
export type NativeConnectorStatus = 'Live sandbox' | 'Next in plan' | 'Planned' | 'On request';

/** Where the demo reads business records from. Seeded is the default and needs nothing running. */
export type DataSource = 'Seeded' | 'Live sandbox';

export interface NativeConnectorRecord {
  id: string;
  initials: string;
  name: string;
  category: NativeConnectorCategory;
  status: NativeConnectorStatus;
  usedFor: string;
  reads: string[];
  writes: string[];
  authMethod: string;
  digitalEmployees: string[];
}


