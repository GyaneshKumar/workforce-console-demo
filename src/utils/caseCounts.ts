import { CaseStatus, FlowId, OperationalCase } from '../types/console';

/** The case status that means a person must decide; the Cases badge counts only these. */
export const NEEDS_A_PERSON: CaseStatus = 'Needs a person';

/** True when the case waits for a person's decision. */
export function needsAPerson(c: Pick<OperationalCase, 'status'>): boolean {
  return c.status === NEEDS_A_PERSON;
}

/** Cases in one process flow that wait for a person: the number on the Cases badge. */
export function countNeedsAPerson(
  cases: readonly Pick<OperationalCase, 'status' | 'flowId'>[],
  flowId: FlowId
): number {
  return cases.filter((c) => c.flowId === flowId && needsAPerson(c)).length;
}
