import type { CaseType } from '../types/access';
import type { DigitalEmployeeMode } from '../types/console';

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
}

/** The steps of each digital employee that can be assigned in Source to Pay. */
export const DIGITAL_EMPLOYEE_STEPS: Readonly<Record<string, DigitalEmployeeSteps>> = {
  'emp-match-assistant': {
    steps: [
      { id: 'three-way-match', label: 'Three-way match', stepCode: '5.2' },
      { id: 'tolerance-duplicate-checks', label: 'Tolerance and duplicate checks', stepCode: '5.1' },
      { id: 'chasing-receipts', label: 'Chasing receipts', stepCode: '5.2' },
      { id: 'preparing-exceptions', label: 'Preparing exceptions', stepCode: '5.3' },
    ],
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
  },
  'emp-buying-assistant': {
    steps: [
      { id: 'draft-purchase-orders', label: 'Draft purchase orders at agreed prices', stepCode: '3.1' },
      { id: 'price-check', label: 'Price check', stepCode: '3.1' },
      { id: 'routing', label: 'Routing', stepCode: '3.1' },
    ],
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

/**
 * The mode as a screen shows it, per step: "Acts within limits", "Proposes only", or, when some
 * steps always go to a person, "Acts within limits for its checks; activation and bank changes go
 * to a person".
 */
export function modePhrase(employeeId: string, mode: DigitalEmployeeMode, actsWithinLimitsFor?: readonly string[]): string {
  if (mode !== 'acts-within-limits') return 'Proposes only';
  const entry = DIGITAL_EMPLOYEE_STEPS[employeeId];
  const steps = entry?.steps ?? [];
  const acting = actsWithinLimitsFor ?? movableStepIds(employeeId);
  const toPerson = steps.filter((s) => !acting.includes(s.id));
  if (toPerson.length === 0) return 'Acts within limits';
  const rest = toPerson.every((s) => s.peopleOnlyAction) && entry?.peopleOnlyLabel ? entry.peopleOnlyLabel : toPerson.map((s) => s.label.charAt(0).toLowerCase() + s.label.slice(1)).join(', ');
  return `Acts within limits for ${entry?.movableLabel ?? 'some of its steps'}; ${rest} go to a person`;
}
