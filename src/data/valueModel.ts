import { money, S2P_STORY } from './s2pStory';

// Review items M1 and M2: the money behind Home's counts. Every figure here is illustrative,
// built from the seeded Norvik week, and every one carries the formula that produced it so a
// CFO can check it. Assumptions are named once, below, and nothing else is invented.

/** The assumptions a client would replace with their own. All illustrative. */
export const VALUE_ASSUMPTIONS = {
  /** Loaded cost of an AP hour: salary, benefits and overhead. */
  loadedHourlyRate: 62,
  /** Cost per invoice at go-live in June, all of it people time (the "was" figure on Home). */
  baselineCostPerInvoice: 9.4,
  /** People cost per invoice today: review of exceptions, approvals, supplier queries. */
  currentPeopleCostPerInvoice: 2.35,
  /** Digital workforce run cost per invoice: platform fee spread over volume, cloud and model use. */
  runCostPerInvoice: 0.75,
  /** One-off cost to set up Source to Pay (connect, configure, test, go live). */
  oneOffSetupCost: 40_000,
  /** Working weeks a year. */
  weeksPerYear: 52,
  /** Days payable outstanding at go-live and today, and the policy target. */
  dpoBaseline: 38,
  dpoNow: 41,
  dpoTarget: 45,
} as const;

const A = VALUE_ASSUMPTIONS;
const WEEK = S2P_STORY.weeklyInvoices;
const RUN = S2P_STORY.paymentRun;

const round1 = (n: number) => Math.round(n * 10) / 10;
const minutesPerInvoice = (cost: number) => (cost / A.loadedHourlyRate) * 60;

const baselineMinutes = minutesPerInvoice(A.baselineCostPerInvoice);
const currentMinutes = minutesPerInvoice(A.currentPeopleCostPerInvoice);
const currentCostPerInvoice = A.currentPeopleCostPerInvoice + A.runCostPerInvoice;
const hoursReturnedPerWeek = ((baselineMinutes - currentMinutes) * WEEK.total) / 60;
const annualInvoices = WEEK.total * A.weeksPerYear;
const annualNetSaving = (A.baselineCostPerInvoice - currentCostPerInvoice) * annualInvoices;
const annualRunCost = A.runCostPerInvoice * annualInvoices;
const paybackMonths = A.oneOffSetupCost / (annualNetSaving / 12);

export interface ValueFigure {
  label: string;
  value: string;
  /** How the figure is computed, in words a finance reader can check. */
  formula: string;
  /** Counted in payback, or shown but deliberately left out of it. */
  counted: boolean;
  note?: string;
}

/** The headline value figures, in the order the Value page shows them. */
export const VALUE_HEADLINE: ValueFigure[] = [
  {
    label: 'Hours returned to the AP team this week',
    value: `${round1(hoursReturnedPerWeek)} hours`,
    formula: `(${round1(baselineMinutes)} min at go-live − ${round1(currentMinutes)} min now) per invoice × ${WEEK.total} invoices ÷ 60. Minutes = people cost per invoice ÷ ${money(A.loadedHourlyRate)} an hour`,
    counted: true,
    note: 'Hours go back to the team for analysis and supplier work; no headcount is removed',
  },
  {
    label: 'Cost per invoice',
    value: `${money(currentCostPerInvoice)} (was ${money(A.baselineCostPerInvoice)})`,
    formula: `People ${money(A.currentPeopleCostPerInvoice)} + digital workforce run cost ${money(A.runCostPerInvoice)}`,
    counted: true,
  },
  {
    label: 'Net AP saving a year',
    value: money(Math.round(annualNetSaving)),
    formula: `(${money(A.baselineCostPerInvoice)} − ${money(currentCostPerInvoice)}) × ${annualInvoices.toLocaleString('en-US')} invoices a year (${WEEK.total} a week × ${A.weeksPerYear}). The run cost is already subtracted`,
    counted: true,
  },
  {
    label: 'Payback',
    value: `${round1(paybackMonths)} months`,
    formula: `${money(A.oneOffSetupCost)} one-off set-up ÷ (${money(Math.round(annualNetSaving))} net saving ÷ 12)`,
    counted: true,
    note: 'Counts only AP cost saved. Duty recovered and discounts are left out until they are banked',
  },
];

/** What the digital workforce costs to run, so cost per invoice can be checked. */
export const RUN_COST: ValueFigure[] = [
  {
    label: 'Run cost this week',
    value: money(Math.round(A.runCostPerInvoice * WEEK.total)),
    formula: `${money(A.runCostPerInvoice)} × ${WEEK.total} invoices`,
    counted: true,
  },
  {
    label: 'Run cost a year',
    value: money(Math.round(annualRunCost)),
    formula: `${money(A.runCostPerInvoice)} × ${annualInvoices.toLocaleString('en-US')} invoices`,
    counted: true,
  },
];

/** Value found but not yet banked: shown, never counted in payback. */
export const VALUE_NOT_YET_BANKED: ValueFigure[] = [
  {
    label: 'Duty identified on lot L-2211',
    value: money(S2P_STORY.po4471.entrySummary.duty),
    formula: 'Duty on the entry summary − duty in the landed cost, found before payment',
    counted: false,
    note: 'Identified, not claimed, not recovered. It counts only once the refund is received',
  },
  {
    label: 'Duty claimed',
    value: money(0),
    formula: 'Refund claims filed with the customs broker',
    counted: false,
    note: 'Waiting for the supplier’s origin evidence (S2P-6105)',
  },
  {
    label: 'Duty recovered',
    value: money(0),
    formula: 'Refunds received',
    counted: false,
  },
];

export interface CashLine {
  label: string;
  value: string;
  note: string;
}

/** Review item M2: this week's cash out and what holds it back. */
export function cashThisWeek(bankChangeOpen: boolean): CashLine[] {
  const held = bankChangeOpen ? RUN.heldAmount : 0;
  return [
    { label: `Payment run, ${RUN.date}`, value: money(RUN.amount), note: `${RUN.invoices} matched and approved invoices` },
    {
      label: 'Held out of the run',
      value: money(held),
      note: bankChangeOpen
        ? `${RUN.held} Orrin Plastics invoices, held for a bank change until the call-back (S2P-6109)`
        : 'Nothing held',
    },
    { label: 'Cash out this week', value: money(RUN.amount - held), note: 'Run less what is held; released by the Controller' },
    {
      label: 'Invoices waiting for a receipt',
      value: money(3_420),
      note: `${WEEK.waitingForReceipt} invoices on PO-4478, not in the run until the Plant South dock records the goods (S2P-6106)`,
    },
    {
      label: 'Days payable outstanding',
      value: `${A.dpoNow} days`,
      note: `Was ${A.dpoBaseline} at go-live; policy target ${A.dpoTarget}. Paying on the due date, not early, is what moved it`,
    },
  ];
}
