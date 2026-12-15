/**
 * Rules a flow must pass before it can be saved (Rohan 15.3, with Kiran 14.4 on publishing).
 * `checkFlow` returns one flat list for the editor's "things to fix": errors block publishing,
 * warnings can be read and saved past.
 *
 * The editor edits one stage at a time (`S2PStageWorkflow`). A stage drawn before the "Objects"
 * list has no Start or End object: its first step is where the stage begins (`isStageStart`) and
 * its one step with no way out hands the item to the next stage.
 */
import { ROLES } from './access/roles';
import { findForwardLoops, paymentDutyClash, reachableFrom } from './flowGraphChecks';
import {
  forwardArrows,
  hasDigitalLimit,
  isErpWrite,
  isForwardArrow,
  isPaymentFileSend,
  isPersonDecision,
  nodesBefore,
} from './flowConnectionRules';
import {
  caseTypeOf,
  connectedSystemOfKind,
  DEFAULT_ORGANISATION_NAME,
  employeeOfNode,
  employeeStageIndexes,
  holdsObject,
  objectKindOf,
  outcomeOfConnector,
  outcomesOf,
  peopleOnlyActionName,
  peopleOnlyActionOf,
  stageNameOf,
  stepName,
  systemKindOf,
  type FlowConnectedSystem,
} from './flowObjects';
import { isS2POngoingStep } from './s2pFlowData';
import { getStageStartNodeId, type S2PStageNode, type S2PStageWorkflow } from './s2pStageWorkflows';
import { money } from './s2pStory';

export type FlowRuleLevel = 'error' | 'warning';

export interface FlowIssue {
  ruleId: string;
  level: FlowRuleLevel;
  message: string;
  nodeId?: string;
  connectorId?: string;
}

export interface FlowRule {
  id: string;
  level: FlowRuleLevel;
  rule: string;
}

/** Rohan 15.3: the rules checked here, in his order. V14, V15 and V20 are not checked yet. */
export const FLOW_RULES: readonly FlowRule[] = [
  { id: 'V1', level: 'error', rule: 'Exactly one Start' },
  { id: 'V2', level: 'error', rule: 'At least one End, and every path reaches one' },
  { id: 'V3', level: 'error', rule: 'Every object is connected (notes, stages and ongoing groups excepted)' },
  { id: 'V4', level: 'error', rule: 'No loop of forward arrows' },
  { id: 'V5', level: 'error', rule: 'Every digital employee step has a "May do alone" limit, or is in proposes only' },
  { id: 'V6', level: 'error', rule: 'The same role does not both prepare and release a payment' },
  { id: 'V7', level: 'error', rule: 'Every outcome of a decision, check or wait has exactly one arrow' },
  { id: 'V8', level: 'error', rule: 'Every "above limit" side of an Amount limit reaches a Decision by a person before any ERP write or payment' },
  { id: 'V9', level: 'error', rule: 'People-only actions are decided by a person' },
  { id: 'V10', level: 'error', rule: 'A supplier bank change has a Call-back check and a Second approval' },
  { id: 'V11', level: 'error', rule: 'A digital employee step uses only an enabled, assigned digital employee, in a stage it fits' },
  { id: 'V12', level: 'error', rule: 'A system action uses only a connected system' },
  { id: 'V13', level: 'error', rule: 'Every Decision by a person has a deciding role, a case type and a time limit' },
  { id: 'V16', level: 'warning', rule: '"Matched" on a Three-way match does not lead to a Decision by a person' },
  { id: 'V17', level: 'error', rule: 'Every back arrow has a label' },
  { id: 'V18', level: 'warning', rule: 'Every External step and Wait for an event has a time limit and a "not in time" arrow' },
  { id: 'V19', level: 'warning', rule: 'A stage with steps has a control point (Need, Source and onboard, Order, Invoice, Pay)' },
];

export interface FlowCheckContext {
  /** Sofia's enabled state (Kiran 14.5). */
  isEnabled: (employeeId: string) => boolean;
  connectedSystems: readonly FlowConnectedSystem[];
  organisationName?: string;
  /** Kiran 14.4: true when the digital employee is assigned to the role it runs under. Left out: not checked. */
  isAssigned?: (employeeId: string) => boolean;
  /** V13: true when at least one person holds the role (by shown name). Left out: not checked. */
  roleHasHolder?: (roleName: string) => boolean;
}

/** Rohan 15.3 messages, word for word, with their placeholders filled. */
export const RULE_MESSAGES = {
  V1: (n: number) => `Keep exactly one Start. This flow has ${n}.`,
  V2: (step: string) => `${step} leads nowhere. Connect it to a next step or to an End.`,
  V3: (step: string) => `${step} is not connected.`,
  V4: (list: string) => `These steps form a loop: ${list}. Make the return arrow a back arrow.`,
  V5: (step: string) => `${step} has no limit. Set what it may do alone, or set it to proposes only.`,
  V6: (role: string) => `${role} prepares and releases the payment. Give one of the two steps to another role.`,
  V7: (step: string, outcome: string) => `${step} has no arrow for '${outcome}'.`,
  /** Not in Rohan 15.3: the other half of "exactly one". [decide] */
  V7many: (step: string, outcome: string) => `${step} has more than one arrow for '${outcome}'.`,
  V8: (amount: string, step: string) => `Above ${amount}, nothing on this path asks a person before ${step}.`,
  V9: (action: string, step: string) => `${action} must be decided by a person. Add a Decision by a person before ${step}.`,
  V10: 'A bank change needs a call-back and a second approver.',
  V11off: (name: string, org: string) => `${name} is not enabled for ${org}.`,
  V11stage: (name: string, stage: string) => `${name} does not work in ${stage}.`,
  /** Kiran 14.4: publishing is refused for a step whose digital employee is not assigned. */
  V11assign: (name: string, role: string) => `${name} is not assigned to ${role}. Propose the assignment first.`,
  V12: (system: string) => `${system} is not connected.`,
  V13: (step: string, field: string) => `${step} has no ${field}.`,
  V13holder: (role: string, above: string) => `No one holds ${role}. Cases will go to ${above}.`,
  V16: (role: string) => `A matched invoice needs no approval. This path asks ${role} anyway.`,
  /** Rohan's example reads "sent back for documents"; the screens no longer say "sent back" (PR 17 QA), so it uses the published flow's own label. [decide] */
  V17: "Name this return arrow, for example 'asked for documents'.",
  V18: (step: string) => `${step} can wait for ever. Add a time limit.`,
  V19: (stage: string) => `${stage} has no control point.`,
} as const;

/** Objects that stand on the canvas without arrows. */
const FREE_STANDING = new Set(['note', 'stage', 'ongoing', 'control']);
/** Stages that need a control point (V19): all but Receive. */
const STAGES_NEEDING_CONTROL = new Set([1, 2, 3, 5, 6]);

/** True for a step of an ongoing group: off the path of one purchase (analyst answers 13.1). */
function isOngoing(node: S2PStageNode, workflow: S2PStageWorkflow): boolean {
  if (isS2POngoingStep(node.id)) return true;
  if (!node.groupId) return false;
  const group = workflow.nodes.find((n) => n.id === node.groupId);
  return Boolean(group && objectKindOf(group) === 'ongoing');
}

/** Nodes on the path of an item: not notes, stages, ongoing groups or attached markers. */
function pathNodes(workflow: S2PStageWorkflow): S2PStageNode[] {
  return workflow.nodes.filter((n) => !FREE_STANDING.has(objectKindOf(n)) && !n.attachedTo && !isOngoing(n, workflow));
}

/** The role a step is done under: the deciding role, the role a digital employee runs under, or the performer. */
function roleOf(node: S2PStageNode): string | undefined {
  if (objectKindOf(node) === 'digital') {
    const employee = employeeOfNode(node);
    return node.runsUnderRole ?? (employee ? ROLES.find((r) => r.id === employee.runsUnderRoleId)?.name : undefined);
  }
  return node.approver || node.performerName || undefined;
}

const PREPARES_PAYMENT = /\b(prepare|create|propose)\b.*\bpayment\b|\bpayment (proposal|run proposal)\b/i;

export function checkFlow(workflow: S2PStageWorkflow, ctx: FlowCheckContext): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const push = (issue: FlowIssue) => {
    if (!issues.some((i) => i.ruleId === issue.ruleId && i.message === issue.message && i.nodeId === issue.nodeId && i.connectorId === issue.connectorId)) {
      issues.push(issue);
    }
  };
  const org = ctx.organisationName ?? DEFAULT_ORGANISATION_NAME;
  const nodes = workflow.nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const nodeIds = new Set(nodes.map((n) => n.id));
  const path = pathNodes(workflow);
  const forward = forwardArrows(workflow).filter((a) => nodeIds.has(a.source) && nodeIds.has(a.target));

  // V1. Exactly one Start. A stage without a Start object begins at its first step.
  const startObjects = path.filter((n) => objectKindOf(n) === 'start');
  const flaggedStarts = path.filter((n) => n.isStageStart);
  const derivedStart = getStageStartNodeId({ ...workflow, nodes: path });
  const starts = startObjects.length > 0 ? startObjects : flaggedStarts.length > 0 ? flaggedStarts : derivedStart ? [byId.get(derivedStart)!] : [];
  if (starts.length !== 1) {
    push({ ruleId: 'V1', level: 'error', message: RULE_MESSAGES.V1(starts.length), nodeId: starts[1]?.id });
  }

  // V2. Every path reaches an End. A stage without an End hands over from its one last step.
  const hasWayOut = (n: S2PStageNode) => forward.some((a) => a.source === n.id);
  const deadEnds = path.filter((n) => {
    const kind = objectKindOf(n);
    return kind !== 'end' && kind !== 'time-limit' && !hasWayOut(n);
  });
  const ends = path.filter((n) => objectKindOf(n) === 'end');
  const handOver = ends.length === 0 ? deadEnds.slice().sort((a, b) => b.x - a.x || b.y - a.y)[0] : undefined;
  deadEnds
    .filter((n) => n !== handOver)
    .forEach((n) => push({ ruleId: 'V2', level: 'error', message: RULE_MESSAGES.V2(stepName(n)), nodeId: n.id }));

  // V3. Every object is connected: it has an arrow, and the path from the Start reaches it.
  const allArrows = workflow.connectors.map((c) => ({ id: c.id, source: c.sourceId, target: c.targetId }));
  const roots = [...starts.map((n) => n.id), ...path.filter((n) => objectKindOf(n) === 'schedule').map((n) => n.id)];
  const reached = reachableFrom(roots, allArrows, nodeIds);
  path.forEach((n) => {
    const touched = workflow.connectors.some((c) => c.sourceId === n.id || c.targetId === n.id);
    const isLoneStart = starts.length === 1 && starts[0].id === n.id && path.length === 1;
    if ((!touched && !isLoneStart) || !reached.has(n.id)) {
      push({ ruleId: 'V3', level: 'error', message: RULE_MESSAGES.V3(stepName(n)), nodeId: n.id });
    }
  });
  nodes
    .filter((n) => n.attachedTo && !nodeIds.has(n.attachedTo))
    .forEach((n) => push({ ruleId: 'V3', level: 'error', message: RULE_MESSAGES.V3(stepName(n)), nodeId: n.id }));

  // V4. No loop of forward arrows.
  findForwardLoops(
    nodes.map((n) => n.id),
    forward
  ).forEach((loop) => {
    const list = loop.cycle.map((id) => stepName(byId.get(id)!)).join(', ');
    push({ ruleId: 'V4', level: 'error', message: RULE_MESSAGES.V4(list), connectorId: loop.arrowId });
  });

  const digitalSteps = nodes.filter((n) => objectKindOf(n) === 'digital');

  // V5. A digital employee step has a "May do alone" limit, or is in proposes only.
  digitalSteps.forEach((n) => {
    const mode = n.mode ?? employeeOfNode(n)?.mode;
    if (mode !== 'proposes-only' && !hasDigitalLimit(n)) {
      push({ ruleId: 'V5', level: 'error', message: RULE_MESSAGES.V5(stepName(n)), nodeId: n.id });
    }
  });

  // V6. The same role does not both prepare and release a payment.
  nodes
    .filter((n) => isPersonDecision(n) && caseTypeOf(n) === 'payment-run-release')
    .forEach((release) => {
      const preparers = nodesBefore(release.id, workflow)
        .filter((p) => !isPersonDecision(p) && (PREPARES_PAYMENT.test(p.title) || (objectKindOf(p) === 'digital' && caseTypeOf(p) === 'payment-run-release')))
        .map((p) => ({ role: roleOf(p), node: p }));
      const clash = paymentDutyClash(preparers, { role: roleOf(release), node: release });
      if (clash?.role) push({ ruleId: 'V6', level: 'error', message: RULE_MESSAGES.V6(clash.role), nodeId: release.id });
    });

  // V7. Every outcome has exactly one arrow.
  nodes.forEach((n) => {
    const outcomes = outcomesOf(n);
    if (outcomes.length === 0) return;
    const out = workflow.connectors.filter((c) => c.sourceId === n.id && !c.informs);
    outcomes.forEach((o) => {
      const count = out.filter((c) => outcomeOfConnector(c, n) === o).length;
      if (count === 0) push({ ruleId: 'V7', level: 'error', message: RULE_MESSAGES.V7(stepName(n), o), nodeId: n.id });
      if (count > 1) push({ ruleId: 'V7', level: 'error', message: RULE_MESSAGES.V7many(stepName(n), o), nodeId: n.id });
    });
  });

  // V8. Above an amount limit, a person decides before any ERP write or payment.
  nodes
    .filter((n) => objectKindOf(n) === 'amount-limit')
    .forEach((limit) => {
      const above = outcomesOf(limit)[1];
      const starts8 = workflow.connectors.filter((c) => c.sourceId === limit.id && isForwardArrow(c) && outcomeOfConnector(c, limit) === above);
      const seen = new Set<string>();
      const queue = starts8.map((c) => c.targetId);
      while (queue.length > 0) {
        const id = queue.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        const n = byId.get(id);
        if (!n || isPersonDecision(n)) continue;
        if (isErpWrite(n) || isPaymentFileSend(n) || peopleOnlyActionOf(n) === 'payment-run-release') {
          const amount = typeof limit.limitAmount === 'number' ? money(limit.limitAmount) : 'the limit';
          push({ ruleId: 'V8', level: 'error', message: RULE_MESSAGES.V8(amount, stepName(n)), nodeId: limit.id });
          continue;
        }
        forward.filter((a) => a.source === id).forEach((a) => queue.push(a.target));
      }
    });

  // V9. People-only actions are decided by a person, never given to a digital employee (Kiran 14.4).
  nodes.forEach((n) => {
    const action = peopleOnlyActionOf(n);
    if (!action) return;
    const message = RULE_MESSAGES.V9(peopleOnlyActionName(action), stepName(n));
    if (objectKindOf(n) === 'digital') {
      push({ ruleId: 'V9', level: 'error', message, nodeId: n.id });
      return;
    }
    if (isPersonDecision(n)) return;
    const decided = nodesBefore(n.id, workflow).some(
      (p) => isPersonDecision(p) && (caseTypeOf(p) === action || peopleOnlyActionOf(p) === action)
    );
    if (!decided) push({ ruleId: 'V9', level: 'error', message, nodeId: n.id });
  });

  // V10. A supplier bank change has a call-back and a second approval.
  const bankChange = nodes.find((n) => caseTypeOf(n) === 'supplier-bank-change' || peopleOnlyActionOf(n) === 'supplier-bank-change');
  if (bankChange) {
    const hasCallBack = nodes.some((n) => holdsObject(n, 'callback-check'));
    const hasSecond = nodes.some((n) => holdsObject(n, 'second-approval') || Boolean(n.objectKind && n.secondApproverRole && caseTypeOf(n) === 'supplier-bank-change'));
    if (!hasCallBack || !hasSecond) push({ ruleId: 'V10', level: 'error', message: RULE_MESSAGES.V10, nodeId: bankChange.id });
  }

  // V11. Enabled for the organisation, assigned (Kiran 14.4), and in a stage it works in.
  digitalSteps.forEach((n) => {
    const employee = employeeOfNode(n);
    if (!employee) return;
    if (employee.state !== 'Live' || !ctx.isEnabled(employee.id)) {
      push({ ruleId: 'V11', level: 'error', message: RULE_MESSAGES.V11off(employee.name, org), nodeId: n.id });
      return;
    }
    if (!employeeStageIndexes(employee).includes(n.stageIndex)) {
      push({ ruleId: 'V11', level: 'error', message: RULE_MESSAGES.V11stage(employee.name, stageNameOf(n.stageIndex)), nodeId: n.id });
      return;
    }
    if (ctx.isAssigned && !ctx.isAssigned(employee.id)) {
      push({ ruleId: 'V11', level: 'error', message: RULE_MESSAGES.V11assign(employee.name, roleOf(n) ?? 'its role'), nodeId: n.id });
    }
  });

  // V12. A system action uses a connected system.
  nodes
    .filter((n) => objectKindOf(n) === 'system')
    .forEach((n) => {
      const kind = systemKindOf(n);
      if (!kind || connectedSystemOfKind(kind, ctx)) return;
      push({ ruleId: 'V12', level: 'error', message: RULE_MESSAGES.V12(n.systemName ?? kind), nodeId: n.id });
    });

  // V13. A decision by a person names its deciding role, case type and time limit; someone holds the role.
  nodes
    .filter((n) => objectKindOf(n) === 'approval-gate')
    .forEach((n) => {
      const name = stepName(n);
      if (!n.approver?.trim()) push({ ruleId: 'V13', level: 'error', message: RULE_MESSAGES.V13(name, 'deciding role'), nodeId: n.id });
      if (!caseTypeOf(n)) push({ ruleId: 'V13', level: 'error', message: RULE_MESSAGES.V13(name, 'case type'), nodeId: n.id });
      if (!(n.slaHours > 0)) push({ ruleId: 'V13', level: 'error', message: RULE_MESSAGES.V13(name, 'time limit'), nodeId: n.id });
      const role = n.approver?.trim();
      if (role && ctx.roleHasHolder && !ctx.roleHasHolder(role)) {
        const found = ROLES.find((r) => r.name === role);
        const above = found?.roleAboveId ? ROLES.find((r) => r.id === found.roleAboveId)?.name : undefined;
        push({ ruleId: 'V13', level: 'warning', message: RULE_MESSAGES.V13holder(role, above ?? 'the role above'), nodeId: n.id });
      }
    });

  // V16. "Matched" needs no approval.
  nodes
    .filter((n) => objectKindOf(n) === 'match-check')
    .forEach((n) => {
      const matched = outcomesOf(n)[0];
      workflow.connectors
        .filter((c) => c.sourceId === n.id && outcomeOfConnector(c, n) === matched)
        .forEach((c) => {
          const target = byId.get(c.targetId);
          if (target && objectKindOf(target) === 'approval-gate') {
            push({ ruleId: 'V16', level: 'warning', message: RULE_MESSAGES.V16(target.approver || 'a person'), connectorId: c.id });
          }
        });
    });

  // V17. Every back arrow has a label.
  workflow.connectors
    .filter((c) => c.dashed && !c.label.trim())
    .forEach((c) => push({ ruleId: 'V17', level: 'error', message: RULE_MESSAGES.V17, connectorId: c.id }));

  // V18. External steps and waits for an event have a time limit and a "not in time" arrow.
  nodes
    .filter((n) => objectKindOf(n) === 'external' || objectKindOf(n) === 'wait-event')
    .forEach((n) => {
      const days = n.fields?.timeLimitDays;
      const hasLimit = n.slaHours > 0 || (typeof days === 'number' && days > 0) || (typeof days === 'string' && Number(days) > 0);
      const notInTime = outcomesOf(n).find((o) => /\bnot\b.*\btime\b/i.test(o));
      const wired = !notInTime || workflow.connectors.some((c) => c.sourceId === n.id && outcomeOfConnector(c, n) === notInTime);
      if (!hasLimit || !wired) push({ ruleId: 'V18', level: 'warning', message: RULE_MESSAGES.V18(stepName(n)), nodeId: n.id });
    });

  // V19. Stages that need one have a control point.
  if (STAGES_NEEDING_CONTROL.has(workflow.stageIndex) && path.some((n) => /^\d+\.\d+$/.test(n.code))) {
    const hasControl = nodes.some((n) => n.control || objectKindOf(n) === 'control');
    if (!hasControl) push({ ruleId: 'V19', level: 'warning', message: RULE_MESSAGES.V19(workflow.name || stageNameOf(workflow.stageIndex)) });
  }

  const order = FLOW_RULES.map((r) => r.id);
  return issues
    .map((issue, i) => ({ issue, i }))
    .sort((a, b) => order.indexOf(a.issue.ruleId) - order.indexOf(b.issue.ruleId) || a.i - b.i)
    .map(({ issue }) => issue);
}

/** Only the issues that block publishing. */
export const flowErrors = (issues: readonly FlowIssue[]): FlowIssue[] => issues.filter((i) => i.level === 'error');
