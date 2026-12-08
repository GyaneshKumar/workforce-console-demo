import { caseAccessResource } from '../data/s2pCases';
import type { AccessResource } from '../types/access';
import type { OperationalCase } from '../types/console';

/**
 * The access facts of a case, for `can(person, 'case.view' | 'case.decide' | ..., caseResource(c))`.
 * Read from the case's own fields (R5: caseType, stage, category, entity, amount and the
 * deciding role from `findDecidingRow`); nothing is guessed from display text.
 */
export function caseResource(c: OperationalCase): AccessResource {
  return caseAccessResource(c);
}
