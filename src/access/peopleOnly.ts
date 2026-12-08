import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import type { CaseType } from '../types/access';
import type { DigitalEmployeeMode } from '../types/console';

// Access spec section 10.2: actions that always stay with people. A digital employee whose work
// ends in one of them may never act within limits, so a move-up is refused before a case is raised.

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
 * Section 10.2: the most a digital employee may be moved up to. 'proposes-only' when its work
 * ends in a people-only action; otherwise 'acts-within-limits'. A `maxMode` set on the record wins
 * when it is stricter.
 */
export function maxModeOf(employee: { id: string; maxMode?: DigitalEmployeeMode }): DigitalEmployeeMode {
  if (employee.maxMode === 'proposes-only' || peopleOnlyActionsOf(employee.id).length > 0) return 'proposes-only';
  return 'acts-within-limits';
}

/** Thrown by route() when an `agent-move-up` case is raised for a digital employee that must stay with people. */
export class PeopleOnlyMoveUpError extends Error {
  readonly employeeId: string;
  constructor(employeeId: string) {
    super(PEOPLE_ONLY_REASON);
    this.name = 'PeopleOnlyMoveUpError';
    this.employeeId = employeeId;
  }
}

/**
 * Section 10.2: why the `agent-move-up` proposal for this digital employee is refused, or null.
 * Callers (the 30-day review, the set-up move-up) ask before raising the case; route() refuses too.
 */
export function moveUpRefusal(employeeId: string): string | null {
  return maxModeOf({ id: employeeId }) === 'proposes-only' ? PEOPLE_ONLY_REASON : null;
}
