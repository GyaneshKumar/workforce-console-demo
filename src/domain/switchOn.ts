// rohan-digital-employees.md section 5, step 2 (prompt D2): the four cases the Sourcing analyst,
// the Buying assistant and the Payments & close analyst raise when they are switched on. The
// Demo control and the tours are D3; they call this one function in a single state update.

import { S2P_STORY } from '../data/s2pStory';
import { SWITCHED_ON_EMPLOYEES, SWITCH_ON_CASES, switchOnCases } from '../data/switchOnCases';
import type { OperationalCase } from '../types/console';

export interface SwitchOnState {
  cases: readonly OperationalCase[];
  /** ISO local time of the demo clock (`demoNow()`). */
  now: string;
}

export type SwitchOnResult =
  | {
      ok: true;
      /** The cases with the four new ones added at the end, each raised through route(). */
      cases: OperationalCase[];
      /** The ids of the four new cases. */
      raisedIds: string[];
      /** The three digital employees to set to Live, "proposes only", and the role each runs under. */
      employees: typeof SWITCHED_ON_EMPLOYEES;
    }
  | { ok: false; why: string };

const NEW_IDS = SWITCH_ON_CASES.map((c) => c.id);

/** Whether the three have been switched on: their cases are in the list. */
export function isSwitchedOn(cases: readonly OperationalCase[]): boolean {
  return cases.some((c) => NEW_IDS.includes(c.id));
}

/**
 * Raises S2P-6121 to S2P-6124 at the demo clock's time, from the state of the bank change
 * S2P-6109 at that moment: while it is open, PO-4514 and three invoices are held; once it is
 * decided, S2P-6124 holds a first payment to the changed account and the CFO approves second.
 */
export function switchOnMoreDigitalEmployees(state: SwitchOnState): SwitchOnResult {
  if (isSwitchedOn(state.cases)) return { ok: false, why: 'Switched on. Reset the demo to switch them off.' };
  const bank = state.cases.find((c) => c.id === S2P_STORY.bankChange.caseId);
  // [decide] Only an approved bank change (Resolved after both approvals) gives the changed-account
  // variant. Sent back, waiting for its second approval or returned: the invoices stay held.
  const bankChangeOpen = bank?.status !== 'Resolved';
  const raised = switchOnCases({ raisedAt: state.now, bankChangeOpen });
  return {
    ok: true,
    cases: [...state.cases, ...raised],
    raisedIds: raised.map((c) => c.id),
    employees: SWITCHED_ON_EMPLOYEES,
  };
}
