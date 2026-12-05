import { RouteId } from '../types/console';

export interface CfoValueTile {
  id: string;
  label: string;
  value: string;
  note: string;
  sparkline: number[];
  process: 'all' | 'inventory' | 'source-to-pay' | 'trade-compliance';
}

export interface CfoPillarMetric {
  label: string;
  value: string;
  detail?: string;
  trend: 'up' | 'down' | 'neutral';
}

export interface CfoPillarCard {
  id: 'procurement' | 'inventory' | 'trade-compliance';
  name: string;
  status: 'On track' | 'Watch';
  statusTone: 'sage' | 'tan';
  flowRoute: RouteId;
  metrics: [CfoPillarMetric, CfoPillarMetric, CfoPillarMetric];
}

export interface CfoDecisionItem {
  id: string;
  question: string;
  amount: string;
  proposedBy: string;
  stepLabel: string;
  process: 'inventory' | 'source-to-pay' | 'trade-compliance';
  targetRoute: RouteId;
}

export interface CfoEndToEndStep {
  stepNumber: number;
  title: string;
  stageLabel: string;
  statusTone: 'sage' | 'tan';
  digitalEmployee: string;
  decidedBy: string;
}

export interface CfoHandledWeekItem {
  id: string;
  label: string;
  count: string;
  detail: string;
  process: 'inventory' | 'source-to-pay' | 'trade-compliance';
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
    note: 'lot L-2211, four-way match',
    sparkline: [1200, 1800, 900, 2400, 1600, 3100, 2200, 10500],
    process: 'all',
  },
  {
    id: 'stock-at-risk',
    label: 'Stock protected',
    value: '$186,000',
    note: 'NVK-IC-2207 shortage at Plant North, covered by second source',
    sparkline: [92, 110, 105, 134, 152, 178, 194, 186],
    process: 'all',
  },
  {
    id: 'cost-per-invoice',
    label: 'Cost per invoice',
    value: '$3.10',
    note: 'was $9.40',
    sparkline: [9.4, 8.3, 7.1, 6.2, 5.1, 4.3, 3.6, 3.1],
    process: 'all',
  },
  {
    id: 'touchless-invoices',
    label: 'Touchless invoices',
    value: '71%',
    note: 'up from 38% in 8 weeks',
    sparkline: [38, 42, 47, 53, 58, 63, 68, 71],
    process: 'all',
  },
  {
    id: 'hours-returned',
    label: 'Hours returned',
    value: '126',
    note: 'to your teams, not headcount',
    sparkline: [52, 64, 71, 84, 92, 105, 118, 126],
    process: 'all',
  },
];

export const CFO_PILLAR_CARDS: CfoPillarCard[] = [
  {
    id: 'procurement',
    name: 'Procurement',
    status: 'On track',
    statusTone: 'sage',
    flowRoute: 's2p-flow',
    metrics: [
      { label: 'Touchless invoices', value: '71%', detail: 'up from 38%', trend: 'up' },
      { label: 'Cost per invoice', value: '$3.10', detail: 'was $9.40', trend: 'down' },
      { label: 'Supplier onboarding', value: '4 days', detail: 'was 11', trend: 'down' },
    ],
  },
  {
    id: 'inventory',
    name: 'Inventory',
    status: 'Watch',
    statusTone: 'tan',
    flowRoute: 'inventory-flow',
    metrics: [
      { label: 'Stock at risk', value: '$186,000', detail: 'covered by second source', trend: 'neutral' },
      { label: 'Shortages seen', value: '3 weeks earlier', trend: 'up' },
      { label: 'Stock record accuracy', value: '98.6%', trend: 'up' },
    ],
  },
  {
    id: 'trade-compliance',
    name: 'Trade compliance',
    status: 'Watch',
    statusTone: 'tan',
    flowRoute: 'tc-flow',
    metrics: [
      { label: 'Screenings', value: '37', detail: '0 restricted-party hits', trend: 'up' },
      { label: 'Duty caught before payment', value: '$10,500', trend: 'up' },
      { label: 'Parts with origin declaration', value: '92%', trend: 'up' },
    ],
  },
];

export const CFO_NEEDS_DECISION: CfoDecisionItem[] = [
  {
    id: 'cfo-dec-1',
    question: 'Approve the second source Tembusu Microdevices for NVK-IC-2207?',
    amount: '$42,000 · illustrative',
    proposedBy: 'Onboarding specialist',
    stepLabel: 'Source 2.7',
    process: 'source-to-pay',
    targetRoute: 's2p-cases',
  },
  {
    id: 'cfo-dec-2',
    question: 'Approve a $10,500 broker correction on PO-4471 / Lot L-2211?',
    amount: '$10,500 · illustrative',
    proposedBy: 'Trade compliance analyst',
    stepLabel: 'Pay 6.1',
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
  {
    id: 'cfo-dec-4',
    question: 'Release the NX-800 module restock at Plant Central for $11,200?',
    amount: '$11,200 · illustrative',
    proposedBy: 'Replenishment planner',
    stepLabel: 'Inventory Act',
    process: 'inventory',
    targetRoute: 'inventory-cases',
  },
];

export const CFO_END_TO_END_STORY: CfoEndToEndStep[] = [
  {
    stepNumber: 1,
    title: 'Shortage flagged',
    stageLabel: 'Inventory',
    statusTone: 'sage',
    digitalEmployee: 'Replenishment planner',
    decidedBy: 'Dana Whitfield',
  },
  {
    stepNumber: 2,
    title: 'Supplier onboarded',
    stageLabel: 'Source 2.7',
    statusTone: 'sage',
    digitalEmployee: 'Onboarding specialist',
    decidedBy: 'Rafael Costa',
  },
  {
    stepNumber: 3,
    title: 'PO issued',
    stageLabel: 'Order 3.1',
    statusTone: 'sage',
    digitalEmployee: 'Buying assistant',
    decidedBy: 'Owen Carter',
  },
  {
    stepNumber: 4,
    title: 'Received, lot L-2211',
    stageLabel: 'Receive 4.1',
    statusTone: 'sage',
    digitalEmployee: 'Receiving & invoice clerk',
    decidedBy: 'Tom Gallagher',
  },
  {
    stepNumber: 5,
    title: 'Duty difference caught',
    stageLabel: 'Pay 6.1, four-way match',
    statusTone: 'tan',
    digitalEmployee: 'Exceptions analyst',
    decidedBy: 'David Patel',
  },
  {
    stepNumber: 6,
    title: 'Paid, origin evidence requested',
    stageLabel: 'Pay 6.2 · Trade compliance',
    statusTone: 'tan',
    digitalEmployee: 'Trade compliance analyst',
    decidedBy: 'Claire Bennett & Priya Raman',
  },
];

export const CFO_HANDLED_THIS_WEEK: CfoHandledWeekItem[] = [
  {
    id: 'hw-inv',
    label: 'Inventory',
    count: '212 checks',
    detail: 'Stock position checks, cover scans, and bounded replenishment within $4,000 cap',
    process: 'inventory',
  },
  {
    id: 'hw-s2p',
    label: 'Source to Pay',
    count: '148 invoices',
    detail: 'Matched and cleared within $25 / 1% tolerance without human rework',
    process: 'source-to-pay',
  },
  {
    id: 'hw-tc',
    label: 'Trade compliance',
    count: '37 screenings',
    detail: 'Ownership, restricted-party, and country-of-origin checks completed',
    process: 'trade-compliance',
  },
];

export const CFO_CONTROLS_SUMMARY: CfoControlItem[] = [
  {
    id: 'ctrl-sod',
    headline: '0 segregation-of-duties breaks',
    detail: 'Supplier approval, four-way match, and treasury payment release remain separated',
    tone: 'sage',
  },
  {
    id: 'ctrl-limits',
    headline: '2 limits changed with approval',
    detail: 'Safety-stock alert and Pay 6.1 duty rule updated with human sign-off · illustrative',
    tone: 'navy',
    targetRoute: 'governance',
  },
  {
    id: 'ctrl-sup',
    headline: 'Supervisor: 1 incident open',
    detail: 'Source 2.7 bank callback & lot L-2211 duty variance under active review',
    tone: 'tan',
    targetRoute: 'supervisor',
  },
];
