import {
  DesignedEmployeeRecord,
  DigitalEmployeeProfile,
  DigitalEmployeeRecord,
  FlowId,
} from '../types/console';
import { ROLES_BY_ID } from './access/roles';
import { modePhrase } from './digitalEmployeeSteps';
import { money, S2P_STORY } from './s2pStory';

const BUYER_LIMIT = money(S2P_STORY.buyerLimit);
const RUN = S2P_STORY.paymentRun;
const role = (id: keyof typeof ROLES_BY_ID) => ROLES_BY_ID[id].name;
/** Health note of the three designed digital employees that the demo can switch on (rohan-digital-employees D1). */
const SWITCH_ON_NOTE = 'Designed. Switch it on in Demo controls.';
/** D3: the health note of one of those three once Demo controls has switched it on. */
export const SWITCHED_ON_HEALTH_NOTE = "Switched on in proposes only. Each item it prepares goes to a person's Inbox.";

/** D3: a designed job card as it reads once Demo controls has switched it on: Live, in proposes only. */
export function asSwitchedOn(p: DigitalEmployeeProfile): DigitalEmployeeProfile {
  return p.state === 'Live' ? p : { ...p, state: 'Live', mode: 'proposes-only', healthNote: SWITCHED_ON_HEALTH_NOTE };
}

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
      'The landed cost check on each entry summary.',
      'Comparing the declared origin with the supplier record.',
      'Requesting origin evidence from the supplier.',
      'Preparing the refund claim.',
    ],
    decisionTiers: {
      actsWithinPolicy: ['Requests missing declarations', 'Re-screens on list updates'],
      recommendsPersonApproves: ['Tariff code', 'Refund claim', 'Supplier hold'],
      peopleDecide: [
        'Deciding the origin of a part',
        'Approving the filing of a refund claim',
      ],
    },
    systems: {
      reads: ['Supplier master', 'POs', 'Receipts', 'Entry summaries', 'Restricted-party and tariff lists'],
      writes: ['Origin and tariff fields after approval', 'Hold requests'],
    },
    neverDoes: [
      'Release a shipment or a payment',
      'File an entry summary or a refund claim (the customs broker files them)',
      'Change supplier bank details',
    ],
    measures: [
      { label: 'Parts with origin declaration', value: '92%', trend: 'Estimate' },
      { label: 'Duty differences caught before payment', value: '$10,500', trend: 'Estimate' },
      { label: 'Days to clear a new supplier', value: '1.4 days', trend: 'Estimate' },
    ],
    healthStatus: 'Healthy',
    inboxItems: [
      {
        caseType: 'duty-correction',
        question: 'Claim back ${amount} duty on lot {lot}?',
        example: `Claim back ${money(10_500)} duty on lot L-2211?`,
        goesToRoleId: 'trade-compliance-lead',
        goesToNote: ` up to ${money(25_000)}, then ${role('controller')}, then ${role('cfo')}`,
        when: `Duty on the entry summary differs from the landed cost by more than ${money(1_000)}`,
      },
      {
        caseType: 'supplier-claim',
        question: 'Claim ${amount} from {supplier} for the duty on lot {lot}?',
        example: `Claim ${money(10_500)} from ${S2P_STORY.po4471.supplier.name} for the duty on lot L-2211?`,
        goesToRoleId: 'ap-lead',
        when: 'A person accepts the declared origin and the purchase order terms warranted another',
      },
    ],
    healthNote: 'Live on Source to Pay 5.4, the landed cost check; found the $10,500 duty difference on lot L-2211.',
  },

  // 2. Procurement: Sourcing analyst (rohan-digital-employees 4.1)
  {
    id: 'emp-sourcing-analyst',
    name: 'Sourcing analyst',
    title: 'Sourcing analyst',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 2.1', 'Source to Pay 2.6'],
    runsUnderRoleId: 'category-manager',
    mode: 'proposes-only',
    raisesCaseTypes: ['sourcing-recommendation'],
    state: 'Designed',
    brief: 'Watches price agreements and spend by category, compares quotes and recommends an award. A Category manager decides every award.',
    responsibilities: [
      'Lists price agreements that end within 90 days, by category.',
      'Finds spend that is outside any price agreement.',
      'Asks approved suppliers for quotes and compares them on price, lead time and delivery record.',
      'Drafts the award recommendation with the quotes attached.',
      'Drafts the price agreement once a person has awarded.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Reads spend, agreements and supplier delivery records',
        'Sends a request for quotes to suppliers that are already active',
        'Reminds a supplier whose quote is late',
      ],
      recommendsPersonApproves: [
        'Which supplier to award and at what price',
        'Whether to renew an agreement or go back to market',
        'Adding a second source',
      ],
      peopleDecide: [
        'Every award',
        'Negotiation with a supplier',
        'Inviting a supplier that is not yet active',
        'Signing the price agreement',
      ],
    },
    systems: {
      reads: ['Spend by category', 'Price agreements', 'Supplier delivery record', 'Quotes received'],
      writes: ['Requests for quotes', 'Award recommendations', 'Draft price agreements'],
    },
    neverDoes: [
      'Award a supplier',
      'Negotiate or agree a price',
      "Share one supplier's quote with another",
      'Contact a supplier that is not active',
      'Sign an agreement',
    ],
    measures: [
      { label: 'Agreements renewed before they end', value: '0 of 7 due in 90 days', trend: 'proposes only' },
      { label: 'Spend outside an agreement', value: '22%', trend: 'Packaging and indirect' },
      { label: 'Days from request to recommendation', value: '6' },
    ],
    inboxItems: [
      {
        caseType: 'sourcing-recommendation',
        question: 'Award {year} {item group} to {supplier}?',
        example: 'Award 2027 corrugated cartons to Halden Packaging?',
        goesToRoleId: 'category-manager',
        goesToNote: ' for the category',
        when: `An agreement ends within 90 days and quotes are in, or spend outside an agreement passes ${money(50_000)} a year for one item group`,
      },
    ],
    healthStatus: 'Healthy',
    healthNote: SWITCH_ON_NOTE,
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
      'Collecting supplier documents.',
      'Tax ID check.',
      'Sanctions screening.',
      'Duplicate supplier check.',
      'Preparing bank detail changes.',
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
        'The call-back to verify bank details',
        'Activating a supplier',
        'Approving bank detail changes',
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
    staysWithPeople: ['supplier activation', 'supplier bank change'],
    measures: [
      { label: 'Dossiers verified cleanly', value: '94.2%', trend: 'Estimate' },
      { label: 'Bank mismatches prevented', value: '100%', trend: 'Estimate' },
      { label: 'Onboarding cycle time', value: '1.8 days', trend: 'Estimate' },
    ],
    inboxItems: [
      {
        caseType: 'supplier-activation',
        question: 'Activate the new supplier {supplier}?',
        example: `Activate the new supplier ${S2P_STORY.supplierActivation.supplier}?`,
        goesToRoleId: 'supplier-master-lead',
        when: 'Its checks are complete and only the call-back remains',
      },
      {
        caseType: 'supplier-bank-change',
        question: 'Change the bank details for {supplier}?',
        example: `Change the bank details for ${S2P_STORY.bankChange.supplier}?`,
        goesToRoleId: 'supplier-master-lead',
        goesToNote: `, then ${role('controller')}`,
        when: 'A supplier asks for a bank change',
      },
    ],
    healthStatus: 'Attention',
    healthNote: 'Live on Source and onboard 2.3, 2.5, 2.8 and 2.9; 3 new suppliers in onboarding and 1 bank change waiting on the Supplier master lead.',
  },

  // 4. Procurement: Buying assistant (rohan-digital-employees 4.2; runs under Buyer, Kiran 10.1)
  {
    id: 'emp-buying-assistant',
    name: 'Buying assistant',
    title: 'Buying assistant',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 3.1', 'Source to Pay 3.2'],
    runsUnderRoleId: 'buyer',
    mode: 'proposes-only',
    raisesCaseTypes: ['draft-po-confirmation', 'po-above-buyer-cap'],
    state: 'Designed',
    brief: 'Turns approved requisitions into draft purchase orders at agreed prices, and chases order confirmations. A Buyer confirms every draft, and the Procurement operations lead approves above the buyer limit.',
    responsibilities: [
      'Drafts a purchase order from each approved requisition that has an agreed price.',
      'Checks the price, quantity and delivery term against the price agreement.',
      'Sends drafts with no agreed price to the Buyer untouched, and says why.',
      'Sends the purchase order to the supplier once a person has approved it.',
      "Chases the supplier's order confirmation and reports a late or changed date.",
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Drafts purchase orders at agreed prices',
        'Checks price and quantity against the agreement',
        'Reminds a supplier whose confirmation is late',
      ],
      recommendsPersonApproves: [
        `Every draft purchase order up to ${BUYER_LIMIT}, for the Buyer`,
        `Every purchase order above ${BUYER_LIMIT}, for the Procurement operations lead`,
        "Accepting a supplier's changed delivery date",
      ],
      peopleDecide: [
        'Orders with no agreed price',
        'Any change to price or terms',
        'Cancelling a purchase order',
      ],
    },
    systems: {
      reads: ['Approved requisitions', 'Price agreements', 'Active suppliers', 'Open purchase orders'],
      writes: ['Draft purchase orders', 'Purchase orders sent to suppliers, after approval', 'Confirmation reminders'],
    },
    neverDoes: [
      'Issue a purchase order that no person has approved',
      'Order from a supplier that is not active',
      'Change an agreed price',
      'Split an order to stay under the buyer limit',
    ],
    measures: [
      { label: 'Requisitions with an agreed price', value: '64%' },
      { label: 'Hours from approved requisition to draft', value: '0.5' },
      { label: 'Drafts the Buyer changed', value: 'measured from switch-on' },
    ],
    inboxItems: [
      {
        caseType: 'draft-po-confirmation',
        question: 'Confirm {n} draft purchase orders, ${total} together?',
        example: `Confirm 4 draft purchase orders, ${money(21_460)} together?`,
        goesToRoleId: 'buyer',
        when: `Drafts up to ${BUYER_LIMIT} each are ready; batched twice a day`,
      },
      {
        caseType: 'po-above-buyer-cap',
        question: `Approve {PO} for \${amount}, above the ${BUYER_LIMIT} buyer limit?`,
        example: `Approve PO-4517 for ${money(27_300)}, above the ${BUYER_LIMIT} buyer limit?`,
        goesToRoleId: 'procurement-operations-lead',
        when: 'A draft is above the limit. The Category manager for the category is informed',
      },
    ],
    healthStatus: 'Healthy',
    healthNote: SWITCH_ON_NOTE,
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
      'Capture checks on each incoming invoice.',
      'Duplicate check before an invoice reaches the payment proposal.',
      'Three-way match of purchase order, goods receipt and invoice.',
      'Chasing missing goods receipts.',
      'Preparing exceptions for the AP lead.',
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
        'Exceptions outside tolerance',
        'Invoices without a purchase order',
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
      { label: 'Straight-through match rate', value: '88.6%', trend: 'Estimate' },
      { label: 'Tolerance policy compliance', value: '100%', trend: 'Estimate' },
      { label: 'Duplicate invoices stopped before pay', value: '100%', trend: 'Estimate' },
    ],
    healthStatus: 'Healthy',
    inboxItems: [
      {
        caseType: 'invoice-match-exception',
        question: 'Accept a ${amount} price difference on {PO}?',
        example: `Accept a ${money(412)} price difference on ${S2P_STORY.duplicateInvoice.po}?`,
        goesToRoleId: 'ap-lead',
        when: `A match fails outside ${money(25)} or 1%, whichever is lower`,
      },
      {
        caseType: 'duplicate-invoice',
        question: 'Is invoice {number} a duplicate of {number}?',
        example: `Is invoice ${S2P_STORY.duplicateInvoice.invoice} a duplicate of MIS-20791?`,
        goesToRoleId: 'ap-lead',
        when: 'Only some details match. An exact duplicate is stopped without a person',
      },
    ],
    healthNote: 'Live on Source to Pay 5.1 and 5.2; 148 invoices matched without a person this week and 1 duplicate stopped.',
  },

  // 6. Finance: Payments & close analyst (rohan-digital-employees 4.3)
  {
    id: 'emp-payment-assistant',
    name: 'Payments & close analyst',
    title: 'Payments & close analyst',
    department: 'Finance',
    process: 'source-to-pay',
    steps: ['Source to Pay 6.1', 'Source to Pay 6.4'],
    runsUnderRoleId: 'controller',
    mode: 'proposes-only',
    // Access spec section 12: the one digital employee held in "proposes only" for every step.
    maxMode: 'proposes-only',
    raisesCaseTypes: ['payment-run-release'],
    state: 'Designed',
    brief: 'Prepares the weekly payment proposal from invoices that are matched and due, flags anything unusual, and matches payments to the bank statement afterwards. The Controller releases every run.',
    responsibilities: [
      'Builds the payment proposal from matched invoices due by the run date.',
      'Holds invoices for a supplier with an open bank change, and says which case holds them.',
      'Flags a first payment to a new supplier or to a changed bank account.',
      'Lists early payment discounts worth taking.',
      'After the run, matches payments to the bank statement and lists what does not match.',
      'At month end, lists goods received that have not been invoiced.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Builds the proposal',
        'Holds invoices that a rule says to hold',
        'Matches payments to the bank statement',
      ],
      recommendsPersonApproves: [
        'The payment proposal, for the Controller',
        'Taking an early payment discount',
        'Paying an invoice before its due date',
      ],
      peopleDecide: [
        'Release of every payment run',
        'Any payment outside the weekly run',
        'Releasing a held invoice',
        'Signing the bank reconciliation and the month-end close',
      ],
    },
    systems: {
      reads: ['Matched invoices and due dates', 'Supplier bank status', 'Open bank change cases', 'Bank statement'],
      writes: ['Payment proposal', 'List of unmatched bank items', 'Month-end list of goods received not invoiced'],
    },
    neverDoes: [
      'Release a payment',
      'Create or send a payment file',
      "Change a supplier's bank details",
      'Remove a hold',
      'Pay an invoice that is not matched',
    ],
    staysWithPeople: ['payment run release'],
    measures: [
      { label: "Invoices in Friday's proposal", value: String(RUN.invoices), trend: money(RUN.amount) },
      { label: 'Held by a rule', value: String(RUN.held), trend: money(RUN.heldAmount) },
      { label: 'Early payment discounts found', value: '2', trend: money(412) },
    ],
    inboxItems: [
      {
        caseType: 'payment-run-release',
        question: "Approve Friday's payment proposal: {n} invoices, ${amount}?",
        example: `Approve Friday's payment proposal: 183 invoices, ${money(594_160)}?`,
        goesToRoleId: 'controller',
        goesToNote: `, then ${role('cfo')} as second approver above ${money(1_000_000)} or when the run holds a first payment to a changed bank account`,
        when: `The proposal is ready, two working days before the run. ${role('ap-lead')} is informed`,
      },
    ],
    healthStatus: 'Healthy',
    healthNote: SWITCH_ON_NOTE,
  },

  // 7. Procurement: Requisition assistant (rohan-digital-employees 4.4, designed only)
  {
    id: 'emp-requisition-assistant',
    name: 'Requisition assistant',
    title: 'Requisition assistant',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 1.1', 'Source to Pay 1.2'],
    runsUnderRoleId: 'buyer',
    mode: 'proposes-only',
    // Going live needs the case type requisition-approval, decided by the Budget owner (Kiran 10.4).
    raisesCaseTypes: [],
    state: 'Designed',
    brief: 'Helps an employee turn a need into a complete requisition: the right item, an active supplier, the agreed price and a cost centre with budget. A Budget owner approves every requisition.',
    responsibilities: [
      'Asks the requester for what is missing in plain questions.',
      'Finds the item in the catalogue and the agreed price.',
      'Checks the cost centre has budget left.',
      'Warns when the same item was requested in the last 30 days.',
      'Sends requests with no agreed price to the Buyer.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Completes a requisition from a catalogue item',
        'Checks budget and recent requests',
      ],
      recommendsPersonApproves: [
        'The completed requisition, for the Budget owner',
        'A different item or supplier with an agreed price',
      ],
      peopleDecide: [
        'Approval of the spend',
        'Buying outside the catalogue',
        'Spending over budget',
      ],
    },
    systems: {
      reads: ['Catalogue and price agreements', 'Cost centre budgets', 'Requisitions of the last 30 days'],
      writes: ['Draft requisitions'],
    },
    neverDoes: [
      'Approve spend',
      'Choose a supplier that is not active',
      'Change a cost centre',
      'Create a purchase order',
    ],
    measures: [
      { label: 'Requisitions complete the first time', value: 'target 90%' },
      { label: 'Requests for an item with an agreed price', value: '64% today' },
    ],
    inboxItems: [
      {
        question: 'Approve a ${amount} requisition for {item}?',
        example: `Approve a ${money(2_340)} requisition for safety gloves?`,
        goesToRoleId: 'budget-owner',
        goesToNote: ' of the cost centre',
        when: 'A requisition is complete',
      },
      {
        question: 'Complete this request: no agreed price for {item}',
        example: 'Complete this request: no agreed price for label printer ribbons',
        goesToRoleId: 'buyer',
        when: 'A request has no agreed price',
      },
    ],
    healthNote: 'Designed. Needs a Budget owner in the console before it can go live.',
  },

  // 8. Operations: Receiving assistant (rohan-digital-employees 4.5, designed only)
  {
    id: 'emp-receiving-assistant',
    name: 'Receiving assistant',
    title: 'Receiving assistant',
    department: 'Operations',
    process: 'source-to-pay',
    steps: ['Source to Pay 4.1'],
    runsUnderRoleId: 'receiving-clerk',
    mode: 'proposes-only',
    // Going live needs the case type receipt-difference, decided by the Buyer (Kiran 10.4).
    raisesCaseTypes: [],
    state: 'Designed',
    brief: "Prepares the goods receipt from the supplier's delivery note and the purchase order, so the Receiving clerk confirms a count instead of typing one. It chases receipts that an invoice is waiting for.",
    responsibilities: [
      'Reads the delivery note and finds the purchase order and line.',
      'Prepares the receipt with quantity and lot number for the clerk to confirm.',
      'Flags a short, over or early delivery.',
      'Lists purchase orders with an invoice waiting for a receipt, oldest first.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Prepares a receipt for confirmation',
        'Reminds the dock about a receipt an invoice is waiting for',
      ],
      recommendsPersonApproves: [
        'Every receipt, for the Receiving clerk',
        'Accepting a short or over delivery, for the Buyer',
      ],
      peopleDecide: [
        'Confirming what was physically received',
        'Rejecting a delivery',
        'Accepting a quantity that differs from the purchase order',
      ],
    },
    systems: {
      reads: ['Delivery notes', 'Open purchase orders', 'Invoices waiting for a receipt'],
      writes: ['Draft goods receipts', 'Receipt reminders'],
    },
    neverDoes: [
      'Record a receipt that no person has confirmed',
      'Change a purchase order quantity',
      'Release an invoice',
    ],
    measures: [
      { label: 'Invoices waiting for a receipt', value: '2 today', trend: 'PO-4478' },
      { label: 'Receipts recorded the day goods arrive', value: 'target 95%' },
    ],
    inboxItems: [
      {
        question: 'Confirm the receipt of {quantity} × {item} for {PO}?',
        example: `Confirm the receipt of 400 × corrugated cartons for ${S2P_STORY.waitingForReceipt.po}?`,
        goesToRoleId: 'receiving-clerk',
        goesToNote: ' for the dock',
        when: 'A receipt is ready for the clerk to confirm',
      },
      {
        question: 'Accept a delivery of {received} against {ordered} on {PO}?',
        example: `Accept a delivery of 380 against 400 on ${S2P_STORY.waitingForReceipt.po}?`,
        goesToRoleId: 'buyer',
        when: 'A delivery is short or over',
      },
    ],
    healthNote: "Designed. Would have put the PO-4478 receipt in the Plant South dock's Inbox instead of an email.",
  },

  // 9. Oversight: Supervisor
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
      { label: 'Rule enforcement fidelity', value: '100%', trend: 'Estimate' },
      { label: 'Incident detection latency', value: '<1 sec', trend: 'Estimate' },
      { label: 'Ledger integrity verification', value: 'Verified intact', trend: 'Estimate' },
    ],
    healthStatus: 'Healthy',
    inboxItems: [],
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
    roleByFlow: { 'source-to-pay': 'Quotes, award recommendation and draft agreement (Source and onboard 2.1, 2.6)' },
    stageByFlow: { 'source-to-pay': 'Source and onboard · Steps 2.1, 2.6' },
  },
  'emp-buying-assistant': {
    roleByFlow: { 'source-to-pay': 'Draft purchase orders and confirmations (Order 3.1, 3.2)' },
    stageByFlow: { 'source-to-pay': 'Order · Steps 3.1, 3.2' },
  },
  'emp-payment-assistant': {
    roleByFlow: { 'source-to-pay': 'Payment proposal and bank statement (Pay 6.1, 6.4)' },
    stageByFlow: { 'source-to-pay': 'Pay · Steps 6.1, 6.4' },
  },
  'emp-requisition-assistant': {
    roleByFlow: { 'source-to-pay': 'Complete requisitions (Need 1.1, 1.2)' },
    stageByFlow: { 'source-to-pay': 'Need · Steps 1.1, 1.2' },
  },
  'emp-receiving-assistant': {
    roleByFlow: { 'source-to-pay': 'Prepared goods receipts (Receive 4.1)' },
    stageByFlow: { 'source-to-pay': 'Receive · Step 4.1' },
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

/** `switchedOnIds`: designed digital employees switched on in the demo (D3), listed as live. */
export function getRosterActiveEmployeesForFlow(flowId: FlowId, switchedOnIds: readonly string[] = []): DigitalEmployeeRecord[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter(
    (p) => (p.state === 'Live' || switchedOnIds.includes(p.id)) && isFlowWorker(p)
  ).map(asSwitchedOn).map((p) => {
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
      ...(p.mode === 'acts-within-limits' ? { modeText: modePhrase(p.id, p.mode) } : {}),
      healthNote: p.healthNote ?? p.brief,
      dailyLimit: meta.dailyLimit ?? p.decisionTiers.actsWithinPolicy[0] ?? '',
      escalationThreshold: meta.escalationThreshold ?? p.decisionTiers.peopleDecide[0] ?? '',
    };
  });
}

export function getRosterDesignedEmployeesForFlow(flowId: FlowId, switchedOnIds: readonly string[] = []): DesignedEmployeeRecord[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter(
    (p) => p.state === 'Designed' && !switchedOnIds.includes(p.id) && isFlowWorker(p)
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
        meta.projectedNote ?? (p.measures[0] ? `${p.measures[0].label} · ${p.measures[0].value}` : ''),
      runsUnderRoleId: p.runsUnderRoleId,
      mode: p.mode,
      catalogueStatus: 'designed',
    };
  });
}

/** A job card by id, as designed. Whether it is live in this state is `isLive(id, cases)` (D3), passed as data. */
export function getDigitalEmployeeProfile(id: string): DigitalEmployeeProfile | undefined {
  return DIGITAL_EMPLOYEES_ROSTER.find((e) => e.id === id);
}

/**
 * The card's one-line summary of what a digital employee sends to people: the example wording of
 * each Inbox item (the same data as the profile), with the role it goes to. Null when it sends none.
 */
export function sendsToPeopleLine(profile: DigitalEmployeeProfile | undefined): string | null {
  if (!profile || profile.inboxItems.length === 0) return null;
  return `Sends to people (examples): ${profile.inboxItems.map((i) => `"${i.example}" to ${ROLES_BY_ID[i.goesToRoleId].name}`).join(' · ')}`;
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
