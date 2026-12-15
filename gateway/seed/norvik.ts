/**
 * Norvik Technologies seed for the Odoo sandbox. Every name, number and bank
 * account here is fictional. Supplier onboarding samples (for example Tembusu
 * Microdevices) are deliberately absent: a supplier reaches the ERP only when
 * a person approves it in the console.
 */

export interface SeedSupplier {
  ref: string;
  name: string;
  countryCode: string;
  city: string;
  email: string;
  vat?: string;
  bankAccount: string;
}

export interface SeedProduct {
  code: string;
  name: string;
  standardPrice: number;
  supplierRef: string;
  contractPrice: number;
  leadDays: number;
}

export interface SeedOrder {
  name: string;
  supplierRef: string;
  supplierQuoteRef: string;
  daysAgo: number;
  lines: { code: string; qty: number; price: number }[];
  /** Quantity received per product code; omitted = nothing received yet. */
  received?: Record<string, number>;
  /** Supplier invoice to capture as a draft bill. */
  bill?: {
    ref: string;
    daysAgo: number;
    lines: { code: string; qty: number; price: number }[];
    /** draft (waits for the match), posted (approved, waiting for payment) or paid. Default draft. */
    status?: 'draft' | 'posted' | 'paid';
  };
  /** What this order is in the demo story. */
  story: string;
  /** False: left as a draft request for quotation (a purchase request or a sourcing quote). Default true. */
  confirm?: boolean;
  /** Source document, e.g. "REQ-7101" or "SRC-2026-014". */
  origin?: string;
  /** Days from order to the planned delivery date. Default 14. */
  planDays?: number;
}

export const SUPPLIERS: SeedSupplier[] = [
  { ref: 'SUP-1041', name: 'Kestrel Silicon Inc', countryCode: 'US', city: 'Austin', email: 'ar@kestrel-silicon.example', bankAccount: 'FICTIONAL-US-0001-4417' },
  { ref: 'SUP-1042', name: 'Halden Optics GmbH', countryCode: 'DE', city: 'Jena', email: 'buchhaltung@halden-optics.example', bankAccount: 'FICTIONAL-DE-0002-8830' },
  { ref: 'SUP-1043', name: 'Marrow Bay Substrates Ltd', countryCode: 'GB', city: 'Bristol', email: 'accounts@marrowbay.example', bankAccount: 'FICTIONAL-GB-0003-2291' },
  { ref: 'SUP-1044', name: 'Ostara Memory KK', countryCode: 'JP', city: 'Kumamoto', email: 'billing@ostara-memory.example', bankAccount: 'FICTIONAL-JP-0004-5108' },
  { ref: 'SUP-1045', name: 'Linden Precision Machining LLC', countryCode: 'US', city: 'Fremont', email: 'ap@linden-precision.example', bankAccount: 'FICTIONAL-US-0005-7734' },
  { ref: 'SUP-1046', name: 'Quillon Thermal Solutions BV', countryCode: 'NL', city: 'Eindhoven', email: 'finance@quillon-thermal.example', bankAccount: 'FICTIONAL-NL-0006-0462' },
  { ref: 'SUP-1047', name: 'Ferrovia Freight Ltd', countryCode: 'GB', city: 'Felixstowe', email: 'invoices@ferrovia.example', bankAccount: 'FICTIONAL-GB-0007-9915' },
];

export const PRODUCTS: SeedProduct[] = [
  { code: 'NVK-IC-2207', name: 'Power management IC, 2207 series', standardPrice: 4.2, supplierRef: 'SUP-1041', contractPrice: 4.2, leadDays: 21 },
  { code: 'NVK-WF-300', name: '300 mm test wafer', standardPrice: 86, supplierRef: 'SUP-1043', contractPrice: 86, leadDays: 30 },
  { code: 'NVK-OP-118', name: 'Optical transceiver lens assembly', standardPrice: 12.75, supplierRef: 'SUP-1042', contractPrice: 12.75, leadDays: 28 },
  { code: 'NVK-HB-016', name: 'HBM memory module, 16 GB', standardPrice: 310, supplierRef: 'SUP-1044', contractPrice: 310, leadDays: 45 },
  { code: 'NVK-TS-450', name: 'Copper thermal spreader', standardPrice: 9.4, supplierRef: 'SUP-1046', contractPrice: 9.4, leadDays: 14 },
  { code: 'NVK-PM-077', name: 'Machined mounting bracket', standardPrice: 3.15, supplierRef: 'SUP-1045', contractPrice: 3.15, leadDays: 10 },
];

export const ORDERS: SeedOrder[] = [
  {
    name: 'PO-4468', supplierRef: 'SUP-1041', supplierQuoteRef: 'KSI-Q-2207', daysAgo: 24,
    lines: [{ code: 'NVK-IC-2207', qty: 10000, price: 4.2 }],
    received: { 'NVK-IC-2207': 10000 },
    bill: { ref: 'KSI-88121', daysAgo: 3, lines: [{ code: 'NVK-IC-2207', qty: 10000, price: 4.2 }] },
    story: 'Clean three-way match: order, receipt and bill agree',
  },
  {
    name: 'PO-4473', supplierRef: 'SUP-1044', supplierQuoteRef: 'OMK-2026-311', daysAgo: 40,
    lines: [{ code: 'NVK-HB-016', qty: 200, price: 310 }],
    received: { 'NVK-HB-016': 200 },
    bill: { ref: 'OMK-INV-5530', daysAgo: 2, lines: [{ code: 'NVK-HB-016', qty: 200, price: 318.5 }] },
    story: 'Price variance: billed 318.50 against a contract price of 310.00',
  },
  {
    name: 'PO-4478', supplierRef: 'SUP-1042', supplierQuoteRef: 'HO-AN-7781', daysAgo: 30,
    lines: [{ code: 'NVK-OP-118', qty: 1500, price: 12.75 }],
    received: { 'NVK-OP-118': 1200 },
    bill: { ref: 'HO-RE-2026-0419', daysAgo: 1, lines: [{ code: 'NVK-OP-118', qty: 1500, price: 12.75 }] },
    story: 'Quantity variance: billed 1,500, only 1,200 received',
  },
  {
    name: 'PO-4482', supplierRef: 'SUP-1046', supplierQuoteRef: 'QTS-1180', daysAgo: 6,
    lines: [{ code: 'NVK-TS-450', qty: 800, price: 9.4 }],
    story: 'Open order: confirmed, nothing received or billed yet',
  },
];
