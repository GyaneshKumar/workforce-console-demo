import { AUTHORITY_ROWS } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import {
  GO_LIVE_CARRIER_ROLE_ID,
  GO_LIVE_SIGNERS,
  approveMoveUp,
  decideAssignment,
  personWithRole,
  proposeAssignment,
  proposeMoveUp,
  setupHolds,
  setupRoleHolderIds,
  type SetupLogDraft,
  type SetupState,
  type SetupStep,
} from '../data/setupData';
import type { RoleId } from '../types/access';

/**
 * The sample organisation is shown on 17 November; set-up made Invoice live on 15 June. What
 * happened between, in date order, runs through the same functions and approvals as set-up, so
 * the sample's Organisation pages and log agree with the seed.
 *
 * [decide] The dates are being confirmed by the analyst: correct them here only.
 */
export const AFTER_GO_LIVE_DATES = {
  /** The Onboarding specialist's assignment case, approved by the Controller as owner of Supplier master lead. */
  onboardingAssignmentApproved: 'Fri 11 Sep',
  /** The Source stage goes live. */
  sourceGoLive: 'Mon 14 Sep',
} as const;

/** The Source stage name as the go-live record writes it. */
export const SOURCE_STAGE_NAME = 'Source';

const ONBOARDING = { employeeId: 'emp-onboarding-assistant', roleId: 'supplier-master-lead' as RoleId };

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
 * The Onboarding specialist's assignment case: the Admin proposes it under Supplier master lead,
 * the role's owner (the Controller) approves it, then moves it up to the mode the roster has today
 * ("acts within limits") through the move-up case, decided by the owner's role above. [decide]
 */
function onboardingAssignment(state: SetupState, day: string): AfterGoLiveStep[] {
  const admin = firstHolder(state, 'admin');
  const steps: AfterGoLiveStep[] = [];
  const proposed = dated(proposeAssignment(state, admin, ONBOARDING), at(day, '09:10'));
  steps.push({ state: proposed.next, log: proposed.log, actorId: admin });
  const c = proposed.next.digital.assignments.at(-1)!;
  const owner = firstHolder(proposed.next, 'controller');
  const approved = dated(decideAssignment(proposed.next, owner, c.id, 'approve', ''), at(day, '10:05'));
  steps.push({ state: approved.next, log: approved.log, actorId: owner });
  const up = dated(proposeMoveUp(approved.next, owner, c.id), at(day, '10:10'));
  steps.push({ state: up.next, log: up.log, actorId: owner });
  const mup = up.next.digital.assignments.find((a) => a.id === c.id)!.moveUp!;
  const decider = firstHolder(up.next, mup.decidingRoleId);
  const moved = dated(approveMoveUp(up.next, decider, mup.id), at(day, '11:00'));
  steps.push({ state: moved.next, log: moved.log, actorId: decider });
  return steps;
}

/** The events after go-live, in date order, from the state set-up ended in. */
export function replayAfterGoLive(state: SetupState): { state: SetupState; steps: AfterGoLiveStep[]; goLives: StageGoLiveRecord[] } {
  const assignment = onboardingAssignment(state, AFTER_GO_LIVE_DATES.onboardingAssignmentApproved);
  const afterAssignment = assignment.at(-1)!.state;
  const goLive = stageGoLive(afterAssignment, SOURCE_STAGE_NAME, AFTER_GO_LIVE_DATES.sourceGoLive);
  return { state: afterAssignment, steps: [...assignment, ...goLive.steps], goLives: [goLive.record] };
}
