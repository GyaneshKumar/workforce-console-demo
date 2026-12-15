import { ROLES_BY_ID } from '../data/access/roles';
import type { RoleId } from '../types/access';
import type { FlowId, LogDraft } from '../types/console';
import { formatProcessLabel } from '../utils/format';
import { assignmentsOf, can, type AccessDecision, type AccessPerson } from './can';

// K8 (R12, A6): the stop control at three levels: every digital employee, one process, one
// digital employee. stop.all and stop.process are held by CFO, Controller and Admin; every
// other deciding role holds stop.agent for the digital employees that run under a role the
// person holds. A reason is required to stop and to resume; stopping also asks the person to
// type STOP. Stops block digital employees from proposing and executing; never people deciding.

export interface Stops {
  all: boolean;
  processes: FlowId[];
  /** Ids of stopped digital employees. */
  employees: string[];
  /**
   * Access spec section 14.3: why a digital employee in `employees` is stopped, when it is not the
   * stop control itself: "disabled for the organisation". Such a stop is lifted only when the owner
   * of its role approves resuming it, never by "Resume" on the stop control.
   */
  causes?: Record<string, string>;
}

export const NO_STOPS: Stops = { all: false, processes: [], employees: [] };

export type StopLevel = 'all' | 'process' | 'employee';

/** A digital employee as the stop control needs it. */
export interface StoppableEmployee {
  id: string;
  name: string;
  process: FlowId;
  runsUnderRoleId: RoleId;
}

export type StopTarget =
  | { level: 'all' }
  | { level: 'process'; processId: FlowId }
  | { level: 'employee'; employee: StoppableEmployee };

/** The word the confirmation asks for. */
export const STOP_CONFIRMATION_WORD = 'STOP';

/** May the person stop or resume at this level and target? Resume needs the same permission as stop. */
export function stopAccess(person: AccessPerson, target: StopTarget): AccessDecision {
  switch (target.level) {
    case 'all':
      return can(person, 'stop.all');
    case 'process':
      return can(person, 'stop.process');
    case 'employee':
      return can(person, 'stop.agent', { runsUnderRoleId: target.employee.runsUnderRoleId });
  }
}

/** Is the digital employee stopped, at any level? */
export function isEmployeeStopped(stops: Stops, employee: Pick<StoppableEmployee, 'id' | 'process'>): boolean {
  return stops.all || stops.processes.includes(employee.process) || stops.employees.includes(employee.id);
}

/** Is the whole process stopped (every digital employee in it)? */
export function isProcessStopped(stops: Stops, processId: FlowId): boolean {
  return stops.all || stops.processes.includes(processId);
}

/** Is the target itself stopped at its own level? */
export function isTargetStopped(stops: Stops, target: StopTarget): boolean {
  switch (target.level) {
    case 'all':
      return stops.all;
    case 'process':
      return stops.processes.includes(target.processId);
    case 'employee':
      return stops.employees.includes(target.employee.id);
  }
}

function withItem<T>(list: readonly T[], item: T, on: boolean): T[] {
  const rest = list.filter((x) => x !== item);
  return on ? [...rest, item] : rest;
}

/** The stops after stopping (`on`) or resuming the target. */
export function applyStop(stops: Stops, target: StopTarget, on: boolean): Stops {
  switch (target.level) {
    case 'all':
      return { ...stops, all: on };
    case 'process':
      return { ...stops, processes: withItem(stops.processes, target.processId, on) };
    case 'employee':
      return { ...stops, employees: withItem(stops.employees, target.employee.id, on) };
  }
}

/** "Every digital employee", "Source to Pay", "Exceptions analyst". */
export function stopTargetLabel(target: StopTarget): string {
  switch (target.level) {
    case 'all':
      return 'Every digital employee';
    case 'process':
      return formatProcessLabel(target.processId);
    case 'employee':
      return target.employee.name;
  }
}

const LEVEL_WORDS: Record<StopLevel, string> = {
  all: 'everything',
  process: 'one process',
  employee: 'one digital employee',
};

/**
 * The role the person stops or resumes in: for one digital employee, the role it runs under
 * when the person holds it; otherwise the first role holding the permission for the level.
 */
export function actingStopRole(person: AccessPerson, target: StopTarget): RoleId | undefined {
  const roles = assignmentsOf(person).map((a) => a.roleId);
  if (target.level === 'employee' && roles.includes(target.employee.runsUnderRoleId)) {
    const runsUnder = target.employee.runsUnderRoleId;
    if (ROLES_BY_ID[runsUnder].permissions.includes('stop.agent')) return runsUnder;
  }
  const permission = target.level === 'all' ? 'stop.all' : target.level === 'process' ? 'stop.process' : 'stop.all';
  return roles.find((r) => ROLES_BY_ID[r].permissions.includes(permission));
}

/** Why a stop or resume request cannot go ahead yet; null when it can. */
export function stopRequestProblem(input: { on: boolean; reason: string; confirmation: string }): string | null {
  if (input.reason.trim().length === 0) return input.on ? 'Give a reason for the stop.' : 'Give a reason for resuming.';
  if (input.on && input.confirmation.trim() !== STOP_CONFIRMATION_WORD) return `Type ${STOP_CONFIRMATION_WORD} to confirm.`;
  return null;
}

/** The outcome of a stop or resume: the next stops and its log entry, or why it was refused. */
export type StopResult =
  | { ok: true; stops: Stops; log: LogDraft; toast: string }
  | { ok: false; why: string };

/**
 * K8: stop (`on`) or resume a target. Checks the permission, the reason and the typed
 * confirmation, and returns the log entry with who, role, level, target and reason.
 */
export function requestStop(
  stops: Stops,
  person: AccessPerson & { name: string },
  target: StopTarget,
  input: { on: boolean; reason: string; confirmation: string; at: string; id: string },
): StopResult {
  const access = stopAccess(person, target);
  if (!access.allowed) return { ok: false, why: access.reason };
  const problem = stopRequestProblem(input);
  if (problem) return { ok: false, why: problem };
  const label = stopTargetLabel(target);
  const cause = target.level === 'employee' ? stops.causes?.[target.employee.id] : undefined;
  if (cause && !input.on) {
    return { ok: false, why: `${label} is stopped because it was ${cause}. It resumes only when the owner of its role approves resuming it.` };
  }
  if (isTargetStopped(stops, target) === input.on) {
    return { ok: false, why: input.on ? `${label} is already stopped.` : `${label} is not stopped.` };
  }
  const roleId = actingStopRole(person, target);
  const reason = input.reason.trim();
  const verb = input.on ? 'Stopped' : 'Resumed';
  const under = target.level === 'employee' ? ` (running under ${ROLES_BY_ID[target.employee.runsUnderRoleId].name})` : '';
  const what = target.level === 'all' ? 'every digital employee' : target.level === 'process' ? `the ${label} process` : `${label}${under}`;
  const log: LogDraft = {
    id: input.id,
    tab: 'Activity',
    at: input.at,
    flow: 'Source to Pay',
    process: target.level === 'process' ? target.processId : target.level === 'employee' ? target.employee.process : 'source-to-pay',
    department: 'Oversight',
    actor: person.name,
    actorType: 'Person',
    actorPersonId: person.id,
    ...(roleId ? { actorRole: ROLES_BY_ID[roleId].name } : {}),
    event: `${verb} ${what}, level ${LEVEL_WORDS[target.level]}. Reason: ${reason}`,
    outcome: input.on ? 'Blocked' : 'Completed',
    stop: { action: input.on ? 'stop' : 'resume', level: target.level, target: label, reason },
  };
  const toast = input.on ? `${label} stopped. People can still decide.` : `${label} resumed.`;
  return { ok: true, stops: applyStop(stops, target, input.on), log, toast };
}

/** Logs rows of today's cycle that a stopped digital employee would have written. */
export function withoutStoppedWork(
  rows: readonly LogDraft[],
  stops: Stops,
  employees: readonly StoppableEmployee[],
): LogDraft[] {
  const stoppedNames = new Set(employees.filter((e) => isEmployeeStopped(stops, e)).map((e) => e.name));
  return rows.filter((r) => !(r.actorType === 'Digital' && stoppedNames.has(r.actor)));
}
