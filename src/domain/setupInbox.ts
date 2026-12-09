// iris-ui-ux.md IN-01 "One way in: the Inbox" with access spec section 10, R14: every set-up
// approval that waits for a person is an Inbox item of that person. Decisions are cases built by
// `setupApprovalCase()` (so through `route()`); a request sent back to the first administrator is
// a request (R14 kind 'request'). Who may act now comes from the same set-up refusal functions
// the case page calls, so the Inbox, the badge and the case page always agree.
// IN-01 completed: digital employee assignments (K17), the sanctions screening connection, the
// dry run, the stop control test, carrying out and observing go-live, the first review after one
// month-end and the move-up decision are Inbox items too.
// Pure: no React, no clock.

import { ROLES_BY_ID } from '../data/access/roles';
import { joinAnd } from '../access/wording';
import {
  accessRequestRefusal,
  SETUP_REQUEST_HOURS_LEFT,
  accessRequestRoleIds,
  acceptGapRefusal,
  agreeSnapshotRefusal,
  approveScreeningRefusal,
  carryOutRefusal,
  connectableSystem,
  decideLateConnectionRefusal,
  SYSTEM_ACCESS_LEVELS,
  catalogueEntry,
  decideAssignmentRefusal,
  decideMoveUpRefusal,
  dryRunRefusal,
  firstReviewRefusal,
  GO_LIVE_CARRIER_ROLE_ID,
  GO_LIVE_OBSERVER_ROLE_ID,
  GO_LIVE_TIMES,
  observeRefusal,
  noExceptionsCheckRequest,
  NO_EXCEPTIONS_CHECK_QUESTION,
  NO_EXCEPTIONS_CHECK_REQUEST_ID,
  FIRST_CYCLE_SUMMARY_AT,
  FIRST_DAY_LOG_DAY,
  SCREENING_APPROVER_ROLE_ID,
  setupEscalation,
  setupRoleHolderIds,
  setupRequestDecider,
  stopTestRefusal,
  workingAssignments,
  approveErpAccessRefusal,
  approveMappingRefusal,
  approvePolicyRefusal,
  assignmentProposedDay,
  conflictChoiceRefusal,
  ERP_APPROVER_ROLE_ID,
  GO_LIVE_SIGNERS,
  goLiveRoleGaps,
  gapMustBeFilledReason,
  OWNERS_NAMED_IN_STAGE,
  SETUP_SPONSOR_ROLE_ID,
  setupActingRoleId,
  routedUpAs,
  accessRequestDeciderRoleId,
  setupHeldBy,
  setupRoleGaps,
  setupRoleHolderNames,
  setupRoleHolders,
  mappingSummary,
  personName,
  POLICY_CHAIN,
  requestTimerText,
  reviewPolicyRefusal,
  policyChainBlock,
  sendAccessRequestRefusal,
  setupMapping,
  settledConflicts,
  SETUP_BOOTSTRAP,
  SETUP_ERP_CONNECTION,
  SETUP_POLICY_REQUEST,
  SETUP_SYSTEMS,
  sentSystemLines,
  sentSystemNames,
  systemsTime,
  setupPersonWithLabel,
  signGoLiveRefusal,
  type LogChainCheck,
  type SetupStageId,
  type SetupState,
} from '../data/setupData';
import type { RoleId } from '../types/access';
import { GO_LIVE_DAY_ISO } from '../data/firstDayCase';
import { timeLeftLine } from '../data/s2pCases';
import type { OperationalCase } from '../types/console';
import { setupApprovalCase, type SetupApprovalKind } from './setupApproval';
import { PAUSED_WAS_DISABLED, resumedBySetupProposal } from '../data/setup/enablement';

/** What an Inbox row of set-up is: one of IN-01's approvals, a request (sent back, a go-live task), or information. */
export type SetupInboxItemKind =
  | SetupApprovalKind
  | 'sent-back'
  | 'screening' // stage 7: the Controller approves the sanctions screening connection
  | 'late-system' // after stage 3 was sent: the system's approver decides "Connect another system"
  | 'dry-run' // stage 8: the Admin runs the dry run
  | 'dry-run-result' // stage 8: the dry run finished, for the holders of the roles it ran under (information)
  | 'stop-test' // stage 8: a signer stops all, the other resumes
  | 'carry-out' // stage 8: the Admin carries out the signed go-live
  | 'observe' // after go-live: the Auditor records the observation
  | 'move-up' // the owner's role above decides a move-up
  | 'role-gap' // Kiran 10.3 c: a role an open item would go to has no holder; a request to the Admin
  | 'no-exceptions-check'; // Rohan 14.2: after the first cycle no digital employee checks invoice exceptions

export interface SetupInboxItem {
  /** The case id: "MAP-0001", "ACC-0003". Opens at #/setup/case/<id>. */
  id: string;
  kind: SetupInboxItemKind;
  /** R14: a decision counts in the badge, so does a request; information never does. */
  inboxKind: 'decision' | 'request' | 'information';
  stageId: SetupStageId;
  /** The question on the row and the case title. */
  question: string;
  /** Who or what sent it, and when: "Morgan Ellis · first administrator · Tue 2 Jun, 11:20". */
  sentLine: string;
  /** "23h left, then CFO": the time left before it goes to the role above; null at the top. */
  timer: string | null;
  /** The case record, routed by route(); null for a request. */
  record: OperationalCase | null;
  /** The role the item is about (people requests, gaps). */
  roleId?: RoleId;
  /** Conflict key. */
  key?: string;
  /** The digital employee assignment case (ASG-) the item is about: assignment, first review, move-up. */
  assignmentId?: string;
  /** The people with an account who may act on it now. */
  deciderIds: string[];
  /** The role that decides, for the "why it came to you" line and the timer. */
  waitsOnRoleId: RoleId | null;
  /** A "why it came to you" line written for this item (a proposal sent back to its proposer). */
  why?: string;
  /** PR 17 item 1: the role that would decide but has no holder, so the item went to `waitsOnRoleId`. */
  noHolderOf?: RoleId;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "Tue 2 Jun" and "11:20" as the ISO local time route() reads, in the set-up's year. QA PR18 t3 B:
 * any day the set-up clock writes (the first day after go-live, Mon 15 Jun, too), never a fallback
 * to the set-up's first day, which made a case raised after go-live read "Time limit passed".
 */
function isoAt(day: string, time: string): string {
  const m = /^\w{3} (\d{1,2}) (\w{3})$/.exec(day.trim());
  const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
  if (!m || month === 0) throw new Error(`Not a set-up day: ${day}`);
  return `${GO_LIVE_DAY_ISO.slice(0, 4)}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}T${time}`;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const lateAccessLabel = (access: string) => (SYSTEM_ACCESS_LEVELS.find((a) => a.id === access)?.label ?? 'Read only').toLowerCase();
/** A late connection is a Systems change: during set-up it says so; after go-live it is Integrations. */
const lateStageLine = (state: SetupState) => (state.goLive.carriedOutById ? 'Integrations · connect another system' : 'Set-up stage 3 · Systems, connect another system');
const ADMIN = SETUP_BOOTSTRAP.firstAdminId;
const adminRaiser = { kind: 'person' as const, id: ADMIN };

/** Everyone who can sign in now and for whom `allowed` holds. */
function whoMay(state: SetupState, allowed: (personId: string) => boolean): string[] {
  return state.accounts.map((a) => a.personId).filter(allowed);
}

/** Every set-up item that waits on a person now, in stage order. */
export function openSetupInboxItems(state: SetupState, log: LogChainCheck = null): SetupInboxItem[] {
  if (!state.running) return [];
  const items: SetupInboxItem[] = [];
  const adminLabel = setupPersonWithLabel(state, ADMIN);
  // PR 17 item 1: route() reads who holds each role in this workspace, so a decision whose role nobody holds goes up.
  const held = { heldBy: setupHeldBy(state), sponsorName: personName(SETUP_BOOTSTRAP.sponsorId) };

  // Stage 2: conflicts sent to the sponsor, then the mapping. No role has a holder yet.
  const conflicts = setupMapping(state).conflicts;
  const sentKeys = Object.keys(state.roles.conflicts);
  for (const c of conflicts) {
    if (!state.roles.conflicts[c.key]?.sentToDecider) continue;
    const deciderIds = whoMay(state, (p) => conflictChoiceRefusal(state, p, c.key) === null);
    const id = `CON-${String(sentKeys.indexOf(c.key) + 1).padStart(4, '0')}`;
    const question = `Which of the two roles does ${c.name} keep?`;
    const record = setupApprovalCase({
      ...held,
      id, kind: 'mapping-conflict', question, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Tue 2 Jun', '09:40'), beforeRolesExist: true, stageLine: 'Set-up stage 2 · Roles and scope',
      summary: `${c.name} would hold ${roleName(c.roleIds[0])} and ${roleName(c.roleIds[1])}: ${c.reason}`,
    });
    items.push({ id, kind: 'mapping-conflict', inboxKind: 'decision', stageId: 'roles-and-scope', question, sentLine: `${adminLabel} · Tue 2 Jun, 09:40`, timer: requestTimerText(record.decidingRoleId ?? 'cfo', { state }), record, key: c.key, deciderIds, waitsOnRoleId: record.decidingRoleId ?? null });
  }
  if (state.roles.mapping === 'sent') {
    const id = 'MAP-0001';
    const question = 'Approve the roles, their owners and covers?';
    const record = setupApprovalCase({
      ...held,
      id, kind: 'role-mapping', question, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Tue 2 Jun', '11:20'), beforeRolesExist: true, stageLine: 'Set-up stage 2 · Roles and scope', summary: mappingSummary(state),
    });
    items.push({ id, kind: 'role-mapping', inboxKind: 'decision', stageId: 'roles-and-scope', question, sentLine: `${adminLabel} · Tue 2 Jun, 11:20`, timer: requestTimerText(record.decidingRoleId ?? 'cfo', { state }), record, deciderIds: whoMay(state, (p) => approveMappingRefusal(state, p) === null), waitsOnRoleId: record.decidingRoleId ?? null });
  }

  // Stage 3: read access to the ERP, once its test has passed.
  // SC-34: raised only when the Admin sends the connected systems (and only those) for approval.
  if (state.stage === 2 && state.systems.erpTest && state.systems.sentIds !== null && !state.systems.erpApprovedById) {
    const erp = SETUP_SYSTEMS[0];
    const id = 'SYS-0001';
    const names = sentSystemNames(state);
    const question = names.length > 1 ? `Approve read access to ${joinAnd(names)}?` : `Approve read access to ${erp.name}?`;
    const at = state.systems.sentAt?.split(', ')[1] ?? systemsTime(state);
    const record = setupApprovalCase({
      ...held,
      id, kind: 'system-access', question, concernsRoleId: 'ap-lead', raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Wed 3 Jun', at), stage: 'invoice', stageLine: 'Set-up stage 3 · Systems',
      summary: `${sentSystemLines(state).join('; ')}. ${SETUP_ERP_CONNECTION.callsAllowed}. ${SETUP_ERP_CONNECTION.keys}.`,
    });
    items.push({ id, kind: 'system-access', inboxKind: 'decision', stageId: 'systems', question, sentLine: `${adminLabel} · Wed 3 Jun, ${at}`, timer: requestTimerText(ERP_APPROVER_ROLE_ID, { state }), record, deciderIds: whoMay(state, (p) => approveErpAccessRefusal(state, p) === null), waitsOnRoleId: ERP_APPROVER_ROLE_ID });
  }

  // Stage 4: the data report, for the Controller to accept.
  // SC-34: raised only when the Admin sends the report (states saved before SC-34 have no such field).
  if (state.stage === 3 && state.data.reportSentAt !== null) {
    const id = 'DAT-0001';
    const sentAt = state.data.reportSentAt?.split(', ')[1] ?? '08:30';
    const question = 'Accept the data as it is, with these gaps?';
    const record = setupApprovalCase({
      ...held,
      id, kind: 'data-report', question, concernsRoleId: 'ap-lead', raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Thu 4 Jun', sentAt), stage: 'invoice', stageLine: 'Set-up stage 4 · Data in step',
    });
    items.push({ id, kind: 'data-report', inboxKind: 'decision', stageId: 'data-in-step', question, sentLine: `${adminLabel} · Thu 4 Jun, ${sentAt}`, timer: requestTimerText(record.decidingRoleId ?? 'controller', { state }), record, deciderIds: whoMay(state, (p) => agreeSnapshotRefusal(state, p) === null), waitsOnRoleId: record.decidingRoleId ?? null });
  }

  // Stage 5: the approval policy, reviewed by the Controller, then approved by the sponsor (CFO).
  // Kiran 14.7: while the review and the approval would fall to one person, no decision is raised;
  // the role-gap request for the role to fill carries the stage instead.
  if (state.stage === 4 && state.policy.loadedById && !state.policy.approvedById && !policyChainBlock(state)) {
    const reviewed = Boolean(state.policy.reviewedById);
    const id = SETUP_POLICY_REQUEST.id;
    const question = reviewed ? 'Approve approval policy version 1?' : 'Review approval policy version 1?';
    const loader = setupPersonWithLabel(state, state.policy.loadedById);
    const record = setupApprovalCase({
      ...held,
      id, kind: 'policy', question, concernsRoleId: reviewed ? POLICY_CHAIN.reviews : 'ap-lead', raisedBy: { kind: 'person', id: state.policy.loadedById }, raisedByLabel: loader, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Fri 5 Jun', reviewed ? '15:10' : '09:20'), stageLine: 'Set-up stage 5 · Process and policy',
    });
    const deciding = reviewed ? POLICY_CHAIN.approves : POLICY_CHAIN.reviews;
    items.push({
      id, kind: 'policy', inboxKind: 'decision', stageId: 'process-and-policy', question,
      sentLine: reviewed && state.policy.reviewedById ? `${setupPersonWithLabel(state, state.policy.reviewedById)} reviewed it · Fri 5 Jun, 15:10` : `${loader} · Fri 5 Jun, 09:20`,
      timer: requestTimerText(deciding, { state }), record,
      deciderIds: whoMay(state, (p) => (reviewed ? approvePolicyRefusal(state, p) : reviewPolicyRefusal(state, p)) === null),
      waitsOnRoleId: deciding,
    });
  }

  // Stage 6: one request per role, decided by the owner of the role; a request sent back goes to the first administrator.
  for (const roleId of accessRequestRoleIds(state)) {
    const request = state.people.requests[roleId];
    if (!request) continue;
    const [day, time] = request.askedAt.split(', ');
    if (request.status === 'waiting') {
      const question = `Who holds the ${roleName(roleId)} role?`;
      const record = setupApprovalCase({
        ...held,
        id: request.id, kind: 'people', question, concernsRoleId: roleId, raisedBy: { kind: 'person', id: request.sentById },
        raisedByLabel: setupPersonWithLabel(state, request.sentById), raiserRoleIds: ['admin'], raisedAt: isoAt(day, time), stageLine: 'Set-up stage 6 · People',
      });
      const decider = setupRequestDecider(state, roleId).roleId;
      items.push({
        id: request.id, kind: 'people', inboxKind: 'decision', stageId: 'people', question,
        sentLine: `${setupPersonWithLabel(state, request.sentById)} · ${request.askedAt}${request.round > 1 ? ` · round ${request.round}` : ''}${request.reopenedReason ? ` · reopened: ${request.reopenedReason}` : ''}`,
        timer: requestTimerText(decider, { state, concernedRoleId: roleId }), record, roleId, deciderIds: whoMay(state, (p) => accessRequestRefusal(state, p, roleId) === null), waitsOnRoleId: decider,
      });
    } else if (request.status === 'sent-back') {
      const owner = request.decidedById ? personName(request.decidedById) : roleName(setupRequestDecider(state, roleId).roleId);
      items.push({
        id: request.id, kind: 'sent-back', inboxKind: 'request', stageId: 'people',
        question: `${owner} asked for a change to ${roleName(roleId)}: change it and propose again?`,
        sentLine: `${request.decidedById ? setupPersonWithLabel(state, request.decidedById) : owner}${request.decidedAt ? ` · ${request.decidedAt}` : ''}`,
        timer: null, record: null, roleId,
        deciderIds: whoMay(state, (p) => sendAccessRequestRefusal(state, p, roleId) === null), waitsOnRoleId: 'admin',
      });
    }
  }

  // Stage 7: the sanctions screening connection, then each digital employee proposed for a role.
  if (state.stage === 6 && state.digital.screeningSentAt && !state.digital.screeningApprovedById) {
    const sentAt = state.digital.screeningSentAt.split(', ')[1] ?? '14:00';
    const screening = SETUP_SYSTEMS[2];
    const id = 'SYS-0002';
    const question = `Approve read access to ${screening.name}?`;
    const record = setupApprovalCase({
      ...held,
      id, kind: 'system-access', question, concernsRoleId: 'ap-lead', raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Tue 9 Jun', sentAt), stage: 'invoice', stageLine: 'Set-up stage 7 · Digital employees',
      summary: `${screening.name} reads ${screening.reads.toLowerCase()}. Read only. Once approved, every recommendation that needs it is worked out again.`,
    });
    items.push({ id, kind: 'screening', inboxKind: 'decision', stageId: 'digital-employees', question, sentLine: `${adminLabel} · Tue 9 Jun, ${sentAt}`, timer: requestTimerText(SCREENING_APPROVER_ROLE_ID, { state }), record, deciderIds: whoMay(state, (p) => approveScreeningRefusal(state, p) === null), waitsOnRoleId: SCREENING_APPROVER_ROLE_ID });
  }
  // QA connectors-fix2 item 2: a system connected after stage 3, one case each, for the system's approver.
  for (const l of state.systems.late ?? []) {
    if (l.status !== 'waiting') continue;
    const sys = connectableSystem(l.systemId).system;
    const question = `Approve the ${sys.name} connection, ${lateAccessLabel(l.access)}?`;
    const raiser = setupPersonWithLabel(state, l.raisedById);
    const record = setupApprovalCase({
      ...held,
      id: l.id, kind: 'system-access', question, concernsRoleId: sys.approvedForRoleId ?? 'ap-lead', raisedBy: { kind: 'person', id: l.raisedById }, raisedByLabel: raiser, raiserRoleIds: ['admin'],
      raisedAt: l.raisedIso, stage: 'invoice', stageLine: lateStageLine(state),
      summary: `${sys.name} reads ${sys.reads.toLowerCase()}. ${lateAccessLabel(l.access).replace(/^./, (c) => c.toUpperCase())}, at ${l.form.address}, key held at ${l.form.keyRef}. Once approved, every digital employee that needs it is worked out again; none is assigned by this.`,
    });
    items.push({ id: l.id, kind: 'late-system', inboxKind: 'decision', stageId: 'systems', question, sentLine: `${raiser} · ${l.raisedLabel.replace(' · ', ', ')}`, timer: requestTimerText(l.approverRoleId, { state }), record, key: l.id, deciderIds: whoMay(state, (p) => decideLateConnectionRefusal(state, p, l.id) === null), waitsOnRoleId: l.approverRoleId });
  }
  for (const a of state.digital.assignments) {
    const name = catalogueEntry(a.employeeId)?.name ?? a.employeeId;
    if (a.status === 'waiting') {
      // Access spec 14.2, item 3: enabled again during set-up, a paused assignment comes back to its owner to resume.
      const resuming = resumedBySetupProposal(state, a.id) !== undefined;
      const question = resuming ? `Resume the ${name} under ${roleName(a.roleId)} in "proposes only"?` : `Let the ${name} work under ${roleName(a.roleId)}?`;
      const record = setupApprovalCase({
        ...held,
        id: a.id, kind: 'agent-assignment', question, concernsRoleId: a.roleId, raisedBy: { kind: 'person', id: a.proposedById },
        raisedByLabel: setupPersonWithLabel(state, a.proposedById), raiserRoleIds: ['admin'], raisedAt: isoAt(assignmentProposedDay(a), a.proposedAt),
        stage: 'invoice', stageLine: resuming ? `Set-up stage 7 · Digital employees · ${PAUSED_WAS_DISABLED}` : 'Set-up stage 7 · Digital employees',
      });
      const decider = setupRequestDecider(state, a.roleId).roleId;
      items.push({ id: a.id, kind: 'agent-assignment', inboxKind: 'decision', stageId: 'digital-employees', question, sentLine: `${setupPersonWithLabel(state, a.proposedById)} · ${assignmentProposedDay(a)}, ${a.proposedAt}`, timer: requestTimerText(decider, { state }), record, roleId: a.roleId, assignmentId: a.id, deciderIds: whoMay(state, (p) => decideAssignmentRefusal(state, p, a.id) === null), waitsOnRoleId: decider });
    }
    // QA: a proposal the owner sent back is a request in the Admin's Inbox, to change and propose again.
    if (a.status === 'sent-back' && state.stage === 6) {
      const by = a.decidedById ? setupPersonWithLabel(state, a.decidedById) : roleName(setupRequestDecider(state, a.roleId).roleId);
      items.push({
        id: a.id, kind: 'agent-assignment', inboxKind: 'request', stageId: 'digital-employees',
        question: `${a.decidedById ? personName(a.decidedById) : 'The owner'} asked for a change to the ${name}: change it and propose again?`,
        sentLine: by, timer: null, record: null, roleId: a.roleId, assignmentId: a.id,
        deciderIds: whoMay(state, (p) => p === ADMIN), waitsOnRoleId: 'admin',
        // Worded for the proposer: who sent it back and why, never as if the Admin owned the role.
        why: `Asked to change by ${a.decidedById ? personName(a.decidedById) : 'the owner'}${a.reason.trim() ? `: ${a.reason.trim()}` : ''}`,
      });
    }
    // First review after one month-end in "proposes only": the owner of the role keeps it or proposes a move up.
    const reviewers = whoMay(state, (p) => firstReviewRefusal(state, p, a.id) === null);
    if (reviewers.length > 0) {
      const id = `REV-${a.id.replace(/^\D+/, '')}`;
      const owner = setupRequestDecider(state, a.roleId).roleId;
      items.push({ id, kind: 'first-review', inboxKind: 'decision', stageId: 'digital-employees', question: `Keep the ${name} in "proposes only", or propose a move up?`, sentLine: 'Month-end close · Tue 30 Jun, 18:00', timer: null, record: null, roleId: a.roleId, assignmentId: a.id, deciderIds: reviewers, waitsOnRoleId: owner });
    }
    if (a.moveUp?.status === 'waiting') {
      const mu = a.moveUp;
      items.push({
        id: mu.id, kind: 'move-up', inboxKind: 'decision', stageId: 'digital-employees', question: `Move the ${name} up from "proposes only"?`,
        sentLine: `${setupPersonWithLabel(state, mu.proposedById)}`, timer: state.goLive.monthEndPassed ? requestTimerText(mu.decidingRoleId, { state }) : null, record: null,
        roleId: a.roleId, assignmentId: a.id, deciderIds: whoMay(state, (p) => decideMoveUpRefusal(state, p, mu.id) === null), waitsOnRoleId: mu.decidingRoleId,
      });
    }
  }

  // Stage 8: the dry run, its result for the holders, gaps to accept, the stop test, the two signatures, carrying out.
  if (state.stage === 7) {
    const dryRunners = whoMay(state, (p) => dryRunRefusal(state, p) === null);
    if (dryRunners.length > 0) {
      items.push({ id: 'DRY-0001', kind: 'dry-run', inboxKind: 'request', stageId: 'go-live', question: 'Run the dry run on May invoices?', sentLine: `Go-live checklist · Wed 10 Jun, 08:00`, timer: null, record: null, deciderIds: dryRunners, waitsOnRoleId: GO_LIVE_CARRIER_ROLE_ID });
    }
    if (state.goLive.dryRunById && !state.goLive.carriedOutById) {
      const roles = [...new Set(workingAssignments(state).map((a) => a.roleId))];
      const holders = [...new Set(roles.flatMap((r) => setupRoleHolderIds(state, r)))].filter((p) => state.accounts.some((acc) => acc.personId === p));
      if (holders.length > 0) {
        items.push({ id: 'DRY-0002', kind: 'dry-run-result', inboxKind: 'information', stageId: 'go-live', question: 'Compare what it would have prepared with what you did', sentLine: `${setupPersonWithLabel(state, state.goLive.dryRunById)} · Wed 10 Jun, ${GO_LIVE_TIMES.dryRun}`, timer: null, record: null, deciderIds: holders, waitsOnRoleId: roles[0] ?? null });
      }
    }
    const stoppers = whoMay(state, (p) => stopTestRefusal(state, p) === null);
    if (stoppers.length > 0) {
      const stopped = state.goLive.stopTest.stoppedById;
      items.push({
        id: 'STP-0001', kind: 'stop-test', inboxKind: 'request', stageId: 'go-live',
        question: stopped ? 'Resume after the stop control test, as second person?' : 'Stop all digital employees, as a rehearsal?',
        sentLine: stopped ? `${setupPersonWithLabel(state, stopped)} stopped all · Wed 10 Jun, ${GO_LIVE_TIMES.stopped}` : 'Go-live checklist · Wed 10 Jun, 14:30',
        timer: null, record: null, deciderIds: stoppers, waitsOnRoleId: GO_LIVE_SIGNERS.first,
      });
    }

    for (const roleId of goLiveRoleGaps(state)) {
      if (state.goLive.acceptedGaps.some((a) => a.roleId === roleId)) continue;
      // Kiran section 13: a gap that must be filled is not offered for acceptance; the role-gap request says how to fill it.
      if (gapMustBeFilledReason(roleId)) continue;
      const id = `GAP-${String(goLiveRoleGaps(state).indexOf(roleId) + 1).padStart(4, '0')}`;
      const question = `Accept the ${roleName(roleId)} gap and go live without it?`;
      const record = setupApprovalCase({
        ...held,
        id, kind: 'gap', question, concernsRoleId: roleId, raisedBy: adminRaiser, raisedByLabel: 'Go-live checklist', raiserRoleIds: ['admin'],
        raisedAt: isoAt('Wed 10 Jun', '10:00'), stage: 'invoice', stageLine: 'Set-up stage 8 · Go-live',
        summary: `Nobody holds ${roleName(roleId)}. Its owner can accept the gap with a reason; it is then shown as accepted on the go-live record, never as passed.`,
      });
      const owner = setupRequestDecider(state, roleId).roleId;
      items.push({ id, kind: 'gap', inboxKind: 'decision', stageId: 'go-live', question, sentLine: 'Go-live checklist · Wed 10 Jun, 10:00', timer: requestTimerText(owner, { state }), record, roleId, deciderIds: whoMay(state, (p) => acceptGapRefusal(state, p, roleId) === null), waitsOnRoleId: owner });
    }
    const signers = whoMay(state, (p) => signGoLiveRefusal(state, p, log) === null);
    if (signers.length > 0) {
      const id = 'GOL-0001';
      const second = Boolean(state.goLive.controllerSignedById);
      const question = second ? 'Sign go-live as second approver?' : 'Sign go-live?';
      const record = setupApprovalCase({
        ...held,
        id, kind: 'go-live', question, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
        raisedAt: isoAt('Thu 11 Jun', '09:00'), stage: 'invoice', stageLine: 'Set-up stage 8 · Go-live',
      });
      const deciding = second ? GO_LIVE_SIGNERS.second : GO_LIVE_SIGNERS.first;
      items.push({ id, kind: 'go-live', inboxKind: 'decision', stageId: 'go-live', question, sentLine: `${adminLabel} · Thu 11 Jun, 09:00`, timer: requestTimerText(deciding, { state }), record, deciderIds: signers, waitsOnRoleId: deciding });
    }
    const carriers = whoMay(state, (p) => carryOutRefusal(state, p) === null);
    if (carriers.length > 0 && state.goLive.cfoSignedById) {
      items.push({ id: 'GOL-0002', kind: 'carry-out', inboxKind: 'request', stageId: 'go-live', question: 'Carry out the signed go-live?', sentLine: `${setupPersonWithLabel(state, state.goLive.cfoSignedById)} signed · Thu 11 Jun, ${GO_LIVE_TIMES.cfoSigned}`, timer: null, record: null, deciderIds: carriers, waitsOnRoleId: GO_LIVE_CARRIER_ROLE_ID });
    }
  }
  // PR 17 item 1: an item whose role nobody holds waits on the role that acts for it (route()'s escalation).
  const acted = items.map((i) => {
    if (!i.waitsOnRoleId || i.waitsOnRoleId === 'admin' || state.stage < OWNERS_NAMED_IN_STAGE) return i;
    const acting = setupActingRoleId(state, i.waitsOnRoleId);
    const routedPast = i.record?.escalatedToRoleId && i.record.decidingRoleId ? i.record.decidingRoleId : undefined;
    if (acting === i.waitsOnRoleId) return routedPast ? { ...i, noHolderOf: routedPast } : i;
    return { ...i, waitsOnRoleId: acting, timer: i.timer ? requestTimerText(acting, { state, concernedRoleId: i.roleId ?? null }) : null, noHolderOf: i.waitsOnRoleId };
  });
  items.length = 0;
  items.push(...acted);
  items.push(...roleGapItems(state, items));
  // After go-live: the Auditor records the observation.
  const observers = whoMay(state, (p) => observeRefusal(state, p) === null);
  if (observers.length > 0 && state.goLive.carriedOutById) {
    items.push({ id: 'OBS-0001', kind: 'observe', inboxKind: 'request', stageId: 'go-live', question: 'Record your observation of go-live?', sentLine: `${setupPersonWithLabel(state, state.goLive.carriedOutById)} carried it out · Thu 11 Jun, ${GO_LIVE_TIMES.carriedOut}`, timer: null, record: null, deciderIds: observers, waitsOnRoleId: GO_LIVE_OBSERVER_ROLE_ID });
  }
  // Rohan 14.2: no digital employee checks invoice exceptions. One request to the owner of the AP
  // lead role (or the role acting for it), the Admin informed. It closes once one is assigned.
  const unassigned = noExceptionsCheckRequest(state);
  if (unassigned) {
    const sentLine = `First cycle · ${FIRST_DAY_LOG_DAY}, ${FIRST_CYCLE_SUMMARY_AT}`;
    const why = `${NO_EXCEPTIONS_CHECK_WHY} It came to you as ${roleName(unassigned.toRoleId)}${unassigned.toRoleId === unassigned.ownerRoleId ? ', owner of the AP lead role' : `, acting for the ${roleName(unassigned.ownerRoleId)}, owner of the AP lead role`}.`;
    items.push({ id: NO_EXCEPTIONS_CHECK_ID, kind: 'no-exceptions-check', inboxKind: 'request', stageId: 'digital-employees', question: NO_EXCEPTIONS_CHECK_QUESTION, sentLine, timer: null, record: null, roleId: 'ap-lead', deciderIds: setupRoleHolderIds(state, unassigned.toRoleId).filter((id) => state.accounts.some((a) => a.personId === id)), waitsOnRoleId: unassigned.toRoleId, why });
    const admins = whoMay(state, (p) => p === ADMIN || setupRoleHolderIds(state, 'admin').includes(p));
    items.push({ id: `${NO_EXCEPTIONS_CHECK_ID}-INFO`, kind: 'no-exceptions-check', inboxKind: 'information', stageId: 'digital-employees', question: NO_EXCEPTIONS_CHECK_QUESTION, sentLine, timer: null, record: null, roleId: 'ap-lead', deciderIds: admins, waitsOnRoleId: unassigned.toRoleId, why: NO_EXCEPTIONS_CHECK_WHY });
  }
  return items.map((i) => withRoutedUpWhy(state, withClockTimeLeft(state, i)));
}

/**
 * QA PR18 t3 B: after go-live a set-up case counts down on the console's clock like any case.
 * Its Inbox row reads the record's own time limit through the one formatter (`timeLeftLine`),
 * as the Cases row does, so the two never disagree. During set-up the stage's request time stands.
 */
function withClockTimeLeft(state: SetupState, item: SetupInboxItem): SetupInboxItem {
  if (!state.goLive.carriedOutById || !item.timer || !item.record) return item;
  const left = timeLeftLine(item.record);
  const preset = `${SETUP_REQUEST_HOURS_LEFT}h left`;
  if (!left || !item.timer.startsWith(preset)) return item;
  return { ...item, timer: `${left}${item.timer.slice(preset.length)}` };
}

/** Rohan 14.2: the request's id and what it says. */
export const NO_EXCEPTIONS_CHECK_ID = NO_EXCEPTIONS_CHECK_REQUEST_ID;
const NO_EXCEPTIONS_CHECK_WHY =
  "The first cycle found invoices that did not match. No digital employee is assigned to check exceptions, so they stay in the AP team's worklist in the ERP, as before. The recommended digital employees screen lists the one that checks them.";

/** The role an item's own sentence names ("You hold <role>"): the role that decides it when someone holds it. */
function nominalRoleOf(item: SetupInboxItem): RoleId | null {
  if (item.record?.decidingRoleId) return item.record.decidingRoleId;
  switch (item.kind) {
    case 'system-access':
      return ERP_APPROVER_ROLE_ID;
    case 'screening':
      return SCREENING_APPROVER_ROLE_ID;
    case 'people':
      return item.roleId ? accessRequestDeciderRoleId(item.roleId) : item.waitsOnRoleId;
    case 'dry-run':
    case 'carry-out':
      return GO_LIVE_CARRIER_ROLE_ID;
    case 'observe':
      return GO_LIVE_OBSERVER_ROLE_ID;
    case 'data-report':
    case 'policy':
    case 'go-live':
    case 'late-system':
    case 'move-up':
      return item.waitsOnRoleId;
    default:
      return null;
  }
}

/**
 * QA PR 17 (no holder, item 3): a decision routed up because nobody holds its role says why it
 * came to this person, never "You hold <role>" for a role they do not hold. The Inbox row, the
 * case page and its log read this line.
 */
export function routedUpLine(state: SetupState, nominalRoleId: RoleId): string | null {
  const as = routedUpAs(state, nominalRoleId);
  return as ? `The ${roleName(nominalRoleId)} role has no holder, so this comes to you as ${as}.` : null;
}

function withRoutedUpWhy(state: SetupState, item: SetupInboxItem): SetupInboxItem {
  if (item.why || item.inboxKind === 'information') return item;
  const nominal = nominalRoleOf(item);
  const line = nominal ? routedUpLine(state, nominal) : null;
  return line ? { ...item, why: line } : item;
}

/**
 * Kiran section 10.3 c and section 13, PR 17 item 1: each role nobody holds that something needs
 * (an open item would go to it or past it, or go-live needs it filled) raises one request to the
 * Admin. Derived: it closes itself once someone holds the role (the log records the approval).
 */
function roleGapItems(state: SetupState, open: readonly SetupInboxItem[]): SetupInboxItem[] {
  if (state.stage < OWNERS_NAMED_IN_STAGE || state.goLive.carriedOutById) return [];
  const gaps = new Map<RoleId, SetupInboxItem | null>();
  for (const item of open) {
    if (item.noHolderOf && !gaps.has(item.noHolderOf)) gaps.set(item.noHolderOf, item);
    if (!item.timer || !item.waitsOnRoleId) continue;
    const { skipped } = setupEscalation(item.waitsOnRoleId, { state, concernedRoleId: item.roleId ?? null });
    for (const r of skipped) if (r !== item.roleId && !gaps.has(r)) gaps.set(r, item);
  }
  // Roles that must be filled before go-live (they sign it, or alone decide its cases).
  for (const r of GAP_ROLES_THAT_DECIDE) if (setupRoleHolders(state, r).length === 0 && !gaps.has(r)) gaps.set(r, null);
  const policyBlock = policyChainBlock(state);
  if (policyBlock && !gaps.has(policyBlock.roleId)) gaps.set(policyBlock.roleId, null);
  const admins = whoMay(state, (p) => p === ADMIN || setupRoleHolderIds(state, 'admin').includes(p));
  if (admins.length === 0) return [];
  return [...gaps]
    .filter(([roleId]) => setupRoleHolders(state, roleId).length === 0)
    .map(([roleId, from]) => {
      const acting = setupActingRoleId(state, roleId);
      const actingNames = setupRoleHolderNames(state, acting);
      const to = acting === SETUP_SPONSOR_ROLE_ID && actingNames.includes(personName(SETUP_BOOTSTRAP.sponsorId))
        ? `the sponsor, ${personName(SETUP_BOOTSTRAP.sponsorId)}`
        : `the role above, the ${roleName(acting)}${actingNames[0] ? ` (${actingNames[0]})` : ''}`;
      const request = state.people.requests[roleId];
      const proposed = request?.status === 'waiting';
      // Kiran 14.7: the policy stage waits on this role, so the request says so first.
      const blocksPolicy = policyBlock?.roleId === roleId && state.stage === 4 && Boolean(state.policy.loadedById);
      return {
        id: `REQ-GAP-${roleId}`,
        kind: 'role-gap' as const,
        inboxKind: 'request' as const,
        stageId: blocksPolicy ? ('process-and-policy' as const) : (from?.stageId ?? ('roles-and-scope' as const)),
        question: `Nobody holds the ${roleName(roleId)} role: give it a holder`,
        sentLine: `Set-up check · ${blocksPolicy ? `${SETUP_POLICY_REQUEST.id} waits for a reviewer` : from ? `found while ${from.id} was waiting` : 'needed before go-live'}`,
        timer: null,
        record: null,
        roleId,
        deciderIds: admins,
        waitsOnRoleId: 'admin',
        why: blocksPolicy && policyBlock ? `${policyBlock.line} ${roleGapExplanation(state, roleId, to, proposed)}` : roleGapExplanation(state, roleId, to, proposed),
      };
    });
}

/** Roles whose gap stops go-live (Kiran section 13): checked at every stage so the Admin can fill them early. */
const GAP_ROLES_THAT_DECIDE: readonly RoleId[] = (['controller', 'ap-lead'] as RoleId[]).filter((r) => gapMustBeFilledReason(r) !== null);

/** PR 17 item 1 d: what happened, why it matters and what to do, for a first-time administrator. */
export function roleGapExplanation(state: SetupState, roleId: RoleId, to: string, proposed: boolean): string {
  const name = roleName(roleId);
  const why = setupRoleGaps(state).find((g) => g.roleId === roleId)?.reason ?? 'no kept group gives it';
  const block = gapMustBeFilledReason(roleId);
  return [
    `Nobody holds the ${name} role, because ${why}.`,
    `Until someone does, decisions for the ${name} go to ${to}.`,
    block ? `Go-live cannot be signed until it is filled (${block.replace(/^Must be filled: /, '').replace(/\.$/, '')}).` : 'At go-live the gap is listed for its owner to accept, or you fill it now.',
    proposed
      ? `A holder is proposed and waits for the role's owner. This request closes itself when they approve.`
      : `Propose a holder by hand: the role's owner approves, as in People. This request closes itself when someone holds the role.`,
  ].join(' ');
}

/** IN-01: the set-up items in `personId`'s Inbox that count: the decisions and requests they may act on now. */
export function setupInboxFor(state: SetupState, personId: string, log: LogChainCheck = null): SetupInboxItem[] {
  return openSetupInboxItems(state, log).filter((i) => i.inboxKind !== 'information' && i.deciderIds.includes(personId));
}

/** IN-01 "For your information": set-up items `personId` is told about. They never count in the badge. */
export function setupInformationFor(state: SetupState, personId: string, log: LogChainCheck = null): SetupInboxItem[] {
  return openSetupInboxItems(state, log).filter((i) => i.inboxKind === 'information' && i.deciderIds.includes(personId));
}

/** The set-up part of the Inbox badge: decisions and requests both count (R14). */
export function setupInboxCount(state: SetupState, personId: string, log: LogChainCheck = null): number {
  return setupInboxFor(state, personId, log).length;
}

/**
 * IN-01: one Inbox, so one count. What waits for this person's decision: the set-up items and the
 * daily ones (none while the organisation is new). The left-pane badge, the Inbox headline and the
 * list read this one selector, so they always agree.
 */
export function inboxWaitingCount(state: SetupState, personId: string, log: LogChainCheck, dailyCount: number, organisationIsNew: boolean): number {
  return setupInboxCount(state, personId, log) + (organisationIsNew ? 0 : dailyCount);
}

/** An open set-up item by case id, or undefined once it is decided. */
export function findSetupInboxItem(state: SetupState, id: string, log: LogChainCheck = null): SetupInboxItem | undefined {
  return openSetupInboxItems(state, log).find((i) => i.id === id);
}

/** The open set-up item of a kind (and role or conflict), for "With <name>" chips on the set-up pages. */
export function setupItemFor(
  state: SetupState,
  kind: SetupInboxItemKind,
  match: { roleId?: RoleId; key?: string } = {},
  log: LogChainCheck = null,
): SetupInboxItem | undefined {
  return openSetupInboxItems(state, log).find(
    (i) => i.kind === kind && (match.roleId === undefined || i.roleId === match.roleId) && (match.key === undefined || i.key === match.key),
  );
}

/** "Elena Marsh", "Claire Bennett and Omar Haddad", "Claire Bennett and 3 others": who the item is with. */
export function setupItemWith(item: SetupInboxItem): string {
  const names = item.deciderIds.map(personName);
  if (names.length === 0) return item.waitsOnRoleId ? `the ${roleName(item.waitsOnRoleId)}` : 'nobody yet';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} others`;
}

/** Why the item came to this person, the third part of an Inbox row (IN-01). */
export function setupWhyLine(item: SetupInboxItem): string {
  if (item.why) return item.why;
  switch (item.kind) {
    case 'role-mapping':
    case 'mapping-conflict':
      return 'You are the sponsor. Until roles have owners, set-up approvals come to you.';
    case 'system-access':
      return `You hold ${roleName(ERP_APPROVER_ROLE_ID)}, which approves read access to ${SETUP_SYSTEMS[0].name}.`;
    case 'data-report':
      return `You hold ${roleName(item.waitsOnRoleId ?? 'controller')}, which accepts the data the console starts from.`;
    case 'policy':
      return item.waitsOnRoleId === POLICY_CHAIN.reviews
        ? `You hold ${roleName(POLICY_CHAIN.reviews)}, which reviews the approval policy before the ${roleName(POLICY_CHAIN.approves)} approves it.`
        : `You hold ${roleName(POLICY_CHAIN.approves)}, which approves the approval policy after the ${roleName(POLICY_CHAIN.reviews)}'s review.`;
    case 'people':
      return `You hold ${roleName(item.waitsOnRoleId ?? 'controller')}, which decides who holds the ${item.roleId ? roleName(item.roleId) : ''} role.`;
    case 'sent-back':
      return 'You sent this request. Its owner asked you to change it, with a reason.';
    case 'gap':
      return `You own the ${item.roleId ? roleName(item.roleId) : ''} role, which nobody holds.`;
    case 'go-live':
      return `You hold ${roleName(item.waitsOnRoleId ?? 'controller')}, which signs go-live.`;
    case 'screening':
      return `You hold ${roleName(SCREENING_APPROVER_ROLE_ID)}, which approves read access to ${SETUP_SYSTEMS[2].name}.`;
    case 'late-system':
      return `You hold ${roleName(item.waitsOnRoleId ?? 'controller')}, which approves connecting this system.`;
    case 'agent-assignment':
      return `You own the ${item.roleId ? roleName(item.roleId) : ''} role it would work under.`;
    case 'first-review':
      return `You own the ${item.roleId ? roleName(item.roleId) : ''} role it works under, and its first month-end has passed.`;
    case 'move-up':
      return `You hold ${roleName(item.waitsOnRoleId ?? 'cfo')}, the role above the owner who proposed it.`;
    case 'dry-run':
    case 'carry-out':
      return `You hold ${roleName(GO_LIVE_CARRIER_ROLE_ID)}, which carries out the go-live steps and never signs.`;
    case 'dry-run-result':
      return 'You hold the role a digital employee ran under in the dry run.';
    case 'stop-test':
      return 'You sign go-live, so you rehearse the stop control. A second person resumes.';
    case 'observe':
      return `You hold ${roleName(GO_LIVE_OBSERVER_ROLE_ID)}, which observes go-live.`;
    default:
      return 'It is waiting for a role you hold.';
  }
}

// ---------------------------------------------------------------------------------------------
// Set-up cases on the Cases page. One selector, read by the Inbox count and the Cases list alike:
// every set-up item that counts in a person's Inbox (a decision or a request) is an open case in
// their Cases list, with the same id, title and owner; once decided it stays there as Resolved.
// Information-only items are not cases and are left out. Who sees an open case is the Inbox's own
// rule (`setupInboxFor`, from the set-up refusal functions); a decided case is seen by whoever
// decided it and by whoever raised it.

/** A set-up case already decided: who raised it, who decided it, and its title. */
interface DecidedSetupCase {
  id: string;
  title: string;
  stageLine: string;
  raisedById: string | null;
  decidedByIds: string[];
}

function decidedSetupCases(state: SetupState): DecidedSetupCase[] {
  if (!state.running) return [];
  const out: DecidedSetupCase[] = [];
  const add = (id: string, title: string, stageLine: string, raisedById: string | null, decidedBy: (string | null | undefined)[]) => {
    const decidedByIds = [...new Set(decidedBy.filter((p): p is string => typeof p === 'string' && p.length > 0))];
    if (decidedByIds.length > 0) out.push({ id, title, stageLine, raisedById, decidedByIds });
  };
  const s2 = 'Set-up stage 2 · Roles and scope';
  const sentKeys = Object.keys(state.roles.conflicts);
  sentKeys.forEach((key, i) => {
    const d = state.roles.conflicts[key];
    if (!d?.sentToDecider || !d.outcome) return;
    const name = settledConflicts(state).find((c) => c.decision === d)?.conflict.name ?? setupMapping(state).conflicts.find((c) => c.key === key)?.name ?? d.personKey;
    add(`CON-${String(i + 1).padStart(4, '0')}`, `Which of the two roles does ${name} keep?`, s2, ADMIN, [d.decidedById]);
  });
  if (state.roles.mapping === 'approved') add('MAP-0001', 'Approve the roles, their owners and covers?', s2, ADMIN, [state.roles.mappingApprovedById]);
  if (state.systems.erpApprovedById) {
    const names = sentSystemNames(state);
    add('SYS-0001', names.length > 1 ? `Approve read access to ${joinAnd(names)}?` : `Approve read access to ${SETUP_SYSTEMS[0].name}?`, 'Set-up stage 3 · Systems', ADMIN, [state.systems.erpApprovedById]);
  }
  if (state.data.snapshotAgreedById) add('DAT-0001', 'Accept the data as it is, with these gaps?', 'Set-up stage 4 · Data in step', ADMIN, [state.data.snapshotAgreedById]);
  if (state.policy.approvedById) {
    add(SETUP_POLICY_REQUEST.id, 'Approve approval policy version 1?', 'Set-up stage 5 · Process and policy', state.policy.loadedById ?? ADMIN, [state.policy.reviewedById, state.policy.approvedById]);
  }
  for (const roleId of accessRequestRoleIds(state)) {
    const r = state.people.requests[roleId];
    if (r?.status === 'approved') add(r.id, `Who holds the ${roleName(roleId)} role?`, 'Set-up stage 6 · People', r.sentById, [r.decidedById]);
  }
  for (const l of state.systems.late ?? []) {
    if (l.status !== 'waiting') add(l.id, `Approve the ${connectableSystem(l.systemId).system.name} connection, ${lateAccessLabel(l.access)}?`, lateStageLine(state), l.raisedById, [l.decidedById]);
  }
  if (state.digital.screeningApprovedById) add('SYS-0002', `Approve read access to ${SETUP_SYSTEMS[2].name}?`, 'Set-up stage 7 · Digital employees', ADMIN, [state.digital.screeningApprovedById]);
  for (const a of state.digital.assignments) {
    const name = catalogueEntry(a.employeeId)?.name ?? a.employeeId;
    if (a.status === 'approved' || a.status === 'declined') add(a.id, `Let the ${name} work under ${roleName(a.roleId)}?`, 'Set-up stage 7 · Digital employees', a.proposedById, [a.decidedById]);
    if (a.moveUp && a.moveUp.status !== 'waiting') add(a.moveUp.id, `Move the ${name} up from "proposes only"?`, 'Set-up stage 7 · Digital employees', a.moveUp.proposedById, [a.moveUp.decidedById]);
  }
  const s8 = 'Set-up stage 8 · Go-live';
  if (state.goLive.dryRunById) add('DRY-0001', 'Run the dry run on May invoices?', s8, null, [state.goLive.dryRunById]);
  if (state.goLive.stopTest.resumedById) add('STP-0001', 'Stop all digital employees, as a rehearsal?', s8, null, [state.goLive.stopTest.stoppedById, state.goLive.stopTest.resumedById]);
  const gaps = goLiveRoleGaps(state);
  for (const g of state.goLive.acceptedGaps) {
    const i = gaps.indexOf(g.roleId);
    if (i >= 0) add(`GAP-${String(i + 1).padStart(4, '0')}`, `Accept the ${roleName(g.roleId)} gap and go live without it?`, s8, ADMIN, [g.byId]);
  }
  if (state.goLive.cfoSignedById) add('GOL-0001', 'Sign go-live?', s8, ADMIN, [state.goLive.controllerSignedById, state.goLive.cfoSignedById]);
  if (state.goLive.carriedOutById) add('GOL-0002', 'Carry out the signed go-live?', s8, state.goLive.cfoSignedById, [state.goLive.carriedOutById]);
  if (state.goLive.observedById) add('OBS-0001', 'Record your observation of go-live?', s8, state.goLive.carriedOutById, [state.goLive.observedById]);
  return out;
}

/** The case row of an open set-up Inbox item: its routed record when it has one, else a request row. Waiting on this person. */
function openSetupCaseRow(item: SetupInboxItem): OperationalCase {
  const owner = setupItemWith(item);
  const base: OperationalCase = item.record ?? {
    id: item.id,
    flowId: 'source-to-pay',
    process: 'source-to-pay',
    department: 'Oversight',
    title: item.question,
    scope: `Set-up · ${item.sentLine}`,
    type: 'Set-up request',
    status: 'Needs a person',
    severity: 'Medium',
    assignedTo: owner,
    digitalEmployee: '',
    summary: item.question,
    proposedAction: 'Nothing changes until it is done.',
    updatedAt: '',
    needsDecision: true,
    decidesText: owner,
    timeLimitAt: null,
    businessDeadline: null,
    relatedIds: [],
    listed: true,
  };
  return { ...base, id: item.id, title: item.question, status: 'Needs a person', assignedTo: owner, listed: true };
}

function resolvedSetupCaseRow(d: DecidedSetupCase): OperationalCase {
  return {
    id: d.id,
    flowId: 'source-to-pay',
    process: 'source-to-pay',
    department: 'Oversight',
    title: d.title,
    scope: d.stageLine,
    stageLine: d.stageLine,
    type: 'Set-up',
    status: 'Resolved',
    severity: 'Medium',
    assignedTo: d.decidedByIds.map(personName).join(', '),
    digitalEmployee: '',
    summary: d.title,
    proposedAction: '',
    updatedAt: '',
    needsDecision: false,
    decidesText: `Decided by ${joinAnd(d.decidedByIds.map(personName))}`,
    timeLimitAt: null,
    businessDeadline: null,
    relatedIds: [],
    listed: true,
  };
}

/**
 * The set-up cases `personId` sees on the Cases page: every set-up case in their Inbox now (open,
 * "Needs a person"), then each decided set-up case they raised or decided (Resolved). Open first.
 */
export function setupCasesFor(state: SetupState, personId: string, log: LogChainCheck = null): OperationalCase[] {
  const open = setupInboxFor(state, personId, log).map(openSetupCaseRow);
  const openIds = new Set(openSetupInboxItems(state, log).map((i) => i.id));
  const resolved = decidedSetupCases(state)
    .filter((d) => !openIds.has(d.id) && (d.raisedById === personId || d.decidedByIds.includes(personId)))
    .map(resolvedSetupCaseRow);
  return [...open, ...resolved];
}

/** True when `caseId` is a set-up case (open or decided), so it opens at #/setup/case/<id>. */
export function isSetupCaseId(state: SetupState, caseId: string, log: LogChainCheck = null): boolean {
  return openSetupInboxItems(state, log).some((i) => i.id === caseId) || decidedSetupCases(state).some((d) => d.id === caseId);
}
