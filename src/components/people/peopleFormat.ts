import { holdersOf } from '../../access/can';
import { stageLabel } from '../../access/wording';
import type { AccessRequest } from '../../access/directorySync';
import { ROLES_BY_ID } from '../../data/access/roles';
import type { RoleId, Scope } from '../../types/access';
import { personNameOf } from './usePeopleAccess';

// Display helpers for People and access. Text only; every fact comes from src/data/access and
// src/access.

/** Scope as chips: "Invoice", "Pay", "Semiconductors"; "All of Source to Pay" when nothing narrows it. */
export function scopeChips(scope: Scope): string[] {
  const chips: string[] = [];
  if (scope.stages !== 'all') chips.push(...scope.stages.map(stageLabel));
  if (scope.categories !== 'all') chips.push(...scope.categories);
  if (chips.length === 0) chips.push(scope.stages === 'all' ? 'All stages' : 'Source to Pay');
  return chips;
}

/** "Controller · Claire Bennett", or "Controller · no holder". */
export function roleWithHolders(roleId: RoleId): string {
  const names = holdersOf(roleId).map(personNameOf);
  return `${ROLES_BY_ID[roleId].name} · ${names.length > 0 ? names.join(', ') : 'no holder'}`;
}

/** How a request came about, for its first fact line. */
export function requestKindLabel(req: AccessRequest): string {
  switch (req.kind) {
    case 'joiner':
      return 'Joiner found by the directory sync';
    case 'mover':
      return 'Mover found by the directory sync';
    case 'exception':
      return `Exception to conflict rule ${req.overridesRule?.rule ?? ''}`.trim();
    default:
      return req.group ? 'Proposed by an Admin' : 'Proposed by an Admin, as an exception: not in the directory group';
  }
}

/** The question the decider answers. */
export function requestQuestion(req: AccessRequest): string {
  const name = personNameOf(req.personId);
  const role = ROLES_BY_ID[req.roleId].name;
  if (req.kind === 'mover' && req.removeRoleIds.length > 0) {
    return `Move ${name} from ${req.removeRoleIds.map((id) => ROLES_BY_ID[id].name).join(', ')} to ${role}?`;
  }
  if (req.kind === 'exception') return `Allow ${name} to hold ${role} as an exception?`;
  return `Give ${name} the ${role} role?`;
}
