// Demand and supply planning (process 1). PL-1 blends the statistical forecast with customer
// signals and checks forecast bias; PL-2 nets the plan against stock and receipts week by week and
// raises shortage signals with planned orders. Seeded on NX-800, consistent with order management.
// Fictional data; illustrative figures.

export interface PlanningInput {
  item: string;
  weeks: number;
  statForecast: number;
  onHand: number;
  receipts: Record<number, number>;
  lotSize: number;
  leadTimeWeeks: number;
  /** Actual demand against the statistical forecast over the last six weeks. */
  history: { forecast: number; actual: number }[];
}

export const SEED: PlanningInput = {
  item: 'NX-800',
  weeks: 8,
  statForecast: 300,
  onHand: 900,
  receipts: { 2: 600, 4: 800 },
  lotSize: 200,
  leadTimeWeeks: 3,
  history: [
    { forecast: 300, actual: 318 },
    { forecast: 300, actual: 342 },
    { forecast: 300, actual: 329 },
    { forecast: 300, actual: 351 },
    { forecast: 300, actual: 336 },
    { forecast: 300, actual: 340 },
  ],
};

/** Bias as a percentage: positive when actual demand runs above forecast. */
export function forecastBias(history: PlanningInput['history']): number {
  const f = history.reduce((s, h) => s + h.forecast, 0);
  const a = history.reduce((s, h) => s + h.actual, 0);
  return f ? ((a - f) / f) * 100 : 0;
}

/** PL-1: statistical forecast for weeks 1 and 2 (orders are firm), customer uplift from week 3. */
export function blendedForecast(input: PlanningInput, upliftPct: number): number[] {
  return Array.from({ length: input.weeks }, (_, i) => (i < 2 ? input.statForecast : Math.round(input.statForecast * (1 + upliftPct / 100))));
}

export interface WeekRow {
  week: number;
  demand: number;
  receipt: number;
  plannedReceipt: number;
  projected: number;
  belowSafety: boolean;
}

export interface PlannedOrder {
  needWeek: number;
  releaseWeek: number;
  qty: number;
  /** Release week has already passed: the buyer must expedite. */
  insideLeadTime: boolean;
}

/** PL-2: nets demand against stock and receipts; plans lots to stay at or above safety stock. */
export function net(input: PlanningInput, demand: number[], safetyStock: number): { rows: WeekRow[]; orders: PlannedOrder[] } {
  const rows: WeekRow[] = [];
  const orders: PlannedOrder[] = [];
  let projected = input.onHand;
  demand.forEach((d, i) => {
    const week = i + 1;
    const receipt = input.receipts[week] ?? 0;
    let after = projected + receipt - d;
    let planned = 0;
    if (after < safetyStock) {
      planned = Math.ceil((safetyStock - after) / input.lotSize) * input.lotSize;
      after += planned;
      const releaseWeek = week - input.leadTimeWeeks;
      orders.push({ needWeek: week, releaseWeek, qty: planned, insideLeadTime: releaseWeek < 1 });
    }
    rows.push({ week, demand: d, receipt, plannedReceipt: planned, projected: after, belowSafety: planned > 0 });
    projected = after;
  });
  return { rows, orders };
}
