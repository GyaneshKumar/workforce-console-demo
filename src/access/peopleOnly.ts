import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { movableStepIds, stepsOf } from '../data/digitalEmployeeSteps';
import type { CaseType } from '../types/access';
import type { DigitalEmployeeMode } from '../types/console';
import { joinAnd } from './wording';

// Access spec section 10.2, corrected by section 12: actions that always stay with people. A step
// that performs one of them never acts within limits, so a move-up naming it is refused before a
// case is raised; the digital employee's other steps may move up.

/** The actions no digital employee ever carries out on its own. Each is a case type a person decides. */
export const PEOPLE_ONLY_ACTIONS = ['payment-run-release', 'supplier-activation', 'supplier-bank-change'] as const satisfies readonly CaseType[];

export type PeopleOnlyAction = (typeof PEOPLE_ONLY_ACTIONS)[number];

/** Section 10.2, word for word: why a move-up is refused. */
export const PEOPLE_ONLY_REASON = 'Releasing payments, activating suppliers and changing bank details always stay with people.';

export function isPeopleOnlyAction(caseType: CaseType): caseType is PeopleOnlyAction {
  return PEOPLE_ONLY_ACTIONS.some((a) => a === caseType);
}

/** The people-only actions a digital employee's work ends in, from the case types it raises (roster). */
export function peopleOnlyActionsOf(employeeId: string): PeopleOnlyAction[] {
  return (getDigitalEmployeeProfile(employeeId)?.raisesCaseTypes ?? []).filter(isPeopleOnlyAction);
}

/**
 * The most a digital employee may be moved up to. Section 12 (corrects 10.2): people-only actions
 * apply per step, so only a `maxMode` on the record (the roster's, or the one passed) holds a whole
 * digital employee in "proposes only": today the Payments and close analyst alone.
 */
export function maxModeOf(employee: { id: string; maxMode?: DigitalEmployeeMode }): DigitalEmployeeMode {
  const maxMode = employee.maxMode ?? getDigitalEmployeeProfile(employee.id)?.maxMode;
  return maxMode === 'proposes-only' ? 'proposes-only' : 'acts-within-limits';
}

/** Thrown by route() when an `agent-move-up` case is raised for a digital employee or step that must stay with people. */
export class PeopleOnlyMoveUpError extends Error {
  readonly employeeId: string;
  constructor(employeeId: string, reason: string = PEOPLE_ONLY_REASON) {
    super(reason);
    this.name = 'PeopleOnlyMoveUpError';
    this.employeeId = employeeId;
  }
}

/**
 * Section 12: why a move-up of this digital employee covering `coversSteps` is refused, or null.
 * Refused for every step when its record holds it in "proposes only"; otherwise refused when any
 * named step performs a people-only action, and allowed for the rest. With no steps named, it
 * covers the steps it may ever act on alone. Callers ask before raising the case; route() refuses too.
 */
export function moveUpRefusal(employeeId: string, coversSteps?: readonly string[]): string | null {
  if (maxModeOf({ id: employeeId }) === 'proposes-only') return PEOPLE_ONLY_REASON;
  const covers = coversSteps ?? movableStepIds(employeeId);
  const peopleOnly = stepsOf(employeeId).filter((s) => covers.includes(s.id) && s.peopleOnlyAction);
  if (peopleOnly.length > 0) {
    return `${PEOPLE_ONLY_REASON} A move-up cannot cover ${joinAnd(peopleOnly.map((s) => s.label.charAt(0).toLowerCase() + s.label.slice(1)))}.`;
  }
  const known = stepsOf(employeeId).map((s) => s.id);
  const unknown = covers.filter((id) => !known.includes(id));
  if (unknown.length > 0) return `The move-up names a step this digital employee does not have: ${unknown.join(', ')}.`;
  return null;
}
