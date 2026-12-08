import type { AuthorityRow } from '../../types/access';

// Authority table (build spec, section 3). USD, illustrative (open decision D1).
// Bands: min inclusive, max exclusive, null = no upper bound.

export const AUTHORITY_ROWS: AuthorityRow[] = [
  { caseType: 'duty-correction', min: 0, max: 1_000, decidingRoleId: 'digital-employee', note: 'Digital employee within its limit' },
  { caseType: 'duty-correction', min: 1_000, max: 25_000, decidingRoleId: 'trade-compliance-lead' },
  {
    caseType: 'duty-correction', min: 25_000, max: 100_000, decidingRoleId: 'controller',
    secondApproverRoleId: 'trade-compliance-lead', secondApproverWhen: 'always',
  },
  { caseType: 'duty-correction', min: 100_000, max: null, decidingRoleId: 'cfo' },

  // A PO at or below the buyer cap is not a case, so this case type starts at the cap.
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

  { caseType: 'invoice-without-po', min: 0, max: 5_000, decidingRoleId: 'budget-owner', note: 'Budget owner: manager' },
  { caseType: 'invoice-without-po', min: 5_000, max: 50_000, decidingRoleId: 'budget-owner', note: 'Budget owner: director' },
  { caseType: 'invoice-without-po', min: 50_000, max: null, decidingRoleId: 'cfo', note: 'Budget owner: CFO' },

  {
    caseType: 'payment-run-release', min: 0, max: 1_000_000, decidingRoleId: 'controller',
    secondApproverRoleId: 'cfo', secondApproverWhen: 'changed-bank-account',
    note: 'CFO second approval if the run holds a first payment to a changed bank account',
  },
  {
    caseType: 'payment-run-release', min: 1_000_000, max: null, decidingRoleId: 'controller',
    secondApproverRoleId: 'cfo', secondApproverWhen: 'always',
  },

  { caseType: 'config-change', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned' },
  { caseType: 'access-request', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned' },
  { caseType: 'agent-assignment', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned' },
  {
    caseType: 'agent-move-up', min: 0, max: null, decidingRoleId: 'owner-of-role-concerned',
    note: 'If the proposer is the owner, the role above decides',
  },

  {
    caseType: 'go-live', min: 0, max: null, decidingRoleId: 'controller',
    secondApproverRoleId: 'cfo', secondApproverWhen: 'always',
  },
];

/**
 * Lowest amount at which a case of this type exists. Every other case type starts at 0.
 * po-above-buyer-cap: "above 25,000" (the buyer cap).
 */
export const CASE_TYPE_FLOOR: Partial<Record<AuthorityRow['caseType'], number>> = {
  'po-above-buyer-cap': 25_000,
};
