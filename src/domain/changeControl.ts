import { can, type AccessDecision, type AccessPerson } from '../access/can';
import { NoValidDeciderError, resolveOwnerDecider } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import type { RoleId } from '../types/access';

// Review item M3: an Admin proposes, the owner of the role concerned approves, and only then
// does the change take effect. A workflow edit and an agent activation are both proposals; the
// approver comes from the same owner rule as every other owner-decided change
// (resolveOwnerDecider), and the person who proposed it can never approve it.

export type ChangeKind = 'workflow' | 'agent';
export type ChangeStatus = 'Waiting for approval' | 'Approved and published' | 'Rejected';

export interface ConfigChange {
  id: string;
  kind: ChangeKind;
  title: string;
  summary: string;
  /** The role whose work the change alters: it picks the approver. */
  concernsRoleId: RoleId;
  /** The role that approves: the owner of the role concerned, or the next role up. */
  approverRoleId: RoleId;
  proposedById: string;
  proposedByName: string;
  proposedAt: string;
  status: ChangeStatus;
  decidedByName?: string;
  decidedAt?: string;
  decisionReason?: string;
  /** For a workflow change: the stage it edits. The edited stage itself lives with the App. */
  stageIndex?: number;
  /** For an agent change: the library agent to activate. */
  agentId?: string;
}

/** The role that decides at each stage of Source to Pay: a workflow edit to the stage concerns it. */
export const STAGE_DECIDING_ROLE: Record<number, RoleId> = {
  1: 'budget-owner',
  2: 'supplier-master-lead',
  3: 'procurement-operations-lead',
  4: 'receiving-clerk',
  5: 'ap-lead',
  6: 'controller',
};

function roleIdsOf(personId: string): RoleId[] {
  return ROLE_ASSIGNMENTS.filter((a) => a.personId === personId).map((a) => a.roleId);
}

/** Who approves a change concerning `roleId`, raised by `proposerId`; null when no role qualifies. */
export function approverFor(concernsRoleId: RoleId, proposerId: string): RoleId | null {
  try {
    return resolveOwnerDecider(concernsRoleId, roleIdsOf(proposerId)).decidingRoleId;
  } catch (e) {
    if (e instanceof NoValidDeciderError) return null;
    throw e;
  }
}

/** The approver role's name, for chips and banners. */
export function approverLabel(roleId: RoleId): string {
  return ROLES_BY_ID[roleId].name;
}

const PERMISSION: Record<ChangeKind, 'config.approve' | 'agent.assign.approve'> = {
  workflow: 'config.approve',
  agent: 'agent.assign.approve',
};

/** May this person approve or reject the change? The reason is shown beside the disabled buttons. */
export function canDecideChange(person: AccessPerson, change: ConfigChange): AccessDecision {
  if (change.status !== 'Waiting for approval') return { allowed: false, reason: `This change is already ${change.status.toLowerCase()}.` };
  if (person.id === change.proposedById) {
    return { allowed: false, reason: 'Whoever proposes a change never approves it.' };
  }
  return can(person, PERMISSION[change.kind], {
    roleId: change.concernsRoleId,
    raisedByRoleIds: roleIdsOf(change.proposedById),
  });
}

/** What the Flow page shows after an Admin proposes a workflow edit. */
export interface ProposedWorkflowChange {
  changeId: string;
  approverName: string;
}
