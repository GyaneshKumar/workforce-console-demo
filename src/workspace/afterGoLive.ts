import { AUTHORITY_ROWS } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import { movableStepIds } from '../data/digitalEmployeeSteps';
import {
  FIRST_DAY_LOG_DAY,
  GO_LIVE_CARRIER_ROLE_ID,
  GO_LIVE_SIGNERS,
  SETUP_TOUR_EMPLOYEE_ID,
  approveMoveUp,
  catalogueEntry,
  decideAssignment,
  enableEmployee,
  personWithRole,
  proposeAssignment,
  proposeMoveUp,
  setupHolds,
  setupRoleHolderIds,
  setupTourActorId,
  type MoveUpProposal,
  type SetupLogDraft,
  type SetupState,
  type SetupStep,
} from '../data/setupData';
import type { RoleId } from '../types/access';

/**
 * The sample organisation is shown on 17 November; set-up made Invoice live on 15 June. What
 * happened between, in date order, runs through the same functions and approvals as the app, so
 * the sample's Organisation pages and log agree with the seed.
 *
 * The one table of dates: the analyst's history of the sample organisation, corrected against the
 * set-up tour (rohan-digital-employees.md section 10, which replaces section 9's table). Correct a
 * date here only.
 */
export const SAMPLE_HISTORY_DATES = {
  /** Exceptions analyst and Trade compliance analyst assigned, proposes only. Set-up writes these (stage 7). */
  exceptionsAssigned: 'Tue 9 Jun',
  /** Invoice goes live, including the landed cost check (5.4). Set-up writes this one (stage 8): its first day. */
  invoiceGoLive: 'Mon 15 Jun',
  /** Exceptions analyst moved up: raised by the Controller, decided by the CFO. Set-up writes this one (its first review). */
  exceptionsMovedUp: 'Mon 27 Jul',
  /** Onboarding specialist assigned under Supplier master lead, approved by the Controller. */
  onboardingAssigned: 'Fri 11 Sep',
  /** The Source stage goes live. */
  sourceGoLive: 'Mon 14 Sep',
  /** Trade compliance analyst moved up, limit $1,000: raised by the Controller, decided by the CFO. */
  tradeComplianceMovedUp: 'Mon 5 Oct',
  /** Onboarding specialist moved up for its checks only: raised by the Controller, decided by the CFO. */
  onboardingMovedUp: 'Mon 26 Oct',
} as const;

/** Rohan section 10: the Trade compliance analyst's limit once moved up. */
export const TRADE_COMPLIANCE_MOVE_UP_LIMIT = 'duty differences up to $1,000, logged and sampled weekly';

/** The Source stage name as the go-live record writes it. */
export const SOURCE_STAGE_NAME = 'Source';

const EXCEPTIONS = SETUP_TOUR_EMPLOYEE_ID;
const TRADE = 'emp-trade-compliance-analyst';
const ONBOARDING = 'emp-onboarding-assistant';

/** A later stage's go-live, as the Organisation page's go-live record shows it. */
export interface StageGoLiveRecord {
  stage: string;
  day: string;
  steps: { label: 'Signed first' | 'Signed second' | 'Carried out'; personId: string; time: string }[];
}

export interface AfterGoLiveStep {
  state: SetupState;
  log: SetupLogDraft;
  actorId: string;
}

function firstHolder(state: SetupState, roleId: RoleId): string {
  const id = setupRoleHolderIds(state, roleId)[0];
  if (!id) throw new Error(`Nobody holds ${roleId} after go-live`);
  return id;
}

function at(day: string, time: string): string {
  return `${day} · ${time}`;
}

/** One step, dated: the function's own refusal stops the replay; its log keeps its words and takes the event's date. */
function dated(r: SetupStep, timestamp: string): { next: SetupState; log: SetupLogDraft } {
  if (!r.ok) throw new Error(`After go-live replay refused: ${r.reason}`);
  return { next: r.next, log: { ...r.log, timestamp } };
}

/** "The AP lead asked for it": the role lead asking is a note on the case, not the raiser (Rohan 10, point 3). */
function askedBy(roleId: RoleId): string {
  return `The ${ROLES_BY_ID[roleId].name} asked for it`;
}

/**
 * The sample replay runs the set-up tour with Next. Rohan section 10 and the tour agree on every
 * date, so only one step differs: the Exceptions analyst's move-up carries the note that the AP
 * lead asked for it, as the two later move-ups do. Same function, same people, same date.
 *
 * Returns `null` to run the tour's step as it is, or the step the sample takes instead.
 */
export function sampleTourStep(state: SetupState, action: string): SetupStep | null {
  if (action !== 'setup-first-review-move-up') return null;
  const a = state.digital.assignments.find((x) => x.employeeId === EXCEPTIONS && x.status === 'approved');
  if (!a) throw new Error('The tour digital employee is not approved');
  return proposeMoveUp(state, setupTourActorId(state, 'controller'), a.id, { note: askedBy(a.roleId) });
}

/** The digital employees the sample's set-up leaves to a dated event. */
export const SAMPLE_ASSIGNED_AFTER_SET_UP: readonly string[] = [ONBOARDING];
/**
 * The go-live of a later stage, with the go-live approvals of the authority table: the
 * Controller signs, the CFO signs second, the Admin carries it out. Each refuses anyone else.
 */
function stageGoLive(state: SetupState, stage: string, day: string): { steps: AfterGoLiveStep[]; record: StageGoLiveRecord } {
  if (!AUTHORITY_ROWS.some((r) => r.caseType === 'go-live')) throw new Error('The authority table has no go-live row');
  const first = firstHolder(state, GO_LIVE_SIGNERS.first);
  const second = firstHolder(state, GO_LIVE_SIGNERS.second);
  const carrier = firstHolder(state, GO_LIVE_CARRIER_ROLE_ID);
  if (!setupHolds(state, first, GO_LIVE_SIGNERS.first) || !setupHolds(state, second, GO_LIVE_SIGNERS.second) || first === second) {
    throw new Error('Go-live needs two different signers');
  }
  const steps: AfterGoLiveStep[] = [
    { state, actorId: first, log: { event: `${personWithRole(first)} signed go-live for ${stage}, first of two signatures`, timestamp: at(day, '08:02') } },
    {
      state,
      actorId: second,
      log: { event: `${personWithRole(second)} signed go-live for ${stage}. Also signed by ${personWithRole(first)}`, timestamp: at(day, '08:30') },
    },
    {
      state,
      actorId: carrier,
      log: {
        event: `${personWithRole(carrier)} carried out go-live for ${stage}, signed by the ${ROLES_BY_ID[GO_LIVE_SIGNERS.first].name} and the ${ROLES_BY_ID[GO_LIVE_SIGNERS.second].name}. Starts ${day}, 09:00`,
        timestamp: at(day, '08:35'),
      },
    },
  ];
  const labels = ['Signed first', 'Signed second', 'Carried out'] as const;
  return {
    steps,
    record: { stage, day, steps: steps.map((st, i) => ({ label: labels[i], personId: st.actorId, time: st.log.timestamp?.split(' · ')[1] ?? '' })) },
  };
}

/**
 * The assignment case after go-live: the Admin proposes the digital employee under the role the
 * catalogue names, in "proposes only", and the role's owner approves it.
 */
function assignment(state: SetupState, employeeId: string, day: string): { state: SetupState; steps: AfterGoLiveStep[] } {
  const entry = catalogueEntry(employeeId);
  if (!entry) throw new Error(`${employeeId} is not in the catalogue`);
  const admin = firstHolder(state, 'admin');
  // Access spec section 14.1: the Admin enables it for the organisation first; enabling grants nothing.
  const enabled = dated(enableEmployee(state, admin, employeeId, `The ${ROLES_BY_ID[entry.runsUnderRoleId].name} asked for it to be proposed`), at(day, '09:05'));
  const proposed = dated(proposeAssignment(enabled.next, admin, { employeeId, roleId: entry.runsUnderRoleId }), at(day, '09:10'));
  const c = proposed.next.digital.assignments.at(-1)!;
  const owner = firstHolder(proposed.next, ROLES_BY_ID[c.roleId].ownerRoleId);
  const approved = dated(decideAssignment(proposed.next, owner, c.id, 'approve', ''), at(day, '10:05'));
  return {
    state: approved.next,
    steps: [
      { state: enabled.next, log: enabled.log, actorId: admin },
      { state: proposed.next, log: proposed.log, actorId: admin },
      { state: approved.next, log: approved.log, actorId: owner },
    ],
  };
}

/**
 * A move-up after go-live, through the app's own `proposeMoveUp` and `approveMoveUp`: the
 * Controller raises it as owner of the role, so the role above, the CFO, decides (Rohan 10).
 */
function raiseAndApproveMoveUp(state: SetupState, employeeId: string, day: string, proposal: Omit<MoveUpProposal, 'at' | 'note'> = {}): { state: SetupState; steps: AfterGoLiveStep[] } {
  const c = state.digital.assignments.find((a) => a.employeeId === employeeId && a.status === 'approved');
  if (!c) throw new Error(`${employeeId} is moved up only after it is approved`);
  const raiser = firstHolder(state, ROLES_BY_ID[c.roleId].ownerRoleId);
  const raised = proposeMoveUp(state, raiser, c.id, { ...proposal, note: askedBy(c.roleId), at: at(day, '09:10') });
  if (!raised.ok) throw new Error(`After go-live replay refused: ${raised.reason}`);
  const mu = raised.next.digital.assignments.find((a) => a.id === c.id)!.moveUp!;
  const decider = firstHolder(raised.next, mu.decidingRoleId);
  const approved = dated(approveMoveUp(raised.next, decider, mu.id, at(day, '11:00')), at(day, '11:00'));
  return {
    state: approved.next,
    steps: [
      { state: raised.next, log: raised.log, actorId: raiser },
      { state: approved.next, log: approved.log, actorId: decider },
    ],
  };
}

/** The events after go-live, in date order, from the state set-up ended in. */
export function replayAfterGoLive(state: SetupState): { state: SetupState; steps: AfterGoLiveStep[]; goLives: StageGoLiveRecord[] } {
  if (!FIRST_DAY_LOG_DAY.startsWith(SAMPLE_HISTORY_DATES.invoiceGoLive)) throw new Error('Set-up and the history disagree on the Invoice go-live');
  const D = SAMPLE_HISTORY_DATES;
  const steps: AfterGoLiveStep[] = [];
  let s = state;
  const run = (r: { state: SetupState; steps: AfterGoLiveStep[] }) => {
    s = r.state;
    steps.push(...r.steps);
  };
  run(assignment(s, ONBOARDING, D.onboardingAssigned));
  const goLive = stageGoLive(s, SOURCE_STAGE_NAME, D.sourceGoLive);
  steps.push(...goLive.steps);
  run(raiseAndApproveMoveUp(s, TRADE, D.tradeComplianceMovedUp, { limit: TRADE_COMPLIANCE_MOVE_UP_LIMIT }));
  // Section 12: its checks only; activation and bank changes stay with people.
  run(raiseAndApproveMoveUp(s, ONBOARDING, D.onboardingMovedUp, { coversSteps: movableStepIds(ONBOARDING) }));
  return { state: s, steps, goLives: [goLive.record] };
}
