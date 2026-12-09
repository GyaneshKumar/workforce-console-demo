import type { CaseType, RoleId, S2PStage } from './access';
import type { CaseActivityLine } from './caseDetail';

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
  | 'supervisor'
  | 'directory'
  | 'governance'
  | 'integrations'
  | 'change-requests'
  | 'logs'
  | 'architecture'
  | 'employee-profile'
  | 'setup';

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
  catalogueStatus: 'live' | 'designed';
  coversSteps: string[];
  needsSystems: string[];
  neverDoes: string[];
  status: 'Active' | 'Paused' | 'Attention';
  autonomy: 'Acts within its limits' | 'Reports only';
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
  escalatedBecause?: 'time-limit' | 'take-over';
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
}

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

export type CaseDecisionOutcome = 'approved' | 'rejected' | 'sent-back';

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
  decision: 'Approved' | 'Adjusted' | 'Rejected' | 'Sent back';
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
  outcome: 'Completed' | 'Escalated' | 'Blocked' | 'Verified' | 'Approved' | 'Sent back' | 'Returned';
  checksum: string;
}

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
}

export type TourStepAction = 'wait-for-evidence' | 'evidence-received' | 'file-refund-claim';

export type TourTrackId = 'source-to-pay' | 'admin-workflow' | 'new-organisation';

export interface TourTrackConfig {
  id: TourTrackId;
  name: string;
  description: string;
  duration: string;
  recommended?: boolean;
  personaId: string;
  completionTitle: string;
  completionBody: string;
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
  | 'data warehouse';

export type ConnectorEnvironment = 'Seeded (illustrative)' | 'Sandbox';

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
  measures: {
    label: string;
    value: string;
    trend?: string;
  }[];
  healthStatus?: 'Healthy' | 'Attention' | 'Paused';
  healthNote?: string;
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


