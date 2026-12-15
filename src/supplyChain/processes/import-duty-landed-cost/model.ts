// Import, duty and landed cost (process 15). TC-4 keeps supplier origin declarations current and
// checks them against evidence; TC-5 checks the broker's draft entry against the PO and the
// evidence before filing, and gives finance the landed cost. Seeded with the Marlow Optics entry
// from the semiconductors deck. Duty rates are illustrative, not a statement of any tariff.

export interface Declaration {
  supplier: string;
  origin: string;
  ageMonths: number;
}

export interface OriginEvidence {
  source: string;
  origin: string;
}

export interface Shipment {
  po: string;
  supplier: string;
  part: string;
  qty: number;
  unitPrice: number;
  freight: number;
  insuranceRate: number;
  brokerFee: number;
  /** Processing fees charged on customs value, as a rate. */
  processingFeeRate: number;
  poOrigin: string;
}

export const SHIPMENT: Shipment = {
  po: 'PO-5512',
  supplier: 'Marlow Optics',
  part: 'OSA-220 optical sub-assembly',
  qty: 6000,
  unitPrice: 35,
  freight: 6300,
  insuranceRate: 0.003,
  brokerFee: 450,
  processingFeeRate: 0.0035,
  poOrigin: 'Malaysia',
};

export const DECLARATION: Declaration = { supplier: 'Marlow Optics', origin: 'Malaysia', ageMonths: 24 };

export const EVIDENCE: OriginEvidence[] = [
  { source: 'Plant record: final assembly and test in Penang', origin: 'Malaysia' },
  { source: 'Bill of material: lens and housing from Shenzhen hub', origin: 'China' },
  { source: 'Commercial invoice: ship-from Shenzhen hub', origin: 'China' },
];

/** Duty rate by origin for this part's tariff heading; illustrative. */
export function dutyRate(origin: string, additionalChinaPct: number): number {
  const base = 0.025;
  return origin === 'China' ? base + additionalChinaPct / 100 : base;
}

export const DECLARATION_MAX_AGE_MONTHS = 12;

export interface OriginCheck {
  declarationCurrent: boolean;
  /** Origin the evidence supports: where the last substantial transformation took place. */
  supportedOrigin: string;
  conflicts: string[];
}

/**
 * TC-4: a declaration older than twelve months needs refreshing. The supported origin is where
 * final assembly and test happen (the plant record), not where the goods were shipped from.
 */
export function checkOrigin(decl: Declaration, evidence: OriginEvidence[]): OriginCheck {
  const plant = evidence.find((e) => e.source.startsWith('Plant record'));
  const supportedOrigin = plant?.origin ?? decl.origin;
  return {
    declarationCurrent: decl.ageMonths <= DECLARATION_MAX_AGE_MONTHS,
    supportedOrigin,
    conflicts: evidence.filter((e) => e.origin !== supportedOrigin).map((e) => `${e.source} says ${e.origin}`),
  };
}

export interface LandedCost {
  origin: string;
  goodsValue: number;
  freight: number;
  insurance: number;
  duty: number;
  fees: number;
  total: number;
  perUnit: number;
}

export function landedCost(s: Shipment, origin: string, additionalChinaPct: number): LandedCost {
  const goodsValue = s.qty * s.unitPrice;
  const insurance = Math.round(goodsValue * s.insuranceRate);
  const duty = Math.round(goodsValue * dutyRate(origin, additionalChinaPct));
  const fees = s.brokerFee + Math.round(goodsValue * s.processingFeeRate);
  const total = goodsValue + s.freight + insurance + duty + fees;
  return { origin, goodsValue, freight: s.freight, insurance, duty, fees, total, perUnit: total / s.qty };
}

export interface EntryCheck {
  brokerOrigin: string;
  supportedOrigin: string;
  mismatch: boolean;
  /** Extra duty if the broker's draft is filed as it stands. */
  dutyAtRisk: number;
  asDrafted: LandedCost;
  asSupported: LandedCost;
}

/** TC-5: compares the broker's draft entry with the PO and the supported origin before filing. */
export function checkEntry(s: Shipment, brokerOrigin: string, origin: OriginCheck, additionalChinaPct: number): EntryCheck {
  const asDrafted = landedCost(s, brokerOrigin, additionalChinaPct);
  const asSupported = landedCost(s, origin.supportedOrigin, additionalChinaPct);
  return {
    brokerOrigin,
    supportedOrigin: origin.supportedOrigin,
    mismatch: brokerOrigin !== origin.supportedOrigin,
    dutyAtRisk: asDrafted.duty - asSupported.duty,
    asDrafted,
    asSupported,
  };
}

/** Standard cost finance holds for the part, per unit (set when the origin was last confirmed). */
export const STANDARD_COST_PER_UNIT = 36.4;
