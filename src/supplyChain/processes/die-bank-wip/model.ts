// Die bank and WIP: where wafers sit across the stages, which are on hold or ageing, and the die
// bank against its target in weeks of demand. Fictional products and illustrative figures.

export const STAGES = ['Fab out', 'Probe', 'Die bank', 'Assembly', 'Final test'] as const;
export type Stage = (typeof STAGES)[number];

export interface Product {
  product: string;
  weeklyDemand: number;
  wafers: Record<Stage, number>;
  valuePerWafer: number;
  holds: { reason: string; wafers: number; days: number }[];
  /** Wafers in the die bank older than 180 days. */
  aged: number;
}

export const PRODUCTS: Product[] = [
  {
    product: 'NX-800',
    weeklyDemand: 60,
    wafers: { 'Fab out': 120, Probe: 80, 'Die bank': 420, Assembly: 70, 'Final test': 55 },
    valuePerWafer: 3150,
    holds: [{ reason: 'Quality hold, probe yield', wafers: 40, days: 45 }],
    aged: 0,
  },
  {
    product: 'NX-42',
    weeklyDemand: 25,
    wafers: { 'Fab out': 30, Probe: 20, 'Die bank': 60, Assembly: 25, 'Final test': 20 },
    valuePerWafer: 2800,
    holds: [],
    aged: 0,
  },
  {
    product: 'NX-310',
    weeklyDemand: 8,
    wafers: { 'Fab out': 0, Probe: 10, 'Die bank': 150, Assembly: 8, 'Final test': 6 },
    valuePerWafer: 1900,
    holds: [{ reason: 'Engineering hold, old revision', wafers: 30, days: 210 }],
    aged: 120,
  },
];

/** Holds older than this are escalated. */
export const HOLD_ESCALATE_DAYS = 30;

export interface DieBankCheck {
  product: string;
  /** Die bank wafers free to use: not on hold. */
  available: number;
  target: number;
  gap: number;
  weeksOnHand: number;
  action: 'Release more starts' | 'Slow starts' | 'On target';
  agedValue: number;
  staleHolds: Product['holds'];
}

export function checkDieBank(p: Product, targetWeeks: number): DieBankCheck {
  const held = p.holds.reduce((s, h) => s + h.wafers, 0);
  const available = p.wafers['Die bank'] - held;
  const target = p.weeklyDemand * targetWeeks;
  const gap = available - target;
  // Within a week of demand either side counts as on target.
  const action = gap < -p.weeklyDemand ? 'Release more starts' : gap > p.weeklyDemand ? 'Slow starts' : 'On target';
  return {
    product: p.product,
    available,
    target,
    gap,
    weeksOnHand: Math.round((available / p.weeklyDemand) * 10) / 10,
    action,
    agedValue: p.aged * p.valuePerWafer,
    staleHolds: p.holds.filter((h) => h.days > HOLD_ESCALATE_DAYS),
  };
}

export function totalWip(products: Product[]): Record<Stage, number> {
  return Object.fromEntries(STAGES.map((s) => [s, products.reduce((sum, p) => sum + p.wafers[s], 0)])) as Record<Stage, number>;
}
