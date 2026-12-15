/**
 * The flow editor's "Objects" list (Rohan 15.1, with Kiran 14.4 on which digital employees may be
 * used). Pure data and functions: the canvas (src/components/s2p/flowEditor/) reads the groups,
 * drops an object with `createFromObject`, and filters with `searchObjects`.
 *
 * Names in `name` and `description` are shown to the person. Everything else is data.
 */
import { CASE_TYPE_LABELS } from './access/caseTypeLabels';
import { DEFAULT_TIME_LIMIT_HOURS } from './access/routing';
import { ROLES, ROLES_BY_ID } from './access/roles';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { AUTHORITY_ROWS } from './access/authority';
import { S2P_DUTY_DECISION_LIMIT, S2P_STAGE_NAMES } from './s2pFlowData';
import { S2P_STORY } from './s2pStory';
import type {
  FlowFieldValue,
  FlowObjectKind,
  PeopleOnlyAction,
  S2PNodeKind,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
} from './s2pStageWorkflows';
import type { CaseType } from '../types/access';
import type { DigitalEmployeeProfile } from '../types/console';

// ---------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------

export type FlowObjectGroupId =
  | 'start-end'
  | 'people'
  | 'digital'
  | 'checks'
  | 'systems'
  | 'waiting'
  | 'telling'
  | 'structure'
  | 'ready-made';

/** Rohan 15.1 "Today": used by Source to Pay now, usable straight away, or offered for later. */
export type FlowObjectToday = 'yes' | 'ready' | 'later';

/** How many arrows an object may have on one side. `max: null` means no upper limit. */
export interface ArrowCount {
  min: number;
  max: number | null;
}

export type FlowFieldInput =
  | 'text'
  | 'long-text'
  | 'role'
  | 'choice'
  | 'multi-choice'
  | 'amount'
  | 'hours'
  | 'working-days'
  | 'time'
  | 'case-type'
  | 'list'
  | 'step'
  | 'flow'
  | 'outcomes';

/** One field an object asks for when dropped (Rohan 15.1 "Fields when dropped"). */
export interface FlowObjectField {
  key: string;
  label: string;
  input: FlowFieldInput;
  /** "node": the value is the node property named `key`; "fields": it is `node.fields[key]`. */
  store: 'node' | 'fields';
  options?: readonly string[];
  required?: boolean;
  /** Filled in from data and not editable here (a digital employee's "Runs under"). */
  readOnly?: boolean;
}

/** One object of a ready-made group, placed relative to the drop point. */
export interface FlowTemplatePart {
  key: string;
  objectId: string;
  /** Used when `objectId` is a digital employee that is not available. */
  fallbackObjectId?: string;
  dx: number;
  dy: number;
  title?: string;
  overrides?: Partial<S2PStageNode>;
  fieldOverrides?: Record<string, FlowFieldValue>;
  /** A "Time limit" or "Control marker" attached to another part instead of wired. */
  attachTo?: string;
}

export interface FlowTemplateArrow {
  from: string;
  to: string;
  outcome?: string;
  label?: string;
}

export interface FlowTemplate {
  parts: FlowTemplatePart[];
  arrows: FlowTemplateArrow[];
}

export interface FlowObject {
  id: string;
  group: FlowObjectGroupId;
  /** Shown name, in quotes in Rohan 15.1. */
  name: string;
  /** One line, shown under the name. */
  description: string;
  objectKind: FlowObjectKind;
  nodeKind: S2PNodeKind;
  /** A lucide-react icon name. */
  icon: string;
  defaultTitle: string;
  /** Node properties set when dropped. */
  defaults: Partial<S2PStageNode>;
  /** Values of the object's other fields, kept in `node.fields`. */
  fieldDefaults: Record<string, FlowFieldValue>;
  fields: FlowObjectField[];
  /** The outcomes of a decision, check or wait, each needing exactly one arrow (V7). */
  outcomes?: string[];
  arrowsIn: ArrowCount;
  arrowsOut: ArrowCount;
  /** Attached to a decision or a step instead of wired (Time limit, Control marker). */
  attaches?: 'decision' | 'step';
  /** A container or annotation (Stage, Ongoing work, Note) that needs no arrows (V3). */
  freeStanding?: boolean;
  today: FlowObjectToday;
  /** The steps of Source to Pay that use it today, as Rohan lists them. */
  usedAt?: string;
  /** False when it cannot be dropped; `unavailableReason` says why. */
  available: boolean;
  unavailableReason?: string;
  keywords: string[];
  // Digital employees
  employeeId?: string;
  runsUnderRole?: string;
  /** The stages (1 to 6) the digital employee works in. */
  fitsStageIndexes?: number[];
  raisesCaseTypes?: CaseType[];
  /** "live" or "designed" in the catalogue (Kiran 14.1). */
  catalogueState?: 'live' | 'designed';
  // System actions
  systemKind?: string;
  // Ready-made groups
  template?: FlowTemplate;
}

export interface FlowObjectGroup {
  id: FlowObjectGroupId;
  name: string;
  /** Objects that can be dropped. */
  objects: FlowObject[];
  /** Shown greyed below a divider, cannot be dropped; each carries its reason. */
  unavailable: FlowObject[];
  /** Heading above `unavailable`, when the group has one. */
  unavailableHeading?: string;
}

/** A system the workspace has connected (a `SystemConnector` from Integrations fits). */
export interface FlowConnectedSystem {
  kind: string;
  name: string;
  status: string;
}

export interface FlowObjectContext {
  /** Sofia's enabled state (Kiran 14.5): true when the Admin has enabled it for the organisation. */
  isEnabled: (employeeId: string) => boolean;
  /** The workspace's connected systems. */
  connectedSystems: readonly FlowConnectedSystem[];
  /** Shown in "Not enabled for {organisation}". Defaults to "Norvik". */
  organisationName?: string;
  /** The stage being edited: used for step codes and the stage a digital employee may be dropped in. */
  workflow?: S2PStageWorkflow;
  /** Id maker, for tests. Ids must start with "node-" (see `savedVersionsMatchProcess`). */
  newId?: (prefix: 'node' | 'c') => string;
}

export interface CreatedObjects {
  nodes: S2PStageNode[];
  connectors: S2PStageConnector[];
  /** Set, with nothing created, when the object cannot be dropped there. */
  refused?: string;
}

// ---------------------------------------------------------------------------------------------
// Shared values
// ---------------------------------------------------------------------------------------------

export const DEFAULT_ORGANISATION_NAME = 'Norvik';

export const FLOW_OBJECT_GROUP_NAMES: Readonly<Record<FlowObjectGroupId, string>> = {
  'start-end': 'Start and end',
  people: 'Work done by people',
  // Iris FE-06 names this group "Digital employees" (she owns wording); Rohan's heading is longer.
  digital: 'Digital employees',
  checks: 'Checks and rules',
  systems: 'System actions',
  waiting: 'Waiting and time',
  telling: 'Telling people',
  structure: 'Structure',
  'ready-made': 'Ready-made groups',
};

export const FLOW_OBJECT_GROUP_ORDER: readonly FlowObjectGroupId[] = [
  'start-end',
  'people',
  'digital',
  'checks',
  'systems',
  'waiting',
  'telling',
  'structure',
  'ready-made',
];

/** Statuses of a connector that count as connected. */
const CONNECTED_STATUSES = new Set(['Connected', 'Degraded']);

const orgName = (ctx: Pick<FlowObjectContext, 'organisationName'>) => ctx.organisationName ?? DEFAULT_ORGANISATION_NAME;

/** "Not enabled for Norvik" */
export const notEnabledHeading = (ctx: Pick<FlowObjectContext, 'organisationName'>): string => `Not enabled for ${orgName(ctx)}`;

/** The roles a step may name: every role that works in Source to Pay (Admin, Auditor and Platform engineer do not). */
export const FLOW_ROLE_NAMES: readonly string[] = ROLES.filter(
  (r) => r.id !== 'admin' && r.id !== 'auditor' && r.id !== 'platform-engineer'
).map((r) => r.name);

const roleName = (id: keyof typeof ROLES_BY_ID) => ROLES_BY_ID[id].name;

const START_TRIGGERS = ['A person raises a request', 'A document arrives', 'On a schedule'] as const;
const WAIT_EVENTS = ['goods receipt recorded', 'supplier replies', 'payment run date', 'refund received'] as const;
const LIMIT_NAMES = ['buyer limit', 'payment run limit'] as const;
const SECOND_APPROVAL_WHEN = ['always', 'above an amount', 'when a flag is set'] as const;
const DUPLICATE_FIELDS = ['supplier', 'invoice number', 'amount', 'purchase order'] as const;
const SCHEDULE_EVERY = ['day', 'week', 'month'] as const;

const any = (min: number): ArrowCount => ({ min, max: null });
const exactly = (n: number): ArrowCount => ({ min: n, max: n });
const NONE: ArrowCount = { min: 0, max: 0 };

// ---------------------------------------------------------------------------------------------
// Fixed objects: groups 1, 2, 4, 6, 7 and 8
// ---------------------------------------------------------------------------------------------

type FixedObject = Omit<FlowObject, 'available' | 'unavailableReason' | 'keywords' | 'defaults' | 'fieldDefaults'> & {
  keywords?: string[];
  defaults?: Partial<S2PStageNode>;
  fieldDefaults?: Record<string, FlowFieldValue>;
};

const titleField: FlowObjectField = { key: 'title', label: 'Title', input: 'text', store: 'node', required: true };

const FIXED_OBJECTS: FixedObject[] = [
  // Group 1. Start and end
  {
    id: 'start',
    group: 'start-end',
    name: 'Start',
    description: 'Where the flow begins. One per flow.',
    objectKind: 'start',
    nodeKind: 'start',
    icon: 'Play',
    defaultTitle: 'Start',
    fields: [
      { key: 'trigger', label: 'Trigger', input: 'choice', store: 'fields', options: START_TRIGGERS, required: true },
      { key: 'scheduleTime', label: 'Time', input: 'time', store: 'fields' },
    ],
    fieldDefaults: { trigger: START_TRIGGERS[0] },
    arrowsIn: NONE,
    arrowsOut: exactly(1),
    today: 'yes',
    keywords: ['begin', 'trigger'],
  },
  {
    id: 'end',
    group: 'start-end',
    name: 'End',
    description: 'Where a path finishes.',
    objectKind: 'end',
    nodeKind: 'end',
    icon: 'Flag',
    defaultTitle: 'Paid',
    fields: [{ key: 'title', label: 'Result label', input: 'text', store: 'node', required: true }],
    arrowsIn: any(1),
    arrowsOut: NONE,
    today: 'yes',
    keywords: ['finish', 'result', 'paid', 'returned', 'cancelled'],
  },
  {
    id: 'stage',
    group: 'start-end',
    name: 'Stage',
    description: 'A named band that groups steps.',
    objectKind: 'stage',
    nodeKind: 'structure',
    icon: 'Rows3',
    defaultTitle: 'New stage',
    fields: [
      { key: 'title', label: 'Name', input: 'text', store: 'node', required: true },
      { key: 'order', label: 'Order number', input: 'text', store: 'fields', required: true },
    ],
    arrowsIn: NONE,
    arrowsOut: NONE,
    freeStanding: true,
    today: 'yes',
    keywords: ['band', 'lane', 'group', ...S2P_STAGE_NAMES.map((n) => n.toLowerCase())],
  },

  // Group 2. Work done by people
  {
    id: 'person',
    group: 'people',
    name: 'Step by a person',
    description: 'A person does something that is not a decision.',
    objectKind: 'person',
    nodeKind: 'process',
    icon: 'User',
    defaultTitle: 'New step',
    defaults: { performedBy: 'Person', authorityLabel: 'May do alone' },
    fields: [
      titleField,
      { key: 'performerName', label: 'Role', input: 'role', store: 'node', required: true },
      { key: 'systemName', label: 'System used', input: 'text', store: 'node' },
      { key: 'reads', label: 'What it reads', input: 'text', store: 'node' },
      { key: 'produces', label: 'What it produces', input: 'text', store: 'node' },
    ],
    arrowsIn: any(1),
    arrowsOut: exactly(1),
    today: 'yes',
    usedAt: '1.1, 1.2, 2.6, 3.2, 4.1, 6.1, 6.4',
    keywords: ['manual', 'task', 'human', 'role'],
  },
  {
    id: 'approval-gate',
    group: 'people',
    name: 'Decision by a person',
    description: 'A role chooses an outcome. Raises a case in the Inbox.',
    objectKind: 'approval-gate',
    nodeKind: 'approval',
    icon: 'Gavel',
    defaultTitle: 'Approve this?',
    defaults: { authorityLabel: 'Decision made here', slaHours: DEFAULT_TIME_LIMIT_HOURS, escalateAfterHours: DEFAULT_TIME_LIMIT_HOURS },
    fields: [
      { key: 'title', label: 'Title, as a question', input: 'text', store: 'node', required: true },
      { key: 'approver', label: 'Deciding role', input: 'role', store: 'node', required: true },
      { key: 'caseType', label: 'Case type', input: 'case-type', store: 'node', required: true },
      { key: 'amountFrom', label: 'Amount limit from', input: 'amount', store: 'fields' },
      { key: 'amountTo', label: 'Amount limit to', input: 'amount', store: 'fields' },
      { key: 'slaHours', label: 'Time limit in hours', input: 'hours', store: 'node', required: true },
      { key: 'secondApproverRole', label: 'Second approver role (optional)', input: 'role', store: 'node' },
      { key: 'outcomes', label: 'Outcome labels', input: 'outcomes', store: 'node', required: true },
    ],
    outcomes: ['approved', 'returned'],
    arrowsIn: any(1),
    arrowsOut: any(2),
    today: 'yes',
    usedAt: '1.3, 2.2, 2.7, 2.9, 3.1, 5.3, 5.4, 6.2',
    keywords: ['approve', 'approval', 'gate', 'case', 'inbox', 'decide'],
  },
  {
    id: 'second-approval',
    group: 'people',
    name: 'Second approval',
    description: 'A second role must agree after the first.',
    objectKind: 'second-approval',
    nodeKind: 'approval',
    icon: 'UserCheck',
    defaultTitle: 'Second approval',
    defaults: { authorityLabel: 'Decision made here', slaHours: DEFAULT_TIME_LIMIT_HOURS },
    fields: [
      titleField,
      { key: 'approver', label: 'Role', input: 'role', store: 'node', required: true },
      { key: 'when', label: 'When it applies', input: 'choice', store: 'fields', options: SECOND_APPROVAL_WHEN, required: true },
      { key: 'aboveAmount', label: 'Above this amount', input: 'amount', store: 'fields' },
    ],
    fieldDefaults: { when: SECOND_APPROVAL_WHEN[0] },
    outcomes: ['approved', 'returned'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: '2.9, 6.2',
    keywords: ['four eyes', 'second approver', 'dual'],
  },
  {
    id: 'callback-check',
    group: 'people',
    name: 'Call-back check',
    description: 'A person phones a number on record and records who they spoke to.',
    objectKind: 'callback-check',
    nodeKind: 'check',
    icon: 'PhoneCall',
    defaultTitle: 'Call back on a known number',
    defaults: { performedBy: 'Person' },
    fields: [
      titleField,
      { key: 'performerName', label: 'Role', input: 'role', store: 'node', required: true },
      { key: 'verifies', label: 'What is being verified', input: 'text', store: 'fields', required: true },
    ],
    fieldDefaults: { verifies: 'Bank account' },
    outcomes: ['confirmed', 'not confirmed'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: 'inside 2.7 and 2.9',
    keywords: ['phone', 'verify', 'bank', 'call'],
  },
  {
    id: 'external',
    group: 'people',
    name: 'Step by an outside party',
    description: 'A supplier, bank, customs broker or carrier does something.',
    objectKind: 'external',
    nodeKind: 'process',
    icon: 'Building2',
    defaultTitle: 'Supplier sends documents',
    defaults: { performedBy: 'External', performerName: 'Supplier' },
    fields: [
      titleField,
      { key: 'performerName', label: 'Party', input: 'choice', store: 'node', options: ['Supplier', 'Bank', 'Customs broker', 'Carrier'], required: true },
      { key: 'expected', label: 'What is expected', input: 'text', store: 'fields', required: true },
      { key: 'timeLimitDays', label: 'Time limit in working days', input: 'working-days', store: 'fields', required: true },
    ],
    outcomes: ['received', 'not received in time'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: '2.4',
    keywords: ['supplier', 'bank', 'broker', 'carrier', 'third party', 'outside'],
  },

  // Group 4. Checks and rules
  {
    id: 'condition',
    group: 'checks',
    name: 'Condition',
    description: 'Splits the path on a fact.',
    objectKind: 'condition',
    nodeKind: 'decision',
    icon: 'Split',
    defaultTitle: 'Is this true?',
    defaults: { yesLabel: 'Yes', noLabel: 'No' },
    fields: [
      titleField,
      { key: 'conditionField', label: 'Field', input: 'text', store: 'fields', required: true },
      { key: 'comparison', label: 'Comparison', input: 'choice', store: 'fields', options: ['>', '>=', '<', '<=', '=', '!=', 'contains'], required: true },
      { key: 'value', label: 'Value', input: 'text', store: 'fields', required: true },
      { key: 'yesLabel', label: 'First label', input: 'text', store: 'node', required: true },
      { key: 'noLabel', label: 'Second label', input: 'text', store: 'node', required: true },
    ],
    outcomes: ['Yes', 'No'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    keywords: ['if', 'branch', 'rule', 'split'],
  },
  {
    id: 'amount-limit',
    group: 'checks',
    name: 'Amount limit',
    description: 'At or under a limit one way, above it the other.',
    objectKind: 'amount-limit',
    nodeKind: 'check',
    icon: 'BadgeDollarSign',
    defaultTitle: 'Above the buyer limit?',
    defaults: { limitAmount: S2P_STORY.buyerLimit },
    fields: [
      titleField,
      { key: 'limitAmount', label: 'Amount', input: 'amount', store: 'node', required: true },
      { key: 'limitName', label: 'Which limit', input: 'choice', store: 'fields', options: LIMIT_NAMES, required: true },
    ],
    fieldDefaults: { limitName: LIMIT_NAMES[0] },
    outcomes: ['within limit', 'above limit'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: '3.1, 5.4, 6.2',
    keywords: ['money', 'threshold', 'cap', 'value'],
  },
  {
    id: 'match-check',
    group: 'checks',
    name: 'Three-way match',
    description: 'Compares purchase order, receipt and invoice.',
    objectKind: 'match-check',
    nodeKind: 'check',
    icon: 'ListChecks',
    defaultTitle: 'Three-way match',
    fields: [
      titleField,
      { key: 'toleranceAmount', label: 'Tolerance in $', input: 'amount', store: 'fields', required: true },
      { key: 'tolerancePercent', label: 'Tolerance in %', input: 'text', store: 'fields', required: true },
      { key: 'whicheverLower', label: 'Whichever is lower', input: 'choice', store: 'fields', options: ['yes', 'no'] },
    ],
    fieldDefaults: { whicheverLower: 'yes' },
    outcomes: ['matched', 'not matched', 'waiting for a receipt'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(3),
    today: 'yes',
    usedAt: '5.2',
    keywords: ['match', 'invoice', 'receipt', 'purchase order', 'tolerance'],
  },
  {
    id: 'duplicate-check',
    group: 'checks',
    name: 'Duplicate check',
    description: 'Looks for the same supplier, number, amount and purchase order.',
    objectKind: 'duplicate-check',
    nodeKind: 'check',
    icon: 'CopyCheck',
    defaultTitle: 'Duplicate check',
    fields: [
      titleField,
      { key: 'matchFields', label: 'Fields that must match', input: 'multi-choice', store: 'fields', options: DUPLICATE_FIELDS, required: true },
    ],
    fieldDefaults: { matchFields: [...DUPLICATE_FIELDS] },
    outcomes: ['no duplicate', 'exact duplicate', 'likely duplicate'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(3),
    today: 'yes',
    usedAt: '5.1',
    keywords: ['duplicate', 'invoice', 'twice'],
  },
  {
    id: 'screening-check',
    group: 'checks',
    name: 'Screening check',
    description: 'Sanctions and denied-party screening of a supplier or a bank.',
    objectKind: 'screening-check',
    nodeKind: 'check',
    icon: 'ShieldCheck',
    defaultTitle: 'Screen the supplier',
    fields: [titleField, { key: 'screens', label: 'What is screened', input: 'choice', store: 'fields', options: ['Supplier', 'Bank'], required: true }],
    fieldDefaults: { screens: 'Supplier' },
    outcomes: ['no hits', 'hit'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: '2.5, 2.8',
    keywords: ['sanctions', 'denied party', 'watchlist', 'screen'],
  },
  {
    id: 'evidence-gate',
    group: 'checks',
    name: 'Evidence gate',
    description: 'Holds the path until named documents are on the case.',
    objectKind: 'evidence-gate',
    nodeKind: 'check',
    icon: 'FileCheck',
    defaultTitle: 'Wait for the documents',
    fields: [titleField, { key: 'documents', label: 'Documents required', input: 'list', store: 'fields', required: true }],
    fieldDefaults: { documents: [] },
    outcomes: ['complete', 'still missing after the time limit'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: '5.4',
    keywords: ['documents', 'evidence', 'proof', 'origin'],
  },
  {
    id: 'sod-check',
    group: 'checks',
    name: 'Conflict check',
    description: 'Stops the same person preparing and approving.',
    objectKind: 'sod-check',
    nodeKind: 'check',
    icon: 'Scale',
    defaultTitle: 'Different people?',
    fields: [
      titleField,
      { key: 'firstStep', label: 'First step', input: 'step', store: 'fields', required: true },
      { key: 'secondStep', label: 'Second step', input: 'step', store: 'fields', required: true },
    ],
    outcomes: ['different people', 'same person'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'ready',
    keywords: ['segregation of duties', 'conflict', 'same person'],
  },

  // Group 6. Waiting and time
  {
    id: 'wait-event',
    group: 'waiting',
    name: 'Wait for an event',
    description: 'Holds until something happens.',
    objectKind: 'wait-event',
    nodeKind: 'wait',
    icon: 'Hourglass',
    defaultTitle: 'Wait for the goods receipt',
    fields: [
      titleField,
      { key: 'event', label: 'Event', input: 'choice', store: 'fields', options: WAIT_EVENTS, required: true },
      { key: 'timeLimitDays', label: 'Time limit in working days', input: 'working-days', store: 'fields', required: true },
    ],
    fieldDefaults: { event: WAIT_EVENTS[0] },
    outcomes: ['happened', 'not within the time limit'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: '5.2 waiting for a receipt, 5.4 waiting for refund',
    keywords: ['wait', 'event', 'receipt', 'refund', 'reply'],
  },
  {
    id: 'wait-time',
    group: 'waiting',
    name: 'Wait for a time',
    description: 'Holds for a period or until a date.',
    objectKind: 'wait-time',
    nodeKind: 'wait',
    icon: 'Timer',
    defaultTitle: 'Wait until the invoice due date',
    fields: [
      titleField,
      { key: 'workingDays', label: 'Working days', input: 'working-days', store: 'fields' },
      { key: 'untilDate', label: 'Or until a date field', input: 'text', store: 'fields' },
    ],
    fieldDefaults: { untilDate: 'invoice due date' },
    arrowsIn: exactly(1),
    arrowsOut: exactly(1),
    today: 'yes',
    usedAt: 'invoice due date',
    keywords: ['delay', 'due date', 'pause'],
  },
  {
    id: 'time-limit',
    group: 'waiting',
    name: 'Time limit',
    description: 'What happens when nobody decides in time.',
    objectKind: 'time-limit',
    nodeKind: 'wait',
    icon: 'AlarmClock',
    defaultTitle: 'Time limit',
    defaults: { slaHours: DEFAULT_TIME_LIMIT_HOURS },
    fields: [
      { key: 'slaHours', label: 'Hours', input: 'hours', store: 'node', required: true },
      { key: 'goesTo', label: 'Goes to', input: 'role', store: 'fields', required: true },
    ],
    fieldDefaults: { goesTo: 'the role above' },
    arrowsIn: NONE,
    arrowsOut: exactly(1),
    attaches: 'decision',
    today: 'yes',
    keywords: ['escalate', 'sla', 'overdue', 'deadline'],
  },
  {
    id: 'schedule',
    group: 'waiting',
    name: 'Schedule',
    description: 'Runs a path on a calendar.',
    objectKind: 'schedule',
    nodeKind: 'wait',
    icon: 'CalendarClock',
    defaultTitle: 'Every Friday',
    fields: [
      titleField,
      { key: 'every', label: 'Every', input: 'choice', store: 'fields', options: SCHEDULE_EVERY, required: true },
      { key: 'day', label: 'Day', input: 'text', store: 'fields' },
      { key: 'time', label: 'Time', input: 'time', store: 'fields', required: true },
    ],
    fieldDefaults: { every: 'week', day: 'Friday' },
    arrowsIn: NONE,
    arrowsOut: exactly(1),
    today: 'yes',
    usedAt: 'weekly re-screening 2.8, Friday payment run',
    keywords: ['calendar', 'weekly', 'daily', 'monthly', 'recurring'],
  },

  // Group 7. Telling people
  {
    id: 'inform',
    group: 'telling',
    name: 'Inform a role',
    description: 'Puts a "For information" item in a role\'s Inbox. Needs no action.',
    objectKind: 'inform',
    nodeKind: 'message',
    icon: 'Info',
    defaultTitle: 'Inform the role',
    fields: [
      { key: 'performerName', label: 'Role', input: 'role', store: 'node', required: true },
      { key: 'message', label: 'Message', input: 'long-text', store: 'fields', required: true },
    ],
    arrowsIn: exactly(1),
    arrowsOut: exactly(1),
    today: 'yes',
    keywords: ['notify', 'tell', 'inbox', 'information', 'fyi'],
  },
  {
    id: 'request',
    group: 'telling',
    name: 'Request to a role',
    description: 'Asks a role to do one thing and mark it done.',
    objectKind: 'request',
    nodeKind: 'message',
    icon: 'ClipboardList',
    defaultTitle: 'Ask the role',
    defaults: { slaHours: DEFAULT_TIME_LIMIT_HOURS },
    fields: [
      { key: 'performerName', label: 'Role', input: 'role', store: 'node', required: true },
      { key: 'title', label: 'Text', input: 'long-text', store: 'node', required: true },
      { key: 'slaHours', label: 'Due in hours', input: 'hours', store: 'node', required: true },
    ],
    outcomes: ['done', 'cannot'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: 'receipt for PO-4478',
    keywords: ['ask', 'task', 'inbox', 'badge'],
  },
  {
    id: 'notify-external',
    group: 'telling',
    name: 'Message to an outside party',
    description: 'Sends an email or portal message to a supplier or broker.',
    objectKind: 'notify-external',
    nodeKind: 'message',
    icon: 'Mail',
    defaultTitle: 'Message the supplier',
    defaults: { performerName: 'Supplier' },
    fields: [
      { key: 'performerName', label: 'Party', input: 'choice', store: 'node', options: ['Supplier', 'Customs broker', 'Bank', 'Carrier'], required: true },
      { key: 'template', label: 'Template', input: 'text', store: 'fields', required: true },
    ],
    arrowsIn: exactly(1),
    arrowsOut: exactly(1),
    today: 'yes',
    keywords: ['email', 'portal', 'supplier', 'broker', 'send'],
  },

  // Group 8. Structure
  {
    id: 'branch',
    group: 'structure',
    name: 'Branch',
    description: 'Marks an optional group of steps that only some items pass through.',
    objectKind: 'branch',
    nodeKind: 'structure',
    icon: 'GitFork',
    defaultTitle: 'Only for a new supplier or a new price',
    fields: [{ key: 'title', label: 'Label', input: 'text', store: 'node', required: true }],
    outcomes: ['into the branch', 'past it'],
    arrowsIn: exactly(1),
    arrowsOut: exactly(2),
    today: 'yes',
    usedAt: 'stage 2',
    keywords: ['optional', 'skip', 'path'],
  },
  {
    id: 'parallel',
    group: 'structure',
    name: 'Do at the same time',
    description: 'Splits into paths that all run, then joins.',
    objectKind: 'parallel',
    nodeKind: 'structure',
    icon: 'Columns3',
    defaultTitle: 'At the same time',
    fields: [],
    arrowsIn: exactly(1),
    arrowsOut: any(2),
    today: 'ready',
    usedAt: '2.3 and 2.4',
    keywords: ['parallel', 'split', 'join', 'together'],
  },
  {
    id: 'subflow',
    group: 'structure',
    name: 'Sub-flow',
    description: 'A saved flow used as one step.',
    objectKind: 'subflow',
    nodeKind: 'structure',
    icon: 'Workflow',
    defaultTitle: 'Supplier bank change',
    fields: [{ key: 'flow', label: 'Which flow', input: 'flow', store: 'fields', options: ['Supplier bank change', 'Duty refund claim'], required: true }],
    fieldDefaults: { flow: 'Supplier bank change' },
    arrowsIn: any(1),
    arrowsOut: any(1),
    today: 'ready',
    keywords: ['reuse', 'nested', 'flow'],
  },
  {
    id: 'ongoing',
    group: 'structure',
    name: 'Ongoing work',
    description: 'Steps that run on a schedule, off the path of one purchase.',
    objectKind: 'ongoing',
    nodeKind: 'structure',
    icon: 'Repeat',
    defaultTitle: 'Ongoing',
    fields: [{ key: 'title', label: 'Label', input: 'text', store: 'node', required: true }],
    arrowsIn: NONE,
    arrowsOut: NONE,
    freeStanding: true,
    today: 'yes',
    usedAt: '2.8, 2.9',
    keywords: ['recurring', 'upkeep', 'group'],
  },
  {
    id: 'note',
    group: 'structure',
    name: 'Note',
    description: 'Free text on the canvas.',
    objectKind: 'note',
    nodeKind: 'note',
    icon: 'StickyNote',
    defaultTitle: 'Note',
    fields: [{ key: 'description', label: 'Text', input: 'long-text', store: 'node', required: true }],
    arrowsIn: NONE,
    arrowsOut: NONE,
    freeStanding: true,
    today: 'yes',
    keywords: ['comment', 'annotation', 'text', 'sticky'],
  },
  {
    id: 'control',
    group: 'structure',
    name: 'Control marker',
    description: 'A small tag on a step that names the control it provides.',
    objectKind: 'control',
    nodeKind: 'structure',
    icon: 'BadgeCheck',
    defaultTitle: 'Control',
    fields: [{ key: 'controlName', label: 'Control name', input: 'text', store: 'fields', required: true }],
    arrowsIn: NONE,
    arrowsOut: NONE,
    attaches: 'step',
    today: 'yes',
    usedAt: '1.3, 2.7, 2.9, 3.1, 5.2, 6.2',
    keywords: ['control', 'audit', 'tag'],
  },
];

// ---------------------------------------------------------------------------------------------
// Group 5. System actions (from the workspace's connected systems)
// ---------------------------------------------------------------------------------------------

interface SystemObjectSpec {
  id: string;
  name: string;
  description: string;
  systemKind: string;
  defaultSystemName: string;
  systemAction: string;
  icon: string;
  defaultTitle: string;
  fields: FlowObjectField[];
  fieldDefaults?: Record<string, FlowFieldValue>;
  peopleOnlyAction?: PeopleOnlyAction;
  usedAt?: string;
  keywords: string[];
}

/** Rohan 15.1 group 5. `systemKind` is the connector kind on Integrations. */
const SYSTEM_OBJECTS: SystemObjectSpec[] = [
  {
    id: 'system-erp-read',
    name: 'ERP: read',
    description: 'Read suppliers, purchase orders, receipts, invoices.',
    systemKind: 'ERP',
    defaultSystemName: 'Norvik ERP',
    systemAction: 'read',
    icon: 'Database',
    defaultTitle: 'Read from the ERP',
    fields: [{ key: 'action', label: 'What is read', input: 'choice', store: 'node', options: ['Suppliers', 'Purchase orders', 'Receipts', 'Invoices'], required: true }],
    keywords: ['erp', 'read', 'ledger', 'odoo'],
  },
  {
    id: 'system-erp-write',
    name: 'ERP: write',
    description: 'Create a draft purchase order, post an invoice, schedule a payment, update a supplier.',
    systemKind: 'ERP',
    defaultSystemName: 'Norvik ERP',
    systemAction: 'write',
    icon: 'DatabaseZap',
    defaultTitle: 'Write to the ERP',
    fields: [
      {
        key: 'action',
        label: 'What is written',
        input: 'choice',
        store: 'node',
        options: ['Create a draft purchase order', 'Post an invoice', 'Schedule a payment', 'Update a supplier record'],
        required: true,
      },
    ],
    keywords: ['erp', 'write', 'post', 'create', 'update', 'ledger'],
  },
  {
    id: 'system-supplier-portal',
    name: 'Supplier portal',
    description: 'Send a form, collect documents, receive an invoice.',
    systemKind: 'supplier portal',
    defaultSystemName: 'Supplier portal',
    systemAction: 'exchange',
    icon: 'Globe',
    defaultTitle: 'Send the supplier form',
    fields: [{ key: 'action', label: 'Form or document', input: 'text', store: 'node', required: true }],
    keywords: ['portal', 'supplier', 'form', 'documents', 'invoice'],
  },
  {
    id: 'system-e-signature',
    name: 'E-signature',
    description: 'Send an agreement to sign, record the signature.',
    systemKind: 'e-sign',
    defaultSystemName: 'Agreement signing',
    systemAction: 'sign',
    icon: 'PenLine',
    defaultTitle: 'Send the agreement to sign',
    fields: [
      { key: 'action', label: 'Document', input: 'text', store: 'node', required: true },
      { key: 'signers', label: 'Signers', input: 'list', store: 'fields', required: true },
    ],
    usedAt: '2.6',
    keywords: ['sign', 'contract', 'agreement', 'signature'],
  },
  {
    id: 'system-bank-status',
    name: 'Bank: status',
    description: 'Record payment sent, returned or account validated.',
    systemKind: 'bank',
    defaultSystemName: 'Bank gateway',
    systemAction: 'status',
    icon: 'Landmark',
    defaultTitle: 'Record payment status',
    fields: [],
    usedAt: '6.3',
    keywords: ['bank', 'status', 'returned', 'payment'],
  },
  {
    id: 'system-bank-send-payment-file',
    name: 'Bank: send payment file',
    description: 'Send the released payment file.',
    systemKind: 'bank',
    defaultSystemName: 'Bank gateway',
    systemAction: 'send-payment-file',
    icon: 'Send',
    defaultTitle: 'Send the payment file',
    fields: [],
    peopleOnlyAction: 'payment-run-release',
    usedAt: '6.3',
    keywords: ['bank', 'payment file', 'pay', 'release'],
  },
  {
    id: 'system-customs-broker',
    name: 'Customs broker',
    description: 'Read an entry summary, send a post summary correction.',
    systemKind: 'customs broker feed',
    defaultSystemName: 'Customs broker feed',
    systemAction: 'read',
    icon: 'Ship',
    defaultTitle: 'Read the entry summary',
    fields: [
      {
        key: 'systemAction',
        label: 'Which',
        input: 'choice',
        store: 'node',
        options: ['read', 'send'],
        required: true,
      },
    ],
    usedAt: '5.4',
    keywords: ['customs', 'broker', 'entry summary', 'duty', 'correction'],
  },
  {
    id: 'system-screening-service',
    name: 'Screening service',
    description: 'Sanctions screening, used by "Screening check".',
    systemKind: 'sanctions screening',
    defaultSystemName: 'Sanctions screening',
    systemAction: 'screen',
    icon: 'ScanSearch',
    defaultTitle: 'Screening service',
    fields: [],
    keywords: ['sanctions', 'screening', 'watchlist'],
  },
];

/** The connected system of a kind, if any. */
export function connectedSystemOfKind(kind: string, ctx: Pick<FlowObjectContext, 'connectedSystems'>): FlowConnectedSystem | undefined {
  const k = kind.toLowerCase();
  return ctx.connectedSystems.find((s) => s.kind.toLowerCase() === k && CONNECTED_STATUSES.has(s.status));
}

function systemObject(spec: SystemObjectSpec, ctx: FlowObjectContext): FlowObject {
  const connected = connectedSystemOfKind(spec.systemKind, ctx);
  return {
    id: spec.id,
    group: 'systems',
    name: spec.name,
    description: spec.description,
    objectKind: 'system',
    nodeKind: 'system',
    icon: spec.icon,
    defaultTitle: spec.defaultTitle,
    defaults: {
      performedBy: 'System job',
      systemKind: spec.systemKind,
      systemName: connected?.name ?? spec.defaultSystemName,
      systemAction: spec.systemAction,
      peopleOnlyAction: spec.peopleOnlyAction,
    },
    fieldDefaults: { ...(spec.fieldDefaults ?? {}) },
    fields: [titleField, ...spec.fields],
    // Rohan 15.1: one out, plus an optional "failed" arrow.
    outcomes: undefined,
    arrowsIn: any(1),
    arrowsOut: { min: 1, max: 2 },
    today: 'yes',
    usedAt: spec.usedAt,
    available: Boolean(connected),
    unavailableReason: connected ? undefined : 'Not connected',
    keywords: spec.keywords,
    systemKind: spec.systemKind,
  };
}

// ---------------------------------------------------------------------------------------------
// Group 3. Digital employees (from the roster)
// ---------------------------------------------------------------------------------------------

/** The stages (1 to 6) a roster profile works in, from its step codes ("Source to Pay 5.4"). */
export function employeeStageIndexes(profile: Pick<DigitalEmployeeProfile, 'steps'>): number[] {
  const found = new Set<number>();
  for (const step of profile.steps) {
    const m = /(\d)\.\d+/.exec(step);
    if (m) found.add(Number(m[1]));
  }
  return [...found].sort((a, b) => a - b);
}

/** The roster's flow workers: everyone with a Source to Pay step (the Supervisor oversees, it has none). */
export function flowWorkers(): DigitalEmployeeProfile[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter((p) => employeeStageIndexes(p).length > 0);
}

/** Why a digital employee cannot be dropped, or undefined when it can (Kiran 14.4). */
export function employeeUnavailableReason(profile: DigitalEmployeeProfile, ctx: FlowObjectContext): string | undefined {
  if (profile.state !== 'Live') return 'Designed, not live';
  if (!ctx.isEnabled(profile.id)) return 'Not enabled';
  return undefined;
}

export const digitalObjectId = (employeeId: string): string => `digital:${employeeId}`;

function digitalObject(profile: DigitalEmployeeProfile, ctx: FlowObjectContext): FlowObject {
  const runsUnder = ROLES_BY_ID[profile.runsUnderRoleId].name;
  const stages = employeeStageIndexes(profile);
  const reason = employeeUnavailableReason(profile, ctx);
  const raises = [...profile.raisesCaseTypes];
  return {
    id: digitalObjectId(profile.id),
    group: 'digital',
    name: profile.name,
    description: `Runs under ${runsUnder}`,
    objectKind: 'digital',
    nodeKind: 'invoke-digital',
    icon: 'Sparkles',
    defaultTitle: profile.responsibilities[0]?.replace(/\.$/, '') ?? profile.name,
    defaults: {
      performedBy: 'Digital employee',
      digitalEmployee: profile.name,
      digitalEmployeeId: profile.id,
      performerName: profile.name,
      runsUnderRole: runsUnder,
      // Rohan 15.4 point 5: placing it on a step starts it in proposes only.
      mode: 'proposes-only',
      authorityLabel: 'May do alone',
      approver: raises.length > 0 ? runsUnder : undefined,
      caseType: raises[0],
    },
    fieldDefaults: {},
    fields: [
      titleField,
      { key: 'reads', label: 'What it reads', input: 'text', store: 'node' },
      { key: 'produces', label: 'What it produces', input: 'text', store: 'node' },
      {
        key: 'mode',
        label: 'Mode',
        input: 'choice',
        store: 'node',
        // Never above the digital employee's own mode.
        options: (profile.maxMode ?? profile.mode) === 'acts-within-limits' ? ['proposes-only', 'acts-within-limits'] : ['proposes-only'],
        required: true,
      },
      { key: 'mayDoAlone', label: 'May do alone', input: 'text', store: 'node' },
      { key: 'needsPersonWhen', label: 'Needs a person when', input: 'text', store: 'node' },
      { key: 'approver', label: 'Role that decides what it raises', input: 'role', store: 'node' },
      { key: 'runsUnderRole', label: 'Runs under', input: 'role', store: 'node', readOnly: true },
    ],
    arrowsIn: any(1),
    // Rohan 15.1: one for the work it completes alone, plus one to a decision when it can raise a case.
    arrowsOut: { min: 1, max: raises.length > 0 ? 2 : 1 },
    today: profile.state === 'Live' ? 'yes' : 'later',
    usedAt: profile.steps.map((s) => s.replace('Source to Pay ', '')).join(', '),
    available: !reason,
    unavailableReason: reason,
    keywords: [runsUnder.toLowerCase(), profile.department.toLowerCase(), ...stages.map((i) => S2P_STAGE_NAMES[i - 1].toLowerCase())],
    employeeId: profile.id,
    runsUnderRole: runsUnder,
    fitsStageIndexes: stages,
    raisesCaseTypes: raises,
    catalogueState: profile.state === 'Live' ? 'live' : 'designed',
  };
}

// ---------------------------------------------------------------------------------------------
// Ready-made groups
// ---------------------------------------------------------------------------------------------

/** USD: above this a payment run always needs the CFO as second approver (authority table). */
const CFO_SECOND_APPROVAL_ABOVE =
  AUTHORITY_ROWS.find((r) => r.caseType === 'payment-run-release' && r.secondApproverWhen === 'always')?.min ?? 0;

const EMP_ONBOARDING = 'emp-onboarding-assistant';
const EMP_PAYMENTS = 'emp-payment-assistant';

interface TemplateSpec {
  id: string;
  name: string;
  description: string;
  icon: string;
  template: FlowTemplate;
  keywords: string[];
}

const GAP_X = 300;
const GAP_Y = 190;

const TEMPLATES: TemplateSpec[] = [
  {
    id: 'ready-approval-above-limit',
    name: 'Approval above a limit',
    description: 'Amount limit, Decision by a person with a Time limit, Inform a role.',
    icon: 'BadgeDollarSign',
    keywords: ['approval', 'limit', 'threshold'],
    template: {
      parts: [
        { key: 'limit', objectId: 'amount-limit', dx: 0, dy: 0 },
        { key: 'decision', objectId: 'approval-gate', dx: GAP_X, dy: GAP_Y, title: 'Approve above the limit?' },
        { key: 'timer', objectId: 'time-limit', dx: GAP_X, dy: GAP_Y * 2, attachTo: 'decision' },
        { key: 'inform', objectId: 'inform', dx: GAP_X * 2, dy: GAP_Y },
      ],
      arrows: [
        { from: 'limit', to: 'decision', outcome: 'above limit' },
        { from: 'decision', to: 'inform', outcome: 'approved' },
      ],
    },
  },
  {
    id: 'ready-three-way-match',
    name: 'Three-way match with exceptions',
    description: 'Duplicate check, Three-way match, Wait for the receipt, Decision by the AP lead.',
    icon: 'ListChecks',
    keywords: ['match', 'invoice', 'exceptions', 'ap'],
    template: {
      parts: [
        { key: 'dup', objectId: 'duplicate-check', dx: 0, dy: 0 },
        { key: 'match', objectId: 'match-check', dx: GAP_X, dy: 0 },
        { key: 'wait', objectId: 'wait-event', dx: GAP_X * 2, dy: GAP_Y, fieldOverrides: { event: 'goods receipt recorded' } },
        {
          key: 'decision',
          objectId: 'approval-gate',
          dx: GAP_X * 2,
          dy: -GAP_Y,
          title: 'Decide the match exception',
          overrides: { approver: roleName('ap-lead'), caseType: 'invoice-match-exception' },
        },
      ],
      arrows: [
        { from: 'dup', to: 'match', outcome: 'no duplicate' },
        { from: 'match', to: 'decision', outcome: 'not matched' },
        { from: 'match', to: 'wait', outcome: 'waiting for a receipt' },
        { from: 'wait', to: 'match', outcome: 'happened', label: 'receipt recorded' },
      ],
    },
  },
  {
    id: 'ready-supplier-bank-change',
    name: 'Supplier bank change',
    description: 'Digital employee step, Call-back check, Decision by a person, Second approval, ERP: write.',
    icon: 'Landmark',
    keywords: ['bank', 'supplier', 'change', 'call-back'],
    template: {
      parts: [
        {
          key: 'prepare',
          objectId: digitalObjectId(EMP_ONBOARDING),
          fallbackObjectId: 'person',
          dx: 0,
          dy: 0,
          title: 'Prepare the bank detail change',
          overrides: { caseType: 'supplier-bank-change', performerName: roleName('supplier-master-lead') },
        },
        { key: 'callback', objectId: 'callback-check', dx: GAP_X, dy: 0, overrides: { performerName: roleName('supplier-master-lead') } },
        {
          key: 'decision',
          objectId: 'approval-gate',
          dx: GAP_X * 2,
          dy: 0,
          title: 'Approve the new bank details?',
          overrides: { approver: roleName('supplier-master-lead'), caseType: 'supplier-bank-change', peopleOnlyAction: 'supplier-bank-change' },
        },
        { key: 'second', objectId: 'second-approval', dx: GAP_X * 3, dy: 0, overrides: { approver: roleName('controller') } },
        {
          key: 'write',
          objectId: 'system-erp-write',
          dx: GAP_X * 4,
          dy: 0,
          title: 'Update the bank details in the ERP',
          overrides: { action: 'Update a supplier record', peopleOnlyAction: 'supplier-bank-change' },
        },
      ],
      arrows: [
        { from: 'prepare', to: 'callback' },
        { from: 'callback', to: 'decision', outcome: 'confirmed' },
        { from: 'decision', to: 'second', outcome: 'approved' },
        { from: 'second', to: 'write', outcome: 'approved' },
      ],
    },
  },
  {
    id: 'ready-new-supplier',
    name: 'New supplier',
    description: 'Supplier portal, Step by the supplier, Screening check, Call-back check, Decision by a person, ERP: write.',
    icon: 'Building2',
    keywords: ['onboarding', 'supplier', 'activation', 'new'],
    template: {
      parts: [
        { key: 'portal', objectId: 'system-supplier-portal', dx: 0, dy: 0, overrides: { action: 'Risk and origin form' } },
        { key: 'supplier', objectId: 'external', dx: GAP_X, dy: 0, title: 'Supplier completes the form', fieldOverrides: { expected: 'Completed form and documents' } },
        { key: 'screen', objectId: 'screening-check', dx: GAP_X * 2, dy: 0 },
        { key: 'callback', objectId: 'callback-check', dx: GAP_X * 3, dy: 0, overrides: { performerName: roleName('supplier-master-lead') } },
        {
          key: 'decision',
          objectId: 'approval-gate',
          dx: GAP_X * 4,
          dy: 0,
          title: 'Activate the supplier?',
          overrides: { approver: roleName('supplier-master-lead'), caseType: 'supplier-activation', peopleOnlyAction: 'supplier-activation' },
        },
        {
          key: 'write',
          objectId: 'system-erp-write',
          dx: GAP_X * 5,
          dy: 0,
          title: 'Activate the supplier in the ERP',
          overrides: { action: 'Update a supplier record', peopleOnlyAction: 'supplier-activation' },
        },
      ],
      arrows: [
        { from: 'portal', to: 'supplier' },
        { from: 'supplier', to: 'screen', outcome: 'received' },
        { from: 'screen', to: 'callback', outcome: 'no hits' },
        { from: 'callback', to: 'decision', outcome: 'confirmed' },
        { from: 'decision', to: 'write', outcome: 'approved' },
      ],
    },
  },
  {
    id: 'ready-payment-run',
    name: 'Payment run',
    description: 'Schedule, proposal, Decision by a person, Second approval, Bank: send payment file, Bank: status.',
    icon: 'Send',
    keywords: ['payment', 'run', 'bank', 'release', 'friday'],
    template: {
      parts: [
        { key: 'schedule', objectId: 'schedule', dx: 0, dy: 0 },
        {
          key: 'proposal',
          objectId: digitalObjectId(EMP_PAYMENTS),
          fallbackObjectId: 'person',
          dx: GAP_X,
          dy: 0,
          title: 'Prepare the payment proposal',
          overrides: { performerName: roleName('ap-lead'), caseType: 'payment-run-release' },
        },
        {
          key: 'release',
          objectId: 'approval-gate',
          dx: GAP_X * 2,
          dy: 0,
          title: 'Release the payment run?',
          overrides: { approver: roleName('controller'), caseType: 'payment-run-release', peopleOnlyAction: 'payment-run-release', secondApproverRole: roleName('cfo') },
        },
        { key: 'second', objectId: 'second-approval', dx: GAP_X * 3, dy: 0, overrides: { approver: roleName('cfo') }, fieldOverrides: { when: 'above an amount', aboveAmount: CFO_SECOND_APPROVAL_ABOVE } },
        { key: 'send', objectId: 'system-bank-send-payment-file', dx: GAP_X * 4, dy: 0 },
        { key: 'status', objectId: 'system-bank-status', dx: GAP_X * 5, dy: 0 },
      ],
      arrows: [
        { from: 'schedule', to: 'proposal' },
        { from: 'proposal', to: 'release' },
        { from: 'release', to: 'second', outcome: 'approved' },
        { from: 'second', to: 'send', outcome: 'approved' },
        { from: 'send', to: 'status' },
      ],
    },
  },
  {
    id: 'ready-duty-refund-claim',
    name: 'Duty refund claim',
    description: 'Customs broker read, Amount limit, Evidence gate, Decision by a person, Customs broker send, Wait for the refund.',
    icon: 'Ship',
    keywords: ['duty', 'refund', 'customs', 'claim', 'origin'],
    template: {
      parts: [
        { key: 'read', objectId: 'system-customs-broker', dx: 0, dy: 0, overrides: { systemAction: 'read' } },
        {
          key: 'limit',
          objectId: 'amount-limit',
          dx: GAP_X,
          dy: 0,
          title: 'Duty difference above the limit?',
          overrides: { limitAmount: S2P_DUTY_DECISION_LIMIT },
          fieldOverrides: { limitName: 'duty difference' },
        },
        { key: 'evidence', objectId: 'evidence-gate', dx: GAP_X * 2, dy: 0, fieldOverrides: { documents: ['Origin evidence'] } },
        {
          key: 'decision',
          objectId: 'approval-gate',
          dx: GAP_X * 3,
          dy: 0,
          title: 'File the duty refund claim?',
          overrides: { approver: roleName('trade-compliance-lead'), caseType: 'duty-correction' },
        },
        { key: 'send', objectId: 'system-customs-broker', dx: GAP_X * 4, dy: 0, title: 'Send the post summary correction', overrides: { systemAction: 'send' } },
        { key: 'wait', objectId: 'wait-event', dx: GAP_X * 5, dy: 0, title: 'Wait for the refund', fieldOverrides: { event: 'refund received' } },
      ],
      arrows: [
        { from: 'read', to: 'limit' },
        { from: 'limit', to: 'evidence', outcome: 'above limit' },
        { from: 'evidence', to: 'decision', outcome: 'complete' },
        { from: 'decision', to: 'send', outcome: 'approved' },
        { from: 'send', to: 'wait' },
      ],
    },
  },
];

function templateObject(spec: TemplateSpec): FlowObject {
  return {
    id: spec.id,
    group: 'ready-made',
    name: spec.name,
    description: spec.description,
    objectKind: 'subflow',
    nodeKind: 'structure',
    icon: spec.icon,
    defaultTitle: spec.name,
    defaults: {},
    fieldDefaults: {},
    fields: [],
    arrowsIn: NONE,
    arrowsOut: NONE,
    today: 'yes',
    available: true,
    keywords: spec.keywords,
    template: spec.template,
  };
}

// ---------------------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------------------

function fixedObject(o: FixedObject): FlowObject {
  return {
    ...o,
    defaults: o.defaults ?? {},
    fieldDefaults: o.fieldDefaults ?? {},
    keywords: o.keywords ?? [],
    available: true,
  };
}

/** Every object of the list for this workspace, in group order, droppable or not. */
export function allFlowObjects(ctx: FlowObjectContext): FlowObject[] {
  const fixed = FIXED_OBJECTS.map(fixedObject);
  const byGroup = (g: FlowObjectGroupId) => fixed.filter((o) => o.group === g);
  return [
    ...byGroup('start-end'),
    ...byGroup('people'),
    ...flowWorkers().map((p) => digitalObject(p, ctx)),
    ...byGroup('checks'),
    ...SYSTEM_OBJECTS.map((s) => systemObject(s, ctx)),
    ...byGroup('waiting'),
    ...byGroup('telling'),
    ...byGroup('structure'),
    ...TEMPLATES.map(templateObject),
  ];
}

/** The object with this id, droppable or not. */
export function findFlowObject(objectId: string, ctx: FlowObjectContext): FlowObject | undefined {
  return allFlowObjects(ctx).find((o) => o.id === objectId);
}

/**
 * The "Objects" list: groups in Rohan's order. Each group's `objects` can be dropped; its
 * `unavailable` ones are shown greyed below a divider with their reason. Digital employees that
 * are not enabled (or only designed) sit under "Not enabled for Norvik" (Kiran 14.4); systems
 * that are not connected read "Not connected" (Rohan 15.1 group 5).
 */
export function objectGroups(ctx: FlowObjectContext): FlowObjectGroup[] {
  const all = allFlowObjects(ctx);
  return FLOW_OBJECT_GROUP_ORDER.map((id) => {
    const inGroup = all.filter((o) => o.group === id);
    return {
      id,
      name: FLOW_OBJECT_GROUP_NAMES[id],
      objects: inGroup.filter((o) => o.available),
      unavailable: inGroup.filter((o) => !o.available),
      unavailableHeading: id === 'digital' ? notEnabledHeading(ctx) : id === 'systems' ? 'Not connected' : undefined,
    };
  });
}

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9$.%& ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Objects whose name, line, group or keywords hold every word of the query, best first: a name
 * that starts with the query, then a name that holds it, then the rest. Unavailable objects are
 * included (so a search for a disabled digital employee shows why it cannot be used).
 * An empty query returns everything in list order.
 */
export function searchObjects(query: string, ctx: FlowObjectContext): FlowObject[] {
  const all = allFlowObjects(ctx);
  const q = normalise(query);
  if (!q) return all;
  const words = q.split(' ');
  const scored: { o: FlowObject; score: number; i: number }[] = [];
  all.forEach((o, i) => {
    const name = normalise(o.name);
    const hay = normalise([o.name, o.description, FLOW_OBJECT_GROUP_NAMES[o.group], o.runsUnderRole ?? '', ...o.keywords].join(' '));
    if (!words.every((w) => hay.includes(w))) return;
    const score = name.startsWith(q) ? 0 : name.includes(q) ? 1 : words.every((w) => name.includes(w)) ? 2 : 3;
    scored.push({ o, score, i });
  });
  return scored.sort((a, b) => a.score - b.score || a.i - b.i).map((s) => s.o);
}

// ---------------------------------------------------------------------------------------------
// Dropping an object
// ---------------------------------------------------------------------------------------------

/** A copy without the keys whose value is undefined (an optional case type left unset). */
function withoutUndefined<T extends object>(o: Partial<T>): Partial<T> {
  const copy: Partial<T> = { ...o };
  for (const k in copy) {
    if (copy[k] === undefined) delete copy[k];
  }
  return copy;
}

let idCounter = 0;
function defaultNewId(prefix: 'node' | 'c'): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

/** Objects that are not steps of their own get no step code. */
const UNNUMBERED: ReadonlySet<FlowObjectKind> = new Set<FlowObjectKind>(['start', 'end', 'stage', 'ongoing', 'note', 'control', 'time-limit']);

/** The stage name for a stage index (1 to 6). */
export const stageNameOf = (stageIndex: number): string => S2P_STAGE_NAMES[stageIndex - 1] ?? `Stage ${stageIndex}`;

/**
 * Drop an object at a point. Returns the boxes (and, for a ready-made group, the arrows between
 * them) to add to the stage, or `refused` with the reason and nothing created: an unavailable
 * object, or a digital employee dropped in a stage it does not work in (Rohan 15.4 point 6).
 */
export function createFromObject(objectId: string, at: { x: number; y: number; stageIndex?: number }, ctx: FlowObjectContext): CreatedObjects {
  const obj = findFlowObject(objectId, ctx);
  if (!obj) return { nodes: [], connectors: [], refused: 'This object is not in the list.' };
  const stageIndex = at.stageIndex ?? ctx.workflow?.stageIndex ?? 1;
  const newId = ctx.newId ?? defaultNewId;
  let nextNumber = (ctx.workflow?.nodes.filter((n) => n.code && /^\d+\.\d+$/.test(n.code)).length ?? 0) + 1;

  const refusal = dropRefusal(obj, stageIndex, ctx);
  if (refusal) return { nodes: [], connectors: [], refused: refusal };

  const build = (o: FlowObject, x: number, y: number, title?: string, overrides?: Partial<S2PStageNode>, fieldOverrides?: Record<string, FlowFieldValue>): S2PStageNode => {
    const code = o.objectKind === 'start' ? 'Start' : o.objectKind === 'end' ? 'End' : UNNUMBERED.has(o.objectKind) ? '' : `${stageIndex}.${nextNumber++}`;
    const node: S2PStageNode = {
      id: newId('node'),
      code,
      stageIndex,
      nodeKind: o.nodeKind,
      title: title ?? o.defaultTitle,
      description: o.objectKind === 'note' ? '' : o.description,
      owner: '',
      slaHours: 0,
      x,
      y,
      live: false,
      objectId: o.id,
      objectKind: o.objectKind,
      ...withoutUndefined(o.defaults),
      ...withoutUndefined(overrides ?? {}),
    };
    if (o.outcomes) node.outcomes = [...o.outcomes];
    const fields = { ...o.fieldDefaults, ...(fieldOverrides ?? {}) };
    if (Object.keys(fields).length > 0 || o.fields.some((f) => f.store === 'fields')) node.fields = fields;
    return node;
  };

  if (!obj.template) {
    return { nodes: [build(obj, at.x, at.y)], connectors: [] };
  }

  const nodes: S2PStageNode[] = [];
  const idByKey: Record<string, string> = {};
  const kindByKey: Record<string, S2PStageNode> = {};
  for (const part of obj.template.parts) {
    let partObj = findFlowObject(part.objectId, ctx);
    let fellBack = false;
    if (partObj && (!partObj.available || dropRefusal(partObj, stageIndex, ctx)) && part.fallbackObjectId) {
      partObj = findFlowObject(part.fallbackObjectId, ctx);
      fellBack = true;
    }
    if (!partObj) continue;
    const overrides: Partial<S2PStageNode> = { ...(part.overrides ?? {}) };
    // A digital employee step that falls back to a person step raises no case of its own.
    if (fellBack) delete overrides.caseType;
    if (part.attachTo && idByKey[part.attachTo]) overrides.attachedTo = idByKey[part.attachTo];
    const node = build(partObj, at.x + part.dx, at.y + part.dy, part.title, overrides, part.fieldOverrides);
    nodes.push(node);
    idByKey[part.key] = node.id;
    kindByKey[part.key] = node;
  }

  const connectors: S2PStageConnector[] = [];
  for (const arrow of obj.template.arrows) {
    const sourceId = idByKey[arrow.from];
    const targetId = idByKey[arrow.to];
    if (!sourceId || !targetId) continue;
    const source = kindByKey[arrow.from];
    const target = kindByKey[arrow.to];
    const back = target.x < source.x && arrow.outcome !== undefined;
    connectors.push({
      id: newId('c'),
      sourceId,
      targetId,
      sourceBranch: 'out',
      label: arrow.label ?? arrow.outcome ?? '',
      outcome: arrow.outcome,
      dashed: back || undefined,
    });
  }
  connectors.forEach((c) => {
    if (c.outcome === undefined) delete c.outcome;
    if (c.dashed === undefined) delete c.dashed;
  });
  return { nodes, connectors };
}

/** Why an object cannot be dropped in this stage, or undefined. */
export function dropRefusal(obj: FlowObject, stageIndex: number, ctx: FlowObjectContext): string | undefined {
  if (!obj.available) {
    if (obj.group === 'digital') return `${obj.name} is not enabled for ${orgName(ctx)}.`;
    if (obj.group === 'systems' && obj.systemKind) return `${obj.defaults.systemName ?? obj.name} is not connected.`;
    return obj.unavailableReason ?? 'This object cannot be used.';
  }
  if (obj.fitsStageIndexes && !obj.fitsStageIndexes.includes(stageIndex)) {
    return `${obj.name} does not work in ${stageNameOf(stageIndex)}.`;
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Reading a node as an object (also for steps made before the list)
// ---------------------------------------------------------------------------------------------

/**
 * Rohan 15.1 "Today": what the published Source to Pay steps hold, in the list's terms. A step
 * made before the list has no `objectKind`; this says what it is and which objects it holds
 * inside it (a call-back inside 2.7, a second approval inside 6.2).
 */
export interface SeededStepProfile {
  objectKind?: FlowObjectKind;
  caseType?: CaseType;
  peopleOnlyAction?: PeopleOnlyAction;
  systemKind?: string;
  systemAction?: string;
  inside?: FlowObjectKind[];
}

export const SEEDED_STEP_PROFILES: Readonly<Record<string, SeededStepProfile>> = {
  '1.3': { inside: ['approval-gate'] },
  '2.2': { caseType: 'supplier-award' },
  '2.4': { objectKind: 'external' },
  '2.5': { inside: ['screening-check'] },
  '2.7': { caseType: 'supplier-activation', peopleOnlyAction: 'supplier-activation', inside: ['callback-check', 'approval-gate'] },
  '2.8': { inside: ['screening-check', 'schedule'] },
  '2.9': { caseType: 'supplier-bank-change', inside: ['callback-check', 'approval-gate', 'second-approval'] },
  '3.1': { caseType: 'po-above-buyer-cap', inside: ['amount-limit', 'approval-gate'] },
  '5.1': { caseType: 'duplicate-invoice', inside: ['duplicate-check'] },
  '5.2': { caseType: 'invoice-match-exception', inside: ['match-check'] },
  '5.3': { caseType: 'invoice-match-exception' },
  '5.4': { caseType: 'duty-correction', inside: ['amount-limit', 'evidence-gate', 'approval-gate'] },
  '6.2': { caseType: 'payment-run-release', peopleOnlyAction: 'payment-run-release', inside: ['amount-limit', 'second-approval'] },
  '6.3': { objectKind: 'system', systemKind: 'bank', systemAction: 'send-payment-file', peopleOnlyAction: 'payment-run-release' },
};

const seededProfile = (node: S2PStageNode): SeededStepProfile | undefined => (node.objectKind ? undefined : SEEDED_STEP_PROFILES[node.id]);

/** Rohan's kind of any node: its own, or read from the box it was drawn as. */
export function objectKindOf(node: S2PStageNode): FlowObjectKind {
  if (node.objectKind) return node.objectKind;
  const seeded = SEEDED_STEP_PROFILES[node.id]?.objectKind;
  if (seeded) return seeded;
  switch (node.nodeKind) {
    case 'approval':
      return 'approval-gate';
    case 'decision':
      return 'condition';
    case 'invoke-digital':
      return 'digital';
    case 'start':
      return 'start';
    case 'end':
      return 'end';
    case 'note':
      return 'note';
    case 'system':
      return 'system';
    default:
      if (node.performedBy === 'Digital employee') return 'digital';
      if (node.performedBy === 'External') return 'external';
      if (node.performedBy === 'System job') return 'system';
      return 'person';
  }
}

/** The case type a node decides or raises. */
export const caseTypeOf = (node: S2PStageNode): CaseType | undefined => node.caseType ?? seededProfile(node)?.caseType;

/** The people-only action a node carries out. */
export const peopleOnlyActionOf = (node: S2PStageNode): PeopleOnlyAction | undefined => node.peopleOnlyAction ?? seededProfile(node)?.peopleOnlyAction;

/** The system kind and action of a system node. */
export const systemKindOf = (node: S2PStageNode): string | undefined => node.systemKind ?? seededProfile(node)?.systemKind;
export const systemActionOf = (node: S2PStageNode): string | undefined => node.systemAction ?? seededProfile(node)?.systemAction;

/** True when the node is, or holds inside it, an object of this kind. */
export function holdsObject(node: S2PStageNode, kind: FlowObjectKind): boolean {
  return objectKindOf(node) === kind || Boolean(seededProfile(node)?.inside?.includes(kind));
}

/** A people-only action's shown name ("Payment run release"). */
export const peopleOnlyActionName = (action: PeopleOnlyAction): string => CASE_TYPE_LABELS[action];

/** The outcomes a node needs one arrow each for (V7). Steps made before the list declare none, except a Yes/No decision. */
export function outcomesOf(node: S2PStageNode): string[] {
  if (node.outcomes) return node.outcomes;
  if (node.nodeKind === 'decision') return [node.yesLabel || 'Yes', node.noLabel || 'No'];
  return [];
}

/** The outcome an arrow leaves its source by: its own, the decision branch it uses, or a label that names one. */
export function outcomeOfConnector(c: S2PStageConnector, source: S2PStageNode): string | undefined {
  if (c.outcome) return c.outcome;
  const outcomes = outcomesOf(source);
  if (source.nodeKind === 'decision') {
    if (c.sourceBranch === 'yes') return outcomes[0];
    if (c.sourceBranch === 'no') return outcomes[1];
  }
  return outcomes.find((o) => o.toLowerCase() === c.label.trim().toLowerCase());
}

/** The roster profile of a digital employee step, by id or by name. */
export function employeeOfNode(node: S2PStageNode): DigitalEmployeeProfile | undefined {
  if (node.digitalEmployeeId) return DIGITAL_EMPLOYEES_ROSTER.find((p) => p.id === node.digitalEmployeeId);
  const name = node.digitalEmployee ?? node.performerName;
  return name ? DIGITAL_EMPLOYEES_ROSTER.find((p) => p.name === name) : undefined;
}

/** A shown step name: "5.2 Three-way match", or the title alone when it has no code. */
export function stepName(node: Pick<S2PStageNode, 'code' | 'title'>): string {
  return /^\d+\.\d+$/.test(node.code) ? `${node.code} ${node.title}` : node.title;
}

/** The arrow counts of a node made from the list; undefined for a step made before it. */
export function arrowLimitsOf(node: S2PStageNode): { in: ArrowCount; out: ArrowCount } | undefined {
  if (!node.objectKind) return undefined;
  if (node.objectKind === 'digital') {
    const raises = Boolean(caseTypeOf(node)) || Boolean(employeeOfNode(node)?.raisesCaseTypes.length);
    return { in: any(1), out: { min: 1, max: raises ? 2 : 1 } };
  }
  if (node.objectKind === 'system') return { in: any(1), out: { min: 1, max: 2 } };
  const fixed = FIXED_OBJECTS.find((o) => o.objectKind === node.objectKind);
  if (!fixed) return undefined;
  // A decision by a person takes one arrow per outcome; its outcomes can be edited.
  if (node.objectKind === 'approval-gate') {
    const n = outcomesOf(node).length;
    return { in: fixed.arrowsIn, out: { min: n, max: n } };
  }
  return { in: fixed.arrowsIn, out: fixed.arrowsOut };
}

/** The shown name of an object kind ("Second approval"), for messages. */
export function objectKindName(kind: FlowObjectKind): string {
  if (kind === 'digital') return 'Digital employee step';
  if (kind === 'system') return 'System action';
  return FIXED_OBJECTS.find((o) => o.objectKind === kind)?.name ?? kind;
}
