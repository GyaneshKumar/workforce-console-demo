// Supplier quality: incoming inspection by AQL sampling, skip-lot status, and a return-to-vendor
// claim when a lot fails. Fictional supplier and illustrative figures.

/** AQL 0.65, general inspection level II, single sampling (a shortened table). */
const AQL_PLAN = [
  { maxLot: 1200, sample: 80, accept: 1 },
  { maxLot: 3200, sample: 125, accept: 2 },
  { maxLot: 10_000, sample: 200, accept: 3 },
  { maxLot: 35_000, sample: 315, accept: 5 },
];

export function samplingPlan(lotSize: number) {
  const row = AQL_PLAN.find((r) => lotSize <= r.maxLot) ?? AQL_PLAN[AQL_PLAN.length - 1];
  return { sample: row.sample, accept: row.accept, reject: row.accept + 1 };
}

export const LOT = {
  lot: 'HS-26-0871',
  supplier: 'Halvorsen Substrates',
  item: 'BT substrate, 12-layer',
  qty: 5000,
  unitPrice: 18.4,
  /** Results of the supplier's last lots, newest first. */
  history: ['Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted', 'Accepted'] as const,
  inspectionCost: 1200,
  sortCostPerUnit: 0.35,
};

/** Ten accepted lots in a row earn skip-lot: one lot in three is inspected. */
export function skipLotEligible(history: readonly string[]): boolean {
  return history.length >= 10 && history.slice(0, 10).every((h) => h === 'Accepted');
}

export interface InspectionResult {
  sample: number;
  accept: number;
  defects: number;
  passed: boolean;
  defectRatePct: number;
  /** Defective units expected in the whole lot at the sample rate. */
  expectedDefective: number;
  rtvClaim: number;
  sortCost: number;
}

export function inspect(lot: typeof LOT, defects: number): InspectionResult {
  const plan = samplingPlan(lot.qty);
  const defectRatePct = (defects / plan.sample) * 100;
  return {
    sample: plan.sample,
    accept: plan.accept,
    defects,
    passed: defects <= plan.accept,
    defectRatePct,
    expectedDefective: Math.round((lot.qty * defectRatePct) / 100),
    rtvClaim: Math.round(lot.qty * lot.unitPrice + lot.inspectionCost),
    sortCost: Math.round(lot.qty * lot.sortCostPerUnit),
  };
}

/** Above this sample defect rate the lot goes back; below it a sort at the supplier's cost is enough. */
export const RTV_THRESHOLD_PCT = 2;
