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

  // Section 10.1: draft purchase orders a digital employee prepared, confirmed by the Buyer up to
  // the buyer limit, no second approver. Above it a draft is a po-above-buyer-cap case instead.
  { caseType: 'draft-po-confirmation', min: 0, max: 25_000, decidingRoleId: 'buyer' },
  {
    caseType: 'draft-po-confirmation', min: 25_000, max: null, decidingRoleId: 'procurement-operations-lead', noCaseRaised: true,
    note: 'Above the buyer limit: raised as a purchase order approval, not a draft confirmation',
  },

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
  // Section 10.3 a: a Supervisor incident, decided by the owner of the role the digital employee runs under.
  { caseType: 'agent-incident', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned', note: OWNER_DECIDED_NOTE },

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

/** Why a candidate decider for an owner-decided change was passed over. */
export type SkippedDeciderReason = 'role-concerned' | 'raiser-holds-it';

/** How `resolveOwnerDecider` reached its answer, for a reason a person can read. */
export interface OwnerDeciderResolution {
  /** The role concerned (`concernsRoleId`). */
  concernsRoleId: RoleId;
  /** Its owner (`ownerRoleId`). */
  ownerRoleId: RoleId;
  /** The candidates passed over, in order, each with why. Empty when the owner decides. */
  skipped: { roleId: RoleId; because: SkippedDeciderReason }[];
  /** The role that decides. */
  decidingRoleId: RoleId;
}

/**
 * Thrown when no candidate may decide a change: each is the role concerned or a role the
 * raiser holds. Interim ruling K4 (Lead), kept by the architect (access spec section 8, K4).
 */
export class NoValidDeciderError extends Error {
  readonly concernsRoleId: RoleId;
  readonly raiserRoleIds: readonly RoleId[];
  constructor(concernsRoleId: RoleId, raiserRoleIds: readonly RoleId[]) {
    super(
      `No role may decide a change concerning ${concernsRoleId} raised by a holder of ` +
        `[${raiserRoleIds.join(', ')}]: every candidate is the role concerned or held by the raiser`,
    );
    this.name = 'NoValidDeciderError';
    this.concernsRoleId = concernsRoleId;
    this.raiserRoleIds = raiserRoleIds;
  }
}

/**
 * The role that decides an owner-decided case (A2), with how it was reached.
 *
 * Interim ruling K4 (Lead), confirmed by the architect with a resolution order (access spec
 * section 8, K4). Candidates, in order: the owner of the role concerned; the owner's role
 * above; the Controller; the CFO. The first candidate that is neither the role concerned nor
 * a role the raiser holds decides. If none qualifies, throws `NoValidDeciderError`. So:
 * - a change concerning the CFO role goes to the Controller (the CFO owns itself);
 * - a change raised by a holder of the owner role goes to the owner's role above (A2, K8);
 * - a change to the Controller role raised by a CFO holder has no valid decider and throws.
 */
export function resolveOwnerDecider(concernsRoleId: RoleId, raiserRoleIds: readonly RoleId[]): OwnerDeciderResolution {
  const ownerRoleId = ROLES_BY_ID[concernsRoleId].ownerRoleId;
  const candidates: RoleId[] = [];
  for (const c of [ownerRoleId, ROLES_BY_ID[ownerRoleId].roleAboveId, 'controller', 'cfo'] as (RoleId | null)[]) {
    if (c !== null && !candidates.includes(c)) candidates.push(c);
  }
  const skipped: OwnerDeciderResolution['skipped'] = [];
  for (const candidate of candidates) {
    if (candidate === concernsRoleId) skipped.push({ roleId: candidate, because: 'role-concerned' });
    else if (raiserRoleIds.includes(candidate)) skipped.push({ roleId: candidate, because: 'raiser-holds-it' });
    else return { concernsRoleId, ownerRoleId, skipped, decidingRoleId: candidate };
  }
  throw new NoValidDeciderError(concernsRoleId, raiserRoleIds);
}

/**
 * The role that decides an owner-decided case (A2); see `resolveOwnerDecider` for the order.
 * Throws `NoValidDeciderError` when no candidate qualifies (interim ruling K4).
 *
 * `raiser` is either the role ids the raiser holds (preferred) or, for callers that only
 * know it, whether the raiser holds the owner role (true is read as "holds the owner role
 * and nothing else").
 */
export function ownerDecidingRoleId(concernsRoleId: RoleId, raiser: boolean | readonly RoleId[]): RoleId {
  const raiserRoleIds = typeof raiser === 'boolean' ? (raiser ? [ROLES_BY_ID[concernsRoleId].ownerRoleId] : []) : raiser;
  return resolveOwnerDecider(concernsRoleId, raiserRoleIds).decidingRoleId;
}
