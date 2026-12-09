// Access spec section 14 (9 December): enabling a digital employee for the organisation. A gate in
// front of the assignment layer: a digital employee that is not enabled cannot be proposed,
// approved, moved up, added to a flow or run. Enabling grants nothing and starts nothing.
// Pure basics only (no import from setupData.ts): the records, the selector and the wording.

import type { RoleId } from '../../types/access';
import { DIGITAL_EMPLOYEES_ROSTER } from '../employeeRoster';

/**
 * One assignment a digital employee had when it was disabled while assigned or live (section
 * 14.3). It stays paused until the owner of the role approves resuming it, an `agent-assignment`
 * case raised when it is enabled again; it then returns in "proposes only".
 */
export interface PausedAssignment {
  /** The assignment case it held (ASG-0001 in a set-up), or the role in the sample. */
  assignmentId: string;
  /** The role it ran under. */
  roleId: RoleId;
  /** The steps it acted on within limits before it was disabled; never restored by enabling. */
  actsWithinLimitsFor?: string[];
  /** The `agent-assignment` case that asks the owner of the role to resume it, once raised. */
  resumeCaseId?: string;
  /** The owner approved resuming it, in "proposes only". */
  resumedById?: string;
}

/** Section 14.5: whether this organisation may use a digital employee, who set it, when and why. */
export interface EmployeeEnablement {
  enabled: boolean;
  /** Person id of who enabled or disabled it. */
  by: string;
  /** ISO local time "YYYY-MM-DDTHH:MM". */
  at: string;
  reason: string;
  /** Set when it was disabled while assigned or live: the assignments it had, paused. */
  paused?: PausedAssignment[];
}

/** By digital employee id. A digital employee not listed is not enabled. */
export type EnabledEmployees = Record<string, EmployeeEnablement>;

/** Section 14.1: a new organisation starts with nothing enabled. */
export const NOTHING_ENABLED: EnabledEmployees = {};

/**
 * The organisation's short name on the switch and in the wording: "Enabled for Norvik". Both
 * workspaces set up Norvik Technologies (the new organisation is Norvik's own set-up).
 */
export const ORGANISATION_SHORT_NAME = 'Norvik';

/** Is this digital employee enabled for the organisation? The one rule; every other selector reads it. */
export function isEnabledIn(state: { enabledEmployees?: EnabledEmployees }, employeeId: string): boolean {
  return state.enabledEmployees?.[employeeId]?.enabled === true;
}

/** Digital employees that are in the catalogue (the Supervisor is a platform control, section 12). */
export function catalogueEmployeeIds(): string[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.department !== 'Oversight').map((p) => p.id);
}

/** The digital employees live in the catalogue, as the product ships them. */
export function catalogueLiveIds(): string[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.department !== 'Oversight' && p.state === 'Live').map((p) => p.id);
}

/** When the sample organisation's three were enabled: set-up stage 7, before they were proposed. */
export const SAMPLE_ENABLED_AT = '2026-06-09T15:50';
export const SAMPLE_ENABLED_BY = 'morgan-ellis';
export const ENABLED_AT_SETUP_REASON = 'Enabled at set-up so it could be proposed to its role owner.';

/**
 * Section 14.1: in the sample organisation the assigned ones are enabled and the rest are not.
 * The assigned ones are the catalogue's live ones (a test checks this against the replayed set-up).
 */
export function sampleEnabledEmployees(): EnabledEmployees {
  return Object.fromEntries(
    catalogueLiveIds().map((id) => [id, { enabled: true, by: SAMPLE_ENABLED_BY, at: SAMPLE_ENABLED_AT, reason: ENABLED_AT_SETUP_REASON }]),
  );
}

// ---- Wording (Kiran 14, Iris FE-06) ----

/** "Enabled for Norvik": the switch's label. */
export const enabledForLabel = (org: string = ORGANISATION_SHORT_NAME): string => `Enabled for ${org}`;
/** "Not enabled for Norvik": a set-up card, the profile, the flow editor's closed group. */
export const notEnabledForLabel = (org: string = ORGANISATION_SHORT_NAME): string => `Not enabled for ${org}`;
/** The line under the switch when it is on. */
export const SWITCH_ON_LINE = 'On: can be used in flows and proposed for roles.';
/** The line under the switch when it is off. */
export function switchOffLine(publishedSteps: number): string {
  return `Off: cannot be added to a flow. ${publishedSteps} published ${publishedSteps === 1 ? 'step uses' : 'steps use'} it.`;
}
/** Section 14.3 point 2: the outcome of a proposal closed by the disable. */
export const WITHDRAWN_DISABLED = 'Withdrawn, disabled';
/** Section 14.2: an assignment of one enabled again after a disable, until its owner approves resuming it. */
export const PAUSED_WAS_DISABLED = 'Paused, was disabled';
/** Section 14.2: the cause recorded on the stop. */
export const DISABLED_CAUSE = 'disabled for the organisation';
/** Section 14.3 point 6: a step of a published flow done by a disabled digital employee. */
export const disabledStepLine = (roleName: string): string => `Digital employee disabled. Done by ${roleName} by hand.`;
/**
 * Section 14.3 point 4: the request to the role it ran under. QA noor2 item 2: the text stays on the
 * request after the digital employee is enabled again, so it says when it was disabled, which stays true.
 */
export const carryOutByHandText = (action: string, employeeName: string, disabledOn: string): string =>
  `Carry this out by hand: ${action.replace(/\.\s*$/, '')}. ${employeeName} was disabled on ${disabledOn}.`;

/** The refusal for anything the gate stops, at the domain level, with what would allow it. */
export function notEnabledRefusal(employeeName: string, what: 'proposed' | 'approved' | 'moved up' | 'run' | 'added to a flow', org: string = ORGANISATION_SHORT_NAME): string {
  return `The ${employeeName} is not enabled for ${org}, so it cannot be ${what}. An Admin enables it first.`;
}
/** Section 14.1: a designed digital employee cannot be enabled. */
export const DESIGNED_CANNOT_ENABLE = 'Designed, not live. It cannot be enabled until it is live.';

/**
 * Item 3 (set-up): during set-up a former assignment is resumed through its own set-up proposal
 * (the ASG case goes back to the role owner), so the resume case's id is the assignment's id. The
 * digital employee whose paused assignment that proposal resumes, or undefined.
 */
export function resumedBySetupProposal(state: { enabledEmployees?: EnabledEmployees }, assignmentId: string): string | undefined {
  for (const [employeeId, record] of Object.entries(state.enabledEmployees ?? {})) {
    if ((record.paused ?? []).some((p) => p.assignmentId === assignmentId && p.resumeCaseId === assignmentId && !p.resumedById)) return employeeId;
  }
  return undefined;
}

/** Item 6: the digital employee "Three more digital employees" disables, and the `data-tour` of its roster switch. */
export const TOUR_DISABLE_EMPLOYEE_ID = 'emp-match-assistant';
export const TOUR_ENABLE_SWITCH_TARGET = 'tour-enable-switch';
