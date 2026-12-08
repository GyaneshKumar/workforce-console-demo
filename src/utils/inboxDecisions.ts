import { OperationalCase, PersonProfile } from '../types/console';

export const CFO_DECISION_CASE_IDS = [
  'S2P-6104',
  'S2P-6105',
  'S2P-3102',
] as const;

export interface DecisionQueryParams {
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
}

/**
 * Single source of truth for items waiting for the signed-in person's decision.
 * Shared across Home ("Needs your decision" / "Needs you"), Inbox list & heading,
 * and the Inbox navigation badge so all counts and items always agree.
 */
export function getDecisionsForUser({
  currentUser,
  cycleRan,
  cases,
}: DecisionQueryParams): OperationalCase[] {
  if (currentUser.id === 'elena-marsh') {
    const byId = new Map(cases.map((c) => [c.id, c]));
    return CFO_DECISION_CASE_IDS.map((id) => byId.get(id))
      .filter((c): c is OperationalCase => Boolean(c))
      .filter((c) => c.status !== 'Resolved');
  }

  const firstName = currentUser.name.split(' ')[0].toLowerCase();
  return cases.filter(
    (c) =>
      c.status === 'Needs a person' &&
      (currentUser.role.toLowerCase() === 'admin' ||
        c.assignedTo.toLowerCase().includes(firstName))
  );
}
