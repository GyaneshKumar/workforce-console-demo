// Supplier sourcing and qualification: weighted RFQ scoring and the gaps that stop an award.
// Fictional suppliers and illustrative figures.

export interface Bid {
  supplier: string;
  country: string;
  unitPrice: number;
  /** Defects per million in the last twelve months, or from the sample lot for a new supplier. */
  ppm: number;
  onTimePct: number;
  /** 1 (low) to 5 (high): financial, geographic and single-site risk. */
  risk: number;
  /** Qualification steps not yet complete. */
  gaps: string[];
}

export const RFQ = {
  ref: 'RFQ-2026-118',
  part: 'BT substrate, 12-layer',
  annualQty: 240_000,
  bids: [
    { supplier: 'Halvorsen Substrates', country: 'Norway', unitPrice: 18.4, ppm: 120, onTimePct: 96, risk: 2, gaps: [] },
    { supplier: 'Kaito Materials', country: 'Japan', unitPrice: 16.6, ppm: 160, onTimePct: 95, risk: 2, gaps: ['Conflict minerals declaration'] },
    { supplier: 'Sunrise Electro', country: 'Malaysia', unitPrice: 15.9, ppm: 900, onTimePct: 85, risk: 4, gaps: ['ISO 9001 audit', 'PPAP sample approval'] },
  ] as Bid[],
};

/** Price weight is set by the commodity manager; the rest is split 40/35/25 over quality, delivery and risk. */
export function weights(pricePct: number) {
  const rest = 100 - pricePct;
  return { price: pricePct, quality: rest * 0.4, delivery: rest * 0.35, risk: rest * 0.25 };
}

export interface Scored extends Bid {
  scores: { price: number; quality: number; delivery: number; risk: number };
  total: number;
  qualified: boolean;
}

export function score(bids: Bid[], pricePct: number): Scored[] {
  const w = weights(pricePct);
  const minPrice = Math.min(...bids.map((b) => b.unitPrice));
  const minPpm = Math.min(...bids.map((b) => b.ppm));
  return bids
    .map((b) => {
      const scores = {
        price: (minPrice / b.unitPrice) * 100,
        quality: (minPpm / b.ppm) * 100,
        delivery: b.onTimePct,
        risk: ((6 - b.risk) / 5) * 100,
      };
      const total = (scores.price * w.price + scores.quality * w.quality + scores.delivery * w.delivery + scores.risk * w.risk) / 100;
      return { ...b, scores, total: Math.round(total * 10) / 10, qualified: b.gaps.length === 0 };
    })
    .sort((a, b) => b.total - a.total);
}

/** Annual saving against the highest-priced bid. */
export function annualSaving(bids: Bid[], chosen: Bid, qty: number): number {
  const top = Math.max(...bids.map((b) => b.unitPrice));
  return Math.round((top - chosen.unitPrice) * qty);
}
