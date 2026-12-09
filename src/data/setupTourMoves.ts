// SU-07 and IN-01 (iris-ui-ux.md, 8 December): the set-up tour is self-guided, and every decision
// it shows is made on the case page, reached from the decider's Inbox. This file holds what the
// set-up tour needs beyond `runSetupTourAction` (setupData.ts):
// - finer moves, one per person and screen, so a decision is never bundled with another person's;
// - `runTourStepAction`, the one entry the runner and the tests use for any set-up tour action;
// - `tourActionDone`, how the tour notices a step done by hand and moves on.
// The decision moves are the model of what the case page does: the runner calls them only when
// the step's Inbox item does not exist yet (see `tourDecide` in App.tsx). Pure: no React.

import type { RoleId } from '../types/access';
import type { SetupInboxItem } from '../domain/setupInbox';
import {
  acceptGap,
  decideAssignment,
  runDryRun,
  reviewPolicy,
  approvePolicy,
  approveMapping,
  agreeOpeningSnapshot,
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
  SETUP_TOUR_ALSO_EMPLOYEE_IDS,
  catalogueEntry,
  notReadyLine,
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
  connectableSystem,
  editedPolicyRows,
  POLICY_KIND_LABELS,
  suggestedGroupIds,
  systemsLeftOut,
} from './setupData';
import { NORVIK_STORY_GROUPS } from './setup/norvikDirectory';
import { joinAnd } from '../access/wording';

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
      if (state.people.requests[roleId]?.status !== 'sent-back') return refuse('No owner asked for a change.');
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

/**
 * QA (connectors per workspace, item 2): the set-up tour respects the choices made by hand before
 * it. Where a digital employee the tour would propose needs a system that was left out (or not yet
 * connected), the tour skips it and its card says so, instead of forcing the default. Returns the
 * card's body for this step, or null when nothing was skipped.
 */
export function setupTourAdaptedBody(state: SetupState, action: string | undefined, body: string): string | null {
  const adapted = systemsAdaptedBody(state, action, body);
  const note = byHandNote(state, action);
  if (!note) return adapted;
  return `${adapted ?? body} ${note}`;
}

/**
 * QA PR18 item 3: the tour never overwrites a choice made by hand silently. At a step that carries
 * something out, a choice the presenter made ahead of the tour is acknowledged on the card: either
 * the tour keeps it (and says so), or, where the tour's later cards depend on the recommended run,
 * the card says Next makes the tour's choice again, so the press is an informed one. Null when no
 * choice was made by hand.
 */
export function byHandNote(state: SetupState, action: string | undefined): string | null {
  switch (action) {
    case 'setup-choose-groups': {
      if (state.roles.readGroupIds !== null) return null;
      const suggested = new Set(suggestedGroupIds(state));
      const leftOut = [...suggested].filter((id) => state.groups[id]?.keep === false && id !== NORVIK_STORY_GROUPS.supplierPortal);
      const parts: string[] = [];
      if (leftOut.length) parts.push(`You left ${joinAnd(leftOut)} out by hand. The tour keeps ${leftOut.length === 1 ? 'it' : 'them'} out.`);
      const story: string[] = [];
      if (state.groups[NORVIK_STORY_GROUPS.supplierPortal]?.keep === true) story.push(`you kept ${NORVIK_STORY_GROUPS.supplierPortal}, and Next leaves it out`);
      if (state.groups[NORVIK_STORY_GROUPS.foundBySearch]?.keep === false) story.push(`you left ${NORVIK_STORY_GROUPS.foundBySearch} out, and Next keeps it`);
      if (story.length) parts.push(`The tour's next steps show the recommended run: ${story.join('; ')}. Press Next to do that, or leave the tour to keep your choice.`);
      return parts.length ? parts.join(' ') : null;
    }
    case 'setup-test-erp': {
      const out = systemsLeftOut(state);
      if (out.length === 0) return null;
      const names = out.map((o) => connectableSystem(o.id).system.name);
      return `You left ${joinAnd(names)} not connected, with a reason. The tour keeps ${out.length === 1 ? 'it' : 'them'} out and connects the rest; what needs ${out.length === 1 ? 'it' : 'them'} waits.`;
    }
    case 'setup-load-policy': {
      if (state.policy.loadedById) return null;
      const edited = editedPolicyRows(state);
      if (edited.length === 0) return null;
      const label = (t: (typeof edited)[number]) => (POLICY_KIND_LABELS[t] ?? t).toLowerCase();
      const ownClaims = edited.includes('supplier-claim');
      return `You changed ${joinAnd(edited.map(label))} by hand. The tour keeps your values${ownClaims ? ' and does not set the 48h time limit on supplier claims' : ''}, confirms the rest and sends it.`;
    }
    case 'setup-propose-tour-employee': {
      const aside = [SETUP_TOUR_EMPLOYEE_ID, ...SETUP_TOUR_ALSO_EMPLOYEE_IDS].filter(
        (id) => state.digital.declined.some((d) => d.employeeId === id) && !state.digital.assignments.some((a) => a.employeeId === id && a.status !== 'withdrawn' && a.status !== 'declined'),
      );
      if (aside.length === 0) return null;
      const names = aside.map((id) => `the ${catalogueEntry(id)?.name ?? id}`);
      return `You set ${joinAnd(names)} aside. The tour's next steps show the recommended run, so Next proposes ${aside.length === 1 ? 'it' : 'them'} again: press Next to do that, or leave the tour to keep your choice.`;
    }
    default:
      return null;
  }
}

function systemsAdaptedBody(state: SetupState, action: string | undefined, body: string): string | null {
  if (action !== 'setup-propose-tour-employee' && action !== 'setup-approve-tour-assignment' && action !== 'setup-complete-digital') return null;
  const ids = [SETUP_TOUR_EMPLOYEE_ID, ...SETUP_TOUR_ALSO_EMPLOYEE_IDS];
  const skipped = ids.filter((id) => !state.digital.assignments.some((a) => a.employeeId === id && a.status !== 'withdrawn') && notReadyLine(state, id));
  if (skipped.length === 0) return null;
  const kept = ids.filter((id) => !skipped.includes(id));
  const name = (id: string) => catalogueEntry(id)?.name ?? id;
  const why = skipped.map((id) => `the ${name(id)} (${lowerFirstWord(notReadyLine(state, id) ?? '')})`).join(' and ');
  const note = `The tour keeps your earlier choice in Systems and skips ${why}.`;
  if (action === 'setup-propose-tour-employee') {
    const proposes = kept.length ? `the tour enables and proposes the ${kept.map(name).join(' and the ')} as recommended.` : 'the tour proposes nothing.';
    return `Back to Morgan Ellis. Nothing is enabled for Norvik yet, and recommending never enables: he enables each one first, which grants nothing. He can choose a different digital employee, another role that owns its steps, a narrower scope, or Not now. Propose, or press Next: ${proposes} ${note} Morgan proposes. Claire Bennett decides.`;
  }
  if (action === 'setup-approve-tour-assignment') return `${body.replace('approves both proposals', kept.length === 1 ? 'approves the proposal' : 'approves the proposals')} ${note}`;
  const approved = state.digital.assignments.filter((a) => a.status === 'approved').length;
  return `${body.replace(/^Back to Morgan Ellis\. Two digital employees approved, both in "proposes only"/, `Back to Morgan Ellis. ${approved === 1 ? 'One digital employee approved, in' : `${approved} digital employees approved, all in`} "proposes only"`)} ${note}`;
}

const lowerFirstWord = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** What the case page decides for a step's Inbox item, as `personId`: the model of Next's presses there. */
export function decideTourCase(state: SetupState, item: SetupInboxItem, personId: string, log: LogChainCheck): SetupStep | null {
  switch (item.kind) {
    case 'role-mapping':
      return approveMapping(state, personId);
    case 'system-access':
      return approveErpAccess(state, personId);
    case 'data-report':
      return agreeOpeningSnapshot(state, personId);
    case 'policy':
      return state.policy.reviewedById ? approvePolicy(state, personId) : reviewPolicy(state, personId);
    case 'people':
      return item.roleId ? decideAccessRequest(state, item.id, personId, 'approve', '') : null;
    case 'agent-assignment':
      return item.inboxKind === 'decision' ? decideAssignment(state, personId, item.id, 'approve', '') : null;
    case 'screening':
      return approveScreening(state, personId);
    case 'gap':
      return item.roleId ? acceptGap(state, personId, item.roleId, GAP_REASON_SUGGESTION) : null;
    case 'dry-run':
      return runDryRun(state, personId);
    case 'stop-test':
      return runStopTest(state, personId);
    case 'go-live':
      return signGoLive(state, personId, log);
    case 'carry-out':
      return carryOutGoLive(state, personId);
    default:
      return null;
  }
}
