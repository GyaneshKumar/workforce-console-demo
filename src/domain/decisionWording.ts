// QA (wording): the Logs sentence of a decision says what the person chose, in plain words,
// never a generic "approved" or "returned" when the outcome has its own name. Format (Rohan R9
// step 3, Kiran K5): "{person} ({role}) {did what} on {case}. Outcome: {state}."

import type { CaseStatusName } from '../types/access';
import type { OutcomeDef } from './decide';

/**
 * What the person did, past tense, for outcomes whose label does not turn into a clear sentence
 * by itself ("Resume" says nothing about what was resumed).
 */
const OWN_WORDS: Record<string, string> = {
  'file-refund-claim': 'chose to file the refund claim',
  'wait-for-evidence': 'chose to wait for origin evidence',
  'claim-from-supplier': 'chose to claim the duty back from the supplier',
  'send-back-to-analyst': 'sent the claim back to the Trade compliance analyst',
  'do-not-claim': 'chose not to claim the duty from the supplier',
  'confirm-call-back-and-approve': 'confirmed the call-back and approved the bank detail change',
  'approve-bank-change': 'approved the bank detail change',
  'ask-for-bank-letter': 'asked the supplier for a bank letter',
  'reject-bank-change': 'rejected the bank detail change',
  'confirm-call-back-and-activate': 'confirmed the call-back and activated the supplier',
  'send-back-for-documents': 'sent the supplier back for documents',
  'send-back-to-buyer': 'sent the purchase order back to the buyer',
  'not-a-duplicate': 'found it is not a duplicate and posted the invoice',
  'approve-config-change': 'approved the workflow change',
  'reject-config-change': 'rejected the workflow change',
  'resume-digital-employee': 'resumed the digital employee',
  'ask-for-a-fix': 'kept the digital employee paused and asked the Platform engineer for a fix',
  'keep-paused': 'kept the digital employee paused',
  'send-back-for-quote': 'sent the recommendation back for another quote',
  'confirm-and-issue': 'confirmed and issued the draft purchase orders',
  'send-back-to-change': 'sent the draft purchase orders back to change',
  'reject-drafts': 'rejected the draft purchase orders',
  'approve-proposal': "approved Friday's payment proposal",
  'reject-proposal': "rejected Friday's payment proposal",
  'review-keep': 'kept the digital employee as it is after the first review',
  'review-pause': 'paused the digital employee after the first review',
  'review-move-up': 'proposed moving the digital employee up after the first review',
};

/** Imperative first word of a label to its past tense. */
const PAST: Record<string, string> = {
  accept: 'accepted',
  approve: 'approved',
  ask: 'asked',
  award: 'awarded',
  claim: 'claimed',
  confirm: 'confirmed',
  file: 'filed',
  keep: 'kept',
  pause: 'paused',
  post: 'posted',
  propose: 'proposed',
  reject: 'rejected',
  resume: 'resumed',
  send: 'sent',
  wait: 'waited',
};

/** "Accept China origin" → "accepted China origin". Undefined when the first word is not known. */
export function pastTenseOfLabel(label: string): string | undefined {
  const [first, ...rest] = label.trim().split(/\s+/);
  const past = PAST[first.toLowerCase()];
  return past ? [past, ...rest].join(' ') : undefined;
}

/** What the person did, in plain words: "accepted China origin". */
export function outcomeDid(outcome: Pick<OutcomeDef, 'id' | 'label'>): string {
  if (outcome.id === 'award') return `awarded the work ${outcome.label.replace(/^Award\s+/, '')}`;
  return OWN_WORDS[outcome.id] ?? pastTenseOfLabel(outcome.label) ?? `chose "${outcome.label}"`;
}

/** The state the case is left in, as the sentence ends: "Outcome: Returned." */
export function outcomeLine(state: CaseStatusName): string {
  return `Outcome: ${state}.`;
}
