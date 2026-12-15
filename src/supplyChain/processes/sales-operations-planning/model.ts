// Sales and operations planning: monthly demand against fab capacity, and three costed ways
// to close the gap. Fictional, illustrative figures.

export interface SopInput {
  family: string;
  months: string[];
  /** Units per month before the growth signal from sales. */
  baseDemand: number[];
  capacity: number;
  /** Extra units a month an overtime shift can add. */
  overtimeCapacity: number;
  overtimeCostPerUnit: number;
  holdingCostPerUnitMonth: number;
  marginPerUnit: number;
}

export const SEED: SopInput = {
  family: 'NX-800 family',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  baseDemand: [8000, 8500, 9500, 10000, 10500, 9500],
  capacity: 10000,
  overtimeCapacity: 1500,
  overtimeCostPerUnit: 9,
  holdingCostPerUnitMonth: 1.5,
  marginPerUnit: 42,
};

export function demandWithGrowth(input: SopInput, growthPct: number): number[] {
  return input.baseDemand.map((d) => Math.round(d * (1 + growthPct / 100)));
}

export interface ScenarioResult {
  id: 'overtime' | 'build-ahead' | 'constrain';
  /** Units made on overtime. */
  overtimeUnits: number;
  /** Units short that are not shipped. */
  lostUnits: number;
  addedCost: number;
  lostMargin: number;
  total: number;
}

function result(id: ScenarioResult['id'], input: SopInput, overtimeUnits: number, holding: number, lostUnits: number): ScenarioResult {
  const addedCost = overtimeUnits * input.overtimeCostPerUnit + holding;
  const lostMargin = lostUnits * input.marginPerUnit;
  return { id, overtimeUnits, lostUnits, addedCost, lostMargin, total: addedCost + lostMargin };
}

export function shortfall(input: SopInput, demand: number[]): number[] {
  return demand.map((d) => Math.max(0, d - input.capacity));
}

/** Cover each month's gap with overtime, up to the overtime limit. */
export function overtimeOnly(input: SopInput, demand: number[]): ScenarioResult {
  let ot = 0;
  let lost = 0;
  for (const gap of shortfall(input, demand)) {
    const covered = Math.min(gap, input.overtimeCapacity);
    ot += covered;
    lost += gap - covered;
  }
  return result('overtime', input, ot, 0, lost);
}

/** Run at full capacity every month, carry the spare as stock, then use overtime for what is left. */
export function buildAhead(input: SopInput, demand: number[]): ScenarioResult & { endStock: number[] } {
  let stock = 0;
  let ot = 0;
  let lost = 0;
  let holding = 0;
  const endStock: number[] = [];
  // Build ahead only as much as later months will need.
  const futureNeed = demand.map((_, i) => shortfall(input, demand.slice(i + 1)).reduce((s, g) => s + g, 0));
  demand.forEach((d, i) => {
    const spare = Math.max(0, input.capacity - d);
    const build = Math.min(spare, Math.max(0, futureNeed[i] - stock));
    stock += build;
    const gap = Math.max(0, d - input.capacity);
    const fromStock = Math.min(gap, stock);
    stock -= fromStock;
    const covered = Math.min(gap - fromStock, input.overtimeCapacity);
    ot += covered;
    lost += gap - fromStock - covered;
    holding += stock * input.holdingCostPerUnitMonth;
    endStock.push(stock);
  });
  return { ...result('build-ahead', input, ot, holding, lost), endStock };
}

/** Ship only what capacity allows. */
export function constrain(input: SopInput, demand: number[]): ScenarioResult {
  return result('constrain', input, 0, 0, shortfall(input, demand).reduce((s, g) => s + g, 0));
}

export function cheapest(results: ScenarioResult[]): ScenarioResult {
  return results.reduce((a, b) => (b.total < a.total ? b : a));
}
