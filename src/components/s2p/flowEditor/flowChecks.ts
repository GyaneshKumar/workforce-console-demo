import { checkFlow, type FlowCheckContext, type FlowIssue } from '../../../data/flowRules';
import { allFlowObjects, employeeOfNode, objectKindOf } from '../../../data/flowObjects';
import { missingFieldsMessage, missingNeededFields } from './requiredFields';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { connectorContent, nodeContent } from '../../../domain/flowLayoutChange';

/**
 * FE-05 "Things to fix" and FE-06: what the editor shows for a draft stage. Pure.
 *
 * - Rohan 15.3 rules (`checkFlow`) run on the draft.
 * - A step whose digital employee is live in the catalogue and not enabled for the organisation is
 *   an error with Sofia's wording ("Step 5.2 uses the Exceptions analyst, which is not enabled.")
 *   and the fixes "Choose another" and "Change to a manual step" (Iris FE-06). A live one that is
 *   enabled and not assigned to any role is an error too (Kiran 14.4).
 * - Lead's ruling: an error already present, unchanged, in the published version is listed under
 *   "Already in the published version" as a warning and does not block publishing. Anything new or
 *   changed blocks. A step whose digital employee is not enabled always blocks: that comes from
 *   the organisation's switch, not from the flow, and FE-06 says it blocks publish. [decide]
 * - QA polish: a box made from "Objects" whose role, system, limit or time limit is still empty is
 *   an error in plain words ("5.5 Check the bank letter needs a role. Set it in Properties."),
 *   rule id `F1`.
 */

/** A box made from "Objects" that still needs fields (requiredFields.ts). */
export const MISSING_FIELDS_RULE = 'F1';

/** Sofia's `flowStepEnablementProblems` shape, read for one stage. */
export interface StepEnablementProblem {
  code: string;
  employeeId: string;
  kind: 'not-enabled' | 'not-assigned';
  message: string;
}

export interface FlowChecksContext extends FlowCheckContext {
  /** Sofia's check of the stage's digital employee steps (src/workspace/enabledEmployees.ts). */
  enablementProblems?: (workflow: S2PStageWorkflow) => StepEnablementProblem[];
}

export type IssueSection = 'fix' | 'warning' | 'published';

export interface CheckedIssue extends FlowIssue {
  key: string;
  /** Where the list shows it: blocking errors, warnings, or already in the published version. */
  section: IssueSection;
  /** Set on a step whose digital employee is not enabled: offers "Choose another" and "Change to a manual step". */
  notEnabled?: { employeeId: string; name: string };
}

export interface FlowCheckResult {
  issues: CheckedIssue[];
  /** Errors that block publishing. */
  blocking: CheckedIssue[];
  warnings: CheckedIssue[];
  inPublished: CheckedIssue[];
  /** Blocking error messages per box: the red outline and badge. */
  nodeErrors: Record<string, string[]>;
  /** Warning messages per box (warnings and old problems): the amber outline and badge. */
  nodeWarnings: Record<string, string[]>;
  connectorLevels: Record<string, 'error' | 'warning'>;
  /** The messages per connector (errors first): the connector's badge, as a box's. */
  connectorMessages: Record<string, string[]>;
  /** Boxes whose digital employee is not enabled: the amber band "Not enabled · this step will not run". */
  notEnabledNodeIds: string[];
}

export const EMPTY_CHECK_RESULT: FlowCheckResult = {
  issues: [],
  blocking: [],
  warnings: [],
  inPublished: [],
  nodeErrors: {},
  nodeWarnings: {},
  connectorLevels: {},
  connectorMessages: {},
  notEnabledNodeIds: [],
};

const issueKey = (i: FlowIssue) => `${i.ruleId}|${i.nodeId ?? ''}|${i.connectorId ?? ''}|${i.message}`;

/** True when the object the issue points at is the same, layout aside, in both versions. */
function unchangedTarget(issue: FlowIssue, draft: S2PStageWorkflow, published: S2PStageWorkflow): boolean {
  if (issue.nodeId) {
    const a = draft.nodes.find((n) => n.id === issue.nodeId);
    const b = published.nodes.find((n) => n.id === issue.nodeId);
    return Boolean(a && b && nodeContent(a) === nodeContent(b));
  }
  if (issue.connectorId) {
    const a = draft.connectors.find((c) => c.id === issue.connectorId);
    const b = published.connectors.find((c) => c.id === issue.connectorId);
    return Boolean(a && b && connectorContent(a) === connectorContent(b));
  }
  return true;
}

/**
 * The rule list says some things twice: a decision with no arrow for "approved" also "leads
 * nowhere". The "leads nowhere" (V2) of a box that already has a missing-outcome error (V7) is
 * left out, so the chip counts each thing to do once (lead review, 9 December). Likewise a box
 * with no connector at all "is not connected" (V3) and does not also "lead nowhere" (V2):
 * connecting it is one thing to do (fix round 3: one new box without a role showed 3 things).
 */
export function withoutRepeats(issues: FlowIssue[], workflow?: Pick<S2PStageWorkflow, 'connectors'>): FlowIssue[] {
  const missingOutcome = new Set(issues.filter((i) => i.ruleId === 'V7' && i.level === 'error' && i.nodeId).map((i) => i.nodeId));
  const loose = new Set(
    issues
      .filter((i) => i.ruleId === 'V3' && i.level === 'error' && i.nodeId)
      .map((i) => i.nodeId)
      .filter((id) => workflow && !workflow.connectors.some((c) => c.sourceId === id || c.targetId === id))
  );
  return issues.filter((i) => !(i.ruleId === 'V2' && i.nodeId && (missingOutcome.has(i.nodeId) || loose.has(i.nodeId))));
}

/** The issues of one stage with the enablement problems folded in. */
function stageIssues(workflow: S2PStageWorkflow, ctx: FlowChecksContext): { issues: FlowIssue[]; notEnabled: Map<string, { employeeId: string; name: string }> } {
  const issues = withoutRepeats(checkFlow(workflow, ctx), workflow);
  if (workflow.nodes.some((n) => n.objectId)) {
    const objects = new Map(allFlowObjects({ ...ctx, workflow }).map((o) => [o.id, o]));
    for (const node of workflow.nodes) {
      const missing = node.objectId ? missingNeededFields(node, objects.get(node.objectId)) : [];
      if (missing.length) issues.push({ ruleId: MISSING_FIELDS_RULE, level: 'error', message: missingFieldsMessage(node, missing), nodeId: node.id });
    }
  }
  const notEnabled = new Map<string, { employeeId: string; name: string }>();
  const problems = ctx.enablementProblems?.(workflow) ?? [];
  for (const p of problems) {
    const node = workflow.nodes.find((n) => n.code === p.code && objectKindOf(n) === 'digital') ?? workflow.nodes.find((n) => n.code === p.code);
    if (!node) continue;
    // Sofia's wording replaces the rule's shorter one on the same box.
    for (let i = issues.length - 1; i >= 0; i -= 1) {
      if (issues[i].ruleId === 'V11' && issues[i].nodeId === node.id) issues.splice(i, 1);
    }
    issues.push({ ruleId: 'V11', level: 'error', message: p.message, nodeId: node.id });
    if (p.kind === 'not-enabled') {
      notEnabled.set(node.id, { employeeId: p.employeeId, name: employeeOfNode(node)?.name ?? node.digitalEmployee ?? '' });
    }
  }
  return { issues, notEnabled };
}

export function runFlowChecks(draft: S2PStageWorkflow, published: S2PStageWorkflow | undefined, ctx: FlowChecksContext): FlowCheckResult {
  const { issues, notEnabled } = stageIssues(draft, ctx);
  const publishedKeys = new Set(published ? stageIssues(published, ctx).issues.filter((i) => i.level === 'error').map(issueKey) : []);

  const checked: CheckedIssue[] = issues.map((issue) => {
    const key = issueKey(issue);
    const ne = issue.nodeId ? notEnabled.get(issue.nodeId) : undefined;
    let section: IssueSection = issue.level === 'error' ? 'fix' : 'warning';
    if (section === 'fix' && !ne && published && publishedKeys.has(key) && unchangedTarget(issue, draft, published)) section = 'published';
    return { ...issue, key, section, ...(ne && issue.ruleId === 'V11' ? { notEnabled: ne } : {}) };
  });

  const nodeErrors: Record<string, string[]> = {};
  const nodeWarnings: Record<string, string[]> = {};
  const connectorLevels: Record<string, 'error' | 'warning'> = {};
  const connectorMessages: Record<string, string[]> = {};
  for (const i of [...checked].sort((a, b) => Number(b.section === 'fix') - Number(a.section === 'fix'))) {
    const blocking = i.section === 'fix';
    if (i.nodeId) {
      const into = blocking ? nodeErrors : nodeWarnings;
      (into[i.nodeId] ??= []).push(i.message);
    }
    if (i.connectorId) {
      (connectorMessages[i.connectorId] ??= []).push(i.message);
      if (blocking) connectorLevels[i.connectorId] = 'error';
      else if (!connectorLevels[i.connectorId]) connectorLevels[i.connectorId] = 'warning';
    }
  }
  return {
    issues: checked,
    blocking: checked.filter((i) => i.section === 'fix'),
    warnings: checked.filter((i) => i.section === 'warning'),
    inPublished: checked.filter((i) => i.section === 'published'),
    nodeErrors,
    nodeWarnings,
    connectorLevels,
    connectorMessages,
    notEnabledNodeIds: [...notEnabled.keys()],
  };
}

/** "2 things to fix", "1 thing to fix". */
export const thingsToFixLabel = (n: number): string => (n === 1 ? '1 thing to fix' : `${n} things to fix`);

/** The Publish tooltip while errors remain: "Fix 2 things first". */
export const fixFirstLabel = (n: number): string => (n === 1 ? 'Fix 1 thing first' : `Fix ${n} things first`);
