import { can } from '../access/can';
import { caseResource } from '../access/caseResource';
import { TO_DECIDE_STATUS } from '../data/access/caseNames';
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
 * A case needs the person's decision only when it waits for a person and
 * `can(person, 'case.decide', case)` allows it (R3, A8). An Admin never decides business cases.
 */
export function getDecisionsForUser({ currentUser, cases }: DecisionQueryParams): OperationalCase[] {
  return cases.filter(
    (c) => c.status === TO_DECIDE_STATUS && can(currentUser, 'case.decide', caseResource(c)).allowed
  );
}
