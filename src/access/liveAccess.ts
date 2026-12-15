import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { PEOPLE } from '../data/mockData';
import type { RoleAssignment } from '../types/access';
import type { PersonProfile } from '../types/console';

// K10: the console's assignments change when a role owner approves an access request or a
// leaver's access ends. `can()`, `route()`, `describeAccess()` and the Switch person list all
// read `ROLE_ASSIGNMENTS` and `PEOPLE`, so the approved state is written into those lists in
// place, and nothing else needs a second source. The seed is kept here so Reset demo (and every
// test) can put it back. Like cases and decisions, it is demo state and resets on refresh (D5).

const SEEDED_ASSIGNMENTS: readonly RoleAssignment[] = ROLE_ASSIGNMENTS.map((a) => ({ ...a }));
const SEEDED_PEOPLE: readonly PersonProfile[] = [...PEOPLE];

/** The assignments as seeded, before any approval in this session. */
export function seededAssignments(): RoleAssignment[] {
  return SEEDED_ASSIGNMENTS.map((a) => ({ ...a }));
}

/** True for a person in the seeded PEOPLE list. */
export function isSeededPerson(personId: string): boolean {
  return SEEDED_PEOPLE.some((p) => p.id === personId);
}

/**
 * Make `assignments` the console's assignments, and add `joined` (people approved from the
 * directory) to the people list, after the seeded people.
 */
export function applyLiveAccess(assignments: readonly RoleAssignment[], joined: readonly PersonProfile[]): void {
  ROLE_ASSIGNMENTS.splice(0, ROLE_ASSIGNMENTS.length, ...assignments.map((a) => ({ ...a })));
  PEOPLE.splice(0, PEOPLE.length, ...SEEDED_PEOPLE, ...joined.filter((p) => !isSeededPerson(p.id)));
}

/** Reset demo: the seeded assignments and people. */
export function resetLiveAccess(): void {
  applyLiveAccess(SEEDED_ASSIGNMENTS, []);
}
