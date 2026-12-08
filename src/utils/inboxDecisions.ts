import { casesToDecideFor } from '../data/s2pCases';
import { OperationalCase, PersonProfile } from '../types/console';

export interface DecisionQueryParams {
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
}

/**
 * Single source of truth for items waiting for the signed-in person's decision.
 * Shared across Home ("Needs your decision" / "Needs you"), Inbox list & heading,
 * and the Inbox navigation badge so all counts and items always agree.
 * Delegates to `casesToDecideFor` (R5 step 5): the case needs a person and
 * `can(person, 'case.decide', case)` allows it. An Admin never decides business cases.
 */
export function getDecisionsForUser({ currentUser, cases }: DecisionQueryParams): OperationalCase[] {
  return casesToDecideFor(currentUser, cases);
}
