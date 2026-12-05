export type FlowId = 'inventory' | 'source-to-pay' | 'trade-compliance';

export type ProcessScope = 'all' | FlowId;

export type Department =
  | 'Procurement'
  | 'Accounts payable'
  | 'Finance'
  | 'Trade compliance'
  | 'Operations'
  | 'Oversight';

export type RouteId =
  | 'sign-in'
  | 'home'
  | 'inbox'
  | 'ask'
  | 'inventory-flow'
  | 'inventory-cases'
  | 'inventory-employees'
  | 'inventory-brief'
  | 'inventory-ask'
  | 's2p-flow'
  | 's2p-cases'
  | 's2p-employees'
  | 's2p-brief'
  | 's2p-ask'
  | 'tc-flow'
  | 'tc-cases'
  | 'tc-employees'
  | 'tc-brief'
  | 'supervisor'
  | 'directory'
  | 'governance'
  | 'integrations'
  | 'change-requests'
  | 'logs'
  | 'architecture'
  | 'employee-profile';

export type LlmMode = 'Off' | 'Recorded' | 'Live';

export interface PersonProfile {
  id: string;
  name: string;
  initials: string;
  role: string;
  scope: string;
  lockedProcess?: FlowId;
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

export interface DigitalEmployeeRecord {
  id: string;
  name: string;
  role: string;
  flowId: FlowId;
  process: ProcessScope;
  department: Department;
  stageName: string;
  oneLineJob: string;
  runsTodayBase: number;
  runsTodayAfterCycle: number;
  releasedWithoutPersonAfterCycle: number;
  sentToPeopleAfterCycle: number;
  whoWorkGoesTo: string;
  reportsTo?: string;
  isShared?: boolean;
  profileId?: string;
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
  process: ProcessScope;
  department: Department;
  stageName: string;
  plannedJob: string;
  projectedNote: string;
  reportsTo?: string;
  isShared?: boolean;
  profileId?: string;
}

export type CaseStatus = 'Needs a person' | 'In progress' | 'Resolved';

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

export type CaseDecisionOutcome = 'approved' | 'rejected';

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
  triggeredByFault?: keyof DemoFaults;
}

export interface SupervisorRule {
  id: string;
  code: string;
  flow: string;
  process: ProcessScope;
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
  decision: 'Approved' | 'Adjusted' | 'Rejected';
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
  process: ProcessScope;
  department: Department;
  actor: string;
  actorType: 'Digital' | 'Person' | 'System';
  event: string;
  outcome: 'Completed' | 'Escalated' | 'Blocked' | 'Verified';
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
}

export type TourTrackId =
  | 'full-story'
  | 'source-to-pay'
  | 'inventory'
  | 'trade-compliance'
  | 'admin-workflow';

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

export interface DemoFaults {
  dataFeedDelay: boolean;
  supervisorEscalation: boolean;
  depotRunFailure: boolean;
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

export type ConnectorEnvironment = 'Production (illustrative)' | 'Sandbox';

export type ConnectorAuthMethod = 'service account' | 'OAuth' | 'API key stored in vault';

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
  process: ProcessScope;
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
  process: ProcessScope;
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
  process: ProcessScope;
  steps: string[];
  reportsTo: string;
  reportsToRole: string;
  reportsToPersonId?: string;
  state: 'Live' | 'Designed';
  isShared?: boolean;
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
  | 'Supply chain and inventory'
  | 'Data platforms'
  | 'Work and documents'
  | 'Banking and payments';

export type NativeConnectorStatus =
  | 'In the demo'
  | 'Live sandbox'
  | 'Native connector'
  | 'Planned'
  | 'On request';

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


