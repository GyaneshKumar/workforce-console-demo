import {
  DesignedEmployeeRecord,
  DigitalEmployeeProfile,
  DigitalEmployeeRecord,
  FlowId,
} from '../types/console';
import { ROLES_BY_ID } from './access/roles';
import { S2P_STORY } from './s2pStory';

export const DIGITAL_EMPLOYEES_ROSTER: DigitalEmployeeProfile[] = [
  // 1. Trade compliance: Trade compliance analyst
  {
    id: 'emp-trade-compliance-analyst',
    name: 'Trade compliance analyst',
    title: 'Trade compliance analyst',
    department: 'Trade compliance',
    process: 'source-to-pay',
    steps: ['Source to Pay 5.4'],
    runsUnderRoleId: 'trade-compliance-lead',
    mode: 'acts-within-limits',
    raisesCaseTypes: ['duty-correction'],
    state: 'Live',
    brief: "Keeps every bought part's origin, tariff code and duty right, from supplier onboarding to payment.",
    responsibilities: [
      "Screens new suppliers' owners against restricted-party lists.",
      'Collects and checks origin declarations.',
      'Proposes tariff codes for new parts with evidence.',
      'Checks the duty on each entry summary against the landed cost (landed cost check).',
      'Re-checks suppliers and parts when rules or lists change.',
    ],
    decisionTiers: {
      actsWithinPolicy: ['Requests missing declarations', 'Re-screens on list updates'],
      recommendsPersonApproves: ['Tariff code', 'Refund claim', 'Supplier hold'],
      peopleDecide: ['Disclosure', 'Licence questions', 'Blocking a supplier'],
    },
    systems: {
      reads: ['Supplier master', 'POs', 'Receipts', 'Entry summaries', 'Restricted-party and tariff lists'],
      writes: ['Origin and tariff fields after approval', 'Hold requests'],
    },
    neverDoes: [
      'Release a shipment or a payment',
      'File with customs',
      'Change supplier bank details',
    ],
    measures: [
      { label: 'Parts with origin declaration', value: '92%', trend: 'Est. illustrative' },
      { label: 'Duty differences caught before payment', value: '$10,500', trend: 'Est. illustrative' },
      { label: 'Days to clear a new supplier', value: '1.4 days', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Source to Pay 5.4, the landed cost check; found the $10,500 duty difference on lot L-2211.',
  },

  // 2. Procurement: Sourcing analyst
  {
    id: 'emp-sourcing-analyst',
    name: 'Sourcing analyst',
    title: 'Sourcing analyst',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 2.1'],
    runsUnderRoleId: 'category-manager',
    mode: 'proposes-only',
    raisesCaseTypes: ['sourcing-recommendation', 'supplier-award'],
    state: 'Designed',
    brief: 'Monitors market capacity and benchmarks candidate second sources when primary suppliers enter allocation.',
    responsibilities: [
      'Tracks market pricing, lead-time indices, and foundry allocation alerts across semiconductor categories.',
      'Normalises quotes and landed-cost duty models from candidate bidders into structured comparisons.',
      'Recommends qualified second-source suppliers (such as Tembusu Microdevices) to mitigate single-point bottlenecks.',
      'Models volume tiered discount break-even curves against 90-day hardware production schedules.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Ingests market catalog updates and supplier price break sheets',
        'Calculates baseline price per unit and landed freight benchmarks',
        'Flags single-source exposure when primary supplier lead times drift',
      ],
      recommendsPersonApproves: [
        'Recommends preferred second-source candidate for Category manager qualification',
        'Proposes volume split allocations between dual-sourced component vendors',
        'Suggests renegotiating volume break points during quarterly vendor reviews',
      ],
      peopleDecide: [
        'Execution of master supply agreements and binding contracts',
        'Final vendor selection and legal terms approval',
        'Exclusion of qualified bidders from approved vendor panels',
      ],
    },
    systems: {
      reads: ['Category catalogue', 'Open requisitions', 'Supplier contracts', 'Semiconductor market price indices'],
      writes: ['Commercial bid comparison sheets', 'Supplier recommendation dossiers'],
    },
    neverDoes: [
      'Commit purchase funds or sign binding supplier contracts',
      'Disclose confidential competitive quotes to prospective bidders',
      'Approve price escalations without human procurement review',
    ],
    measures: [
      { label: 'Sourcing turnaround acceleration', value: '3.2 days faster', trend: 'Est. illustrative' },
      { label: 'Second-source availability rate', value: '88%', trend: 'Est. illustrative' },
      { label: 'Bid normalisation accuracy', value: '99.8%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Step 2.1; models Tembusu Microdevices second-source quote for NVK-IC-2207.',
  },

  // 3. Procurement: Onboarding specialist
  {
    id: 'emp-onboarding-assistant',
    name: 'Onboarding specialist',
    title: 'Onboarding specialist',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 2.3', 'Source to Pay 2.5', 'Source to Pay 2.8', 'Source to Pay 2.9'],
    runsUnderRoleId: 'supplier-master-lead',
    mode: 'acts-within-limits',
    raisesCaseTypes: ['supplier-activation', 'supplier-bank-change'],
    state: 'Live',
    brief: 'Dispatches onboarding packets, validates business tax credentials, and enforces payment blocks until bank details are verified.',
    responsibilities: [
      'Dispatches onboarding questionnaires, disclosure forms, and tax certifications to candidate suppliers.',
      'Runs automated validations across business registration numbers, VAT identifiers, and insurance policies.',
      'Coordinates with Trade compliance analyst on ownership and country-of-origin screenings.',
      'Enforces an automated payment block on newly registered vendors until independent callback verification succeeds.',
      'Assembles verified supplier master dossiers for Rafael Costa (Supplier master lead) approval.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Dispatches standard onboarding packets upon sourcing approval',
        'Validates statutory tax and business registration format checksums',
        'Applies mandatory bank verification payment blocks on new vendor profiles',
      ],
      recommendsPersonApproves: [
        'Recommends supplier master profile activation once all 6 checks clear',
        'Submits bank verification callback dossiers to Rafael Costa',
        'Proposes waivers for non-critical documentation discrepancies',
      ],
      peopleDecide: [
        'Final activation approval of supplier master records in ERP',
        'Lifting bank-account payment blocks after out-of-band callback confirmation',
        'Overriding failed compliance screenings or credit ratings',
      ],
    },
    systems: {
      reads: ['Supplier portal submissions', 'Statutory company registers', 'Tax authority databases', 'Insurance policies'],
      writes: ['Draft supplier master records', 'Payment block flags', 'Verification audit logs'],
    },
    neverDoes: [
      'Lift a payment block without confirmed human bank verification',
      'Modify approved supplier bank account numbers or sort codes',
      'Activate suppliers that fail statutory sanctions screenings',
    ],
    measures: [
      { label: 'Dossiers verified cleanly', value: '94.2%', trend: 'Est. illustrative' },
      { label: 'Bank mismatches prevented', value: '100%', trend: 'Est. illustrative' },
      { label: 'Onboarding cycle time', value: '1.8 days', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Attention',
    healthNote: 'Live on Source and onboard 2.3, 2.5, 2.8 and 2.9; 3 new suppliers in onboarding and 1 bank change waiting on the Supplier master lead.',
  },

  // 4. Procurement: Buying assistant
  {
    id: 'emp-buying-assistant',
    name: 'Buying assistant',
    title: 'Buying assistant',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 3.1'],
    runsUnderRoleId: 'procurement-operations-lead',
    mode: 'proposes-only',
    raisesCaseTypes: ['po-above-buyer-cap'],
    state: 'Designed',
    brief: 'Validates cost-centre budget lines for purchase requisitions and generates draft purchase orders within contractual frameworks.',
    responsibilities: [
      'Ingests approved purchase requests (e.g. 10,000 units of NVK-IC-2207 for Plant North).',
      'Validates cost-centre budget headroom and checks open commitments to prevent duplicate requisitions.',
      'Generates draft purchase orders referencing contracted supplier pricing, currency, and landed cost models.',
      'Confirms order quantities against minimum order quantity (MOQ) and packaging reel increments.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Drafts purchase orders referencing approved pricing schedules',
        'Validates budget line availability for requisitions under $4,000',
        'Checks open purchase queues to prevent duplicate orders',
      ],
      recommendsPersonApproves: [
        'Proposes purchase orders between $4,000 and $25,000 for buyer approval',
        'Recommends order quantity adjustments to meet supplier lot increments',
        'Proposes expedited freight commitments when shortage risk is urgent',
      ],
      peopleDecide: [
        'Authorisation of unbudgeted or capital spend commitments',
        'Approval of purchase orders exceeding $25,000',
        'Cancellation or structural amendment of open purchase orders',
      ],
    },
    systems: {
      reads: ['Shortage requisitions', 'Cost-centre budgets', 'Contracted supplier rate cards', 'Production BOMs'],
      writes: ['Draft purchase orders', 'Requisition tracking status', 'Budget reservation holds'],
    },
    neverDoes: [
      'Transmit binding purchase orders without designated human approval',
      'Change contracted unit prices or currency denominations',
      'Override corporate delegation-of-authority limits',
    ],
    measures: [
      { label: 'Requisition to draft PO time', value: '0.4 days', trend: 'Est. illustrative' },
      { label: 'Budget validation accuracy', value: '100%', trend: 'Est. illustrative' },
      { label: 'Admin effort saved', value: '$18,000/yr', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Step 3.1.',
  },

  // 5. Accounts payable: Exceptions analyst
  {
    id: 'emp-match-assistant',
    name: 'Exceptions analyst',
    title: 'Exceptions analyst',
    department: 'Accounts payable',
    process: 'source-to-pay',
    steps: ['Source to Pay 5.1', 'Source to Pay 5.2'],
    runsUnderRoleId: 'ap-lead',
    mode: 'acts-within-limits',
    raisesCaseTypes: ['invoice-match-exception', 'duplicate-invoice'],
    state: 'Live',
    brief: 'Captures supplier invoices, stops duplicates and runs the three-way match across purchase orders, goods receipts and supplier invoices.',
    responsibilities: [
      'Executes the deterministic three-way match across PO price, goods receipt and invoice lines.',
      'Releases clean supplier invoices within the $25 / 1% price and quantity tolerance band.',
      'Stops an invoice that was already received before it reaches a payment run.',
      'Halts invoice payments with missing goods receipts, pricing variances, or duplicate invoice numbers.',
      'Prepares detailed exception packets for Accounts Payable lead review and approval.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        `Schedules a matched invoice for payment at any amount when it agrees ${S2P_STORY.tolerance}`,
        'Releases clean supplier invoice lines when PO, receipt, and invoice match',
        'Holds invoices with missing receipts',
      ],
      recommendsPersonApproves: [
        'Recommends variance posting approval for minor freight discrepancies under $150',
        'Routes match exceptions outside tolerance to David Patel',
        'Proposes credit note offsets for billed quantity variances',
      ],
      peopleDecide: [
        'Approval of price variances exceeding $25 or 1%',
        'Release of invoices held for a missing or short receipt',
        'Writing off unresolved supplier billing differences',
      ],
    },
    systems: {
      reads: ['Purchase orders', 'Goods receipts', 'Supplier invoices', 'AP tolerance policy'],
      writes: ['Cleared match vouchers', 'AP exception tickets', 'Duplicate invoice stops'],
    },
    neverDoes: [
      'Disburse funds or release treasury payment files to the bank',
      'Suppress billing variance flags without documented resolution',
      'Change vendor remittance bank accounts',
    ],
    measures: [
      { label: 'Straight-through match rate', value: '88.6%', trend: 'Est. illustrative' },
      { label: 'Tolerance policy compliance', value: '100%', trend: 'Est. illustrative' },
      { label: 'Duplicate invoices stopped before pay', value: '100%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Source to Pay 5.1 and 5.2; 148 invoices matched without a person this week and 1 duplicate stopped.',
  },

  // 6. Finance: Payments & close analyst
  {
    id: 'emp-payment-assistant',
    name: 'Payments & close analyst',
    title: 'Payments & close analyst',
    department: 'Finance',
    process: 'source-to-pay',
    steps: ['Source to Pay 6.1'],
    runsUnderRoleId: 'controller',
    mode: 'proposes-only',
    raisesCaseTypes: ['payment-run-release'],
    state: 'Designed',
    brief: 'Prepares the weekly payment proposal from matched invoices while strictly enforcing bank holds.',
    responsibilities: [
      'Compiles scheduled payment proposals exclusively from matched invoices.',
      'Excludes vendors with unresolved bank verification, tax holds, or compliance blocks.',
      'Prioritises disbursements to capture supplier early-payment discounts.',
      'Enforces dual-control segregation of duties between payment batch drafting and bank release.',
      'Drafts month-end Accounts Payable accrual schedules for received but unbilled deliveries.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Compiles payment proposals from invoices matched at 5.2',
        'Enforces exclusions for any vendor with an active bank verification hold',
        'Calculates early-settlement discounts based on agreed contractual terms',
      ],
      recommendsPersonApproves: [
        'Submits proposed payment runs to Controller Claire Bennett for dual-control release',
        'Recommends payment timing adjustments to optimise corporate working capital',
        'Proposes month-end accrual figures for unbilled dock receipts',
      ],
      peopleDecide: [
        'Final dual-control authorisation of payment batches to the clearing bank',
        'Manual release of payments to suppliers under temporary review',
        'Authorisation of treasury FX conversions and multi-currency wire transfers',
      ],
    },
    systems: {
      reads: ['Matched invoices', 'Supplier bank hold flags', 'Treasury cash schedules', 'Discount calendars'],
      writes: ['Draft payment batch files', 'AP accrual ledgers', 'Discount capture summaries'],
    },
    neverDoes: [
      'Transmit wire instructions directly to the bank without Controller sign-off',
      'Bypass active bank-mandate or compliance payment holds',
      'Alter vendor bank account details',
    ],
    measures: [
      { label: 'Early-pay discount capture', value: '$48,000/yr', trend: 'Est. illustrative' },
      { label: 'Payment run staging time', value: '15 mins', trend: 'Est. illustrative' },
      { label: 'Dual-control segregation compliance', value: '100%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Step 6.1; the Controller releases the run at 6.2.',
  },

  // 7. Oversight: Supervisor
  {
    id: 'emp-supervisor',
    name: 'Supervisor',
    title: 'Supervisor',
    department: 'Oversight',
    process: 'source-to-pay',
    steps: ['Source to Pay'],
    runsUnderRoleId: 'admin',
    mode: 'acts-within-limits',
    raisesCaseTypes: [],
    state: 'Live',
    brief: 'Oversees workforce boundaries, inspects run outcomes, halts policy violations, and enforces human sign-offs.',
    responsibilities: [
      'Verifies operational boundaries and governance spend limits before any digital employee writes.',
      'Monitors digital employee health, error rates, and failed run diagnostics across Source to Pay.',
      'Enforces human escalation rules (SUP-01 through SUP-04) whenever actions exceed policy.',
      'Maintains tamper-evident cryptographic checksums for every automated and human decision.',
      'Controls master emergency stop mechanisms and feed delay watch routines.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Halts automated actions immediately when policy thresholds or spend caps are breached',
        'Raises incident banners upon ERP feed delays or failed execution runs',
        'Generates tamper-evident ledger checksum chains for all events',
      ],
      recommendsPersonApproves: [
        'Recommends adjusting escalation thresholds based on historical exception patterns',
        'Proposes promoting verified designed employees to live operational status',
      ],
      peopleDecide: [
        'Master emergency stop triggers and workforce resumption',
        'Modifications to hard spend ceilings and tolerance policies',
        'Approval of change requests and new native connector connections',
      ],
    },
    systems: {
      reads: ['Digital employee execution logs', 'Governance limit policies', 'Supervisor rules', 'Audit ledger'],
      writes: ['Incident alerts', 'Kill-switch state', 'Tamper-evident checksum chains'],
    },
    neverDoes: [
      'Commit business transactions or bypass human sign-off rules',
      'Alter historical tamper-evident audit logs',
      'Disable governance rules without documented human authorisation',
    ],
    measures: [
      { label: 'Rule enforcement fidelity', value: '100%', trend: 'Est. illustrative' },
      { label: 'Incident detection latency', value: '<1 sec', trend: 'Est. illustrative' },
      { label: 'Ledger integrity verification', value: 'Verified intact', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Monitors every digital employee execution run across Source to Pay.',
  },
];

/** The profiles the demo lists: everyone in Source to Pay, the Supervisor included. */
export const SOURCE_TO_PAY_ROSTER: DigitalEmployeeProfile[] = DIGITAL_EMPLOYEES_ROSTER;

interface OperationalMeta {
  roleByFlow?: Partial<Record<FlowId, string>>;
  stageByFlow?: Partial<Record<FlowId, string>>;
  runsBase?: Partial<Record<FlowId, number>>;
  runsAfter?: Partial<Record<FlowId, number>>;
  releasedAfter?: Partial<Record<FlowId, number>>;
  sentAfter?: Partial<Record<FlowId, number>>;
  dailyLimit?: string;
  escalationThreshold?: string;
  projectedNote?: string;
}

const OPERATIONAL_META: Record<string, OperationalMeta> = {
  'emp-trade-compliance-analyst': {
    roleByFlow: {
      'source-to-pay': 'Landed cost check (Invoice 5.4)',
    },
    stageByFlow: {
      'source-to-pay': 'Invoice · Step 5.4',
    },
    runsBase: { 'source-to-pay': 3 },
    runsAfter: { 'source-to-pay': 3 },
    releasedAfter: { 'source-to-pay': 2 },
    sentAfter: { 'source-to-pay': 1 },
    dailyLimit: 'Requests missing declarations and re-screens watchlists; cannot release goods or approve > $1,000 duty corrections',
    escalationThreshold: 'Duty difference above $1,000 on an entry summary (lot L-2211: $10,500)',
  },
  'emp-onboarding-assistant': {
    roleByFlow: { 'source-to-pay': 'Supplier onboarding (Source and onboard 2.3, 2.5, 2.8, 2.9)' },
    stageByFlow: { 'source-to-pay': 'Source and onboard · Steps 2.3, 2.5, 2.8, 2.9' },
    runsBase: { 'source-to-pay': 4 },
    runsAfter: { 'source-to-pay': 4 },
    releasedAfter: { 'source-to-pay': 3 },
    sentAfter: { 'source-to-pay': 1 },
    dailyLimit: 'Auto-clears standard suppliers with 100% verified docs and clean ownership/origin',
    escalationThreshold: 'Bank verification pending, origin conflict, or unverified beneficial owner',
  },
  'emp-match-assistant': {
    roleByFlow: { 'source-to-pay': 'Invoice capture and three-way match (Invoice 5.1, 5.2)' },
    stageByFlow: { 'source-to-pay': 'Invoice · Steps 5.1, 5.2' },
    runsBase: { 'source-to-pay': 9 },
    runsAfter: { 'source-to-pay': 9 },
    releasedAfter: { 'source-to-pay': 7 },
    sentAfter: { 'source-to-pay': 2 },
    dailyLimit: `Schedules a matched invoice at any amount when it agrees ${S2P_STORY.tolerance}`,
    escalationThreshold: 'Price or quantity difference outside tolerance, or a missing receipt',
  },
  'emp-sourcing-analyst': {
    roleByFlow: { 'source-to-pay': 'Second-source benchmarking (Source and onboard 2.1)' },
    stageByFlow: { 'source-to-pay': 'Source and onboard · Step 2.1' },
    projectedNote: 'Est. 3.2 days faster sourcing turnaround (illustrative)',
  },
  'emp-buying-assistant': {
    roleByFlow: { 'source-to-pay': 'Purchase order drafting (Order 3.1)' },
    stageByFlow: { 'source-to-pay': 'Order · Step 3.1' },
    projectedNote: 'Est. ~$18,000/yr admin effort saved (illustrative)',
  },
  'emp-payment-assistant': {
    roleByFlow: { 'source-to-pay': 'Payment proposal (Pay 6.1)' },
    stageByFlow: { 'source-to-pay': 'Pay · Step 6.1' },
    projectedNote: 'Est. ~$48,000/yr early-pay discount capture (illustrative)',
  },
};

/** K3 catalogue facts of a live digital employee, from its profile. */
function catalogueFacts(p: DigitalEmployeeProfile) {
  return {
    runsUnderRoleId: p.runsUnderRoleId,
    mode: p.mode,
    catalogueStatus: p.state === 'Live' ? ('live' as const) : ('designed' as const),
    coversSteps: [...p.steps],
    needsSystems: [...new Set([...p.systems.reads, ...p.systems.writes])],
    neverDoes: [...p.neverDoes],
  };
}

/** The Supervisor oversees the workforce and is not listed as a worker of the flow. */
function isFlowWorker(profile: DigitalEmployeeProfile): boolean {
  return profile.department !== 'Oversight';
}

export function getRosterActiveEmployeesForFlow(flowId: FlowId): DigitalEmployeeRecord[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter(
    (p) => p.state === 'Live' && isFlowWorker(p)
  ).map((p) => {
    const meta = OPERATIONAL_META[p.id] ?? {};
    return {
      id: p.id,
      profileId: p.id,
      name: p.title,
      role: meta.roleByFlow?.[flowId] ?? p.steps.join(', '),
      flowId,
      process: flowId,
      department: p.department,
      stageName: meta.stageByFlow?.[flowId] ?? p.steps[0] ?? '',
      oneLineJob: p.brief,
      runsTodayBase: meta.runsBase?.[flowId] ?? 0,
      runsTodayAfterCycle: meta.runsAfter?.[flowId] ?? 1,
      releasedWithoutPersonAfterCycle: meta.releasedAfter?.[flowId] ?? 0,
      sentToPeopleAfterCycle: meta.sentAfter?.[flowId] ?? 0,
      // Work goes to the queue of the role it runs under (K3, K4); holders come from assignments.
      whoWorkGoesTo: ROLES_BY_ID[p.runsUnderRoleId].name,
      ...catalogueFacts(p),
      status: 'Active',
      autonomy: p.mode === 'acts-within-limits' ? 'Acts within its limits' : 'Reports only',
      healthNote: p.healthNote ?? p.brief,
      dailyLimit: meta.dailyLimit ?? p.decisionTiers.actsWithinPolicy[0] ?? '',
      escalationThreshold: meta.escalationThreshold ?? p.decisionTiers.peopleDecide[0] ?? '',
    };
  });
}

export function getRosterDesignedEmployeesForFlow(flowId: FlowId): DesignedEmployeeRecord[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter(
    (p) => p.state === 'Designed' && isFlowWorker(p)
  ).map((p) => {
    const meta = OPERATIONAL_META[p.id] ?? {};
    return {
      id: p.id,
      profileId: p.id,
      name: p.title,
      role: meta.roleByFlow?.[flowId] ?? p.steps.join(', '),
      flowId,
      process: flowId,
      department: p.department,
      stageName: meta.stageByFlow?.[flowId] ?? p.steps.join(', '),
      plannedJob: p.brief,
      projectedNote:
        meta.projectedNote ??
        (p.measures[0]
          ? `Est. ${p.measures[0].value} (${p.measures[0].label.toLowerCase()}, illustrative)`
          : 'Est. illustrative'),
      runsUnderRoleId: p.runsUnderRoleId,
      mode: p.mode,
      catalogueStatus: 'designed',
    };
  });
}

export function getDigitalEmployeeProfile(id: string): DigitalEmployeeProfile | undefined {
  return DIGITAL_EMPLOYEES_ROSTER.find((e) => e.id === id);
}

export function getDigitalEmployeeProfileByTitle(title: string): DigitalEmployeeProfile | undefined {
  const norm = title.toLowerCase().trim().replace(/\band\b/g, '&');
  const exact = DIGITAL_EMPLOYEES_ROSTER.find(
    (e) =>
      e.id.toLowerCase() === norm ||
      e.name.toLowerCase() === norm ||
      e.title.toLowerCase() === norm
  );
  if (exact) return exact;
  return DIGITAL_EMPLOYEES_ROSTER.find(
    (e) => norm.includes(e.name.toLowerCase()) || norm.includes(e.title.toLowerCase())
  );
}
