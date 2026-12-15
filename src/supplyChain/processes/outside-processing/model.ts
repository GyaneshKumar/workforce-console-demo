// Outside processing: wafers consigned to a subcontractor for bump and test, reconciled lot by
// lot, with a yield claim when a lot comes back below the contract yield.
// Fictional subcontractor and illustrative figures.

export interface OspLot {
  lot: string;
  wafersSent: number;
  wafersReturned: number;
  /** Good die as a share of gross die, as reported by the subcontractor. */
  yieldPct: number;
}

export const CONTRACT = {
  subcontractor: 'Kestrel Test Services',
  po: 'PO-OSP-2291',
  grossDiePerWafer: 600,
  contractYieldPct: 96,
  dieValue: 12,
  /** The contract caps a yield claim per lot. */
  claimCapPerLot: 15_000,
};

export const LOTS: OspLot[] = [
  { lot: 'K-116', wafersSent: 25, wafersReturned: 25, yieldPct: 97.4 },
  { lot: 'K-117', wafersSent: 25, wafersReturned: 25, yieldPct: 96.8 },
  { lot: 'K-118', wafersSent: 25, wafersReturned: 25, yieldPct: 91 },
  { lot: 'K-119', wafersSent: 25, wafersReturned: 24, yieldPct: 96.2 },
];

export interface LotCheck extends OspLot {
  missingWafers: number;
  shortfallDie: number;
  yieldClaim: number;
  missingClaim: number;
  claim: number;
}

export function checkLot(lot: OspLot, c = CONTRACT): LotCheck {
  const missingWafers = lot.wafersSent - lot.wafersReturned;
  const gross = lot.wafersReturned * c.grossDiePerWafer;
  const shortfallDie = lot.yieldPct < c.contractYieldPct ? Math.round((gross * (c.contractYieldPct - lot.yieldPct)) / 100) : 0;
  const yieldClaim = Math.min(shortfallDie * c.dieValue, c.claimCapPerLot);
  // A wafer lost at the subcontractor is claimed at the good die it would have given.
  const missingClaim = Math.round(missingWafers * c.grossDiePerWafer * (c.contractYieldPct / 100) * c.dieValue);
  return { ...lot, missingWafers, shortfallDie, yieldClaim, missingClaim, claim: yieldClaim + missingClaim };
}

export function withYield(lots: OspLot[], lot: string, yieldPct: number): OspLot[] {
  return lots.map((l) => (l.lot === lot ? { ...l, yieldPct } : l));
}
