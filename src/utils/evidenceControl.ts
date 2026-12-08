import { DUTY_REFUND_CLAIM } from '../domain/decide';
import { S2P_STORY } from '../data/s2pStory';
import type { NamedPerson } from '../data/s2pCases';
import type { OperationalCase } from '../types/console';
import { isEvidenceReceived } from './caseView';

// "Tembusu evidence received" in Demo controls (rohan-s2p-process.md section 4.2, prompt R7).

export interface EvidenceControl {
  caseId: string;
  /** ISO local time the evidence arrives: the demo clock moves to it. */
  at: string;
  /** "Tembusu evidence received". */
  label: string;
  /** "Makes the supplier's origin evidence arrive on case S2P-6105." */
  help: string;
  enabled: boolean;
  /** Why the action is unavailable; null while it is enabled. */
  why: string | null;
  /** The toast once pressed. */
  toast: string;
}

const SUPPLIER = S2P_STORY.po4471.supplier.shortName;
const WAIT_LABEL = DUTY_REFUND_CLAIM.outcomes.find((o) => o.id === 'wait-for-evidence')?.label ?? 'Wait for evidence';

/** The Demo controls action: enabled only while the duty case is Sent back and has no evidence. */
export function evidenceControl(
  cases: readonly OperationalCase[],
  people: readonly NamedPerson[],
): EvidenceControl {
  const { caseId, at } = S2P_STORY.evidenceArrival;
  const record = cases.find((c) => c.id === caseId);
  const claimantId = record?.claimedBy?.personId;
  const claimant = (claimantId && people.find((p) => p.id === claimantId)?.name) || 'the Trade compliance lead';
  const received = !!record && isEvidenceReceived(record);
  const enabled = !!record && record.status === 'Sent back' && !received;
  return {
    caseId,
    at,
    label: `${SUPPLIER} evidence received`,
    help: `Makes the supplier's origin evidence arrive on case ${caseId}.`,
    enabled,
    why: enabled
      ? null
      : received
        ? `${SUPPLIER}'s origin evidence is already on case ${caseId}.`
        : `Available after ${claimant} chooses ${WAIT_LABEL}.`,
    toast: `${SUPPLIER}'s origin evidence arrived. ${caseId} is back with ${claimant}.`,
  };
}
