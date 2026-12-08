// iris-ui-ux.md IN-01 "One way in: the Inbox" with access spec section 10, R14: every set-up
// approval that waits for a person is an Inbox item of that person. Decisions are cases built by
// `setupApprovalCase()` (so through `route()`); a request sent back to the first administrator is
// a request (R14 kind 'request'). Who may act now comes from the same set-up refusal functions
// the case page calls, so the Inbox, the badge and the case page always agree.
// Digital employee assignments (stage 7) are not routed here yet: they are decided on the
// Digital employees stage until that stage's approvals are routed (K17).
// Pure: no React, no clock.

import { ROLES_BY_ID } from '../data/access/roles';
import {
  accessRequestDeciderRoleId,
  accessRequestRefusal,
  accessRequestRoleIds,
  acceptGapRefusal,
  agreeSnapshotRefusal,
  approveErpAccessRefusal,
  approveMappingRefusal,
  approvePolicyRefusal,
  conflictChoiceRefusal,
  ERP_APPROVER_ROLE_ID,
  GO_LIVE_SIGNERS,
  goLiveRoleGaps,
  mappingSummary,
  personName,
  POLICY_CHAIN,
  requestTimerText,
  reviewPolicyRefusal,
  sendAccessRequestRefusal,
  setupMapping,
  SETUP_BOOTSTRAP,
  SETUP_ERP_CONNECTION,
  SETUP_POLICY_REQUEST,
  SETUP_SYSTEMS,
  setupPersonWithLabel,
  signGoLiveRefusal,
  type LogChainCheck,
  type SetupStageId,
  type SetupState,
} from '../data/setupData';
import type { RoleId } from '../types/access';
import type { OperationalCase } from '../types/console';
import { setupApprovalCase, type SetupApprovalKind } from './setupApproval';

/** What an Inbox row of set-up is: one of IN-01's approvals, or a request sent back. */
export type SetupInboxItemKind = Exclude<SetupApprovalKind, 'agent-assignment' | 'first-review'> | 'sent-back';

export interface SetupInboxItem {
  /** The case id: "MAP-0001", "ACC-0003". Opens at #/setup/case/<id>. */
  id: string;
  kind: SetupInboxItemKind;
  /** R14: a decision counts in the badge, so does a request. */
  inboxKind: 'decision' | 'request';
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
  /** The people with an account who may act on it now. */
  deciderIds: string[];
  /** The role that decides, for the "why it came to you" line and the timer. */
  waitsOnRoleId: RoleId | null;
}

const ISO_DAY: Readonly<Record<string, string>> = {
  'Mon 1 Jun': '2026-06-01',
  'Tue 2 Jun': '2026-06-02',
  'Wed 3 Jun': '2026-06-03',
  'Thu 4 Jun': '2026-06-04',
  'Fri 5 Jun': '2026-06-05',
  'Mon 8 Jun': '2026-06-08',
  'Tue 9 Jun': '2026-06-09',
  'Wed 10 Jun': '2026-06-10',
  'Thu 11 Jun': '2026-06-11',
};

/** "Tue 2 Jun" and "11:20" as the ISO local time route() reads. */
function isoAt(day: string, time: string): string {
  return `${ISO_DAY[day] ?? '2026-06-01'}T${time}`;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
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

  // Stage 2: conflicts sent to the sponsor, then the mapping. No role has a holder yet.
  const conflicts = setupMapping(state).conflicts;
  const sentKeys = Object.keys(state.roles.conflicts);
  for (const c of conflicts) {
    if (!state.roles.conflicts[c.key]?.sentToDecider) continue;
    const deciderIds = whoMay(state, (p) => conflictChoiceRefusal(state, p, c.key) === null);
    const id = `CON-${String(sentKeys.indexOf(c.key) + 1).padStart(4, '0')}`;
    const question = `Which of the two roles does ${c.name} keep?`;
    const record = setupApprovalCase({
      id, kind: 'mapping-conflict', question, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Tue 2 Jun', '09:40'), beforeRolesExist: true, stageLine: 'Set-up stage 2 · Roles and scope',
      summary: `${c.name} would hold ${roleName(c.roleIds[0])} and ${roleName(c.roleIds[1])}: ${c.reason}`,
    });
    items.push({ id, kind: 'mapping-conflict', inboxKind: 'decision', stageId: 'roles-and-scope', question, sentLine: `${adminLabel} · Tue 2 Jun, 09:40`, timer: requestTimerText(record.decidingRoleId ?? 'cfo'), record, key: c.key, deciderIds, waitsOnRoleId: record.decidingRoleId ?? null });
  }
  if (state.roles.mapping === 'sent') {
    const id = 'MAP-0001';
    const question = 'Approve the roles, their owners and covers?';
    const record = setupApprovalCase({
      id, kind: 'role-mapping', question, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Tue 2 Jun', '11:20'), beforeRolesExist: true, stageLine: 'Set-up stage 2 · Roles and scope', summary: mappingSummary(state),
    });
    items.push({ id, kind: 'role-mapping', inboxKind: 'decision', stageId: 'roles-and-scope', question, sentLine: `${adminLabel} · Tue 2 Jun, 11:20`, timer: requestTimerText(record.decidingRoleId ?? 'cfo'), record, deciderIds: whoMay(state, (p) => approveMappingRefusal(state, p) === null), waitsOnRoleId: record.decidingRoleId ?? null });
  }

  // Stage 3: read access to the ERP, once its test has passed.
  if (state.stage === 2 && state.systems.erpTest && !state.systems.erpApprovedById) {
    const erp = SETUP_SYSTEMS[0];
    const id = 'SYS-0001';
    const question = `Approve read access to ${erp.name}?`;
    const at = SETUP_ERP_CONNECTION.proposedAt.split(', ')[1];
    const record = setupApprovalCase({
      id, kind: 'system-access', question, concernsRoleId: 'ap-lead', raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Wed 3 Jun', at), stage: 'invoice', stageLine: 'Set-up stage 3 · Systems',
      summary: `${erp.name} reads ${erp.reads.toLowerCase()}. ${SETUP_ERP_CONNECTION.callsAllowed}. ${SETUP_ERP_CONNECTION.keys}.`,
    });
    items.push({ id, kind: 'system-access', inboxKind: 'decision', stageId: 'systems', question, sentLine: `${adminLabel} · Wed 3 Jun, ${at}`, timer: requestTimerText(ERP_APPROVER_ROLE_ID), record, deciderIds: whoMay(state, (p) => approveErpAccessRefusal(state, p) === null), waitsOnRoleId: ERP_APPROVER_ROLE_ID });
  }

  // Stage 4: the data report, for the Controller to accept.
  if (state.stage === 3) {
    const id = 'DAT-0001';
    const question = 'Accept the data as it is, with these gaps?';
    const record = setupApprovalCase({
      id, kind: 'data-report', question, concernsRoleId: 'ap-lead', raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Thu 4 Jun', '08:30'), stage: 'invoice', stageLine: 'Set-up stage 4 · Data in step',
    });
    items.push({ id, kind: 'data-report', inboxKind: 'decision', stageId: 'data-in-step', question, sentLine: `The console's data check · Thu 4 Jun, 08:30`, timer: requestTimerText(record.decidingRoleId ?? 'controller'), record, deciderIds: whoMay(state, (p) => agreeSnapshotRefusal(state, p) === null), waitsOnRoleId: record.decidingRoleId ?? null });
  }

  // Stage 5: the approval policy, reviewed by the Controller, then approved by the sponsor (CFO).
  if (state.stage === 4 && state.policy.loadedById && !state.policy.approvedById) {
    const reviewed = Boolean(state.policy.reviewedById);
    const id = SETUP_POLICY_REQUEST.id;
    const question = reviewed ? 'Approve approval policy version 1?' : 'Review approval policy version 1?';
    const loader = setupPersonWithLabel(state, state.policy.loadedById);
    const record = setupApprovalCase({
      id, kind: 'policy', question, concernsRoleId: reviewed ? POLICY_CHAIN.reviews : 'ap-lead', raisedBy: { kind: 'person', id: state.policy.loadedById }, raisedByLabel: loader, raiserRoleIds: ['admin'],
      raisedAt: isoAt('Fri 5 Jun', reviewed ? '15:10' : '09:20'), stageLine: 'Set-up stage 5 · Process and policy',
    });
    const deciding = reviewed ? POLICY_CHAIN.approves : POLICY_CHAIN.reviews;
    items.push({
      id, kind: 'policy', inboxKind: 'decision', stageId: 'process-and-policy', question,
      sentLine: reviewed && state.policy.reviewedById ? `${setupPersonWithLabel(state, state.policy.reviewedById)} reviewed it · Fri 5 Jun, 15:10` : `${loader} · Fri 5 Jun, 09:20`,
      timer: requestTimerText(deciding), record,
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
        id: request.id, kind: 'people', question, concernsRoleId: roleId, raisedBy: { kind: 'person', id: request.sentById },
        raisedByLabel: setupPersonWithLabel(state, request.sentById), raiserRoleIds: ['admin'], raisedAt: isoAt(day, time), stageLine: 'Set-up stage 6 · People',
      });
      const decider = accessRequestDeciderRoleId(roleId);
      items.push({
        id: request.id, kind: 'people', inboxKind: 'decision', stageId: 'people', question,
        sentLine: `${setupPersonWithLabel(state, request.sentById)} · ${request.askedAt}${request.round > 1 ? ` · round ${request.round}` : ''}`,
        timer: requestTimerText(decider), record, roleId, deciderIds: whoMay(state, (p) => accessRequestRefusal(state, p, roleId) === null), waitsOnRoleId: decider,
      });
    } else if (request.status === 'sent-back') {
      const owner = request.decidedById ? personName(request.decidedById) : roleName(accessRequestDeciderRoleId(roleId));
      items.push({
        id: request.id, kind: 'sent-back', inboxKind: 'request', stageId: 'people',
        question: `${owner} sent ${roleName(roleId)} back: change and propose again?`,
        sentLine: `${request.decidedById ? setupPersonWithLabel(state, request.decidedById) : owner}${request.decidedAt ? ` · ${request.decidedAt}` : ''}`,
        timer: null, record: null, roleId,
        deciderIds: whoMay(state, (p) => sendAccessRequestRefusal(state, p, roleId) === null), waitsOnRoleId: 'admin',
      });
    }
  }

  // Stage 8: gaps to accept, then the two signatures.
  if (state.stage === 7) {
    for (const roleId of goLiveRoleGaps(state)) {
      if (state.goLive.acceptedGaps.some((a) => a.roleId === roleId)) continue;
      const id = `GAP-${String(goLiveRoleGaps(state).indexOf(roleId) + 1).padStart(4, '0')}`;
      const question = `Accept the ${roleName(roleId)} gap and go live without it?`;
      const record = setupApprovalCase({
        id, kind: 'gap', question, concernsRoleId: roleId, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
        raisedAt: isoAt('Wed 10 Jun', '10:00'), stage: 'invoice', stageLine: 'Set-up stage 8 · Go-live',
        summary: `Nobody holds ${roleName(roleId)}. Its owner can accept the gap with a reason; it is then shown as accepted on the go-live record, never as passed.`,
      });
      const owner = ROLES_BY_ID[roleId].ownerRoleId;
      items.push({ id, kind: 'gap', inboxKind: 'decision', stageId: 'go-live', question, sentLine: `${adminLabel} · Wed 10 Jun, 10:00`, timer: requestTimerText(owner), record, roleId, deciderIds: whoMay(state, (p) => acceptGapRefusal(state, p, roleId) === null), waitsOnRoleId: owner });
    }
    const signers = whoMay(state, (p) => signGoLiveRefusal(state, p, log) === null);
    if (signers.length > 0) {
      const id = 'GOL-0001';
      const second = Boolean(state.goLive.controllerSignedById);
      const question = second ? 'Sign go-live as second approver?' : 'Sign go-live?';
      const record = setupApprovalCase({
        id, kind: 'go-live', question, raisedBy: adminRaiser, raisedByLabel: adminLabel, raiserRoleIds: ['admin'],
        raisedAt: isoAt('Thu 11 Jun', '09:00'), stage: 'invoice', stageLine: 'Set-up stage 8 · Go-live',
      });
      const deciding = second ? GO_LIVE_SIGNERS.second : GO_LIVE_SIGNERS.first;
      items.push({ id, kind: 'go-live', inboxKind: 'decision', stageId: 'go-live', question, sentLine: `${adminLabel} · Thu 11 Jun, 09:00`, timer: requestTimerText(deciding), record, deciderIds: signers, waitsOnRoleId: deciding });
    }
  }
  return items;
}

/** IN-01: the set-up items in `personId`'s Inbox: the ones they may act on now. */
export function setupInboxFor(state: SetupState, personId: string, log: LogChainCheck = null): SetupInboxItem[] {
  return openSetupInboxItems(state, log).filter((i) => i.deciderIds.includes(personId));
}

/** The set-up part of the Inbox badge: decisions and requests both count (R14). */
export function setupInboxCount(state: SetupState, personId: string, log: LogChainCheck = null): number {
  return setupInboxFor(state, personId, log).length;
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
      return 'You sent this request. Its owner sent it back to you with a reason.';
    case 'gap':
      return `You own the ${item.roleId ? roleName(item.roleId) : ''} role, which nobody holds.`;
    case 'go-live':
      return `You hold ${roleName(item.waitsOnRoleId ?? 'controller')}, which signs go-live.`;
    default:
      return 'It is waiting for a role you hold.';
  }
}
