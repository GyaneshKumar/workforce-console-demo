// QA (wording): the Logs sentence of a decision says what the person chose, in plain words,
// never a generic "approved" or "returned" when the outcome has its own name. Format (Rohan R9
// step 3, Kiran K5): "{person} ({role}) {did what} on {case}. Outcome: {what happens next}."
// QA (outcome wording): the Outcome is what the choice leads to, in plain words, from the case
// type's own sentence (decide.ts), never a bare case status such as "Returned".

import { money, S2P_STORY } from '../data/s2pStory';
import { SWITCH_ON_STORY } from '../data/switchOnCases';
import type { CaseState, OutcomeDef } from './decide';

/** What the wording knows beyond the outcome: the digital employee a Supervisor incident is about. */
export interface WordingContext {
  /** "Onboarding specialist": named in place of "the digital employee". */
  employeeName?: string;
}

const DIGITAL_EMPLOYEE = /\b([Tt])he digital employee\b/g;
const named = (text: string, ctx: WordingContext) =>
  ctx.employeeName ? text.replace(DIGITAL_EMPLOYEE, (_m, t: string) => `${t}he ${ctx.employeeName}`) : text;

/**
 * What the person did, past tense, for outcomes whose label does not turn into a clear sentence
 * by itself ("Resume" says nothing about what was resumed).
 */
const OWN_WORDS: Record<string, string> = {
  'file-refund-claim': 'chose to file the refund claim',
  'wait-for-evidence': 'chose to wait for origin evidence',
  'claim-from-supplier': 'chose to claim the duty back from the supplier',
  'send-back-to-analyst': 'asked the Trade compliance analyst for a revised claim',
  'do-not-claim': 'chose not to claim the duty from the supplier',
  'confirm-call-back-and-approve': 'confirmed the call-back and approved the bank detail change',
  'approve-bank-change': 'approved the bank detail change',
  'ask-for-bank-letter': 'asked the supplier for a bank letter',
  'reject-bank-change': 'rejected the bank detail change',
  'confirm-call-back-and-activate': 'confirmed the call-back and activated the supplier',
  'send-back-for-documents': 'asked the supplier for documents',
  'send-back-to-buyer': 'asked the buyer to change the purchase order',
  'not-a-duplicate': 'found it is not a duplicate and posted the invoice',
  'approve-config-change': 'approved the workflow change',
  'reject-config-change': 'rejected the workflow change',
  'resume-digital-employee': 'resumed the digital employee',
  'ask-for-a-fix': 'kept the digital employee paused and asked the Platform engineer for a fix',
  'keep-paused': 'kept the digital employee paused',
  'send-back-for-quote': 'asked for another quote',
  'confirm-and-issue': 'confirmed and issued the draft purchase orders',
  'send-back-to-change': 'asked for changes to the draft purchase orders',
  'reject-drafts': 'rejected the draft purchase orders',
  'approve-proposal': "approved Friday's payment proposal",
  'reject-proposal': "rejected Friday's payment proposal",
  'review-keep': 'kept the digital employee as it is after the first review',
  'review-pause': 'paused the digital employee after the first review',
  'review-move-up': 'proposed moving the digital employee up after the first review',
  'send-back-matched-batch': 'asked the Exceptions analyst to list the invoices questioned',
  'pay-for-received': 'chose to pay for the quantity received',
  'ask-receiving-to-check': 'asked the Receiving clerk to check the count',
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
export function outcomeDid(outcome: Pick<OutcomeDef, 'id' | 'label'>, ctx: WordingContext = {}): string {
  if (outcome.id === 'award') return `awarded the work ${outcome.label.replace(/^Award\s+/, '')}`;
  return named(OWN_WORDS[outcome.id] ?? pastTenseOfLabel(outcome.label) ?? `chose "${outcome.label}"`, ctx);
}

const SOURCING = SWITCH_ON_STORY.sourcing;

/**
 * The Logs words for outcomes whose card sentence speaks to the person deciding ("returns to
 * you", "your reason") or describes the button ("Approving ..."). The rest reuse the card sentence.
 */
const LOG_WORDS: Record<string, (s: CaseState) => string> = {
  'confirm-call-back-and-approve': () =>
    `The call-back with ${S2P_STORY.bankChange.supplier} is confirmed. The Onboarding specialist updates the bank details in the ERP.`,
  'wait-for-evidence': () => `The analyst chases ${S2P_STORY.po4471.supplier.shortName} for the origin evidence. The case comes back when it arrives, or after five working days.`,
  'send-back-to-analyst': () => 'The case goes back to the Trade compliance analyst with the reason. It comes back when it is ready.',
  'reject-config-change': () => 'Nothing changes: the version in use stays active, and the person who proposed it sees the reason.',
  'ask-for-a-fix': () => 'A request goes to the Platform engineer with the reason. The work stays held, and the case comes back after five working days.',
  award: () => `The Sourcing analyst drafts the ${SOURCING.year} price agreement with ${SOURCING.supplier} at ${money(SOURCING.amount)} a year, for people to sign.`,
  'send-back-to-change': () => 'The drafts return to the Buying assistant with the note. Nothing is issued.',
  'reject-drafts': () => 'Nothing is issued. The requisitions go back to be ordered by hand.',
  'reject-proposal': () => 'Nothing is released. The Payments & close analyst rebuilds the proposal with the note and returns it.',
  'approve-access-request': () => 'The access is given as proposed, with the same checks as in set-up.',
  'reject-access-request': () => 'Nothing changes. The access change goes back to the person who proposed it, with the reason.',
  'approve-agent-assignment': () => 'The digital employee works under the role in "proposes only".',
  'reject-agent-assignment': () => 'Nothing changes. The assignment goes back to the person who proposed it, with the reason.',
  'approve-go-live': () => 'The go-live signature is recorded.',
  'reject-go-live': () => 'Nothing changes. Go-live goes back to the person who proposed it, with the reason.',
  'review-keep': () => 'The digital employee keeps working in "proposes only", within the same scope.',
  'review-pause': () => 'The digital employee stops preparing work at once. Its open cases stay with the holders of the role.',
  'review-move-up': () => 'A move-up case is raised for the role above to decide. Nothing changes until it is decided.',
  'send-back-matched-batch': () => 'The Exceptions analyst lists the invoices questioned and returns the rest for confirmation. Nothing is scheduled.',
  'ask-for-credit-note': () => 'The Exceptions analyst asks the supplier for a credit note. The invoice stays held, and the case comes back when the credit note arrives.',
  'ask-receiving-to-check': () => 'The Receiving clerk is asked to check the count. The invoice stays held, and the case comes back when the receipt is confirmed.',
  'ask-for-purchase-order': () => 'The Exceptions analyst asks the requester to raise a purchase order. The invoice stays held, and the case comes back when the order is raised.',
};

/**
 * What the choice leads to, in plain words: "The duty stays paid. Landed cost rises to $5.25 a
 * unit, ...". From the case type's own sentence, or its Logs words where that speaks to "you".
 */
export function outcomeConsequence(outcome: OutcomeDef, state: CaseState, ctx: WordingContext = {}): string {
  const text = (LOG_WORDS[outcome.id]?.(state) ?? outcome.sentence(state)).trim();
  const ended = /[.?!]$/.test(text) ? text : `${text}.`;
  return named(ended, ctx).replace(/^the /, 'The ');
}

/** The end of the Logs sentence: "Outcome: The duty stays paid. ... S2P-6110 is raised: ...". */
export function outcomeLine(consequence: string, followOn?: { id: string; proposedAction: string }): string {
  const raised = followOn ? ` Case ${followOn.id} is raised: ${followOn.proposedAction.trim().replace(/[.\s]+$/, '')}.` : '';
  return `Outcome: ${consequence}${raised}`;
}
