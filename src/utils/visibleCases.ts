import { can, type AccessPerson } from '../access/can';
import { caseResource } from '../access/caseResource';
import type { FlowId, OperationalCase } from '../types/console';

/**
 * The cases of one process flow that `person` may open: `can(person, 'case.view', ...)` allows.
 * The Cases list, its filter counts and footer, the Cases badge and the case page's
 * Previous / Next all read this, so nothing is listed that the case page would refuse.
 */
export function casesVisibleTo<T extends OperationalCase>(
  person: AccessPerson,
  cases: readonly T[],
  flowId: FlowId,
): T[] {
  return cases.filter((c) => c.flowId === flowId && can(person, 'case.view', caseResource(c)).allowed);
}
