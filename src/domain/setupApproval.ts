// Access spec section 10, R14 and iris-ui-ux.md IN-01: set-up approvals (mapping, systems, policy,
// people, digital employee assignment, go-live) are Inbox decisions like any other. This is the
// one way to raise one: it builds a case record routed by route(), which the caller adds to the
// cases. It then appears in `queueFor(person, cases).toDecide` for every holder of the deciding
// role in scope, counts in their badge, and is decided on the case page (outcomes in decide.ts).
// Pure: no React, no clock.

import { SPONSOR_ROLE_ID, route, type CaseFacts } from '../access/route';
import { NORVIK_US } from '../data/access/assignments';
import { ROLES_BY_ID } from '../data/access/roles';
import { caseTypeLabel } from '../data/s2pCases';
import type { CaseType, OwnerDecidedCaseType, RoleId, S2PStage } from '../types/access';
import type { OperationalCase } from '../types/console';

/** The set-up approvals of IN-01's table, each one a decision. */
export type SetupApprovalKind =
  | 'role-mapping'          // stage 2: sponsor approves the roles, their owners and covers
  | 'mapping-conflict'      // which of two roles a person keeps
  | 'system-access'         // stage 3: owner of the system's role approves read access
  | 'data-report'           // stage 4: owner of the Controller role accepts the data
  | 'policy'                // stage 5: approval policy version 1
  | 'people'                // stage 6: who holds a role
  | 'role-change-request'   // "Ask the owner to change it" from a welcome page
  | 'agent-assignment'      // stage 7: a digital employee proposed for a role
  | 'first-review'          // 30 days on: keep, pause or propose a move up (EO-04)
  | 'gap'                   // stage 8: the owner of a role nobody holds accepts the gap
  | 'go-live'               // stage 8: sign go-live
  | 'joiner'                // a person joined a kept group
  | 'scope-widen'           // a scope change that would widen
  | 'cover';                // a role left without cover

/** The case type each set-up approval is raised as (the authority and routing rows it follows). */
export const SETUP_APPROVAL_CASE_TYPE: Record<SetupApprovalKind, CaseType> = {
  'role-mapping': 'access-request',
  'mapping-conflict': 'access-request',
  'system-access': 'config-change',
  'data-report': 'config-change',
  policy: 'config-change',
  people: 'access-request',
  'role-change-request': 'access-request',
  'agent-assignment': 'agent-assignment',
  'first-review': 'agent-assignment',
  gap: 'config-change',
  'go-live': 'go-live',
  joiner: 'access-request',
  'scope-widen': 'access-request',
  cover: 'access-request',
};

export interface SetupApprovalInput {
  /** Case id the caller chose, e.g. from `nextFreeCaseId(cases)`. */
  id: string;
  kind: SetupApprovalKind;
  /** The question on the Inbox row and the case title: "Approve these 3 people as AP leads?" */
  question: string;
  /** The role the approval concerns; its owner decides (A2). Not needed for go-live. */
  concernsRoleId?: RoleId;
  raisedBy: CaseFacts['raisedBy'];
  /** "Morgan Ellis (Admin)": the "Raised by" text. */
  raisedByLabel: string;
  /** Roles the raiser holds, so a raiser who holds the owner role never decides (A2, K4). */
  raiserRoleIds?: readonly RoleId[];
  /** ISO local time "YYYY-MM-DDTHH:MM". */
  raisedAt: string;
  /** Set-up stages 1 to 2: no role has holders yet, so the sponsor decides (IN-01). */
  beforeRolesExist?: boolean;
  /** Stage of Source to Pay the approval is about. Default 'need' (process-scoped rows ignore it). */
  stage?: S2PStage;
  /** Legal entity. Default Norvik's US entity. */
  entity?: string;
  /** What the decider reads on the case page. Default: the question. */
  summary?: string;
  /** The case's "Stage line": "Set-up stage 6 · People". */
  stageLine: string;
  /**
   * PR 17 item 1: during set-up, the names of who holds each role in the workspace. route() sends
   * a decision whose role nobody holds to the role above, and at the top to the sponsor.
   */
  heldBy?: Partial<Record<RoleId, readonly string[]>>;
  /** The sponsor's name, for "so this goes to the sponsor, Elena Marsh". */
  sponsorName?: string;
}

/** "The CFO role has no holder, so this goes to the sponsor, Elena Marsh." */
export function setupNoHolderLine(roleId: RoleId, toRoleId: RoleId, heldBy: Partial<Record<RoleId, readonly string[]>>, sponsorName?: string): string {
  const names = heldBy[toRoleId] ?? [];
  const who = names.length === 1 ? names[0] : names.length > 1 ? `${names[0]} and ${names.length - 1} other${names.length > 2 ? 's' : ''}` : '';
  const to = toRoleId === SPONSOR_ROLE_ID && sponsorName && names.includes(sponsorName)
    ? `the sponsor, ${sponsorName}`
    : `the role above, the ${ROLES_BY_ID[toRoleId].name}${who ? ` (${who})` : ''}`;
  return `The ${ROLES_BY_ID[roleId].name} role has no holder, so this goes to ${to}.`;
}

const OWNER_DECIDED: readonly CaseType[] = ['config-change', 'access-request', 'agent-assignment', 'agent-move-up', 'agent-incident'] satisfies readonly OwnerDecidedCaseType[];

/**
 * Turns a set-up approval into an Inbox decision: an open case routed by route(). Throws when an
 * owner-decided approval names no role concerned, or when route() finds no valid decider.
 */
export function setupApprovalCase(input: SetupApprovalInput): OperationalCase {
  const caseType = SETUP_APPROVAL_CASE_TYPE[input.kind];
  if (OWNER_DECIDED.includes(caseType) && !input.concernsRoleId && !input.beforeRolesExist) {
    throw new Error(`A ${input.kind} approval must name the role it concerns`);
  }
  // Before roles exist the approval concerns the sponsor's own set-up (the owner check in
  // decision.ts then asks the sponsor's approve permission).
  const concernsRoleId = input.concernsRoleId ?? (input.beforeRolesExist && OWNER_DECIDED.includes(caseType) ? SPONSOR_ROLE_ID : undefined);
  const stage = input.stage ?? 'need';
  const entity = input.entity ?? NORVIK_US;
  const routed = route({
    caseType,
    stage,
    entity,
    raisedAt: input.raisedAt,
    raisedBy: input.raisedBy,
    ...(concernsRoleId ? { concernsRoleId } : {}),
    ...(input.raiserRoleIds ? { raiserRoleIds: input.raiserRoleIds } : {}),
    ...(input.beforeRolesExist ? { sponsorDecides: true } : {}),
    ...(input.heldBy && !input.beforeRolesExist
      ? { heldRoleIds: (Object.keys(input.heldBy) as RoleId[]).filter((r) => (input.heldBy?.[r]?.length ?? 0) > 0) }
      : {}),
  });
  const decidingRoleId = routed.decidingRoleId;
  if (!decidingRoleId) throw new Error('A set-up approval is decided by a person');
  const decidesText = routed.secondApprover
    ? `${ROLES_BY_ID[decidingRoleId].name}, then ${ROLES_BY_ID[routed.secondApprover].name} as second approver`
    : ROLES_BY_ID[decidingRoleId].name;
  return {
    id: input.id,
    flowId: 'source-to-pay',
    process: 'source-to-pay',
    department: 'Oversight',
    title: input.question,
    scope: input.stageLine,
    type: caseTypeLabel(caseType),
    status: 'Needs a person',
    severity: 'Medium',
    assignedTo: decidesText,
    digitalEmployee: input.raisedBy.kind === 'digital' ? input.raisedByLabel : '',
    summary: input.summary ?? input.question,
    proposedAction: 'Nothing changes until it is approved.',
    updatedAt: input.raisedAt.slice(11, 16),
    caseType,
    stage,
    stageLine: input.stageLine,
    entity,
    raisedAt: input.raisedAt,
    raisedBy: input.raisedBy,
    raisedByLabel: input.raisedByLabel,
    needsDecision: true,
    decidingRoleId,
    ...(routed.secondApprover ? { secondApproval: { roleId: routed.secondApprover } } : {}),
    ...(routed.escalatedToRoleId ? { escalatedToRoleId: routed.escalatedToRoleId, escalatedBecause: 'no-holder' as const } : {}),
    ...(routed.noHolderLine
      ? { noHolderLine: input.heldBy && routed.escalatedToRoleId ? setupNoHolderLine(decidingRoleId, routed.escalatedToRoleId, input.heldBy, input.sponsorName) : routed.noHolderLine }
      : {}),
    ...(concernsRoleId ? { concernsRoleId } : {}),
    informedRoleIds: routed.informedRoleIds,
    decidesText,
    timeLimitAt: routed.timeLimitAt,
    businessDeadline: null,
    relatedIds: [],
    listed: true,
  };
}
