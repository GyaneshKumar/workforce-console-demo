/**
 * What arrives from outside the ERP during the demo: supplier portal submissions, bank
 * detail change requests, dock scans and supplier invoice emails, plus the policy the
 * digital employees follow and the people who decide. All fictional (Norvik Technologies).
 */
import type { AgentId, Person } from './types.ts';

export const POLICY = {
  /** Price on a bill may differ from the order by this share and still post without a person. */
  priceTolerancePct: 2,
  /** A buyer's own limit; a confirmed order above it needs the procurement operations lead. */
  buyerLimitUsd: 25_000,
  /** The payment run takes approved bills due within this many days (and any overdue). */
  paymentHorizonDays: 7,
  /** Sourcing award weights. */
  sourcingWeights: { price: 0.5, leadTime: 0.3, supplierScore: 0.2 },
};

export const AGENTS: Record<AgentId, { name: string; department: string; reportsToRoleId: string; does: string }> = {
  'sourcing-analyst': { name: 'Sourcing analyst', department: 'Procurement', reportsToRoleId: 'category-manager', does: 'Compares quotes and recommends an award' },
  'onboarding-specialist': { name: 'Onboarding specialist', department: 'Procurement', reportsToRoleId: 'supplier-master-lead', does: 'Screens new suppliers and prepares the vendor record' },
  'buying-assistant': { name: 'Buying assistant', department: 'Procurement', reportsToRoleId: 'procurement-operations-lead', does: 'Turns purchase requests into purchase orders' },
  'receiving-clerk': { name: 'Receiving & invoice clerk', department: 'Accounts payable', reportsToRoleId: 'ap-lead', does: 'Posts goods receipts from dock scans and captures supplier invoices' },
  'exceptions-analyst': { name: 'Exceptions analyst', department: 'Accounts payable', reportsToRoleId: 'ap-lead', does: 'Runs the three-way match and routes exceptions' },
  'payments-analyst': { name: 'Payments & close analyst', department: 'Finance', reportsToRoleId: 'controller', does: 'Proposes the payment run and guards bank detail changes' },
};

export const ROLE_NAMES: Record<string, string> = {
  cfo: 'CFO',
  controller: 'Controller',
  'ap-lead': 'AP lead',
  'category-manager': 'Category manager',
  'supplier-master-lead': 'Supplier master lead',
  'procurement-operations-lead': 'Procurement operations lead',
  buyer: 'Buyer',
  'receiving-clerk': 'Receiving clerk',
  'trade-compliance-lead': 'Trade compliance lead',
};

/** The Norvik people who decide in the demo (same people as the console's directory). */
export const PEOPLE: Person[] = [
  { personId: 'elena-marsh', name: 'Elena Marsh', roleId: 'cfo', roleName: 'CFO' },
  { personId: 'claire-bennett', name: 'Claire Bennett', roleId: 'controller', roleName: 'Controller' },
  { personId: 'priya-raman', name: 'Priya Raman', roleId: 'trade-compliance-lead', roleName: 'Trade compliance lead' },
  { personId: 'david-patel', name: 'David Patel', roleId: 'ap-lead', roleName: 'AP lead' },
  { personId: 'hannah-brooks', name: 'Hannah Brooks', roleId: 'category-manager', roleName: 'Category manager' },
  { personId: 'rafael-costa', name: 'Rafael Costa', roleId: 'supplier-master-lead', roleName: 'Supplier master lead' },
  { personId: 'owen-carter', name: 'Owen Carter', roleId: 'procurement-operations-lead', roleName: 'Procurement operations lead' },
  { personId: 'nadia-reyes', name: 'Nadia Reyes', roleId: 'buyer', roleName: 'Buyer' },
  { personId: 'tom-gallagher', name: 'Tom Gallagher', roleId: 'receiving-clerk', roleName: 'Receiving clerk' },
];

export const personById = (id: string) => PEOPLE.find((p) => p.personId === id);

/** A fictional screening list (stands in for a sanctions and watch-list service). */
export const SCREENING_LIST = [
  { name: 'Volkov Hightech Trading LLC', list: 'Fictional restricted parties list', since: '2025-03-14' },
  { name: 'Orion Gulf Components FZE', list: 'Fictional restricted parties list', since: '2026-02-02' },
];

export interface PortalSubmission {
  id: string;
  name: string;
  countryCode: string;
  city: string;
  email: string;
  taxId: string;
  bankAccount: string;
  category: string;
  requestedBy: string;
  reason: string;
  documents: { taxForm: boolean; bankLetter: boolean; insurance: boolean; codeOfConduct: boolean };
}

export const PORTAL_SUBMISSIONS: PortalSubmission[] = [
  {
    id: 'ONB-301', name: 'Tembusu Microdevices Pte Ltd', countryCode: 'SG', city: 'Singapore',
    email: 'finance@tembusu-micro.example', taxId: 'SG-201933118K', bankAccount: 'FICTIONAL-SG-0301-6620',
    category: 'Semiconductors', requestedBy: 'hannah-brooks',
    reason: 'Second source for the 2207 power management IC',
    documents: { taxForm: true, bankLetter: true, insurance: true, codeOfConduct: true },
  },
  {
    id: 'ONB-302', name: 'Orion Gulf Components FZE', countryCode: 'AE', city: 'Dubai',
    email: 'sales@oriongulf.example', taxId: 'AE-100392771', bankAccount: 'FICTIONAL-AE-0302-1184',
    category: 'Electronic components', requestedBy: 'nadia-reyes',
    reason: 'Lower quote on board connectors',
    documents: { taxForm: true, bankLetter: true, insurance: false, codeOfConduct: true },
  },
  {
    id: 'ONB-303', name: 'Lumen Ridge Optics Ltd', countryCode: 'GB', city: 'Glasgow',
    email: 'accounts@lumenridge.example', taxId: 'GB-418820193', bankAccount: 'FICTIONAL-GB-0303-7751',
    category: 'Optics', requestedBy: 'hannah-brooks',
    reason: 'Lens assemblies for the next transceiver build',
    documents: { taxForm: true, bankLetter: false, insurance: true, codeOfConduct: false },
  },
];

export interface BankChangeRequest {
  id: string;
  supplierRef: string;
  newAccount: string;
  receivedFrom: string;
  channel: string;
  callbackVerified: boolean;
  receivedAt: string;
}

export const BANK_CHANGE_REQUESTS: BankChangeRequest[] = [
  {
    id: 'BCR-118', supplierRef: 'SUP-1045', newAccount: 'FICTIONAL-HK-9918-0042',
    receivedFrom: 'ap@linden-precisi0n.example', channel: 'Email to AP mailbox',
    callbackVerified: false, receivedAt: 'today 07:42',
  },
  {
    id: 'BCR-119', supplierRef: 'SUP-1047', newAccount: 'FICTIONAL-GB-0007-9920',
    receivedFrom: 'invoices@ferrovia.example', channel: 'Supplier portal',
    callbackVerified: true, receivedAt: 'yesterday 15:10',
  },
];

/** Dock scans for confirmed orders (PO-4540 to PO-4549). Quantity as a share of what was ordered. */
export const DOCK_SCANS: { id: string; po: string; share: number; dock: string }[] = [
  { id: 'SCAN-9001', po: 'PO-4540', share: 1, dock: 'San Jose dock 2' },
  { id: 'SCAN-9002', po: 'PO-4541', share: 1, dock: 'San Jose dock 1' },
  { id: 'SCAN-9003', po: 'PO-4542', share: 1, dock: 'San Jose dock 2' },
  { id: 'SCAN-9004', po: 'PO-4543', share: 0.75, dock: 'San Jose dock 1' },
  { id: 'SCAN-9005', po: 'PO-4544', share: 1, dock: 'Plant South dock' },
  { id: 'SCAN-9006', po: 'PO-4545', share: 1.1, dock: 'Plant South dock' },
  { id: 'SCAN-9007', po: 'PO-4546', share: 1, dock: 'San Jose dock 2' },
];

/** Supplier invoice emails in the AP mailbox, for orders the dock has received. */
export const MAILBOX_INVOICES: { id: string; po: string; ref: string; priceFactor: number }[] = [
  { id: 'MAIL-5101', po: 'PO-4540', ref: 'MAIL-INV-88410', priceFactor: 1 },
  { id: 'MAIL-5102', po: 'PO-4541', ref: 'MAIL-INV-88411', priceFactor: 1 },
  { id: 'MAIL-5103', po: 'PO-4542', ref: 'MAIL-INV-88412', priceFactor: 1.035 },
];

/** Who raised each purchase request. */
export const REQUESTERS: Record<string, string> = {
  'REQ-7101': 'tom-gallagher',
  'REQ-7102': 'tom-gallagher',
  'REQ-7103': 'nadia-reyes',
  'REQ-7104': 'tom-gallagher',
  'REQ-7105': 'nadia-reyes',
  'REQ-7106': 'nadia-reyes',
};

/** Supplier scorecards: on-time delivery and quality over the last 12 months (fictional). */
export const SUPPLIER_SCORES: Record<string, { onTimePct: number; qualityPct: number }> = {
  'SUP-1046': { onTimePct: 97, qualityPct: 99 },
  'SUP-1066': { onTimePct: 81, qualityPct: 96 },
  'SUP-1065': { onTimePct: 92, qualityPct: 98 },
};

/** Illustrative minutes of a person's work each kind of item takes by hand. */
export const MINUTES_BY_HAND: Record<string, number> = {
  'match-clean': 12,
  'match-exception': 25,
  receipt: 8,
  'invoice-capture': 10,
  onboarding: 50,
  'onboarding-chase': 15,
  'bank-change': 30,
  'purchase-request': 15,
  'sourcing-award': 120,
  'payment-run': 90,
};
