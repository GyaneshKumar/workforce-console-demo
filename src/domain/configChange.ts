// K9 (R11): a configuration change needs a second person. A workflow, limit or tool-access
// change is not applied when it is saved: it becomes a `config-change` case for the owner of
// the role it concerns, routed by route() (A2, section 8 K4). The proposer can never approve
// it, and an Admin proposes and never approves. Only an approval applies the change; a
// rejection leaves the version in use active. Pure: no React, no real clock.

import { can, rolesOf, type AccessPerson } from '../access/can';
import { route } from '../access/route';
import { NORVIK_US } from '../data/access/assignments';
import { ROLES_BY_ID } from '../data/access/roles';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { caseTypeLabel, withHolderNames, type NamedPerson } from '../data/s2pCases';
import { S2P_STAGE_NAMES } from '../data/s2pFlowData';
import type { S2PStageWorkflow } from '../data/s2pStageWorkflows';
import { ALL_S2P_STAGES, type RoleId, type S2PStage } from '../types/access';
import type { AccessLevel, ConfigChangePayload, LogDraft, OperationalCase } from '../types/console';
import { clockTime, nextFreeCaseId } from '../utils/caseView';

/**
 * The role a stage's workflow concerns: the role the stage's digital employee runs under, or,
 * where no digital employee works, the role that does the work (role map, access spec
 * section 3). Its owner approves a change to that stage.
 */
export const STAGE_ROLE_CONCERNED: Record<S2PStage, RoleId> = {
  need: 'requester',
  source: 'supplier-master-lead',
  order: 'procurement-operations-lead',
  receive: 'receiving-clerk',
  invoice: 'ap-lead',
  pay: 'controller',
};

/** "Pay" for stage 6. */
export function stageOfIndex(stageIndex: number): S2PStage {
  const stage = ALL_S2P_STAGES[stageIndex - 1];
  if (!stage) throw new RangeError(`No Source to Pay stage ${stageIndex}`);
  return stage;
}

function stageName(stageIndex: number): string {
  return S2P_STAGE_NAMES[stageIndex - 1] ?? `Stage ${stageIndex}`;
}

/** The stage a digital employee works in, from its first step ("Source to Pay 5.4": Invoice). */
function stageOfEmployee(employeeId: string): S2PStage {
  const step = getDigitalEmployeeProfile(employeeId)?.steps.find((s) => /\d+\.\d+/.test(s));
  const index = step ? Number(/(\d+)\.\d+/.exec(step)?.[1]) : NaN;
  return Number.isFinite(index) ? stageOfIndex(index) : 'need';
}

/** What a proposal is about, as the caller knows it. */
export type ConfigProposal =
  | { kind: 'workflow'; stageIndex: number; workflow: S2PStageWorkflow }
  | { kind: 'tool-access'; employeeId: string; employeeName: string; serverId: string; serverName: string; level: AccessLevel; reason: string };

/** The permission a person needs to propose this kind of change (section 8 K3). */
export function proposePermission(kind: ConfigProposal['kind']): 'config.propose' | 'integrations.manage' {
  return kind === 'workflow' ? 'config.propose' : 'integrations.manage';
}

/** The role a proposal concerns: the stage's role, or the role the digital employee runs under. */
export function roleConcerned(p: ConfigProposal): RoleId {
  if (p.kind === 'workflow') return STAGE_ROLE_CONCERNED[stageOfIndex(p.stageIndex)];
  const profile = getDigitalEmployeeProfile(p.employeeId);
  if (!profile) throw new Error(`No digital employee ${p.employeeId}`);
  return profile.runsUnderRoleId;
}

export type ProposeResult =
  | { ok: true; record: OperationalCase; log: LogDraft; approverRoleId: RoleId; toast: string }
  | { ok: false; why: string };

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
const personName = (id: string, people: readonly NamedPerson[]) => people.find((p) => p.id === id)?.name ?? id;

/**
 * R11: turn a saved change into a `config-change` case. Refused when the person may not propose
 * it. The case is routed by route() to the owner of the role concerned; when the proposer holds
 * that owner role, it goes to the role above (section 8 K4).
 */
export function proposeConfigChange(
  proposal: ConfigProposal,
  person: AccessPerson,
  cases: readonly OperationalCase[],
  nowIso: string,
  people: readonly NamedPerson[],
): ProposeResult {
  const allowed = can(person, proposePermission(proposal.kind));
  if (!allowed.allowed) return { ok: false, why: allowed.reason };
  const concernsRoleId = roleConcerned(proposal);
  const stage = proposal.kind === 'workflow' ? stageOfIndex(proposal.stageIndex) : stageOfEmployee(proposal.employeeId);
  const raiserRoles = rolesOf(person);
  const routed = route({
    caseType: 'config-change',
    stage,
    entity: NORVIK_US,
    raisedAt: nowIso,
    raisedBy: { kind: 'person', id: person.id },
    concernsRoleId,
    raiserRoleIds: raiserRoles,
  });
  const decidingRoleId = routed.decidingRoleId;
  if (!decidingRoleId) throw new Error('A configuration change is decided by a person');
  const id = nextFreeCaseId(cases);
  const who = personName(person.id, people);
  const asRole = raiserRoles.length > 0 ? roleName(raiserRoles[0]) : 'no role';
  const stageLine = proposal.kind === 'workflow' ? `${stageName(proposal.stageIndex)} · workflow` : `${stageName(ALL_S2P_STAGES.indexOf(stage) + 1)} · tool access`;
  const title =
    proposal.kind === 'workflow'
      ? `Change the ${stageName(proposal.stageIndex)} stage workflow?`
      : `Give the ${proposal.employeeName} ${proposal.level} access to ${proposal.serverName}?`;
  const what =
    proposal.kind === 'workflow'
      ? `${who} edited the ${stageName(proposal.stageIndex)} stage workflow of Source to Pay (steps, decisions, approvals and their limits).`
      : `${who} proposes ${proposal.level} access for the ${proposal.employeeName}, which runs under ${roleName(concernsRoleId)}, on ${proposal.serverName}. Reason given: ${proposal.reason.trim().replace(/[.\s]+$/, '')}.`;
  const payload: ConfigChangePayload =
    proposal.kind === 'workflow'
      ? { kind: 'workflow', stageIndex: proposal.stageIndex, workflow: proposal.workflow }
      : { kind: 'tool-access', employeeId: proposal.employeeId, serverId: proposal.serverId, level: proposal.level, reason: proposal.reason };
  const record: OperationalCase = withHolderNames(
    {
      id,
      flowId: 'source-to-pay',
      process: 'source-to-pay',
      department: 'Oversight',
      title,
      scope: stageLine,
      type: caseTypeLabel('config-change'),
      status: 'Needs a person',
      severity: 'Medium',
      assignedTo: roleName(decidingRoleId),
      digitalEmployee: '',
      summary: `${what} The change concerns the ${roleName(concernsRoleId)} role, so its owner decides. Nothing changes until it is approved.`,
      proposedAction: 'The proposed change becomes active once it is approved.',
      updatedAt: clockTime(nowIso),
      caseType: 'config-change',
      stage,
      stageLine,
      entity: NORVIK_US,
      raisedAt: nowIso,
      raisedBy: { kind: 'person', id: person.id },
      raisedByLabel: `${who} (${asRole})`,
      needsDecision: true,
      decidingRoleId,
      informedRoleIds: routed.informedRoleIds,
      decidesText: roleName(decidingRoleId),
      timeLimitAt: routed.timeLimitAt,
      businessDeadline: null,
      relatedIds: [],
      listed: true,
      concernsRoleId,
      configChange: payload,
      addedActivity: [
        { at: clockTime(nowIso), actor: { kind: 'person', personId: person.id, roleId: raiserRoles[0] ?? decidingRoleId }, text: `proposed this change for the ${roleName(decidingRoleId)} to approve.` },
      ],
    },
    people,
  );
  const log: LogDraft = {
    id: `log-config-proposed-${id}`,
    tab: 'Change history',
    at: nowIso,
    caseId: id,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: who,
    actorType: 'Person',
    ...(raiserRoles[0] ? { actorRole: roleName(raiserRoles[0]) } : {}),
    actorPersonId: person.id,
    event: `${who} (${asRole}) proposed ${id}: ${title.replace(/\?$/, '')}. Approver: ${roleName(decidingRoleId)}. Not active until approved.`,
    outcome: 'Completed',
    ...(proposal.kind === 'tool-access' ? { integrationEntry: true } : {}),
  };
  return {
    ok: true,
    record,
    log,
    approverRoleId: decidingRoleId,
    toast: `${id} proposed. Nothing changes until the ${roleName(decidingRoleId)} approves it.`,
  };
}

/**
 * The log line written when an approved change takes effect (the approval itself is the
 * decision line the case lifecycle writes).
 */
export function changeAppliedLog(c: OperationalCase, approver: AccessPerson, approverRoleId: RoleId | undefined, nowIso: string, people: readonly NamedPerson[], what: string): LogDraft {
  const who = personName(approver.id, people);
  const asRole = approverRoleId ? ` (${roleName(approverRoleId)})` : '';
  return {
    id: `log-config-applied-${c.id}`,
    tab: 'Change history',
    at: nowIso,
    caseId: c.id,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: who,
    actorType: 'Person',
    ...(approverRoleId ? { actorRole: roleName(approverRoleId) } : {}),
    actorPersonId: approver.id,
    event: `${what} is active: ${c.id} approved by ${who}${asRole}.`,
    outcome: 'Approved',
    ...(c.configChange?.kind === 'tool-access' ? { integrationEntry: true } : {}),
  };
}

/** The configuration changes in a list of cases, newest first, with their state in words. */
export function configChangesOf(cases: readonly OperationalCase[]): { record: OperationalCase; state: 'Proposed' | 'Approved' | 'Rejected' }[] {
  return cases
    .filter((c) => c.caseType === 'config-change' && c.configChange)
    .map((record) => ({
      record,
      state: record.status === 'Resolved' ? ('Approved' as const) : record.status === 'Returned' ? ('Rejected' as const) : ('Proposed' as const),
    }))
    .reverse();
}
