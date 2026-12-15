// QA PR18 no-holder blocker: a person the Admin proposes by hand and the role's owner approves is
// a full holder everywhere at once, even when the directory has no console persona for them (a
// directory-only employee such as Grace Lindqvist). Such a person's console id is their directory
// key, and their profile is read from the directory, never typed in. Pure.

import type { PersonProfile } from '../types/console';
import { PEOPLE } from './mockData';
import { NORVIK_DIRECTORY } from './setup/norvikDirectory';

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('');

/** A directory-only employee's console profile, from the directory; undefined for a persona, a supplier contact or an unknown key. */
export function directoryOnlyProfile(id: string): PersonProfile | undefined {
  if (PEOPLE.some((p) => p.id === id)) return undefined;
  const d = NORVIK_DIRECTORY.person(id);
  if (!d || d.external || d.personId) return undefined;
  return {
    id,
    name: d.name,
    initials: initialsOf(d.name),
    role: d.jobTitle,
    scope: `${d.jobTitle} · ${d.department}`,
    sees: 'What the roles set-up gave them.',
    does: 'What the roles set-up gave them.',
    avatarTone: 'sage',
    accessLevel: d.jobTitle,
    permissions: 'From the roles set-up gave them',
    lastActive: 'Signed in now',
    ...(d.managerKey ? { reportsToPersonId: d.managerKey } : {}),
  };
}

/** A console person: a seeded persona, or a directory-only employee approved into a role. */
export function findPerson(id: string | null | undefined): PersonProfile | undefined {
  if (!id) return undefined;
  return PEOPLE.find((p) => p.id === id) ?? directoryOnlyProfile(id);
}

/** Whether `id` can have a console account: a persona or a directory employee (never a supplier contact). */
export function isConsolePerson(id: string): boolean {
  return findPerson(id) !== undefined;
}

/** The person's name, or the id when nobody has it. */
export function findPersonName(id: string): string {
  return findPerson(id)?.name ?? id;
}

/**
 * QA PR18 t3 A: a person's name for a log line, an actor column or a case line. The list the
 * caller passes first, then the workspace's people (`findPerson`: a persona or a directory-only
 * employee approved into a role, such as Grace Lindqvist), so no screen prints a person's id.
 */
export function personNameIn(people: readonly { id: string; name: string }[], id: string): string {
  return people.find((p) => p.id === id)?.name ?? findPersonName(id);
}
