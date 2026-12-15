import { digitalObjectId, employeeOfNode, employeeStageIndexes, flowWorkers } from '../../../data/flowObjects';
import { ROLES_BY_ID } from '../../../data/access/roles';
import type { S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { DigitalEmployeeProfile } from '../../../types/console';
import { patchNode } from './stageOps';

/**
 * FE-06: the two fixes offered for a step whose digital employee is not enabled, "Choose another"
 * and "Change to a manual step". Pure edits of the stage, used inside `editor.apply`.
 */

/** Digital employees that may take a step in this stage: live, enabled, and working in the stage. */
export function replacementsFor(node: S2PStageNode, isEnabled: (employeeId: string) => boolean): DigitalEmployeeProfile[] {
  const current = employeeOfNode(node)?.id;
  return flowWorkers().filter(
    (p) => p.id !== current && p.state === 'Live' && isEnabled(p.id) && employeeStageIndexes(p).includes(node.stageIndex)
  );
}

/** The step keeps its place, title and arrows; it is now done by `profile`, starting in proposes only (Rohan 15.4 point 5). */
export function giveToEmployee(stage: S2PStageWorkflow, nodeId: string, profile: DigitalEmployeeProfile): S2PStageWorkflow {
  const node = stage.nodes.find((n) => n.id === nodeId);
  if (!node) return stage;
  const runsUnder = ROLES_BY_ID[profile.runsUnderRoleId].name;
  return patchNode(stage, nodeId, {
    performedBy: 'Digital employee',
    digitalEmployee: profile.name,
    digitalEmployeeId: profile.id,
    performerName: profile.name,
    runsUnderRole: runsUnder,
    mode: 'proposes-only',
    ...(node.objectKind ? { objectId: digitalObjectId(profile.id) } : {}),
  });
}

/** The step becomes a step by a person, done by the role the digital employee ran under (Kiran 14.3 point 6). */
export function changeToManualStep(stage: S2PStageWorkflow, nodeId: string): S2PStageWorkflow {
  const node = stage.nodes.find((n) => n.id === nodeId);
  if (!node) return stage;
  const profile = employeeOfNode(node);
  const role = node.runsUnderRole ?? (profile ? ROLES_BY_ID[profile.runsUnderRoleId].name : node.owner);
  const next: S2PStageNode = {
    ...node,
    nodeKind: node.nodeKind === 'invoke-digital' ? 'process' : node.nodeKind,
    performedBy: 'Person',
    performerName: role,
  };
  delete next.digitalEmployee;
  delete next.digitalEmployeeId;
  delete next.mode;
  delete next.mayDoAlone;
  delete next.needsPersonWhen;
  delete next.runsUnderRole;
  delete next.action;
  if (node.objectKind) {
    next.objectKind = 'person';
    next.objectId = 'person';
  }
  return { ...stage, nodes: stage.nodes.map((n) => (n.id === nodeId ? next : n)) };
}
