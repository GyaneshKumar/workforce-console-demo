/**
 * The demo volume for the Odoo sandbox: about 40 suppliers, 25 parts and three months of
 * orders, receipts and bills, plus the current work queue each digital employee picks up.
 * Every name, number and bank account is fictional (Norvik Technologies). Generated from a
 * fixed seed, so every reset produces the same records.
 */
import { ORDERS, PRODUCTS, SUPPLIERS, type SeedOrder, type SeedProduct, type SeedSupplier } from './norvik.ts';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(4471);
const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
const between = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo));
const round2 = (n: number) => Math.round(n * 100) / 100;

const MORE_SUPPLIERS: [string, string, string][] = [
  ['Arbor Lane Electronics Inc', 'US', 'Raleigh'], ['Brightwater Ceramics Ltd', 'GB', 'Stoke-on-Trent'],
  ['Calder Fasteners Ltd', 'GB', 'Sheffield'], ['Dunmore Cable Systems LLC', 'US', 'Columbus'],
  ['Eskers Photonics Oy', 'FI', 'Oulu'], ['Faro Test Labs SA', 'PT', 'Porto'],
  ['Glenrock Packaging Co', 'US', 'Reno'], ['Harrowgate Industrial Gases Ltd', 'GB', 'Leeds'],
  ['Iverna Crystal Growth KK', 'JP', 'Sendai'], ['Juniper Point Logistics Inc', 'US', 'Long Beach'],
  ['Kalvik Precision AS', 'NO', 'Kongsberg'], ['Larchmont Solder Supply LLC', 'US', 'Allentown'],
  ['Moravia Glassworks sro', 'CZ', 'Brno'], ['Northfield Cleanroom Services Inc', 'US', 'Hillsboro'],
  ['Orrin Chemicals BV', 'NL', 'Rotterdam'], ['Pellam Connectors Ltd', 'GB', 'Swindon'],
  ['Quarry Hill Metals Inc', 'US', 'Pittsburgh'], ['Rensel Automation GmbH', 'DE', 'Stuttgart'],
  ['Saltire Board Assembly Ltd', 'GB', 'Livingston'], ['Tamsin Optoelectronics Pte Ltd', 'SG', 'Singapore'],
  ['Ulvik Polymers AS', 'NO', 'Bergen'], ['Vantor Power Supplies Inc', 'US', 'Phoenix'],
  ['Westmere Tooling LLC', 'US', 'Grand Rapids'], ['Yarrow Sensors Ltd', 'IE', 'Cork'],
  ['Zennor Thin Films Ltd', 'GB', 'Cambridge'], ['Ashgrove Adhesives Inc', 'US', 'Akron'],
  ['Birchfield Magnetics Ltd', 'GB', 'Coventry'], ['Corvane Electronics Ltd', 'TW', 'Hsinchu'],
  ['Delmora Quartz SpA', 'IT', 'Turin'], ['Elsworth Freight Forwarding Ltd', 'GB', 'Southampton'],
  ['Fenwick Office Supply Inc', 'US', 'San Jose'], ['Granton Calibration Services Ltd', 'GB', 'Edinburgh'],
  ['Marlow Industrial Supply Inc', 'US', 'Fremont'],
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-').split('-').filter(Boolean).slice(0, 2).join('-');

export const VOLUME_SUPPLIERS: SeedSupplier[] = MORE_SUPPLIERS.map(([name, countryCode, city], i) => ({
  ref: `SUP-${1048 + i}`,
  name,
  countryCode,
  city,
  email: `ap@${slug(name)}.example`,
  bankAccount: `FICTIONAL-${countryCode}-${String(8 + i).padStart(4, '0')}-${String(1000 + Math.floor(rand() * 8999))}`,
}));

const MORE_PRODUCTS: [string, string, number, string, number][] = [
  // code, name, price, supplier, lead days
  ['NVK-CN-1140', 'Board-to-board connector, 40 pin', 5.3, 'SUP-1075', 21],
  ['NVK-CR-210', 'Ceramic substrate, 210 mm', 41, 'SUP-1049', 25],
  ['NVK-FS-M3', 'Stainless M3 fastener kit', 0.18, 'SUP-1050', 7],
  ['NVK-CB-HS8', 'High-speed cable assembly, 8 lane', 23.5, 'SUP-1051', 18],
  ['NVK-PD-55', 'Photodiode array, 55 channel', 64, 'SUP-1052', 35],
  ['NVK-PK-ESD', 'ESD-safe tray packaging', 1.1, 'SUP-1054', 10],
  ['NVK-GS-N2', 'Nitrogen, high purity (cylinder)', 145, 'SUP-1055', 5],
  ['NVK-XT-48', 'Crystal oscillator, 48 MHz', 0.92, 'SUP-1056', 28],
  ['NVK-SD-SAC', 'Lead-free solder paste, 500 g', 58, 'SUP-1059', 9],
  ['NVK-GL-PR', 'Optical prism glass blank', 17.6, 'SUP-1060', 30],
  ['NVK-CH-IPA', 'Isopropyl alcohol, semiconductor grade, 20 L', 96, 'SUP-1062', 6],
  ['NVK-MT-AL6', 'Aluminium 6061 bar stock', 12.2, 'SUP-1064', 12],
  ['NVK-PCB-12L', '12-layer PCB assembly', 188, 'SUP-1066', 24],
  ['NVK-LD-905', 'Laser diode, 905 nm', 31, 'SUP-1067', 40],
  ['NVK-PS-650', '650 W server power supply', 214, 'SUP-1069', 20],
  ['NVK-TF-ITO', 'ITO-coated glass, thin film', 27.4, 'SUP-1072', 26],
  ['NVK-MG-FR', 'Ferrite core set', 2.35, 'SUP-1074', 15],
  ['NVK-QZ-W8', 'Fused quartz window, 8 inch', 73, 'SUP-1076', 33],
  ['NVK-SN-TMP', 'Temperature sensor module', 6.8, 'SUP-1071', 14],
];

export const VOLUME_PRODUCTS: SeedProduct[] = MORE_PRODUCTS.map(([code, name, price, supplierRef, leadDays]) => ({
  code, name, standardPrice: price, supplierRef, contractPrice: price, leadDays,
}));

/** A new part with no contract yet: the sourcing event quotes it from three suppliers. */
export const SOURCING_PRODUCT: SeedProduct = {
  code: 'NVK-LC-900', name: 'Liquid cooling cold plate, 900 W', standardPrice: 0, supplierRef: '', contractPrice: 0, leadDays: 45,
};

const ALL_PRODUCTS = [...PRODUCTS, ...VOLUME_PRODUCTS];
const ALL_SUPPLIERS = [...SUPPLIERS, ...VOLUME_SUPPLIERS];
const prefix = (ref: string) =>
  ALL_SUPPLIERS.find((s) => s.ref === ref)!.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase();

function qtyFor(p: SeedProduct): number {
  if (p.contractPrice >= 150) return between(10, 60);
  if (p.contractPrice >= 40) return between(40, 300);
  if (p.contractPrice >= 5) return between(200, 2500);
  return between(2000, 25000);
}

let invoiceNo = 70100;
const nextRef = (supplierRef: string) => `${prefix(supplierRef)}-INV-${invoiceNo++}`;

/** Three months of history: ordered, received, billed, approved and mostly paid. */
const HISTORY: SeedOrder[] = Array.from({ length: 120 }, (_, i) => {
  const p = pick(ALL_PRODUCTS);
  const daysAgo = 96 - Math.floor((i * 78) / 120);
  const qty = qtyFor(p);
  const billDaysAgo = Math.max(daysAgo - between(8, 20), 12);
  const variance = rand() < 0.12;
  const billPrice = variance ? round2(p.contractPrice * (1 + between(1, 4) / 100)) : p.contractPrice;
  return {
    name: `PO-${3101 + i}`,
    supplierRef: p.supplierRef,
    supplierQuoteRef: `${prefix(p.supplierRef)}-Q-${2000 + i}`,
    daysAgo,
    planDays: Math.min(p.leadDays, Math.max(daysAgo - billDaysAgo - 1, 1)),
    lines: [{ code: p.code, qty, price: p.contractPrice }],
    received: { [p.code]: qty },
    bill: {
      ref: nextRef(p.supplierRef),
      daysAgo: billDaysAgo,
      lines: [{ code: p.code, qty, price: billPrice }],
      status: billDaysAgo >= 31 ? 'paid' : 'posted',
    },
    story: variance ? 'History: price variance, approved by the AP lead' : 'History: clean match, paid',
  };
});

/** This week's bills, waiting for the match. */
const CURRENT_BILLS: SeedOrder[] = Array.from({ length: 32 }, (_, i) => {
  const p = ALL_PRODUCTS[(i * 7) % ALL_PRODUCTS.length];
  const qty = qtyFor(p);
  const daysAgo = between(9, 20);
  let billPrice = p.contractPrice;
  let received: number | undefined = qty;
  let story = 'Current: clean three-way match';
  if (i >= 22 && i <= 24) {
    billPrice = round2(p.contractPrice * (1 + (5 + i - 22) / 1000));
    story = 'Current: small price difference inside the 2% tolerance';
  } else if (i >= 25 && i <= 27) {
    billPrice = round2(p.contractPrice * (1 + (4 + 2 * (i - 25)) / 100));
    story = 'Current: price above the contract by more than the 2% tolerance';
  } else if (i === 28 || i === 29) {
    received = Math.round(qty * 0.8);
    story = 'Current: billed for more than was received';
  } else if (i === 30) {
    received = undefined;
    story = 'Current: bill arrived before the goods were received';
  }
  return {
    name: `PO-${4501 + i}`,
    supplierRef: p.supplierRef,
    supplierQuoteRef: `${prefix(p.supplierRef)}-Q-${3100 + i}`,
    daysAgo,
    planDays: Math.max(daysAgo - 3, 1),
    lines: [{ code: p.code, qty, price: p.contractPrice }],
    ...(received === undefined ? {} : { received: { [p.code]: received } }),
    bill: { ref: nextRef(p.supplierRef), daysAgo: between(0, 5), lines: [{ code: p.code, qty, price: billPrice }] },
    story,
  };
});

/** Confirmed orders whose goods are on their way: the receiving clerk matches dock scans to them. */
const OPEN_ORDERS: SeedOrder[] = Array.from({ length: 10 }, (_, i) => {
  const p = ALL_PRODUCTS[(i * 5 + 3) % ALL_PRODUCTS.length];
  const daysAgo = between(4, 14);
  return {
    name: `PO-${4540 + i}`,
    supplierRef: p.supplierRef,
    supplierQuoteRef: `${prefix(p.supplierRef)}-Q-${3200 + i}`,
    daysAgo,
    planDays: Math.max(daysAgo - 1, 1),
    lines: [{ code: p.code, qty: qtyFor(p), price: p.contractPrice }],
    story: 'Current: confirmed, goods on their way',
  };
});

/** Purchase requests from requesters, left as draft quotations for the buying assistant. */
const product = (code: string) => ALL_PRODUCTS.find((p) => p.code === code)!;
const request = (n: number, code: string, qty: number, supplierRef: string, price: number, story: string): SeedOrder => ({
  name: `REQ-${n}`,
  supplierRef,
  supplierQuoteRef: '',
  daysAgo: between(0, 2),
  lines: [{ code, qty, price }],
  confirm: false,
  origin: `REQ-${n}`,
  story,
});
const REQUESTS: SeedOrder[] = [
  request(7101, 'NVK-FS-M3', 20000, product('NVK-FS-M3').supplierRef, 0.18, 'Request: fastener kits, within policy'),
  request(7102, 'NVK-SD-SAC', 40, product('NVK-SD-SAC').supplierRef, 58, 'Request: solder paste, within policy'),
  request(7103, 'NVK-XT-48', 8000, product('NVK-XT-48').supplierRef, 0.92, 'Request: oscillators, within policy'),
  request(7104, 'NVK-PK-ESD', 3000, product('NVK-PK-ESD').supplierRef, 1.1, 'Request: ESD trays, within policy'),
  request(7105, 'NVK-PCB-12L', 400, product('NVK-PCB-12L').supplierRef, 188, 'Request: PCB assemblies above the $25,000 buyer limit'),
  request(7106, 'NVK-CN-1140', 6000, 'SUP-1063', 5.95, 'Request: connectors from a non-contract supplier at a higher price'),
];

/** Sourcing event SRC-2026-014: three quotes for the new cold plate. */
const quote = (letter: string, supplierRef: string, price: number, planDays: number): SeedOrder => ({
  name: `SRC-014-${letter}`,
  supplierRef,
  supplierQuoteRef: `${prefix(supplierRef)}-RFQ-014`,
  daysAgo: 3,
  planDays,
  lines: [{ code: SOURCING_PRODUCT.code, qty: 500, price }],
  confirm: false,
  origin: 'SRC-2026-014',
  story: 'Sourcing quote for the 900 W cold plate',
});
const SOURCING: SeedOrder[] = [
  quote('A', 'SUP-1046', 142, 35),
  quote('B', 'SUP-1066', 128, 62),
  quote('C', 'SUP-1065', 135, 30),
];

export const VOLUME_ORDERS: SeedOrder[] = [...HISTORY, ...CURRENT_BILLS, ...OPEN_ORDERS, ...REQUESTS, ...SOURCING];

/** A supplier sends the same invoice twice: a second draft with the ref of a bill already approved. */
const dupSource = HISTORY.filter((o) => o.bill?.status === 'posted').at(-3)!;
export const DUPLICATE_BILL = {
  sourcePo: dupSource.name,
  ref: dupSource.bill!.ref,
  daysAgo: 1,
};

export const ALL_SEED_SUPPLIERS = ALL_SUPPLIERS;
export const ALL_SEED_PRODUCTS = [...ALL_PRODUCTS, SOURCING_PRODUCT];
export const ALL_SEED_ORDERS = [...ORDERS, ...VOLUME_ORDERS];
