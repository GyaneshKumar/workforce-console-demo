import type { AcceptedConflictPair, ConflictPair } from '../../types/access';

// Conflict pairs (build spec, section 3; rule R7).

/** Blocking: no person may hold both roles and no digital employee may run under both. */
export const CONFLICT_PAIRS: ConflictPair[] = [
  { a: 'supplier-master-lead', b: 'ap-lead', reason: 'The person who sets up supplier records and bank accounts must not also clear supplier invoices.' },
  { a: 'ap-lead', b: 'controller', reason: 'The person who clears invoices must not also release the payments for them.' },
  { a: 'any-deciding-role', b: 'admin', reason: 'Admin configures the console and does not decide business cases.' },
  // Interim ruling K2 (Lead), confirmed in the access spec section 8, K2: the same as Admin.
  { a: 'any-deciding-role', b: 'platform-engineer', reason: 'The Platform engineer builds and runs the console and does not decide business cases.' },
  { a: 'any-other-role', b: 'auditor', reason: 'The auditor reads everything and changes nothing.' },
  { a: 'buyer', b: 'receiving-clerk', reason: 'The person who places an order must not also confirm its receipt.' },
  { a: 'category-manager', b: 'supplier-master-lead', reason: 'The person who chooses a supplier must not also activate it in the supplier master.' },
];

/** Accepted and compensated (A5): flagged, not blocked. Each entry names its compensating control. */
export const ACCEPTED_CONFLICT_PAIRS: AcceptedConflictPair[] = [
  {
    a: 'supplier-master-lead',
    b: 'controller',
    reason: 'Accepted and compensated conflict: flagged, not blocked. Control: the changed-bank-account rule.',
    compensatingControl:
      'A payment run holding a first payment to a changed bank account needs the CFO as second approver.',
  },
];
