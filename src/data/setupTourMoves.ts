// SU-07 and IN-01 (iris-ui-ux.md, 8 December): the set-up tour is self-guided, and every decision
// it shows is made on the case page, reached from the decider's Inbox. This file holds what the
// set-up tour needs beyond `runSetupTourAction` (setupData.ts):
// - finer moves, one per person and screen, so a decision is never bundled with another person's;
// - `runTourStepAction`, the one entry the runner and the tests use for any set-up tour action;
// - `tourActionDone`, how the tour notices a step done by hand and moves on.
// The decision moves are the model of what the case page does: the runner calls them only when
// the step's Inbox item does not exist yet (see `tourDecide` in App.tsx). Pure: no React.

import type { RoleId } from '../types/access';
import {
  acceptGap,
  SETUP_BOOTSTRAP,
  acceptGapRefusal,
  accessRequestId,
  accessRequestRefusal,
  accessRequestRoleIds,
  accessRequestRows,
  approveErpAccess,
  approveScreening,
  sendScreeningRequest,
  carryOutGoLive,
  firstReviewRefusal,
  observeGoLive,
  proposeMoveUp,
  runFirstCycle,
  SETUP_TOUR_EMPLOYEE_ID,
  changeRoleScopeSource,
  completePeopleStage,
  completeSystemsStage,
  decideAccessRequest,
  editAccessRequest,
  GAP_REASON_SUGGESTION,
  goLiveRoleGaps,
  isSetupTourAction,
  resendAccessRequest,
  runSetupTourAction,
  runStopTest,
  setupMapping,
  SETUP_TOUR_REQUEST_ROLE_ID,
  SETUP_TOUR_SEND_BACK,
  signGoLive,
  type LogChainCheck,
  type SetupLogDraft,
  type SetupState,
  type SetupStep,
  type SetupTourAction,
} from './setupData';

/** The set-up tour's own moves, each done by the person signed in for the step. */
export type SetupTourMove =
  | 'setup-approve-erp'
  | 'setup-close-systems'
  | 'setup-confirm-ap-lead'
  | 'setup-send-back-buyer'
  | 'setup-resend-sent-back'
  | 'setup-approve-own-requests'
  | 'setup-close-people'
  | 'setup-stop-test'
  | 'setup-accept-own-gaps'
  | 'setup-resume-stop'
  | 'setup-sign-go-live'
  // INT-11: the rest of IN-01's Inbox items, each decided on its case page.
  | 'setup-send-screening'
  | 'setup-approve-screening'
  | 'setup-carry-out-go-live'
  | 'setup-run-first-cycle'
  | 'setup-first-review-move-up'
  | 'setup-observe';

export const SETUP_TOUR_MOVES: readonly SetupTourMove[] = [
  'setup-approve-erp',
  'setup-close-systems',
  'setup-confirm-ap-lead',
  'setup-send-back-buyer',
  'setup-resend-sent-back',
  'setup-approve-own-requests',
  'setup-close-people',
  'setup-stop-test',
  'setup-accept-own-gaps',
  'setup-resume-stop',
  'setup-sign-go-live',
  'setup-send-screening',
  'setup-approve-screening',
  'setup-carry-out-go-live',
  'setup-run-first-cycle',
  'setup-first-review-move-up',
  'setup-observe',
];

export function isSetupTourMove(action: string): action is SetupTourMove {
  return (SETUP_TOUR_MOVES as readonly string[]).includes(action);
}

/**
 * Tour actions that write a decision a person makes on a case. A step with one of these must be
 * the case page of an Inbox item (`TourStep.inbox.at === 'case'`): Next then chooses and confirms
 * on that page, and the action itself runs only while the item is not an Inbox case yet.
 */
export const TOUR_DECISION_ACTIONS: ReadonlySet<string> = new Set([
  'setup-decide-conflict',
  'setup-approve-mapping',
  'setup-approve-erp',
  'setup-agree-snapshot',
  'setup-review-policy',
  'setup-approve-policy',
  'setup-confirm-ap-lead',
  'setup-send-back-buyer',
  'setup-approve-own-requests',
  'setup-confirm-tour-request',
  'setup-confirm-other-requests',
  'setup-approve-tour-assignment',
  'setup-accept-own-gaps',
  'setup-stop-and-accept-gaps',
  'setup-resume-and-sign',
  'setup-sign-go-live',
  'setup-sign-cfo',
  'setup-approve-move-up',
  'setup-complete-systems',
  // INT-11: the sanctions screening connection, the dry run, the stop control test, carrying out
  // go-live, the first review and the Auditor's observation are Inbox items too.
  'setup-approve-screening',
  'setup-dry-run',
  'setup-stop-test',
  'setup-resume-stop',
  'setup-carry-out-go-live',
  'setup-first-review-move-up',
  'setup-observe',
  'setup-carry-out',
  'setup-propose-move-up',
  'setup-stop-and-accept-gaps',
]);

const refuse = (reason: string): SetupStep => ({ ok: false, reason });

/** Runs every step in order, keeping those that pass; fails only when none did. */
function chain(state: SetupState, moves: ((s: SetupState) => SetupStep)[]): SetupStep {
  let next = state;
  const logs: SetupLogDraft[] = [];
  let last = 'Nothing to do.';
  for (const move of moves) {
    const r = move(next);
    if (!r.ok) {
      last = r.reason;
      continue;
    }
    next = r.next;
    logs.push(r.log, ...(r.more ?? []));
  }
  if (logs.length === 0) return refuse(last);
  return { ok: true, next, log: logs[0], more: logs.slice(1) };
}

const waitingRoleIds = (s: SetupState, personId: string): RoleId[] =>
  accessRequestRoleIds(s).filter((r) => s.people.requests[r]?.status === 'waiting' && accessRequestRefusal(s, personId, r) === null);

/** One of the tour's own moves, as `personId`. */
export function runSetupTourMove(state: SetupState, move: SetupTourMove, personId: string, log: LogChainCheck = null): SetupStep {
  switch (move) {
    case 'setup-approve-erp':
      return approveErpAccess(state, personId);
    case 'setup-close-systems':
      return completeSystemsStage(state);
    case 'setup-confirm-ap-lead': {
      // The owner marks the second person as cover, then approves (o6).
      const roleId = SETUP_TOUR_REQUEST_ROLE_ID;
      if (state.people.requests[roleId]?.status !== 'waiting') return refuse('Not waiting.');
      const requestId = accessRequestId(state, roleId);
      const rows = accessRequestRows(state, roleId).filter((r) => r.included);
      const cover = rows[1] ?? rows[0];
      const edited = cover && !cover.cover ? editAccessRequest(state, requestId, personId, { kind: 'cover', key: cover.key, cover: true }) : null;
      return decideAccessRequest(edited?.ok ? edited.next : state, requestId, personId, 'approve', '');
    }
    case 'setup-send-back-buyer': {
      const { roleId, reason } = SETUP_TOUR_SEND_BACK;
      if (state.people.requests[roleId]?.status !== 'waiting' || (state.people.requests[roleId]?.round ?? 1) > 1) return refuse('Not waiting.');
      return decideAccessRequest(state, accessRequestId(state, roleId), personId, 'send-back', reason);
    }
    case 'setup-resend-sent-back': {
      const { roleId, scopeFrom } = SETUP_TOUR_SEND_BACK;
      if (state.people.requests[roleId]?.status !== 'sent-back') return refuse('Nothing sent back.');
      const changed = changeRoleScopeSource(state, personId, roleId, scopeFrom);
      return resendAccessRequest(changed.ok ? changed.next : state, personId, roleId);
    }
    case 'setup-approve-own-requests':
      return chain(
        state,
        waitingRoleIds(state, personId).map((roleId) => (s: SetupState) => decideAccessRequest(s, accessRequestId(s, roleId), personId, 'approve', '')),
      );
    case 'setup-close-people':
      return completePeopleStage(state);
    case 'setup-stop-test':
      return state.goLive.stopTest.stoppedById ? refuse('Stopped.') : runStopTest(state, personId);
    case 'setup-accept-own-gaps':
      return chain(
        state,
        goLiveRoleGaps(state)
          .filter((roleId) => acceptGapRefusal(state, personId, roleId) === null)
          .map((roleId) => (s: SetupState) => acceptGap(s, personId, roleId, GAP_REASON_SUGGESTION)),
      );
    case 'setup-resume-stop':
      return !state.goLive.stopTest.stoppedById || state.goLive.stopTest.resumedById ? refuse('Not stopped.') : runStopTest(state, personId);
    case 'setup-sign-go-live':
      return signGoLive(state, personId, log);
    case 'setup-send-screening':
      return sendScreeningRequest(state, personId);
    case 'setup-approve-screening': {
      // The Admin chose to connect it first (SYS-0002 exists only once sent).
      if (state.digital.screeningSentAt) return approveScreening(state, personId);
      const sent = sendScreeningRequest(state, SETUP_BOOTSTRAP.firstAdminId);
      return sent.ok ? approveScreening(sent.next, personId) : sent;
    }
    case 'setup-carry-out-go-live':
      return carryOutGoLive(state, personId);
    case 'setup-run-first-cycle':
      return runFirstCycle(state);
    case 'setup-first-review-move-up': {
      // The tour's digital employee: the owner proposes the move up from its first review.
      const a = state.digital.assignments.find((x) => x.employeeId === SETUP_TOUR_EMPLOYEE_ID && x.status === 'approved');
      if (!a) return refuse('Not approved.');
      const why = firstReviewRefusal(state, personId, a.id);
      return why ? refuse(why) : proposeMoveUp(state, personId, a.id);
    }
    case 'setup-observe':
      return observeGoLive(state, personId);
  }
}

/** Any set-up tour action, as the person signed in for the step: the one entry for the runner and the tests. */
export function runTourStepAction(state: SetupState, action: SetupTourAction | SetupTourMove, personId: string, log: LogChainCheck = null): SetupStep {
  if (isSetupTourMove(action)) return runSetupTourMove(state, action, personId, log);
  return runSetupTourAction(state, action, log);
}

/**
 * SU-07: whether a step's action is done, so the tour can notice the presenter did it by hand.
 * Where the action always has something to do (choosing groups, translating), the screen's own
 * progress says so; otherwise the action is done when it has nothing left to do.
 */
export function tourActionDone(state: SetupState, action: SetupTourAction | SetupTourMove, personId: string, log: LogChainCheck = null): boolean {
  if (!isSetupTourMove(action) && !isSetupTourAction(action)) return false;
  switch (action) {
    case 'setup-sync-directory':
      return state.directory.syncCount > 0;
    case 'setup-complete-directory':
      return state.stage >= 1;
    case 'setup-choose-groups':
    case 'setup-read-people':
      return state.roles.readGroupIds !== null;
    case 'setup-leave-out-person':
      return state.roles.step === 'translate';
    case 'setup-translate-roles':
      return state.roles.mapping !== 'draft' || setupMapping(state).conflicts.length > 0;
    case 'setup-send-conflict': {
      const conflicts = setupMapping(state).conflicts;
      const sent = Object.values(state.roles.conflicts).some((c) => c?.sentToDecider);
      return state.roles.mapping !== 'draft' || (sent && conflicts.every((c) => state.roles.conflicts[c.key]?.sentToDecider));
    }
    default:
      return !runTourStepAction(state, action, personId, log).ok;
  }
}
