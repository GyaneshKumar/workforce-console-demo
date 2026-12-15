// rohan-digital-employees.md section 5, step 2 (prompt D2): the four cases the Sourcing analyst,
// the Buying assistant and the Payments & close analyst raise when they are switched on. The
// Demo control and the tours are D3; they call this one function in a single state update.

import { S2P_STORY } from '../data/s2pStory';
import { SWITCHED_ON_EMPLOYEES, SWITCH_ON_CASES, switchOnCases } from '../data/switchOnCases';
import {
  asSwitchedOn,
  DIGITAL_EMPLOYEES_ROSTER,
  getRosterActiveEmployeesForFlow,
  getRosterDesignedEmployeesForFlow,
} from '../data/employeeRoster';
import type { DesignedEmployeeRecord, DigitalEmployeeProfile, DigitalEmployeeRecord, OperationalCase } from '../types/console';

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

/** Section 5, item 7. */
export const SWITCH_ON_TOAST = "Three digital employees switched on. Four new items are in people's Inboxes.";
/** Section 5: helper text of the Demo controls action, and its line once used. */
export const SWITCH_ON_HELP = "Sourcing analyst, Buying assistant and Payments & close analyst go live and are enabled for Norvik by the Admin signed in, with a reason. They start in proposes only. Each sends its first work to a person's Inbox.";
export const SWITCH_ON_DONE = 'Switched on. Reset the demo to switch them off.';

const NEW_IDS = SWITCH_ON_CASES.map((c) => c.id);

/** The ids of the three digital employees the Demo control switches on. */
export const SWITCHED_ON_IDS: readonly string[] = SWITCHED_ON_EMPLOYEES.map((e) => e.id);

/**
 * Whether the three have been switched on: their cases are in the list. The raiser is checked as
 * well as the id, so a case numbered later by another action is never mistaken for one of them.
 */
export function isSwitchedOn(cases: readonly OperationalCase[]): boolean {
  return cases.some((c) => NEW_IDS.includes(c.id) && c.raisedBy?.kind === 'digital' && SWITCHED_ON_IDS.includes(c.raisedBy.id));
}

/** The ids of the digital employees switched on by the Demo control in this state: none before it is pressed. */
export function switchedOnIds(cases: readonly OperationalCase[]): readonly string[] {
  return isSwitchedOn(cases) ? SWITCHED_ON_IDS : NONE;
}

const NONE: readonly string[] = [];

/**
 * The one selector for "is this digital employee live": Live on its job card, or one of the three
 * switched on in this state. Profiles, the Digital employees list, Flow step credits and Home read it.
 */
export function isLive(employeeId: string, cases: readonly OperationalCase[]): boolean {
  const profile = DIGITAL_EMPLOYEES_ROSTER.find((p) => p.id === employeeId);
  if (!profile) return false;
  return profile.state === 'Live' || switchedOnIds(cases).includes(employeeId);
}

/** A job card as it reads in this state: a switched-on one reads Live, in proposes only. */
export function liveProfile(profile: DigitalEmployeeProfile, cases: readonly OperationalCase[]): DigitalEmployeeProfile {
  return isLive(profile.id, cases) ? asSwitchedOn(profile) : profile;
}

const LISTS = {
  off: { live: getRosterActiveEmployeesForFlow('source-to-pay'), designed: getRosterDesignedEmployeesForFlow('source-to-pay') },
  on: {
    live: getRosterActiveEmployeesForFlow('source-to-pay', SWITCHED_ON_IDS),
    designed: getRosterDesignedEmployeesForFlow('source-to-pay', SWITCHED_ON_IDS),
  },
};

/** The Digital employees list in this state: live and designed (3 and 5 at the opening state, 6 and 2 after the switch). */
export function employeeListsFor(cases: readonly OperationalCase[]): { live: DigitalEmployeeRecord[]; designed: DesignedEmployeeRecord[] } {
  return isSwitchedOn(cases) ? LISTS.on : LISTS.off;
}

/** Names (as on the step table) of the digital employees switched on in this state. */
export function switchedOnNames(cases: readonly OperationalCase[]): readonly string[] {
  return isSwitchedOn(cases) ? SWITCHED_ON_NAMES : NONE;
}

const SWITCHED_ON_NAMES: readonly string[] = DIGITAL_EMPLOYEES_ROSTER.filter((p) => SWITCHED_ON_IDS.includes(p.id)).map((p) => p.name);

/**
 * A Flow step as it reads in this state: a step credited to a switched-on digital employee is
 * live, and its secondary line reads "proposes only" where it read "designed".
 */
export function withSwitchedOnStep<T extends { digitalEmployee?: string; live: boolean; secondaryRole?: string }>(
  step: T,
  names: readonly string[],
): T {
  if (step.live || !step.digitalEmployee || !names.includes(step.digitalEmployee)) return step;
  const line = (step.secondaryRole ?? step.digitalEmployee).replace(/( ·)? designed$/, '');
  return { ...step, live: true, secondaryRole: `${line} · proposes only` };
}

/**
 * Raises S2P-6121 to S2P-6124 at the demo clock's time, from the state of the bank change
 * S2P-6109 at that moment: while it is open, PO-4514 and three invoices are held; once it is
 * decided, S2P-6124 holds a first payment to the changed account and the CFO approves second.
 */
export function switchOnMoreDigitalEmployees(state: SwitchOnState): SwitchOnResult {
  if (isSwitchedOn(state.cases)) return { ok: false, why: SWITCH_ON_DONE };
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
