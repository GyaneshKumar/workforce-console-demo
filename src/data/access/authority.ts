import type { AuthorityRow, CaseType, RoleId } from '../../types/access';
import { ROLES_BY_ID } from './roles';

// Authority table (build spec, section 3, as amended by section 7: A2, A3, A4).
// USD, illustrative (open decision D1).
// Bands (A3): "up to" includes the edge. A row covers amounts above the previous row's max
// up to and including its own max; null = no upper bound. `min` is for display only.

const OWNER_DECIDED_NOTE =
  'Owner of the role concerned; if the person who raised it holds the owner role, the role above it. ' +
  'A change concerning the CFO role is decided by the Controller';

export const AUTHORITY_ROWS: AuthorityRow[] = [
  { caseType: 'duty-correction', min: 0, max: 1_000, decidingRoleId: 'digital-employee', note: 'Digital employee within its limit' },
  { caseType: 'duty-correction', min: 1_000, max: 25_000, decidingRoleId: 'trade-compliance-lead' },
  {
    caseType: 'duty-correction', min: 25_000, max: 100_000, decidingRoleId: 'controller',
    secondApproverRoleId: 'trade-compliance-lead', secondApproverWhen: 'always',
  },
  { caseType: 'duty-correction', min: 100_000, max: null, decidingRoleId: 'cfo' },

  // A3: exactly $25,000 is the Buyer's; a case is raised only above it.
  {
    caseType: 'po-above-buyer-cap', min: 0, max: 25_000, decidingRoleId: 'buyer', noCaseRaised: true,
    note: 'Within the buyer limit: the Buyer issues the PO and no case is raised',
  },
  { caseType: 'po-above-buyer-cap', min: 25_000, max: null, decidingRoleId: 'procurement-operations-lead' },

  { caseType: 'sourcing-recommendation', min: 0, max: null, decidingRoleId: 'category-manager', note: 'Category manager for the category' },
  { caseType: 'supplier-award', min: 0, max: null, decidingRoleId: 'category-manager', note: 'Category manager for the category' },

  { caseType: 'supplier-activation', min: 0, max: null, decidingRoleId: 'supplier-master-lead' },
  {
    caseType: 'supplier-bank-change', min: 0, max: null, decidingRoleId: 'supplier-master-lead',
    secondApproverRoleId: 'controller', secondApproverWhen: 'always', note: 'In practice: Treasury',
  },

  { caseType: 'invoice-match-exception', min: 0, max: null, decidingRoleId: 'ap-lead' },
  { caseType: 'duplicate-invoice', min: 0, max: null, decidingRoleId: 'ap-lead' },
  { caseType: 'supplier-claim', min: 0, max: null, decidingRoleId: 'ap-lead' },

  // A4: two rows. The manager and director split inside Budget owner is not modelled.
  { caseType: 'invoice-without-po', min: 0, max: 50_000, decidingRoleId: 'budget-owner' },
  { caseType: 'invoice-without-po', min: 50_000, max: null, decidingRoleId: 'cfo' },

  {
    caseType: 'payment-run-release', min: 0, max: 1_000_000, decidingRoleId: 'controller',
    secondApproverRoleId: 'cfo', secondApproverWhen: 'changed-bank-account',
    note: 'CFO second approval if the run holds a first payment to a changed bank account',
  },
  {
    caseType: 'payment-run-release', min: 1_000_000, max: null, decidingRoleId: 'controller',
    secondApproverRoleId: 'cfo', secondApproverWhen: 'always',
  },

  { caseType: 'config-change', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned', note: OWNER_DECIDED_NOTE },
  { caseType: 'access-request', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned', note: OWNER_DECIDED_NOTE },
  { caseType: 'agent-assignment', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned', note: OWNER_DECIDED_NOTE },
  { caseType: 'agent-move-up', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned', note: OWNER_DECIDED_NOTE },

  {
    caseType: 'go-live', min: 0, max: null, decidingRoleId: 'controller',
    secondApproverRoleId: 'cfo', secondApproverWhen: 'always',
  },
];

/** A case type's rows in lookup order (A3): `max` ascending, null last. */
export function authorityRowsInLookupOrder(caseType: CaseType): AuthorityRow[] {
  return AUTHORITY_ROWS.filter((r) => r.caseType === caseType).sort((x, y) => {
    if (x.max === y.max) return 0;
    if (x.max === null) return 1;
    if (y.max === null) return -1;
    return x.max - y.max;
  });
}

/**
 * The one authority row for a case type and amount (A3): the first row, by `max` ascending
 * with null last, where `amount <= max` or `max` is null. Pass 0 for a case with no amount.
 * Throws on an amount that is not a finite number >= 0, and if no row matches, which only a
 * case type with no rows (a broken table) can cause.
 * This may return a `noCaseRaised` row (the Buyer's own POs). To route a case, use
 * `findDecidingRow`, which refuses such a row.
 */
export function findAuthorityRow(caseType: CaseType, amount: number): AuthorityRow {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`Amount must be a finite number of 0 or more, got ${String(amount)} for ${caseType}`);
  }
  const row = authorityRowsInLookupOrder(caseType).find((r) => r.max === null || amount <= r.max);
  if (!row) throw new Error(`No authority row for ${caseType} at ${amount}`);
  return row;
}

/** Thrown by `findDecidingRow` when the amount falls in a band that never raises a case (A3). */
export class NoCaseRaisedError extends Error {
  readonly row: AuthorityRow;
  constructor(row: AuthorityRow, amount: number) {
    super(`No case is raised for ${row.caseType} at ${amount}: ${row.note ?? 'the band raises no case'}`);
    this.name = 'NoCaseRaisedError';
    this.row = row;
  }
}

/**
 * The authority row that decides a raised case. Same lookup as `findAuthorityRow`, but throws
 * `NoCaseRaisedError` when the matching row has `noCaseRaised` (a PO up to the buyer limit),
 * so a caller can never route a case to the Buyer.
 */
export function findDecidingRow(caseType: CaseType, amount: number): AuthorityRow {
  const row = findAuthorityRow(caseType, amount);
  if (row.noCaseRaised) throw new NoCaseRaisedError(row, amount);
  return row;
}

/**
 * The role that decides an owner-decided case (A2): the owner of `concernsRoleId`; if the
 * person who raised the case holds that owner role, the owner role's `roleAboveId`.
 * A change concerning the CFO role is decided by the Controller. Where the owner has no
 * role above (the CFO), the Controller decides, by the same rule.
 *
 * `raiser` is either the role ids the raiser holds (preferred: the "raiser holds the owner
 * role" rule is then applied here and nowhere else) or, for callers that already know,
 * whether the raiser holds the owner role.
 */
export function ownerDecidingRoleId(concernsRoleId: RoleId, raiser: boolean | readonly RoleId[]): RoleId {
  if (concernsRoleId === 'cfo') return 'controller';
  const owner = ROLES_BY_ID[concernsRoleId].ownerRoleId;
  const raiserHoldsOwnerRole = typeof raiser === 'boolean' ? raiser : raiser.includes(owner);
  if (!raiserHoldsOwnerRole) return owner;
  return ROLES_BY_ID[owner].roleAboveId ?? 'controller';
}
