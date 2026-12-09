import { route } from '../access/route';
import { isoFromDateLabel } from '../audit/ledger';
import { NORVIK_US } from '../data/access/assignments';
import { AUTHORITY_ROWS } from '../data/access/authority';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import {
  FIRST_DAY_LOG_DAY,
  GO_LIVE_CARRIER_ROLE_ID,
  GO_LIVE_SIGNERS,
  SETUP_BOOTSTRAP,
  SETUP_TOUR_EMPLOYEE_ID,
  approveMoveUp,
  catalogueEntry,
  decideAssignment,
  personWithRole,
  proposeAssignment,
  setupHolds,
  setupRoleHolderIds,
  setupTourActorId,
  setupTourCaseId,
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
 * The one table of dates: the analyst's history of the sample organisation, June to November
 * (rohan-digital-employees.md section 9). Correct a date here only.
 */
export const SAMPLE_HISTORY_DATES = {
  /** Exceptions analyst assigned under AP lead, proposes only. Set-up writes this one (stage 7). */
  exceptionsAssigned: 'Fri 12 Jun',
  /** Invoice goes live. Set-up writes this one (stage 8): its first day. */
  invoiceGoLive: 'Mon 15 Jun',
  /** Exceptions analyst moved up, raised by the AP lead, decided by the Controller. */
  exceptionsMovedUp: 'Mon 27 Jul',
  /** Trade compliance analyst assigned under Trade compliance lead, once the customs broker feed was connected. */
  tradeComplianceAssigned: 'Fri 14 Aug',
  /** Landed cost check (5.4) switched on inside the Invoice stage. Not a stage go-live. */
  landedCostCheckOn: 'Mon 17 Aug',
  /** Onboarding specialist assigned under Supplier master lead, approved by the Controller. */
  onboardingAssigned: 'Fri 11 Sep',
  /** The Source stage goes live. */
  sourceGoLive: 'Mon 14 Sep',
  /** Trade compliance analyst moved up, raised by the Trade compliance lead, decided by the Controller. */
  tradeComplianceMovedUp: 'Mon 5 Oct',
  /** Onboarding specialist moved up for its checks only, raised by the Supplier master lead, decided by the Controller. */
  onboardingMovedUp: 'Mon 26 Oct',
} as const;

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

/**
 * The sample replay runs the set-up tour with Next, except where the analyst's history dates an
 * event later than set-up does. [decide] The tour (K12) assigns the Trade compliance analyst with
 * the Exceptions analyst in June and has the Controller propose the Exceptions analyst's move-up
 * for the CFO on 1 July; the analyst dates the first 14 August and the second 27 July, raised by
 * the AP lead and decided by the Controller. Only the sample's replay leaves those steps to the
 * dated events below; what a user's own set-up offers is unchanged.
 *
 * Returns `null` to run the tour's step as it is, `'skip'` to leave it to a dated event, or the
 * step the sample takes instead.
 */
export function sampleTourStep(state: SetupState, action: string): SetupStep | 'skip' | null {
  switch (action) {
    case 'setup-propose-tour-employee': {
      const entry = catalogueEntry(EXCEPTIONS);
      if (!entry) throw new Error('The tour digital employee is not in the catalogue');
      return proposeAssignment(state, setupTourActorId(state, 'first-admin'), { employeeId: EXCEPTIONS, roleId: entry.runsUnderRoleId });
    }
    case 'setup-approve-tour-assignment':
      return decideAssignment(state, setupTourActorId(state, 'controller'), setupTourCaseId(state, 'assignment') ?? '', 'approve', '');
    case 'setup-first-review-move-up':
    case 'setup-approve-move-up':
      return 'skip';
    default:
      return null;
  }
}

/** The digital employees the sample's set-up leaves to a dated event (see `sampleTourStep`). */
export const SAMPLE_ASSIGNED_AFTER_SET_UP: readonly string[] = [TRADE, ONBOARDING];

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
  const proposed = dated(proposeAssignment(state, admin, { employeeId, roleId: entry.runsUnderRoleId }), at(day, '09:10'));
  const c = proposed.next.digital.assignments.at(-1)!;
  const owner = firstHolder(proposed.next, ROLES_BY_ID[c.roleId].ownerRoleId);
  const approved = dated(decideAssignment(proposed.next, owner, c.id, 'approve', ''), at(day, '10:05'));
  return {
    state: approved.next,
    steps: [
      { state: proposed.next, log: proposed.log, actorId: admin },
      { state: approved.next, log: approved.log, actorId: owner },
    ],
  };
}

/** The roles `personId` holds, as the replay holds them. */
function heldRoleIds(state: SetupState, personId: string): RoleId[] {
  return ROLES.filter((r) => setupHolds(state, personId, r.id)).map((r) => r.id);
}

/**
 * The move-up case after go-live, raised by a holder of the role the digital employee runs under.
 * [decide] The set-up screen lets only the role's owner raise a move-up (Lead interim ruling), so
 * its decider is the owner's role above; the analyst has the role's own lead raise it, which K8's
 * owner rule routes to the owner. The case is routed by `route()` from the authority table like
 * every case, and decided through the app's `approveMoveUp`.
 */
function moveUp(state: SetupState, employeeId: string, day: string): { state: SetupState; steps: AfterGoLiveStep[] } {
  const c = state.digital.assignments.find((a) => a.employeeId === employeeId && a.status === 'approved');
  if (!c) throw new Error(`${employeeId} is moved up only after it is approved`);
  if (c.moveUp) throw new Error(`${employeeId} already has a move-up case`);
  if (catalogueEntry(employeeId)?.maxMode !== 'acts-within-limits') throw new Error(`${employeeId} may not be moved up`);
  const raiser = firstHolder(state, c.roleId);
  const raisedAt = at(day, '09:10');
  const routed = route({
    caseType: 'agent-move-up',
    stage: 'invoice',
    entity: NORVIK_US,
    raisedAt: isoFromDateLabel(raisedAt, '2026-06-01T00:00') ?? '',
    raisedBy: { kind: 'person', id: raiser },
    concernsRoleId: c.roleId,
    raiserRoleIds: heldRoleIds(state, raiser),
    // As the set-up move-up (proposeMoveUp): the catalogue's maxMode decides whether it may move
    // up, so the Onboarding specialist moves up for its checks only (Rohan 9); activation and bank
    // changes stay people-only actions whatever its mode.
  });
  const decidingRoleId = routed.decidingRoleId;
  if (!decidingRoleId) throw new Error('A move-up is decided by a person');
  if (decidingRoleId !== ROLES_BY_ID[c.roleId].ownerRoleId) throw new Error('A move-up raised by the role is decided by its owner');
  const moveUpId = `MUP-${String(state.digital.assignments.filter((a) => a.moveUp).length + 1).padStart(4, '0')}`;
  const decider = firstHolder(state, decidingRoleId);
  const name = catalogueEntry(employeeId)?.name ?? employeeId;
  const raised: SetupState = {
    ...state,
    digital: {
      ...state.digital,
      assignments: state.digital.assignments.map((a) =>
        a.id === c.id ? { ...a, moveUp: { id: moveUpId, proposedById: raiser, decidingRoleId, status: 'waiting' as const, decidedById: null, reason: '' } } : a,
      ),
    },
  };
  const approved = dated(approveMoveUp(raised, decider, moveUpId), at(day, '11:00'));
  return {
    state: approved.next,
    steps: [
      {
        state: raised,
        actorId: raiser,
        log: { event: `${moveUpId}: ${personWithRole(raiser)} proposed moving the ${name} up from "proposes only". Decided by ${personWithRole(decider)}`, timestamp: raisedAt },
      },
      { state: approved.next, log: approved.log, actorId: decider },
    ],
  };
}

/** Step 5.4 switched on inside the Invoice stage: a change to what a live digital employee works on, not a go-live. */
function landedCostCheckOn(state: SetupState, day: string): AfterGoLiveStep {
  const c = state.digital.assignments.find((a) => a.employeeId === TRADE && a.status === 'approved');
  if (!c) throw new Error('The landed cost check needs the Trade compliance analyst');
  const name = catalogueEntry(TRADE)?.name ?? TRADE;
  return {
    state,
    actorId: SETUP_BOOTSTRAP.firstAdminId,
    log: {
      event: `Landed cost check (step 5.4) switched on inside the Invoice stage for the ${name}, in "proposes only". No new stage go-live`,
      timestamp: at(day, '08:00'),
      actor: { name: 'Invoice stage', type: 'System', role: 'scheduled' },
    },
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
  run(moveUp(s, EXCEPTIONS, D.exceptionsMovedUp));
  run(assignment(s, TRADE, D.tradeComplianceAssigned));
  steps.push(landedCostCheckOn(s, D.landedCostCheckOn));
  run(assignment(s, ONBOARDING, D.onboardingAssigned));
  const goLive = stageGoLive(s, SOURCE_STAGE_NAME, D.sourceGoLive);
  steps.push(...goLive.steps);
  run(moveUp(s, TRADE, D.tradeComplianceMovedUp));
  run(moveUp(s, ONBOARDING, D.onboardingMovedUp));
  return { state: s, steps, goLives: [goLive.record] };
}
