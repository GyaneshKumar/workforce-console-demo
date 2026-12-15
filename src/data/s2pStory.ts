// The Source to Pay story: one source of truth for the seeded dates, amounts,
// document numbers and names (build spec rohan-s2p-process.md, section 3).

/** Stage names, in order (build spec, section 2). */
export type S2PStageName = 'Need' | 'Source and onboard' | 'Order' | 'Receive' | 'Invoice' | 'Pay';

export interface PaymentRun {
  /** Next weekly run. */
  date: string;
  invoices: number;
  /** USD. */
  amount: number;
  /** Invoices held out of the run. They are inside `invoices` (section 12, R3). */
  held: number;
  /** USD, the held invoices together: Orrin Plastics, 3 invoices (section 12, R3). */
  heldAmount: number;
  heldReason: string;
}

export interface Part {
  number: string;
  name: string;
  quantity: number;
  /** USD a unit, as on the purchase order and in the landed cost (Malaysia origin, duty $0). */
  unitPrice: number;
  /** USD a unit, landed cost once the duty is included. */
  landedCostWithDuty: number;
}

/** The rows of the PO-4471 table in section 3.3. `text` is the Value cell, word for word. */
export interface Po4471 {
  part: { number: string; name: string; text: string };
  supplier: { name: string; shortName: string; location: string; status: string; text: string };
  purchaseOrder: {
    number: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    incoterm: string;
    paymentTermsDays: number;
    importer: string;
    text: string;
  };
  goodsReceipt: {
    quantity: number;
    lot: string;
    location: string;
    date: string;
    recordedBy: string;
    /** Section 3.3: no stock hold, the lot carries this flag and stays usable. */
    lotFlag: string;
    text: string;
  };
  supplierInvoice: { supplier: string; amount: number; dueOn: string; status: string; paid: boolean; text: string };
  entrySummary: {
    filedOn: string;
    filedBy: string;
    declaredOrigin: string;
    dutyLabel: string;
    duty: number;
    text: string;
  };
  landedCost: {
    assumedOrigin: string;
    assumedDuty: number;
    unitCost: number;
    unitCostWithDuty: number;
    text: string;
  };
  dutyPayment: { amount: number; paidOn: string; basis: string; text: string };
  lastFilingDate: { date: string; text: string };
}

export interface TimelineRow {
  /** "When" cell, word for word. */
  when: string;
  /** Null where the "Stage" cell is empty. */
  stage: S2PStageName | null;
  /** Step code where the "Stage" cell names one, e.g. "5.4". */
  step: string | null;
  event: string;
  /** Who acted: the person or role named in the "Event" cell. Null where it names nobody. */
  who: string | null;
  /** Null where the "State" cell is empty. */
  state: 'Closed' | 'Closed without a person' | 'Open' | null;
  /** Closed history case named in the "State" cell. */
  historyCase: { id: string; title: string } | null;
}

export interface WeeklyInvoices {
  total: number;
  /** Matched without a person. */
  touchless: number;
  /** Match exceptions resolved by the AP lead. */
  resolvedByPerson: number;
  waitingForReceipt: number;
  duplicatesStopped: number;
}

/** A Home tile; the shown text is the parts joined with " · ". */
export interface HomeTile {
  value: string;
  label: string;
  period: string;
  note: string;
}

export interface ControlHeld {
  label: string;
  count: number;
  /** Section 3.5: the bank change row is amber until the Controller approves S2P-6109. */
  tone: 'ok' | 'amber';
}

export interface StageStripRow {
  stage: S2PStageName;
  line: string;
  /** Null where the "Waiting line" cell is empty. */
  waiting: string | null;
}

export interface S2PStory {
  now: string;
  todayLabel: string;
  paymentRun: PaymentRun;
  tolerance: string;
  buyerLimit: number;
  part: Part;
  po4471: Po4471;
  timeline: readonly TimelineRow[];
  weeklyInvoices: WeeklyInvoices;
  /** Section 13.2: what "this week" means. The words on screen stay "this week". */
  weekLabel: string;
  /** Section 13.2: the 08:20 batch recorded in S2P-6107. Never shown as "matched today". */
  matchedInBatch0820: number;
  /** USD, the 08:20 batch together (section 4.7). */
  matchedInBatch0820Amount: number;
  homeTiles: {
    matched: HomeTile;
    screenings: HomeTile;
    touchless: HomeTile;
    costPerInvoice: HomeTile;
  };
  controlsHeld: readonly ControlHeld[];
  stageStrip: readonly StageStripRow[];
  lastFilingDate: string;
  /** Section 4.2: Tembusu's origin evidence arrives on this case at this demo time. */
  evidenceArrival: { caseId: string; at: string };
  /** Section 4.3: the bank detail change (S2P-6109). */
  bankChange: BankChangeStory;
  /** Section 4.5: the new supplier waiting for activation (S2P-6104). */
  supplierActivation: SupplierActivationStory;
  /** Section 4.6: the purchase order above the buyer limit (S2P-3102). */
  po4502: Po4502Story;
  /** Section 4.4: the duplicate invoice stopped before payment (S2P-6108). */
  duplicateInvoice: DuplicateInvoiceStory;
  /** Sections 3.4 and 4.7: the two invoices waiting for the Plant South dock receipt (S2P-6106). */
  waitingForReceipt: { po: string; invoices: number; amount: number; dock: string; askedAt: string };
  /** Five working days after Tue 17 Nov: the day a Sent back case returns (R6, R8). */
  sentBackReturnDay: string;
}

export interface BankChangeStory {
  caseId: string;
  supplier: string;
  /** "Mon 16 Nov": the request arrived by email. */
  requestedOn: string;
}

export interface SupplierActivationStory {
  caseId: string;
  supplier: string;
  /** USD, the requisition waiting to become the first purchase order. */
  firstOrderAmount: number;
  awardedOn: string;
  insuranceValidTo: string;
}

export interface Po4502Story {
  caseId: string;
  number: string;
  supplier: string;
  quantity: number;
  part: string;
  partName: string;
  /** USD a unit. */
  unitPrice: number;
  /** USD. */
  amount: number;
  requisitionApprovedOn: string;
  /** The Buyer who prepared it (section 3.2). */
  buyerId: string;
}

export interface DuplicateInvoiceStory {
  caseId: string;
  supplier: string;
  invoice: string;
  amount: number;
  po: string;
  receivedAt: string;
  postedOn: string;
  dueOn: string;
}

/**
 * USD amount as shown on screen: "$10,500", "$612,400"; cents only when there are any: "$4.20".
 */
export function money(n: number): string {
  const cents = Math.round(n * 100) % 100 !== 0;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
}

/** A count as shown on screen: "10,000". */
function units(n: number): string {
  return n.toLocaleString('en-US');
}

// Values used in more than one place below, defined once. `as const` keeps them read-only
// for consumers of S2P_STORY.
const PAYMENT_RUN = {
  date: 'Fri 20 Nov',
  invoices: 186,
  amount: 612_400,
  held: 3,
  heldAmount: 18_240,
  heldReason: 'a bank change',
} as const satisfies PaymentRun;
/** The day the duty is paid as declared. Its own date: same day as the supplier payment run, not tied to it. */
const DUTY_PAYMENT_DATE = 'Fri 20 Nov';
const TOLERANCE = 'within $25 or 1%, whichever is lower';
const BUYER_LIMIT = 25_000;
const PART = {
  number: 'NVK-IC-2207',
  name: 'driver chip',
  quantity: 10_000,
  unitPrice: 4.2,
  landedCostWithDuty: 5.25,
} as const satisfies Part;
const PO_NUMBER = 'PO-4471';
const PO_AMOUNT = 42_000;
const DUTY = 10_500;
const LOT = 'L-2211';
const LOT_FLAG = 'origin under review';
const LAST_FILING_DATE = '8 Sep 2027';
const INVOICE_DUE = '16 Dec';
const WEEKLY_INVOICES = {
  total: 208,
  touchless: 148,
  resolvedByPerson: 57,
  waitingForReceipt: 2,
  duplicatesStopped: 1,
} as const satisfies WeeklyInvoices;

/** Share of this week's invoices matched without a person, in whole percent: 71. */
export function touchlessRate(): number {
  return Math.round((WEEKLY_INVOICES.touchless / WEEKLY_INVOICES.total) * 100);
}

export const S2P_STORY = {
  // 3.1 Clock and company
  now: '2026-11-17T11:30',
  todayLabel: 'TUESDAY 17 NOVEMBER · SOURCE TO PAY',
  paymentRun: PAYMENT_RUN,

  // 2 (Flow notes) and 3.5 (Home tile)
  tolerance: TOLERANCE,
  // 3.3 timeline, Tue 10 Nov
  buyerLimit: BUYER_LIMIT,

  // 3.3 The part and its documents
  part: PART,
  po4471: {
    part: { number: PART.number, name: PART.name, text: `${PART.number}, ${PART.name}` },
    supplier: {
      name: 'Tembusu Microdevices Sdn Bhd',
      shortName: 'Tembusu',
      location: 'Penang, Malaysia',
      status: 'active · bank verified by call-back',
      text: 'Tembusu Microdevices Sdn Bhd, Penang, Malaysia. Status "active · bank verified by call-back"',
    },
    purchaseOrder: {
      number: PO_NUMBER,
      quantity: PART.quantity,
      unitPrice: PART.unitPrice,
      amount: PO_AMOUNT,
      incoterm: 'FCA Penang',
      paymentTermsDays: 30,
      importer: 'Norvik',
      text: `${PO_NUMBER} · ${units(PART.quantity)} units at ${money(PART.unitPrice)} · ${money(PO_AMOUNT)} · FCA Penang · 30-day terms · Norvik is the importer`,
    },
    goodsReceipt: {
      quantity: PART.quantity,
      lot: LOT,
      location: 'Plant North dock',
      date: 'Mon 16 Nov',
      recordedBy: 'Tom Gallagher',
      lotFlag: LOT_FLAG,
      text: `${units(PART.quantity)} units · lot ${LOT} · Plant North dock · Mon 16 Nov · recorded by Tom Gallagher`,
    },
    supplierInvoice: {
      supplier: 'Tembusu',
      amount: PO_AMOUNT,
      dueOn: INVOICE_DUE,
      status: `Matched · due ${INVOICE_DUE}`,
      paid: false,
      text: `Tembusu · ${money(PO_AMOUNT)} · "Matched · due ${INVOICE_DUE}" · not yet paid`,
    },
    entrySummary: {
      filedOn: 'Fri 13 Nov',
      filedBy: 'the customs broker',
      declaredOrigin: 'China',
      dutyLabel: 'additional duty on China-origin goods',
      duty: DUTY,
      text: `Filed Fri 13 Nov by the customs broker · declares China origin · additional duty on China-origin goods ${money(DUTY)}`,
    },
    landedCost: {
      assumedOrigin: 'Malaysia',
      assumedDuty: 0,
      unitCost: PART.unitPrice,
      unitCostWithDuty: PART.landedCostWithDuty,
      text: `Assumed Malaysia origin, duty ${money(0)}, ${money(PART.unitPrice)} a unit. With the duty: ${money(PART.landedCostWithDuty)} a unit`,
    },
    dutyPayment: {
      amount: DUTY,
      paidOn: DUTY_PAYMENT_DATE,
      basis: 'as declared',
      text: `${money(DUTY)}, paid ${DUTY_PAYMENT_DATE} as declared`,
    },
    lastFilingDate: { date: LAST_FILING_DATE, text: `Claim can be filed until ${LAST_FILING_DATE}` },
  },

  // 3.3 Timeline
  timeline: [
    {
      when: 'Mon 2 Nov',
      stage: 'Need',
      step: null,
      event: `Requisition for ${units(PART.quantity)} × ${PART.number} approved by the budget owner`,
      who: 'Budget owner',
      state: 'Closed',
      historyCase: null,
    },
    {
      when: 'Tue 3 to Fri 6 Nov',
      stage: 'Source and onboard',
      step: null,
      event:
        'Hannah Brooks awards the second source to Tembusu. Onboarding specialist runs the checks. Rafael Costa verifies the bank account by call-back and activates the supplier on Fri 6 Nov',
      who: 'Hannah Brooks, Onboarding specialist, Rafael Costa',
      state: 'Closed',
      historyCase: { id: 'S2P-5980', title: 'Supplier activation' },
    },
    {
      when: 'Tue 10 Nov',
      stage: 'Order',
      step: null,
      event: `Buyer creates ${PO_NUMBER} for ${money(PO_AMOUNT)}. Above the ${money(BUYER_LIMIT)} buyer limit, approved by Owen Carter, issued`,
      who: 'Buyer, Owen Carter',
      state: 'Closed',
      historyCase: { id: 'S2P-3077', title: `${PO_NUMBER} approval` },
    },
    {
      when: 'Fri 13 Nov',
      stage: null,
      step: null,
      event: 'Customs broker files the entry summary',
      who: 'Customs broker',
      state: null,
      historyCase: null,
    },
    {
      when: 'Mon 16 Nov',
      stage: 'Receive',
      step: null,
      event: `Tom Gallagher records ${units(PART.quantity)} units, lot ${LOT}, at Plant North dock`,
      who: 'Tom Gallagher',
      state: 'Closed',
      historyCase: null,
    },
    {
      when: 'Tue 17 Nov 08:18',
      stage: 'Invoice',
      step: '5.4',
      event: `Trade compliance analyst finds a ${money(DUTY)} duty line on the entry summary that the landed cost did not include`,
      who: 'Trade compliance analyst',
      state: null,
      historyCase: null,
    },
    {
      when: 'Tue 17 Nov 08:20',
      stage: 'Invoice',
      step: '5.2',
      event: 'Exceptions analyst matches PO, receipt and invoice and schedules the supplier invoice for 16 Dec',
      who: 'Exceptions analyst',
      state: 'Closed without a person',
      historyCase: null,
    },
    {
      when: 'Tue 17 Nov 08:22',
      stage: 'Invoice',
      step: '5.4',
      event:
        `Trade compliance analyst raises S2P-6105, flags lot ${LOT} as "${LOT_FLAG}" and asks Tembusu for origin evidence`,
      who: 'Trade compliance analyst',
      state: 'Open',
      historyCase: null,
    },
    {
      when: 'Tue 17 Nov 08:24',
      stage: null,
      step: null,
      event: 'Priya Raman claims S2P-6105',
      who: 'Priya Raman',
      state: null,
      historyCase: null,
    },
    {
      when: DUTY_PAYMENT_DATE,
      stage: 'Pay',
      step: null,
      event: `Duty of ${money(DUTY)} paid as declared`,
      who: null,
      state: null,
      historyCase: null,
    },
    {
      when: 'Wed 16 Dec',
      stage: 'Pay',
      step: null,
      event: 'Tembusu invoice paid',
      who: null,
      state: null,
      historyCase: null,
    },
  ],

  // 3.4 Counts: "Invoices this week"
  weeklyInvoices: WEEKLY_INVOICES,
  weekLabel: 'the last 7 days',
  matchedInBatch0820: 7,
  matchedInBatch0820Amount: 66_610,

  // 3.5 Home figures: tiles
  homeTiles: {
    matched: {
      value: String(WEEKLY_INVOICES.touchless),
      label: 'invoices matched without a person',
      period: `this week, of ${WEEKLY_INVOICES.total}`,
      note: TOLERANCE,
    },
    screenings: {
      value: '37',
      label: 'supplier screenings passed',
      period: 'this week',
      note: 're-screen of active suppliers · 0 hits',
    },
    touchless: {
      value: `${touchlessRate()}%`,
      label: 'touchless invoices',
      period: 'this week',
      note: 'was 38% at go-live in June',
    },
    costPerInvoice: {
      value: money(3.1),
      label: 'cost per invoice',
      period: 'current run rate',
      note: `was ${money(9.4)} at go-live`,
    },
  },

  // 3.5 Home figures: controls held this week
  controlsHeld: [
    // Section 12, R1 and R2: one duplicate (S2P-6108); the bank change waits for its call-back.
    { label: 'segregation-of-duties breaks', count: 0, tone: 'ok' },
    { label: 'duplicate invoices stopped', count: WEEKLY_INVOICES.duplicatesStopped, tone: 'ok' },
    { label: 'bank detail change waiting for call-back', count: 1, tone: 'amber' },
    { label: 'supervisor incident open', count: 1, tone: 'amber' },
  ],

  // 3.5 Home figures: stage strip
  stageStrip: [
    { stage: 'Need', line: '12 requisitions today', waiting: null },
    { stage: 'Source and onboard', line: '3 new suppliers in onboarding today', waiting: '2 waiting on Supplier master lead' },
    { stage: 'Order', line: 'PO-4502 awaiting approval', waiting: '1 waiting on Owen Carter' },
    { stage: 'Receive', line: `Lot ${LOT} received Monday`, waiting: null },
    { stage: 'Invoice', line: `${WEEKLY_INVOICES.touchless} matched this week`, waiting: '1 waiting on Priya Raman' },
    {
      stage: 'Pay',
      line: `Next run Fri · ${PAYMENT_RUN.invoices} invoices, ${money(PAYMENT_RUN.amount)} · ${PAYMENT_RUN.held} held (${money(PAYMENT_RUN.heldAmount)}) for ${PAYMENT_RUN.heldReason}`,
      waiting: null,
    },
  ],

  // 3.3 "Last filing date"
  lastFilingDate: LAST_FILING_DATE,

  // 4.2 The evidence arriving during the tour ("Tembusu evidence received" in Demo controls)
  evidenceArrival: { caseId: 'S2P-6105', at: '2026-11-17T14:10' },

  // 4.3 to 4.7 The other case types (prompt R8)
  bankChange: { caseId: 'S2P-6109', supplier: 'Orrin Plastics', requestedOn: 'Mon 16 Nov' },
  supplierActivation: {
    caseId: 'S2P-6104',
    supplier: 'Kestrel Components',
    firstOrderAmount: 12_600,
    awardedOn: 'Thu 12 Nov',
    insuranceValidTo: '30 Jun 2027',
  },
  po4502: {
    caseId: 'S2P-3102',
    number: 'PO-4502',
    supplier: 'Corvane Electronics',
    quantity: 6_000,
    part: 'NVK-CN-1140',
    partName: 'connectors',
    unitPrice: 5.3,
    amount: 31_800,
    requisitionApprovedOn: 'Fri 13 Nov',
    buyerId: 'nadia-reyes',
  },
  duplicateInvoice: {
    caseId: 'S2P-6108',
    supplier: 'Marlow Industrial Supply',
    invoice: 'MIS-20817',
    amount: 8_900,
    po: 'PO-4455',
    receivedAt: 'Tue 17 Nov 07:52',
    postedOn: 'Mon 9 Nov',
    dueOn: '9 Dec',
  },
  waitingForReceipt: { po: 'PO-4478', invoices: WEEKLY_INVOICES.waitingForReceipt, amount: 3_420, dock: 'Plant South dock', askedAt: '08:05' },
  sentBackReturnDay: 'Tue 24 Nov',
} as const satisfies S2PStory;

export type S2PStoryData = typeof S2P_STORY;
