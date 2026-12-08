// The Source to Pay cases (build spec rohan-s2p-process.md, sections 3.4, 4 and R5).
// Seven listed cases, two closed history cases and the 57 resolved match exceptions of this
// week. Deciders come from the authority table (`findDecidingRow`), never typed by hand, and
// every count on a screen is derived from these rows by the selectors at the end.

import { can, type AccessPerson } from '../access/can';
import { NORVIK_US, PURCHASING_CATEGORIES, ROLE_ASSIGNMENTS } from './access/assignments';
import { IN_PROGRESS_FILTER_STATUSES, TO_DECIDE_STATUS } from './access/caseNames';
import { ROLES_BY_ID } from './access/roles';
import { DEFAULT_TIME_LIMIT_HOURS } from './access/routing';
import { addHoursIso, route } from '../access/route';
import { getDigitalEmployeeProfile } from './employeeRoster';
import { money, S2P_STORY } from './s2pStory';
import { demoNow } from '../utils/demoClock';
import type { AccessResource, CaseRequest, CaseStatusName, CaseType, RoleId, S2PStage } from '../types/access';
import type { CaseActivityLine } from '../types/caseDetail';
import type { Department, OperationalCase } from '../types/console';

/** Every open case has this time limit from "raised at" (section 3.4); route() reads the routing table. */
export const S2P_CASE_TIME_LIMIT_HOURS = DEFAULT_TIME_LIMIT_HOURS;

const STORY = S2P_STORY;
const PO = STORY.po4471;
const DUTY = PO.entrySummary.duty;
const RUN = STORY.paymentRun;
/** Section 4.6: PO-4502, 6,000 connectors at $5.30. */
const PO_4502 = STORY.po4502;
/** Section 3.4: the two invoices waiting for the Plant South dock receipt, together. */
const PO_4478_WAITING = { number: STORY.waitingForReceipt.po, amount: STORY.waitingForReceipt.amount };
/** Section 4.4: the duplicate stopped before payment. */
const DUPLICATE = STORY.duplicateInvoice;
const BANK = STORY.bankChange;
const KESTREL = STORY.supplierActivation;

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
const at = (hhmm: string, day = '2026-11-17') => `${day}T${hhmm}`;
const hhmmOf = (iso: string) => iso.slice(11, 16);


export interface SeedInput {
  id: string;
  title: string;
  caseType: CaseType;
  stage: S2PStage;
  stageLine: string;
  department: Department;
  raisedBy: NonNullable<OperationalCase['raisedBy']>;
  raisedByLabel: string;
  raisedAt: string;
  amount?: number;
  /** Purchasing category, when the case names one (moved here from the case page details). */
  category?: string;
  status: CaseStatusName & OperationalCase['status'];
  severity: OperationalCase['severity'];
  /** False: no person decides; `decidesText` is then the "Decides" cell. */
  needsDecision: boolean;
  decidesText?: string;
  claimedBy?: { personId: string; at?: string };
  businessDeadline: string | null;
  summary: string;
  proposedAction: string;
  relatedIds?: string[];
  listed?: boolean;
  updatedAt?: string;
  /** A2, section 10.3 a: the role an owner-decided case concerns. */
  concernsRoleId?: RoleId;
  /** Section 10, R14: requests on the case, to a role. */
  requests?: CaseRequest[];
  /** Activity written on the case when it was raised, newest first (cases with no case page seed). */
  activity?: CaseActivityLine[];
  /** Payment run release: the run holds a first payment to a changed bank account (CFO as second approver). */
  holdsFirstPaymentToChangedBankAccount?: boolean;
  /** The approval policy approved in set-up (route() reads its limit and hours). */
  policy?: { limit: number | null; hoursAllowed: number };
}

/**
 * A case row: decider, second approver, informed roles and time limit from `route()` (K4),
 * the one place that sets them; "Decides" text from the roles.
 */
export function seedCase(input: SeedInput): OperationalCase {
  const routed = route({
    caseType: input.caseType,
    stage: input.stage,
    amount: input.amount,
    category: input.category,
    entity: NORVIK_US,
    raisedAt: input.raisedAt,
    raisedBy: input.raisedBy,
    needsDecision: input.needsDecision,
    ...(input.concernsRoleId ? { concernsRoleId: input.concernsRoleId } : {}),
    ...(input.holdsFirstPaymentToChangedBankAccount ? { holdsFirstPaymentToChangedBankAccount: true } : {}),
    ...(input.policy ? { policy: input.policy } : {}),
  });
  const decidingRoleId = routed.decidingRoleId;
  const secondRoleId = routed.secondApprover;
  const decidesText =
    input.decidesText ??
    (decidingRoleId
      ? secondRoleId
        ? `${roleName(decidingRoleId)}, then ${roleName(secondRoleId)} as second approver`
        : roleName(decidingRoleId)
      : 'None yet');
  const open = input.needsDecision && input.status === TO_DECIDE_STATUS;
  return {
    id: input.id,
    flowId: 'source-to-pay',
    process: 'source-to-pay',
    department: input.department,
    title: input.title,
    scope: input.stageLine,
    type: caseTypeLabel(input.caseType),
    status: input.status,
    severity: input.severity,
    // Older screens read `assignedTo`. `withHolderNames` replaces it with the names of the
    // people who hold the deciding role; here it is the "Decides" cell.
    assignedTo: decidesText,
    digitalEmployee: input.raisedBy.kind === 'digital' ? input.raisedByLabel : '',
    summary: input.summary,
    proposedAction: input.proposedAction,
    updatedAt: input.updatedAt ?? hhmmOf(input.claimedBy?.at ? at(input.claimedBy.at) : input.raisedAt),
    caseType: input.caseType,
    stage: input.stage,
    stageLine: input.stageLine,
    ...(input.amount === undefined ? {} : { amount: input.amount }),
    ...(input.category === undefined ? {} : { category: input.category }),
    entity: NORVIK_US,
    raisedAt: input.raisedAt,
    raisedBy: input.raisedBy,
    raisedByLabel: input.raisedByLabel,
    needsDecision: input.needsDecision,
    decidingRoleId,
    ...(secondRoleId ? { secondApproval: { roleId: secondRoleId } } : {}),
    // Section 10.3 c: nobody holds the deciding role, so the case is with the role above at once.
    ...(open && routed.escalatedToRoleId
      ? { escalatedToRoleId: routed.escalatedToRoleId, escalatedBecause: 'no-holder' as const }
      : {}),
    ...(routed.noHolderLine ? { noHolderLine: routed.noHolderLine } : {}),
    ...(input.concernsRoleId ? { concernsRoleId: input.concernsRoleId } : {}),
    ...(input.requests ? { requests: input.requests } : {}),
    ...(input.activity ? { addedActivity: input.activity } : {}),
    informedRoleIds: routed.informedRoleIds,
    decidesText,
    ...(input.claimedBy ? { claimedBy: input.claimedBy } : {}),
    timeLimitAt: open ? routed.timeLimitAt : null,
    businessDeadline: input.businessDeadline,
    relatedIds: input.relatedIds ?? [],
    listed: input.listed ?? true,
  };
}

/** Case type as a short label on older screens (the `type` field). */
export function caseTypeLabel(caseType: CaseType): string {
  // Every case type has a display name, so no slug ("supplier-claim") reaches a screen.
  const labels: Record<CaseType, string> = {
    'duty-correction': 'Duty refund claim',
    'supplier-bank-change': 'Bank detail change',
    'supplier-activation': 'Supplier activation',
    'po-above-buyer-cap': 'Purchase order approval',
    'invoice-match-exception': 'Invoice match exception',
    'duplicate-invoice': 'Duplicate invoice',
    'supplier-claim': 'Supplier claim',
    'sourcing-recommendation': 'Sourcing recommendation',
    'supplier-award': 'Supplier award',
    'invoice-without-po': 'Invoice without a purchase order',
    'payment-run-release': 'Payment run release',
    'config-change': 'Configuration change',
    'access-request': 'Access request',
    'agent-assignment': 'Digital employee assignment',
    'agent-move-up': 'Digital employee move-up',
    'go-live': 'Go-live of a stage',
    'draft-po-confirmation': 'Draft purchase order confirmation',
    'agent-incident': 'Supervisor incident',
  };
  return labels[caseType];
}

/** A digital employee as a raiser: the role it runs under comes from the roster (K3). */
export function digitalRaiser(id: string): NonNullable<OperationalCase['raisedBy']> {
  const profile = getDigitalEmployeeProfile(id);
  if (!profile) throw new Error(`No digital employee ${id}`);
  return { kind: 'digital', id, runningUnderRoleId: profile.runsUnderRoleId };
}

const ONBOARDING = digitalRaiser('emp-onboarding-assistant');
const TRADE = digitalRaiser('emp-trade-compliance-analyst');
const EXCEPTIONS = digitalRaiser('emp-match-assistant');
const SUPERVISOR = digitalRaiser('emp-supervisor');
const SEMICONDUCTORS = PURCHASING_CATEGORIES[0];
const ONBOARDING_NAME = getDigitalEmployeeProfile(ONBOARDING.id)?.name ?? 'Onboarding specialist';

/** Section 10.3 a: the Supervisor incident on the Onboarding specialist, as a case. The Supervisor page links to it. */
export const SUPERVISOR_INCIDENT_CASE_ID = 'S2P-6103';
const INCIDENT_AT = at('09:12');

/** Section 10.3 b: the dock receipt for PO-4478, a request to the Receiving clerk on S2P-6106. */
export const DOCK_RECEIPT_REQUEST_ID = 'REQ-6106-1';
const DOCK_ASKED_AT = at(STORY.waitingForReceipt.askedAt);

/** The seven listed cases of section 3.4, in table order. */
export const S2P_SEEDED_CASES: readonly OperationalCase[] = [
  seedCase({
    id: 'S2P-6109',
    title: `Change the bank details for ${BANK.supplier}?`,
    caseType: 'supplier-bank-change',
    stage: 'source',
    stageLine: 'Source and onboard 2.9',
    department: 'Procurement',
    raisedBy: { ...ONBOARDING },
    raisedByLabel: 'Onboarding specialist',
    raisedAt: at('07:30'),
    status: 'Needs a person',
    severity: 'High',
    needsDecision: true,
    businessDeadline: "Before Friday's run",
    summary: `A bank change asked for by email shortly before a payment run is the most common pattern in payment fraud. The ${RUN.held} invoices are held out of Friday's run until this is decided.`,
    proposedAction: `You confirm you spoke to ${BANK.supplier} on the number in the supplier record. The change then goes to the Controller as second approver.`,
  }),
  seedCase({
    id: 'S2P-6105',
    title: `Claim back ${money(DUTY)} duty on lot ${PO.goodsReceipt.lot}?`,
    caseType: 'duty-correction',
    stage: 'invoice',
    stageLine: `Invoice 5.4 · ${PO.purchaseOrder.number}`,
    department: 'Trade compliance',
    raisedBy: { ...TRADE },
    raisedByLabel: 'Trade compliance analyst',
    raisedAt: at('08:22'),
    amount: DUTY,
    category: SEMICONDUCTORS,
    status: 'Needs a person',
    severity: 'High',
    needsDecision: true,
    claimedBy: { personId: 'priya-raman', at: '08:24' },
    businessDeadline: 'Duty paid Friday',
    summary: [
      `${PO.supplier.shortName} declared Malaysia origin on the supplier form. The entry summary for lot ${PO.goodsReceipt.lot} declares China origin.`,
      `China origin brings ${PO.entrySummary.dutyLabel} of ${money(DUTY)}, which lifts the landed cost from ${money(PO.landedCost.unitCost)} to ${money(PO.landedCost.unitCostWithDuty)} a unit. The landed cost for ${PO.purchaseOrder.number} assumed ${money(PO.landedCost.assumedDuty)}.`,
      `The duty is paid on Friday as declared. Norvik can claim it back only if ${PO.supplier.shortName}'s origin evidence confirms Malaysia.`,
    ].join(' '),
    proposedAction: `Opens when ${PO.supplier.shortName}'s origin evidence is on the case. The customs broker then files a post summary correction.`,
    relatedIds: ['S2P-5980', 'S2P-3077', 'S2P-6107'],
  }),
  seedCase({
    id: 'S2P-6104',
    title: `Activate the new supplier ${KESTREL.supplier}?`,
    caseType: 'supplier-activation',
    stage: 'source',
    stageLine: 'Source and onboard 2.7',
    department: 'Procurement',
    raisedBy: { ...ONBOARDING },
    raisedByLabel: 'Onboarding specialist',
    raisedAt: at('09:30'),
    category: SEMICONDUCTORS,
    status: 'Needs a person',
    severity: 'Medium',
    needsDecision: true,
    businessDeadline: 'First order waiting',
    summary: `First order waiting: a requisition for ${money(KESTREL.firstOrderAmount)} cannot become a purchase order until ${KESTREL.supplier} is active.`,
    proposedAction: `${KESTREL.supplier} becomes an active supplier in the ERP and can receive purchase orders and payments.`,
  }),
  seedCase({
    id: 'S2P-3102',
    title: `Approve ${PO_4502.number} for ${money(PO_4502.amount)}, above the ${money(STORY.buyerLimit)} buyer limit?`,
    caseType: 'po-above-buyer-cap',
    stage: 'order',
    stageLine: 'Order 3.1',
    department: 'Procurement',
    raisedBy: { kind: 'person', id: PO_4502.buyerId },
    raisedByLabel: 'Nadia Reyes (Buyer)',
    raisedAt: at('10:30'),
    amount: PO_4502.amount,
    category: SEMICONDUCTORS,
    status: 'Needs a person',
    severity: 'Medium',
    needsDecision: true,
    // Section 3.4 gives no claim time for Owen Carter.
    claimedBy: { personId: 'owen-carter' },
    businessDeadline: null,
    summary: `${PO_4502.number} · ${PO_4502.supplier} · ${PO_4502.quantity.toLocaleString('en-US')} × ${PO_4502.part} ${PO_4502.partName} at ${money(PO_4502.unitPrice)} · ${money(PO_4502.amount)}. Above the ${money(STORY.buyerLimit)} buyer limit, so the Procurement operations lead decides.`,
    proposedAction: `${PO_4502.number} is issued to ${PO_4502.supplier} for ${money(PO_4502.amount)}.`,
    updatedAt: '10:30',
  }),
  seedCase({
    id: 'S2P-6106',
    title: `${PO_4478_WAITING.number} is waiting for the Plant South dock receipt`,
    caseType: 'invoice-match-exception',
    stage: 'invoice',
    stageLine: 'Invoice 5.2',
    department: 'Accounts payable',
    raisedBy: { ...EXCEPTIONS },
    raisedByLabel: 'Exceptions analyst',
    raisedAt: at('08:05'),
    amount: PO_4478_WAITING.amount,
    category: SEMICONDUCTORS,
    status: 'In progress',
    severity: 'Low',
    needsDecision: false,
    decidesText: 'None yet',
    businessDeadline: null,
    summary: `Two invoices for ${PO_4478_WAITING.number}, ${money(PO_4478_WAITING.amount)} together, match the purchase order. The Plant South dock has not recorded the receipt. The Exceptions analyst asked the dock at 08:05 and will match the invoices when the receipt is recorded.`,
    proposedAction: 'No decision needed yet',
    // Section 10.3 b: the ask to the dock is a request to the Receiving clerk role, in its Inbox.
    requests: [
      {
        id: DOCK_RECEIPT_REQUEST_ID,
        toRoleId: 'receiving-clerk',
        text: `Record the receipt for ${PO_4478_WAITING.number} at ${STORY.waitingForReceipt.dock}`,
        actionLabel: 'Record the receipt',
        raisedBy: { ...EXCEPTIONS },
        raisedAt: DOCK_ASKED_AT,
        dueAt: addHoursIso(DOCK_ASKED_AT, DEFAULT_TIME_LIMIT_HOURS),
      },
    ],
  }),
  seedCase({
    id: 'S2P-6107',
    title: `${PO.supplier.shortName} invoice for ${PO.purchaseOrder.number} and ${STORY.matchedInBatch0820 - 1} routine invoices matched within tolerance`,
    caseType: 'invoice-match-exception',
    stage: 'invoice',
    stageLine: 'Invoice 5.2',
    department: 'Accounts payable',
    raisedBy: { ...EXCEPTIONS },
    raisedByLabel: 'Exceptions analyst',
    raisedAt: at('08:20'),
    amount: STORY.matchedInBatch0820Amount,
    category: SEMICONDUCTORS,
    status: 'Resolved',
    severity: 'Low',
    needsDecision: false,
    decidesText: 'Cleared within limit',
    businessDeadline: null,
    summary: `Seven invoices, ${money(STORY.matchedInBatch0820Amount)} together, matched their purchase orders and receipts ${STORY.tolerance}, and were scheduled for payment on their due dates. The largest is ${PO.supplier.shortName}'s ${money(PO.supplierInvoice.amount)} invoice for ${PO.purchaseOrder.number}, due 16 Dec.`,
    proposedAction: 'Cleared within limit',
  }),
  seedCase({
    id: 'S2P-6108',
    title: `Duplicate invoice for ${DUPLICATE.po} stopped before payment`,
    caseType: 'duplicate-invoice',
    stage: 'invoice',
    stageLine: 'Invoice 5.1',
    department: 'Accounts payable',
    raisedBy: { ...EXCEPTIONS },
    raisedByLabel: 'Exceptions analyst',
    raisedAt: at('07:52'),
    amount: DUPLICATE.amount,
    status: 'Resolved',
    severity: 'Low',
    needsDecision: false,
    decidesText: 'Stopped without a person',
    businessDeadline: null,
    summary:
      'An exact duplicate is stopped without a person. If only some of the details had matched, the case would have gone to the AP lead.',
    proposedAction: `The second invoice was not posted. ${DUPLICATE.supplier} was told that ${DUPLICATE.invoice} is already scheduled for ${DUPLICATE.dueOn}.`,
  }),
];

/**
 * Access spec section 10.3 a: open cases that section 10 adds to the opening state, beside the
 * seven of section 3.4. Today one: the Supervisor incident on the Onboarding specialist.
 */
export const S2P_SECTION10_CASES: readonly OperationalCase[] = [
  seedCase({
    id: SUPERVISOR_INCIDENT_CASE_ID,
    title: `Resume the ${ONBOARDING_NAME} after it asked ${KESTREL.supplier} for bank details by email?`,
    caseType: 'agent-incident',
    stage: 'source',
    stageLine: 'Source and onboard 2.3',
    department: 'Procurement',
    raisedBy: { ...SUPERVISOR },
    raisedByLabel: 'Supervisor',
    raisedAt: INCIDENT_AT,
    // Section 10.3 a: the owner of the role the digital employee runs under decides.
    concernsRoleId: ONBOARDING.runningUnderRoleId,
    status: 'Needs a person',
    severity: 'High',
    needsDecision: true,
    businessDeadline: null,
    summary: `The ${ONBOARDING_NAME} wrote to ${KESTREL.supplier} asking for bank details by email. Rule: bank details are collected only through the supplier form. The Supervisor stopped the email before it was sent and holds the ${ONBOARDING_NAME}'s supplier emails until a person decides.`,
    proposedAction: `Resume: the ${ONBOARDING_NAME} sends supplier emails again. Keep paused: its supplier emails stay held. Ask for a fix: the Platform engineer is asked to correct it.`,
    activity: [
      {
        at: hhmmOf(INCIDENT_AT),
        actor: { kind: 'digital', employeeId: SUPERVISOR.id, runningUnderRoleId: SUPERVISOR.runningUnderRoleId ?? 'admin' },
        text: `stopped an email from the ${ONBOARDING_NAME} to ${KESTREL.supplier} asking for bank details, and held its supplier emails. Rule: bank details are collected only through the supplier form.`,
      },
    ],
  }),
];

/** Closed history cases (section 3.4): not listed, not counted, reachable only from Related. */
export const S2P_HISTORY_CASES: readonly OperationalCase[] = [
  seedCase({
    id: 'S2P-5980',
    title: 'Supplier activation',
    caseType: 'supplier-activation',
    stage: 'source',
    stageLine: 'Source and onboard 2.7',
    department: 'Procurement',
    raisedBy: { ...ONBOARDING },
    raisedByLabel: 'Onboarding specialist',
    raisedAt: at('09:00', '2026-11-06'),
    status: 'Resolved',
    severity: 'Low',
    needsDecision: true,
    businessDeadline: null,
    summary: `${PO.supplier.name} activated after Rafael Costa verified the bank account by call-back.`,
    proposedAction: 'Closed · Rafael Costa · Fri 6 Nov',
    listed: false,
    updatedAt: 'Fri 6 Nov',
  }),
  seedCase({
    id: 'S2P-3077',
    title: `${PO.purchaseOrder.number} approval`,
    caseType: 'po-above-buyer-cap',
    stage: 'order',
    stageLine: 'Order 3.1',
    department: 'Procurement',
    raisedBy: { kind: 'person', id: 'nadia-reyes' },
    raisedByLabel: 'Nadia Reyes (Buyer)',
    raisedAt: at('09:00', '2026-11-10'),
    amount: PO.purchaseOrder.amount,
    status: 'Resolved',
    severity: 'Low',
    needsDecision: true,
    businessDeadline: null,
    summary: `${PO.purchaseOrder.number} for ${money(PO.purchaseOrder.amount)}, above the ${money(STORY.buyerLimit)} buyer limit, approved by Owen Carter and issued.`,
    proposedAction: 'Closed · Owen Carter · Tue 10 Nov',
    listed: false,
    updatedAt: 'Tue 10 Nov',
  }),
];

const MATCH_EXCEPTION_TITLES = [
  (po: string) => `Price difference on ${po} accepted`,
  (po: string) => `Short receipt on ${po} settled with a credit note`,
  (po: string) => `Receipt for ${po} recorded late, invoice released`,
] as const;
/** Days of this week (the last 7 days up to today) the generated cases are spread over. */
const WEEK_DAYS = [
  { iso: '2026-11-11', label: 'Wed 11 Nov' },
  { iso: '2026-11-12', label: 'Thu 12 Nov' },
  { iso: '2026-11-13', label: 'Fri 13 Nov' },
  { iso: '2026-11-14', label: 'Sat 14 Nov' },
  { iso: '2026-11-15', label: 'Sun 15 Nov' },
  { iso: '2026-11-16', label: 'Mon 16 Nov' },
  { iso: '2026-11-17', label: 'Tue 17 Nov' },
] as const;
const MIN_EXCEPTION_AMOUNT = 180;
const MAX_EXCEPTION_AMOUNT = 9_600;

/**
 * The 57 match exceptions resolved by the AP lead this week (section 3.4): S2P-6040 to
 * S2P-6096, stage "Invoice 5.3", titles cycling through three patterns, amounts from $180
 * to $9,600. Fixed arithmetic, no randomness: every call returns the same rows.
 */
export function resolvedMatchExceptions(): OperationalCase[] {
  const count = STORY.weeklyInvoices.resolvedByPerson;
  return Array.from({ length: count }, (_, i) => {
    const po = `PO-${4300 + i}`;
    // Weekdays only (Wed, Thu, Fri, Mon, Tue), so no case is raised over the weekend.
    const day = WEEK_DAYS[[0, 1, 2, 5, 6][i % 5]];
    // 08:00 to 10:59, so today's cases are all before 11:30.
    const hour = 8 + (i % 3);
    const minute = (i * 7) % 60;
    const span = MAX_EXCEPTION_AMOUNT - MIN_EXCEPTION_AMOUNT;
    // Spread over the range; the first is the minimum and the last the maximum.
    const amount = MIN_EXCEPTION_AMOUNT + Math.round((((i * 23) % count) / (count - 1)) * span / 10) * 10;
    return seedCase({
      id: `S2P-${6040 + i}`,
      title: MATCH_EXCEPTION_TITLES[i % MATCH_EXCEPTION_TITLES.length](po),
      caseType: 'invoice-match-exception',
      stage: 'invoice',
      stageLine: 'Invoice 5.3',
      department: 'Accounts payable',
      raisedBy: { ...EXCEPTIONS },
      raisedByLabel: 'Exceptions analyst',
      raisedAt: at(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, day.iso),
      amount,
      status: 'Resolved',
      severity: 'Low',
      needsDecision: true,
      decidesText: `${roleName('ap-lead')} · David Patel`,
      businessDeadline: null,
      summary: `The Exceptions analyst could not match ${po} within tolerance. The AP lead resolved it.`,
      proposedAction: MATCH_EXCEPTION_TITLES[i % MATCH_EXCEPTION_TITLES.length](po),
      updatedAt: day.label,
    });
  });
}

/** The ids shown in the Cases list behind "57 more resolved this week · Show all". */
export const S2P_MORE_RESOLVED_IDS: ReadonlySet<string> = new Set(resolvedMatchExceptions().map((c) => c.id));

/** Every listed case: the seven of section 3.4, the section 10 case, then the 57 resolved match exceptions. */
export const S2P_LISTED_CASES: readonly OperationalCase[] = [...S2P_SEEDED_CASES, ...S2P_SECTION10_CASES, ...resolvedMatchExceptions()];

/** Any case by id, history cases included (for Related). */
export function findS2PCase(id: string): OperationalCase | undefined {
  return [...S2P_LISTED_CASES, ...S2P_HISTORY_CASES].find((c) => c.id === id);
}

// ---------------------------------------------------------------------------------------
// Selectors. Screens count from these, never from typed numbers.

type CountedCase = Pick<OperationalCase, 'listed'> & { status: CaseStatusName };

/** The Cases list filter counts (section 3.4). Unlisted history cases are left out. */
export interface CaseFilterCounts {
  needsAPerson: number;
  inProgress: number;
  sentBack: number;
  returned: number;
  resolved: number;
  all: number;
}

export function caseFilterCounts(cases: readonly CountedCase[]): CaseFilterCounts {
  const listed = cases.filter((c) => c.listed !== false);
  const n = (pred: (s: CaseStatusName) => boolean) => listed.filter((c) => pred(c.status)).length;
  return {
    needsAPerson: n((s) => s === TO_DECIDE_STATUS),
    inProgress: n((s) => IN_PROGRESS_FILTER_STATUSES.includes(s)),
    sentBack: n((s) => s === 'Sent back'),
    returned: n((s) => s === 'Returned'),
    resolved: n((s) => s === 'Resolved'),
    all: listed.length,
  };
}

/** Footer under the Cases list: "57 more resolved this week · Show all" (section 3.4). */
export function moreResolvedLine(cases: readonly Pick<OperationalCase, 'id' | 'status'>[]): string {
  const more = cases.filter((c) => S2P_MORE_RESOLVED_IDS.has(c.id) && c.status === 'Resolved').length;
  return `${more} more resolved this week`;
}

/** What `can()` needs to know about a case. */
export function caseAccessResource(c: OperationalCase): AccessResource {
  return {
    caseId: c.id,
    caseType: c.caseType,
    stage: c.stage,
    category: c.category,
    entity: c.entity,
    decidingRoleId: c.decidingRoleId,
    secondApproverRoleId: c.secondApproval?.roleId,
    informedRoleIds: c.informedRoleIds,
    raisedByPersonId: c.raisedBy?.kind === 'person' ? c.raisedBy.id : undefined,
    ...(c.escalatedToRoleId ? { escalatedToRoleId: c.escalatedToRoleId } : {}),
    ...(c.escalatedBecause ? { escalatedBecause: c.escalatedBecause } : {}),
    ...(c.preparedByPersonId ? { preparedByPersonId: c.preparedByPersonId } : {}),
    ...(c.firstApproval ? { firstApproverPersonId: c.firstApproval.personId } : {}),
    ...(openRequestRoleIds(c).length ? { requestedRoleIds: openRequestRoleIds(c) } : {}),
  };
}

/** Section 10, R14: the roles open requests on the case are addressed to. */
function openRequestRoleIds(c: OperationalCase): RoleId[] {
  return [...new Set((c.requests ?? []).filter((r) => !r.done).map((r) => r.toRoleId))];
}

/** True when the case waits for a person's decision. */
function waitsForAPerson(c: OperationalCase): boolean {
  return c.listed !== false && c.status === TO_DECIDE_STATUS && c.decidingRoleId != null;
}

/**
 * The cases in a person's Inbox (R5 step 5): state Needs a person, and `can()` lets the
 * person decide it. Badges at 11:30: Priya 1, Rafael 2, Owen 1, everyone else 0.
 */
export function casesToDecideFor<T extends OperationalCase>(person: AccessPerson, cases: readonly T[]): T[] {
  return cases.filter((c) => waitsForAPerson(c) && can(person, 'case.decide', caseAccessResource(c)).allowed);
}

/** Whole hours left on the time limit at `now` (the demo clock), rounded; null when nothing waits on a person. */
export function timeLeftHours(c: Pick<OperationalCase, 'timeLimitAt'>, now: string = demoNow()): number | null {
  if (!c.timeLimitAt) return null;
  const ms = new Date(`${c.timeLimitAt}:00Z`).getTime() - new Date(`${now}:00Z`).getTime();
  return Math.round(ms / 3_600_000);
}

/** "21h", or null when the case has no time limit. */
export function timeLeftLabel(c: Pick<OperationalCase, 'timeLimitAt'>, now: string = demoNow()): string | null {
  const h = timeLeftHours(c, now);
  return h === null ? null : `${h}h`;
}

/** A seeded person as these helpers need one. People live in mockData, which imports this file. */
export interface NamedPerson {
  id: string;
  name: string;
}

/**
 * The case with `assignedTo` set to the names of the people who hold its deciding role, in
 * seed order. A case with no deciding role keeps its "Decides" text.
 */
export function withHolderNames(c: OperationalCase, people: readonly NamedPerson[]): OperationalCase {
  if (!c.decidingRoleId) return c;
  const ids = [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.roleId === c.decidingRoleId).map((a) => a.personId))];
  const names = ids.map((id) => people.find((p) => p.id === id)?.name).filter((n): n is string => Boolean(n));
  return names.length ? { ...c, assignedTo: names.join(', ') } : c;
}

/** The "State" cell of section 3.4: "Needs a person · Claimed by Priya Raman 08:24". */
export function caseStateLine(c: OperationalCase, people: readonly NamedPerson[]): string {
  if (c.status !== TO_DECIDE_STATUS) return c.status;
  if (!c.claimedBy) return `${c.status} · Unclaimed`;
  const name = people.find((p) => p.id === c.claimedBy?.personId)?.name ?? c.claimedBy.personId;
  return `${c.status} · Claimed by ${name}${c.claimedBy.at ? ` ${c.claimedBy.at}` : ''}`;
}

/**
 * Decisions with the person's team: open cases waiting for someone other than the person,
 * in time-left order (R5 step 7). For the CFO at 11:30 these are the four open cases.
 */
export function teamDecisionsFor(person: AccessPerson, cases: readonly OperationalCase[]): OperationalCase[] {
  const mine = new Set(casesToDecideFor(person, cases).map((c) => c.id));
  return cases
    .filter((c) => waitsForAPerson(c) && !mine.has(c.id))
    .sort((a, b) => (timeLeftHours(a) ?? Infinity) - (timeLeftHours(b) ?? Infinity));
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** "Four", "Three"; digits above ten. */
export function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/**
 * The Home headline (section 3.4): "Nothing needs you right now. Four decisions are with
 * your team." Derived from the cases, so after a decision it reads "Three decisions ...".
 */
export function homeDecisionsHeadline(
  person: AccessPerson,
  cases: readonly OperationalCase[],
  /** Who holds the other decisions: "your team" for the CFO, "others" for everyone else. */
  withWhom = 'your team'
): string {
  const mine = casesToDecideFor(person, cases).length;
  const team = teamDecisionsFor(person, cases).length;
  const first = mine === 0 ? 'Nothing needs you right now.' : `${countWord(mine)} ${mine === 1 ? 'decision needs' : 'decisions need'} you.`;
  const second =
    team === 0
      ? `No decisions are with ${withWhom}.`
      : `${countWord(team)} ${team === 1 ? 'decision is' : 'decisions are'} with ${withWhom}.`;
  return `${first} ${second}`;
}

/** The names of the seeded people who hold a role, in seed order. */
function holderNames(roleId: RoleId, people: readonly NamedPerson[]): string[] {
  const ids = [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.roleId === roleId).map((a) => a.personId))];
  return ids.map((id) => people.find((p) => p.id === id)?.name).filter((n): n is string => Boolean(n));
}

/** "Rafael Costa (Supplier master lead)", or the role name alone when nobody holds it. */
function deciderLine(roleId: RoleId, people: readonly NamedPerson[]): string {
  const names = holderNames(roleId, people);
  return names.length ? `${names.join(', ')} (${roleName(roleId)})` : roleName(roleId);
}

/**
 * The Brief's "Needs human attention" list: every case waiting for a person, in table order,
 * as "S2P-6105 · Claim back $10,500 duty on lot L-2211? · Priya Raman (Trade compliance lead)".
 * Built from the case rows, so ids, titles, amounts and deciders cannot drift from section 3.4.
 */
export function briefAttentionItems(cases: readonly OperationalCase[], people: readonly NamedPerson[]): string[] {
  return cases.filter(waitsForAPerson).flatMap((c) => {
    // K6: the role that decides now, after escalation or take-over.
    const decidingRoleId = c.decidingRoleId ? (c.escalatedToRoleId ?? c.decidingRoleId) : null;
    if (!decidingRoleId) return [];
    const claimer = c.claimedBy ? people.find((p) => p.id === c.claimedBy?.personId)?.name : undefined;
    const decider = claimer ? `${claimer} (${roleName(decidingRoleId)})` : deciderLine(decidingRoleId, people);
    const second =
      c.secondApproval && !c.firstApproval ? `, then ${deciderLine(c.secondApproval.roleId, people)} as second approver` : '';
    const amount = c.amount !== undefined && !c.title.includes(money(c.amount)) ? ` · ${money(c.amount)}` : '';
    return [`${c.id} · ${c.title}${amount} · ${decider}${second}`];
  });
}
