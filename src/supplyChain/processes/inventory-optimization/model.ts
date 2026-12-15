// Inventory optimization (process 10). INV-2 rescores excess risk when demand changes, INV-4 cuts
// or defers open wafer starts, INV-3 moves die to a sister product, and INV-6 proposes a reserve
// for aged lots before close. Seeded with the NX-40 forecast cut from the semiconductors deck.
// Quantities are in wafer equivalents. Fictional products; illustrative figures.

export interface InventoryInput {
  item: string;
  /** Usable wafers in the die bank (held lots already excluded). */
  dieBank: number;
  /** Wafers in assembly and test. */
  wip: number;
  /** Open wafer starts at the foundry. */
  openStarts: number;
  /** Starts that can be cancelled with no penalty. */
  cancellableFree: number;
  /** Starts that can be deferred a quarter with no penalty. */
  deferrableFree: number;
  /** Monthly demand before the change, in wafers. */
  monthlyDemand: number;
  /** Cover the stock policy targets, in months. */
  targetCoverMonths: number;
  /** Standard cost of one wafer of NX-40 die. */
  waferCost: number;
  sister: { item: string; maxAbsorb: number; demandChangePct: number };
  /** Lots older than twelve months, in wafers. */
  agedWafers: number;
  /** Share of an aged lot's cost the reserve policy sets aside. */
  agedReserveRate: number;
}

export const SEED: InventoryInput = {
  item: 'NX-40',
  dieBank: 1620,
  wip: 700,
  openStarts: 400,
  cancellableFree: 250,
  deferrableFree: 150,
  monthlyDemand: 544,
  targetCoverMonths: 6,
  waferCost: 3150,
  sister: { item: 'NX-42', maxAbsorb: 600, demandChangePct: 25 },
  agedWafers: 200,
  agedReserveRate: 0.5,
};

export function totalSupply(input: InventoryInput): number {
  return input.dieBank + input.wip + input.openStarts;
}

export interface RiskScore {
  demandAfter: number;
  coverBefore: number;
  coverAfter: number;
  /** Wafers above the policy's target cover, never below zero. */
  excessWafers: number;
  excessValue: number;
  drivers: string[];
}

/** INV-2: rescores cover and excess for a forecast change. */
export function scoreRisk(input: InventoryInput, forecastCutPct: number): RiskScore {
  const supply = totalSupply(input);
  const demandAfter = input.monthlyDemand * (1 - forecastCutPct / 100);
  const target = demandAfter * input.targetCoverMonths;
  const excessWafers = Math.max(0, Math.round(supply - target));
  const drivers: string[] = [];
  if (forecastCutPct > 0) drivers.push(`Forecast cut ${forecastCutPct}%`);
  if (input.openStarts > 0) drivers.push(`${input.openStarts} open wafer starts`);
  return {
    demandAfter,
    coverBefore: supply / input.monthlyDemand,
    coverAfter: demandAfter > 0 ? supply / demandAfter : Infinity,
    excessWafers,
    excessValue: excessWafers * input.waferCost,
    drivers,
  };
}

export interface SupplyPlan {
  cancelStarts: number;
  deferStarts: number;
  moveToSister: number;
  /** Excess left after every action, in wafers. */
  residualExcess: number;
  coverAfterPlan: number;
  /** Spend not made this quarter: cancelled and deferred starts at cost. */
  spendAvoided: number;
}

/**
 * INV-4 then INV-3: cancel free starts first, then defer free starts, then move die to the sister
 * product, each only as far as the excess needs. Starts that would cost a penalty are never touched.
 */
export function planSupply(input: InventoryInput, risk: RiskScore): SupplyPlan {
  let excess = risk.excessWafers;
  const cancelStarts = Math.min(excess, input.cancellableFree);
  excess -= cancelStarts;
  const deferStarts = Math.min(excess, input.deferrableFree, input.openStarts - cancelStarts);
  excess -= deferStarts;
  const moveToSister = input.sister.demandChangePct > 0 ? Math.min(excess, input.sister.maxAbsorb) : 0;
  excess -= moveToSister;
  const supplyAfter = totalSupply(input) - cancelStarts - deferStarts - moveToSister;
  return {
    cancelStarts,
    deferStarts,
    moveToSister,
    residualExcess: excess,
    coverAfterPlan: risk.demandAfter > 0 ? supplyAfter / risk.demandAfter : Infinity,
    spendAvoided: (cancelStarts + deferStarts) * input.waferCost,
  };
}

export interface ReserveProposal {
  agedWafers: number;
  residualExcess: number;
  amount: number;
  basis: string;
}

/** INV-6: reserve for aged lots, plus any excess the plan could not remove, at standard cost. */
export function proposeReserve(input: InventoryInput, plan: SupplyPlan): ReserveProposal {
  const aged = input.agedWafers * input.waferCost * input.agedReserveRate;
  const residual = plan.residualExcess * input.waferCost;
  return {
    agedWafers: input.agedWafers,
    residualExcess: plan.residualExcess,
    amount: Math.round(aged + residual),
    basis: `${input.agedWafers} wafers older than 12 months at ${Math.round(input.agedReserveRate * 100)}% of cost${plan.residualExcess > 0 ? `, plus ${plan.residualExcess} wafers of excess the plan could not remove, at full cost` : ''}`,
  };
}
