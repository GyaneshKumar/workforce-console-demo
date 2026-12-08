import type {
  CaseStatusName,
  CaseType,
  RohanCaseTypeName,
  Section2CaseStatus,
  StatusMapping,
} from '../../types/access';

// Status and case type names (build spec, section 7, A8). One status type, using the words
// on screen; the tables below say how the older names map onto it.

/** A8: how each status name in section 2 of the access spec is expressed now. */
export const SECTION2_STATUS_TO_CASE_STATUS: Readonly<Record<Section2CaseStatus, StatusMapping>> = {
  'Waiting for a decision': { status: 'Needs a person', claimedBy: 'empty', note: 'claimedBy empty' },
  Claimed: { status: 'Needs a person', claimedBy: 'set', note: 'A claim is a field, not a status' },
  'Waiting for second approver': {
    status: 'Needs a person',
    firstApproval: 'filled',
    note: "decidingRoleId moves to the second approver's role and firstApproval is filled. The chip reads \"Waiting on <role>\"",
  },
  Approved: {
    status: 'In progress',
    statusByCaseType: { 'duty-correction': 'Waiting for refund' },
    note: 'In progress while the digital employee carries it out; Waiting for refund for the duty case',
  },
  'Sent back': { status: 'Sent back', note: 'Unchanged' },
  Returned: { status: 'Returned', note: 'Unchanged' },
  Completed: { status: 'Resolved', note: 'Renamed' },
};

/** A8: the Inbox badge and queueFor().toDecide count only cases in this status. */
export const TO_DECIDE_STATUS: CaseStatusName = 'Needs a person';

/** A8: statuses counted under the "In progress" filter ("Waiting for refund" as Rohan specifies). */
export const IN_PROGRESS_FILTER_STATUSES: readonly CaseStatusName[] = ['In progress', 'Waiting for refund'];

/**
 * A8: Rohan's case type names to the ids in code. null: 'no-decision' is not a case type;
 * such a case keeps its real type and has `needsDecision: false`.
 */
export const ROHAN_CASE_TYPE_TO_CASE_TYPE: Readonly<Record<RohanCaseTypeName, CaseType | null>> = {
  'duty-refund-claim': 'duty-correction',
  'bank-detail-change': 'supplier-bank-change',
  'po-approval': 'po-above-buyer-cap',
  'supplier-activation': 'supplier-activation',
  'duplicate-invoice': 'duplicate-invoice',
  'no-decision': null,
};
