import type { CaseType } from '../types/access';
import type { DigitalEmployeeMode } from '../types/console';
import { AUTHORITY_ROWS } from './access/authority';
import { CASE_TYPE_LABELS } from './access/caseTypeLabels';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { money } from './s2pStory';

// Access spec section 12 (corrects 10.2): people-only actions apply per step, not to a whole
// digital employee. Each digital employee's steps, by id, as a move-up case names them
// (`coversSteps`) and as an assignment records what it acts on alone (`actsWithinLimitsFor`).
// A step whose work ends in a people-only action carries that action: it always goes to a person.

export interface DigitalEmployeeStep {
  id: string;
  /** "Sanctions screening": how a log line or a screen names the step. */
  label: string;
  /** The role map step it belongs to. */
  stepCode: string;
  /** Set when the step performs an action that always stays with people (payment run release, supplier activation, bank detail change). */
  peopleOnlyAction?: CaseType;
}

export interface DigitalEmployeeSteps {
  steps: DigitalEmployeeStep[];
  /** What the steps it may act on alone are called together ("its checks"). Left out: "its steps". */
  movableLabel?: string;
  /** How the people-only steps read at the end of a mode sentence ("activation and bank changes"). */
  peopleOnlyLabel?: string;
  /**
   * PR 17 QA item 2: every kind of case it hands to a person, beyond its people-only steps, as the
   * "Always goes to a person" line words them (rohan-digital-employees.md sections 3 and 4, its
   * Inbox items). Left out: read from the case types it raises.
   */
  handsToPerson?: string[];
}

/** The top of a case type's band that a digital employee decides alone, from the authority table. */
const ownLimit = (caseType: CaseType): number | null =>
  AUTHORITY_ROWS.find((r) => r.caseType === caseType && r.decidingRoleId === 'digital-employee')?.max ?? null;
/** Where a case type's band without a case ends: "the $25,000 buyer limit". */
const noCaseLimit = (caseType: CaseType): number | null => AUTHORITY_ROWS.find((r) => r.caseType === caseType && r.noCaseRaised && r.min === 0)?.max ?? null;
const above = (amount: number | null) => (amount != null ? ` above ${money(amount)}` : '');

/** The steps of each digital employee that can be assigned in Source to Pay. */
export const DIGITAL_EMPLOYEE_STEPS: Readonly<Record<string, DigitalEmployeeSteps>> = {
  'emp-match-assistant': {
    steps: [
      { id: 'three-way-match', label: 'Three-way match', stepCode: '5.2' },
      { id: 'tolerance-duplicate-checks', label: 'Tolerance and duplicate checks', stepCode: '5.1' },
      { id: 'chasing-receipts', label: 'Chasing receipts', stepCode: '5.2' },
      { id: 'preparing-exceptions', label: 'Preparing exceptions', stepCode: '5.3' },
    ],
    // Section 3: an exact duplicate is stopped without a person; only a partial match goes to one.
    handsToPerson: ['invoice match exceptions', 'possible duplicate invoices'],
  },
  'emp-onboarding-assistant': {
    steps: [
      { id: 'supplier-documents', label: 'Supplier documents', stepCode: '2.3' },
      { id: 'tax-id-check', label: 'Tax ID check', stepCode: '2.5' },
      { id: 'sanctions-screening', label: 'Sanctions screening', stepCode: '2.5' },
      { id: 'weekly-rescreening', label: 'Weekly re-screening', stepCode: '2.8' },
      { id: 'supplier-activation', label: 'Supplier activation', stepCode: '2.7', peopleOnlyAction: 'supplier-activation' },
      { id: 'bank-detail-change', label: 'Bank detail changes', stepCode: '2.9', peopleOnlyAction: 'supplier-bank-change' },
    ],
    movableLabel: 'its checks',
    peopleOnlyLabel: 'activation and bank changes',
  },
  'emp-trade-compliance-analyst': {
    steps: [
      { id: 'landed-cost-check', label: 'Landed cost check', stepCode: '5.4' },
      { id: 'origin-comparison', label: 'Origin comparison', stepCode: '5.4' },
      { id: 'requesting-evidence', label: 'Requesting evidence', stepCode: '5.4' },
      { id: 'preparing-claim', label: 'Preparing the claim', stepCode: '5.4' },
    ],
    // Section 3 and S2P-6105, S2P-6110: the origin question with the refund claim to the Trade
    // compliance lead (above its own limit), and the claim against the supplier to the AP lead.
    handsToPerson: [`origin questions and duty refund claims${above(ownLimit('duty-correction'))}`, 'claims against a supplier for the duty'],
  },
  'emp-buying-assistant': {
    steps: [
      { id: 'draft-purchase-orders', label: 'Draft purchase orders at agreed prices', stepCode: '3.1' },
      { id: 'price-check', label: 'Price check', stepCode: '3.1' },
      { id: 'routing', label: 'Routing', stepCode: '3.1' },
    ],
    // Section 4.2: every draft to the Buyer; above the buyer limit to the Procurement operations lead.
    handsToPerson: ['every draft purchase order', `purchase orders${above(noCaseLimit('po-above-buyer-cap'))}`],
  },
  'emp-payment-assistant': {
    steps: [
      { id: 'payment-proposal', label: 'The payment proposal', stepCode: '6.1' },
      { id: 'changed-bank-flag', label: 'Flagging a first payment to a changed bank account', stepCode: '6.2' },
      { id: 'early-payment-discounts', label: 'Early payment discounts', stepCode: '6.1' },
      { id: 'payment-run-release', label: 'Payment run release', stepCode: '6.2', peopleOnlyAction: 'payment-run-release' },
    ],
    peopleOnlyLabel: 'payment release',
  },
  'emp-sourcing-analyst': {
    steps: [{ id: 'comparing-quotes', label: 'Comparing quotes', stepCode: '2.1' }],
    // Section 4.1: a Category manager decides every award.
    handsToPerson: ['every award recommendation'],
  },
  // Sections 4.4 and 4.5: designed only, no case type yet; their Inbox items "when live".
  'emp-requisition-assistant': {
    steps: [],
    handsToPerson: ['every requisition', 'requests with no agreed price'],
  },
  'emp-receiving-assistant': {
    steps: [],
    handsToPerson: ['every goods receipt', 'deliveries that differ from the purchase order'],
  },
};

/** A digital employee's steps; empty when none are listed. */
export function stepsOf(employeeId: string): DigitalEmployeeStep[] {
  return DIGITAL_EMPLOYEE_STEPS[employeeId]?.steps ?? [];
}

/** The steps it may ever act on alone: every step that does not end in a people-only action. */
export function movableStepIds(employeeId: string): string[] {
  return stepsOf(employeeId).filter((s) => !s.peopleOnlyAction).map((s) => s.id);
}

/** The steps' labels, in the order the digital employee lists them. */
export function stepLabels(employeeId: string, stepIds: readonly string[]): string[] {
  return stepsOf(employeeId).filter((s) => stepIds.includes(s.id)).map((s) => s.label);
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const joinAndWords = (items: readonly string[]) =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
// The "always goes to a person" list: a comma before the last "and" when an item holds its own "and".
const joinCases = (items: readonly string[]) =>
  items.length > 1 && items.some((i) => / and /.test(i))
    ? `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`
    : joinAndWords(items);

/** Its steps that always go to a person: those that end in a people-only action (Kiran 10.2, section 12). */
export function peopleOnlySteps(employeeId: string): DigitalEmployeeStep[] {
  return stepsOf(employeeId).filter((s) => s.peopleOnlyAction);
}

/** The mode, as two parts: the chip ("Acts within limits") and the line under it (Iris, 9 Dec, point 6). */
export interface ModeView {
  chip: 'Acts within limits' | 'Proposes only';
  /** The chip as screens show it: the mode, or "Would start in: Proposes only" for one designed, not live. */
  chipText: string;
  /** "Runs its checks itself. Always goes to a person: supplier activation and bank detail changes." */
  line: string;
}

const plural = (label: string) => (/s$/.test(label) ? label : `${label}s`);

/**
 * PR 17 item 2: what it must always hand to a person, from the step data and the case types it
 * raises: its people-only steps, then each case type it raises that is not one of them, above its
 * own limit where the authority table gives it one ("duty refund claims above $1,000"), otherwise
 * every such case. Read lazily: the roster imports this module.
 */
export function alwaysToPersonItems(employeeId: string): string[] {
  const peopleOnly = peopleOnlySteps(employeeId);
  const covered = new Set(peopleOnly.map((s) => s.peopleOnlyAction));
  const raises = DIGITAL_EMPLOYEES_ROSTER.find((p) => p.id === employeeId)?.raisesCaseTypes ?? [];
  const items = peopleOnly.map((s) => lowerFirst(s.label));
  const named = DIGITAL_EMPLOYEE_STEPS[employeeId]?.handsToPerson;
  if (named) return [...items, ...named];
  for (const caseType of raises) {
    if (covered.has(caseType)) continue;
    const label = lowerFirst(plural(CASE_TYPE_LABELS[caseType]));
    items.push(`${label}${above(ownLimit(caseType))}`);
  }
  return items;
}

/**
 * The one selector every screen uses to show a digital employee's mode: a single mode chip, then
 * "Always goes to a person: ...", read from the step data and the case types it raises (Iris,
 * 9 Dec, point 6, for every digital employee). `actsWithinLimitsFor` is a workspace assignment's
 * own record; left out, the steps it may ever act on alone.
 */
export function modeView(
  employeeId: string,
  mode: DigitalEmployeeMode,
  actsWithinLimitsFor?: readonly string[],
  /** PR 17 QA item 1: designed, not live. Worded for something not yet running, in the mode it would start in. */
  options?: { designed?: boolean },
): ModeView {
  const entry = DIGITAL_EMPLOYEE_STEPS[employeeId];
  const steps = entry?.steps ?? [];
  const always = alwaysToPersonItems(employeeId);
  if (options?.designed) {
    // A designed digital employee starts in proposes only once switched on (rohan-digital-employees.md section 1.3).
    return {
      chip: 'Proposes only',
      chipText: 'Would start in: Proposes only',
      line: `It would prepare and propose; a person would decide every case it raises. Would always go to a person: ${joinCases(always)}.`,
    };
  }
  if (mode !== 'acts-within-limits') {
    // Truthful for "proposes only": nothing it prepares takes effect until a person decides.
    return {
      chip: 'Proposes only',
      chipText: 'Proposes only',
      line: `It prepares and proposes; a person decides every case it raises. Always goes to a person: ${joinCases(always)}.`,
    };
  }
  const movable = movableStepIds(employeeId);
  const acting = (actsWithinLimitsFor ?? movable).filter((id) => movable.includes(id));
  const waiting = steps.filter((s) => !s.peopleOnlyAction && !acting.includes(s.id));
  const runs =
    waiting.length === 0
      ? `Runs ${entry?.movableLabel ?? 'its steps'} itself.`
      : `Runs ${joinAndWords(stepLabels(employeeId, acting).map(lowerFirst))} itself; proposes ${lowerFirst(joinAndWords(waiting.map((s) => lowerFirst(s.label))))} for a person to decide.`;
  return {
    chip: 'Acts within limits',
    chipText: 'Acts within limits',
    line: [steps.length ? runs : 'Runs its steps itself.', always.length ? `Always goes to a person: ${joinCases(always)}.` : ''].filter(Boolean).join(' '),
  };
}

/** The mode in one sentence, for a log line or a table cell: "Acts within limits. Runs its checks itself. ..." */
export function modePhrase(employeeId: string, mode: DigitalEmployeeMode, actsWithinLimitsFor?: readonly string[]): string {
  const v = modeView(employeeId, mode, actsWithinLimitsFor);
  return `${v.chip}. ${v.line}`;
}
