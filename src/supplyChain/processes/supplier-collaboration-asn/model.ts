// Supplier collaboration and ASNs: PO confirmations against need dates, slips, and the
// cheapest way to recover each slip. Fictional suppliers and illustrative figures.

export interface PoLine {
  po: string;
  supplier: string;
  item: string;
  qty: number;
  unit: string;
  /** Days late against the need date, as confirmed by the supplier. null = no confirmation yet. */
  slipDays: number | null;
  /** Days production can absorb by running other orders first. */
  floatDays: number;
  /** Days air freight takes off the transit time. */
  airDays: number;
  airCostPerUnit: number;
  /** Premium per unit to buy the quantity from the approved second source. */
  altPremiumPerUnit: number;
  asn: 'Received' | 'Due' | 'None';
}

export const OPEN_LINES: PoLine[] = [
  { po: 'PO-44120', supplier: 'Halvorsen Substrates', item: 'BT substrate, 12-layer', qty: 8000, unit: 'panels', slipDays: 6, floatDays: 2, airDays: 5, airCostPerUnit: 0.6, altPremiumPerUnit: 1.1, asn: 'Due' },
  { po: 'PO-44131', supplier: 'Kaito Materials', item: 'Mold compound', qty: 1200, unit: 'kg', slipDays: 4, floatDays: 5, airDays: 4, airCostPerUnit: 2.5, altPremiumPerUnit: 3.2, asn: 'Due' },
  { po: 'PO-44140', supplier: 'Oshiro Leadframe', item: 'Leadframes, QFN-48', qty: 50_000, unit: 'units', slipDays: 0, floatDays: 3, airDays: 4, airCostPerUnit: 0.02, altPremiumPerUnit: 0.05, asn: 'Received' },
  { po: 'PO-44152', supplier: 'Penang Precision', item: 'Test sockets', qty: 400, unit: 'units', slipDays: null, floatDays: 1, airDays: 3, airCostPerUnit: 4, altPremiumPerUnit: 9, asn: 'None' },
];

export type Recovery = 'On track' | 'Resequence' | 'Air freight' | 'Second source' | 'Chase confirmation';

export interface RecoveryPlan {
  line: PoLine;
  recovery: Recovery;
  cost: number;
  /** The options that would close the slip, with their cost, cheapest first. */
  considered: { recovery: Recovery; cost: number }[];
}

export function recover(line: PoLine): RecoveryPlan {
  if (line.slipDays === null) return { line, recovery: 'Chase confirmation', cost: 0, considered: [] };
  if (line.slipDays === 0) return { line, recovery: 'On track', cost: 0, considered: [] };
  const considered: { recovery: Recovery; cost: number }[] = [];
  if (line.slipDays <= line.floatDays) considered.push({ recovery: 'Resequence', cost: 0 });
  if (line.slipDays <= line.floatDays + line.airDays) considered.push({ recovery: 'Air freight', cost: Math.round(line.qty * line.airCostPerUnit) });
  considered.push({ recovery: 'Second source', cost: Math.round(line.qty * line.altPremiumPerUnit) });
  considered.sort((a, b) => a.cost - b.cost);
  return { line, recovery: considered[0].recovery, cost: considered[0].cost, considered };
}

export function withSlip(lines: PoLine[], po: string, slipDays: number): PoLine[] {
  return lines.map((l) => (l.po === po ? { ...l, slipDays } : l));
}

/** Cost if every slipped line went to the second source, the usual reflex. */
export function allSecondSource(plans: RecoveryPlan[]): number {
  return plans.filter((p) => p.line.slipDays && p.line.slipDays > 0).reduce((s, p) => s + Math.round(p.line.qty * p.line.altPremiumPerUnit), 0);
}
