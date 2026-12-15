// Receiving and putaway: ASN against the dock count, lot and country of origin checks, and
// where each line goes. Fictional suppliers and illustrative figures.

export interface AsnLine {
  line: number;
  item: string;
  supplier: string;
  asnQty: number;
  countedQty: number;
  unit: string;
  unitPrice: number;
  lotOnLabel: string;
  lotOnAsn: string;
  originOnAsn: string;
  originOnPo: string;
  /** Due for incoming inspection under the supplier's inspection level. */
  inspectionDue: boolean;
  storage: 'Ambient' | 'Cold' | 'Dry cabinet';
}

export const ASN = {
  ref: 'ASN-88120',
  truck: 'Inbound 14:20, dock 3',
  /** Count differences inside this share of the ASN quantity are accepted. */
  tolerance: 0.005,
  lines: [
    { line: 1, item: 'Leadframes, QFN-48', supplier: 'Oshiro Leadframe', asnQty: 50_000, countedQty: 49_900, unit: 'units', unitPrice: 0.42, lotOnLabel: 'OL-5531', lotOnAsn: 'OL-5531', originOnAsn: 'JP', originOnPo: 'JP', inspectionDue: false, storage: 'Ambient' },
    { line: 2, item: 'Mold compound', supplier: 'Kaito Materials', asnQty: 1200, countedQty: 1200, unit: 'kg', unitPrice: 38, lotOnLabel: 'KM-2207', lotOnAsn: 'KM-2207', originOnAsn: 'JP', originOnPo: 'JP', inspectionDue: false, storage: 'Cold' },
    { line: 3, item: 'BT substrate, 12-layer', supplier: 'Halvorsen Substrates', asnQty: 5000, countedQty: 5000, unit: 'panels', unitPrice: 18.4, lotOnLabel: 'HS-26-0874', lotOnAsn: 'HS-26-0874', originOnAsn: 'NO', originOnPo: 'NO', inspectionDue: true, storage: 'Dry cabinet' },
    { line: 4, item: 'KS-64F serial flash', supplier: 'Kinsell Semiconductor', asnQty: 25_000, countedQty: 22_500, unit: 'units', unitPrice: 1.85, lotOnLabel: 'KS-9902', lotOnAsn: 'KS-9902', originOnAsn: 'TW', originOnPo: 'MY', inspectionDue: false, storage: 'Dry cabinet' },
  ] as AsnLine[],
};

export interface LineCheck extends AsnLine {
  variance: number;
  issues: string[];
  putaway: string;
  shortValue: number;
}

export function checkLine(l: AsnLine, tolerance = ASN.tolerance): LineCheck {
  const variance = l.countedQty - l.asnQty;
  const issues: string[] = [];
  if (Math.abs(variance) > l.asnQty * tolerance) issues.push(variance < 0 ? 'Short' : 'Over');
  if (l.lotOnLabel !== l.lotOnAsn) issues.push('Lot does not match');
  if (l.originOnAsn !== l.originOnPo) issues.push(`Origin ${l.originOnAsn}, PO says ${l.originOnPo}`);
  const hold = l.inspectionDue || issues.some((i) => i.startsWith('Origin') || i.startsWith('Lot'));
  const putaway = hold ? (l.inspectionDue ? 'Quarantine: inspection' : 'Quarantine: trade check') : l.storage === 'Cold' ? 'Cold room' : l.storage === 'Dry cabinet' ? 'Dry cabinet' : 'Stock';
  return { ...l, variance, issues, putaway, shortValue: variance < 0 && issues.includes('Short') ? Math.round(-variance * l.unitPrice) : 0 };
}

export function withCount(lines: AsnLine[], line: number, countedQty: number): AsnLine[] {
  return lines.map((l) => (l.line === line ? { ...l, countedQty } : l));
}
