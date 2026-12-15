// Cycle counts: ABC classes set how often each item is counted, and a count variance is
// explained before anyone adjusts stock. Fictional items and illustrative figures.

export interface Item {
  item: string;
  annualValue: number;
}

export const ITEMS: Item[] = [
  { item: 'NX-800 wafers', annualValue: 9_450_000 },
  { item: 'NX-42 wafers', annualValue: 4_100_000 },
  { item: 'BT substrate, 12-layer', annualValue: 2_208_000 },
  { item: 'KS-64F serial flash', annualValue: 88_800 },
  { item: 'Mold compound', annualValue: 547_200 },
  { item: 'Leadframes, QFN-48', annualValue: 252_000 },
  { item: 'Test sockets', annualValue: 61_000 },
  { item: 'Tape and reel', annualValue: 18_500 },
];

export const COUNTS_A_YEAR = { A: 12, B: 4, C: 1 } as const;
export type AbcClass = keyof typeof COUNTS_A_YEAR;

/** A: the items that make up the first 80% of value; B: the next 15%; C: the rest. */
export function classify(items: Item[]): (Item & { cls: AbcClass; cumulativePct: number })[] {
  const total = items.reduce((s, i) => s + i.annualValue, 0);
  let running = 0;
  return [...items]
    .sort((a, b) => b.annualValue - a.annualValue)
    .map((i) => {
      const before = (running / total) * 100;
      running += i.annualValue;
      const cls: AbcClass = before < 80 ? 'A' : before < 95 ? 'B' : 'C';
      return { ...i, cls, cumulativePct: Math.round((running / total) * 1000) / 10 };
    });
}

export function countsPerYear(items: ReturnType<typeof classify>): number {
  return items.reduce((s, i) => s + COUNTS_A_YEAR[i.cls], 0);
}

export const COUNT = {
  item: 'NX-800 wafers',
  location: 'Die bank, cabinet 4',
  systemQty: 1450,
  unitValue: 3150,
  /** Open transfers that have left one location and not been received at the other. */
  inTransit: [{ ref: 'TR-3318', from: 'Fab 2 outgoing', qty: 120, shippedDaysAgo: 3 }],
  /** Adjustments above this value need the inventory lead. */
  approvalAbove: 5000,
};

export interface Variance {
  variance: number;
  explainedBy: string[];
  explainedQty: number;
  unexplained: number;
  adjustmentValue: number;
  needsApproval: boolean;
}

export function explain(counted: number, c = COUNT): Variance {
  const variance = counted - c.systemQty;
  let remaining = variance;
  const explainedBy: string[] = [];
  let explainedQty = 0;
  // A shortage is explained by a transfer still in transit to this location.
  for (const t of c.inTransit) {
    if (remaining <= -t.qty) {
      remaining += t.qty;
      explainedQty += t.qty;
      explainedBy.push(t.ref);
    }
  }
  const adjustmentValue = Math.abs(remaining) * c.unitValue;
  return { variance, explainedBy, explainedQty, unexplained: remaining, adjustmentValue, needsApproval: adjustmentValue > c.approvalAbove };
}
