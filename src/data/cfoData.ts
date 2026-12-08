import { FlowId, RouteId } from '../types/console';
import { SUPERVISOR_INCIDENTS } from './mockData';

export interface CfoValueTile {
  id: string;
  label: string;
  value: string;
  note: string;
  sparkline: number[];
  process: FlowId;
}

export interface CfoDecisionItem {
  id: string;
  question: string;
  amount: string;
  proposedBy: string;
  stepLabel: string;
  process: FlowId;
  targetRoute: RouteId;
}

export interface CfoEndToEndStep {
  stepNumber: number;
  title: string;
  stageLabel: string;
  statusTone: 'sage' | 'tan';
  /** Absent where people do the step today (manual). */
  digitalEmployee?: string;
  decidedBy: string;
}

export interface CfoHandledWeekItem {
  id: string;
  label: string;
  count: string;
  detail: string;
  process: FlowId;
}

export interface CfoControlItem {
  id: string;
  headline: string;
  detail: string;
  tone: 'sage' | 'navy' | 'tan';
  targetRoute?: RouteId;
}

export const CFO_VALUE_TILES: CfoValueTile[] = [
  {
    id: 'duty-caught',
    label: 'Duty caught',
    value: '$10,500',
    note: 'lot L-2211, landed cost check',
    sparkline: [1200, 1800, 900, 2400, 1600, 3100, 2200, 10500],
    process: 'source-to-pay',
  },
  {
    id: 'cost-per-invoice',
    label: 'Cost per invoice',
    value: '$3.10',
    note: 'was $9.40',
    sparkline: [9.4, 8.3, 7.1, 6.2, 5.1, 4.3, 3.6, 3.1],
    process: 'source-to-pay',
  },
  {
    id: 'touchless-invoices',
    label: 'Touchless invoices',
    value: '71%',
    note: 'up from 38% in 8 weeks',
    sparkline: [38, 42, 47, 53, 58, 63, 68, 71],
    process: 'source-to-pay',
  },
  {
    id: 'hours-returned',
    label: 'Hours returned',
    value: '126',
    note: 'to your teams, not headcount',
    sparkline: [52, 64, 71, 84, 92, 105, 118, 126],
    process: 'source-to-pay',
  },
];

export const CFO_NEEDS_DECISION: CfoDecisionItem[] = [
  {
    id: 'cfo-dec-1',
    question: 'Approve the second source Tembusu Microdevices for NVK-IC-2207?',
    amount: '$42,000 · illustrative',
    proposedBy: 'Onboarding specialist',
    stepLabel: 'Source and onboard 2.7',
    process: 'source-to-pay',
    targetRoute: 's2p-cases',
  },
  {
    id: 'cfo-dec-2',
    question: 'Claim back the $10,500 duty difference on the entry summary for PO-4471 / lot L-2211?',
    amount: '$10,500 · illustrative',
    proposedBy: 'Trade compliance analyst',
    stepLabel: 'Invoice 5.4',
    process: 'source-to-pay',
    targetRoute: 's2p-cases',
  },
  {
    id: 'cfo-dec-3',
    question: 'Raise the PO-4471 value to $42,000 above the $25,000 buyer limit?',
    amount: '$42,000 · illustrative',
    proposedBy: 'Buying assistant',
    stepLabel: 'Order 3.1',
    process: 'source-to-pay',
    targetRoute: 's2p-cases',
  },
];

export const CFO_END_TO_END_STORY: CfoEndToEndStep[] = [
  {
    stepNumber: 1,
    title: 'Supplier onboarded',
    stageLabel: 'Source and onboard 2.7',
    statusTone: 'sage',
    digitalEmployee: 'Onboarding specialist',
    decidedBy: 'Rafael Costa',
  },
  {
    stepNumber: 2,
    title: 'PO issued',
    stageLabel: 'Order 3.1',
    statusTone: 'sage',
    digitalEmployee: 'Buying assistant',
    decidedBy: 'Owen Carter',
  },
  {
    stepNumber: 3,
    title: 'Received, lot L-2211',
    stageLabel: 'Receive 4.1',
    statusTone: 'sage',
    decidedBy: 'Tom Gallagher',
  },
  {
    stepNumber: 4,
    title: 'Duty difference caught',
    stageLabel: 'Invoice 5.4, landed cost check',
    statusTone: 'tan',
    digitalEmployee: 'Trade compliance analyst',
    decidedBy: 'Priya Raman',
  },
  {
    stepNumber: 5,
    title: 'Paid, origin evidence requested',
    stageLabel: 'Pay 6.2 · Trade compliance',
    statusTone: 'tan',
    digitalEmployee: 'Trade compliance analyst',
    decidedBy: 'Claire Bennett & Priya Raman',
  },
];

export const CFO_HANDLED_THIS_WEEK: CfoHandledWeekItem[] = [
  {
    id: 'hw-s2p',
    label: 'Source to Pay',
    count: '148 invoices',
    detail: 'Matched and cleared within $25 / 1% tolerance without human rework',
    process: 'source-to-pay',
  },
];

export const CFO_CONTROLS_SUMMARY: CfoControlItem[] = [
  {
    id: 'ctrl-sod',
    headline: '0 segregation-of-duties breaks',
    detail: 'Supplier approval, three-way match, and treasury payment release remain separated',
    tone: 'sage',
  },
  {
    id: 'ctrl-limits',
    headline: '2 limits changed with approval',
    detail: 'Match tolerance and Invoice 5.4 duty rule updated with human sign-off',
    tone: 'navy',
    targetRoute: 'governance',
  },
  {
    id: 'ctrl-sup',
    headline: `Supervisor: ${SUPERVISOR_INCIDENTS.length} ${SUPERVISOR_INCIDENTS.length === 1 ? 'incident' : 'incidents'} open`,
    detail: SUPERVISOR_INCIDENTS.map((i) => i.title).join(' · '),
    tone: 'tan',
    targetRoute: 'supervisor',
  },
];
