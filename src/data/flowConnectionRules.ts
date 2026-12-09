/**
 * What an arrow means and which arrows may be drawn (Rohan 15.2). How arrows look is Iris's
 * (FE-03); this file only answers "may this arrow exist, and what is it?".
 */
import { hasMayDoAloneLimit, reachableFrom, reachingTo, type GraphArrow } from './flowGraphChecks';
import {
  arrowLimitsOf,
  caseTypeOf,
  DEFAULT_ORGANISATION_NAME,
  employeeOfNode,
  holdsObject,
  objectKindName,
  objectKindOf,
  outcomeOfConnector,
  outcomesOf,
  peopleOnlyActionOf,
  stepName,
  systemActionOf,
  systemKindOf,
} from './flowObjects';
import type { S2PStageConnector, S2PStageNode, S2PStageWorkflow } from './s2pStageWorkflows';

/** Rohan 15.2: the four arrow meanings. */
export type ArrowMeaning = 'forward' | 'back' | 'outcome' | 'informs';

export interface ArrowMeaningInfo {
  id: ArrowMeaning;
  name: string;
  line: 'solid' | 'dashed' | 'dotted';
  meaning: string;
}

export const ARROW_MEANINGS: Readonly<Record<ArrowMeaning, ArrowMeaningInfo>> = {
  forward: { id: 'forward', name: 'Forward', line: 'solid', meaning: 'The item moves on' },
  back: { id: 'back', name: 'Back', line: 'dashed', meaning: 'The item returns to an earlier step' },
  outcome: { id: 'outcome', name: 'Outcome', line: 'solid', meaning: 'Leaves a decision, a check or a wait by one of its outcomes' },
  informs: { id: 'informs', name: 'Informs', line: 'dotted', meaning: 'Leads only to "Inform a role" or "Note". Never carries the item' },
};

/**
 * Refusal messages, shown beside the pointer for two seconds and written for someone drawing
 * their first arrow: each says what is wrong in this case and, where there is one, what to do.
 * The meaning is Rohan 15.2's; the four of his that name a rule (payment file, ERP write, own
 * case, not enabled) are his words. Start and End are split into two messages so each says the
 * case at hand (Iris wins on wording). An arrow that would close a loop from a decision, a
 * check or a wait is not refused: it becomes a return arrow (connectorOps.connectVerdict).
 */
export const CONNECT_MESSAGES = {
  start: 'Start has no way in.',
  end: 'An End cannot lead anywhere.',
  paymentFile: 'A payment file can be sent only after a person releases the run.',
  erpWrite: 'This write has no approval and no limit before it.',
  ownCase: 'A digital employee cannot decide a case it raised.',
  notEnabled: (name: string, org: string) => `${name} is not enabled for ${org}.`,
  // The rest are not in Rohan 15.2: same tone, marked [decide] in the hand-off.
  duplicate: 'These two are already connected.',
  self: 'A step cannot lead to itself.',
  noWayIn: (name: string) => `${name} has no way in.`,
  noWayOut: (name: string) => `${name} cannot lead anywhere.`,
  noteInforms: 'A note cannot carry the work. Only a dotted informs arrow may lead to it.',
  informsTarget: 'A dotted informs arrow can lead only to Inform a role or a Note.',
  backSource: 'Only a decision, a check or a wait can return work to an earlier step.',
  loop: 'This would make a loop. Only a decision, a check or a wait can return work to an earlier step.',
  notAnOutcome: (outcome: string, step: string) => `'${outcome}' is not an outcome of ${step}.`,
  outcomeTaken: (step: string, outcome: string) => `${step} already has an arrow for '${outcome}'. Drag that arrow's end to change where it goes.`,
  allOutcomesTaken: (step: string) => `Every outcome of ${step} already has an arrow. Drag one of their ends to change where it goes.`,
  outFull: (step: string) => `${step} already leads somewhere. Drag that arrow's end to change where it goes.`,
  inFull: (step: string) => `${step} already has an arrow coming in.`,
  secondApprovalSource: 'A second approval can only follow a Decision by a person.',
  digitalSecondOut: 'A digital employee step can have a second arrow only to a Decision by a person, who decides what it raises.',
} as const;

export interface ConnectOptions {
  /** Draw it as a back arrow (dashed). */
  back?: boolean;
  /** Draw it as an informs arrow (dotted). */
  informs?: boolean;
  /** The outcome of the source it leaves by. Left out: the first outcome without an arrow. */
  outcome?: string;
  /** Sofia's enabled state; left out, no digital employee is refused for it. */
  isEnabled?: (employeeId: string) => boolean;
  organisationName?: string;
  /** When re-attaching an arrow: the arrow being moved, left out of every count. */
  ignoreConnectorId?: string;
}

export type ConnectResult =
  | { ok: true; meaning: ArrowMeaning; outcome?: string; label: string }
  | { ok: false; message: string };

/** An arrow that carries the item forward: not back, not informs. */
export const isForwardArrow = (c: S2PStageConnector): boolean => !c.dashed && !c.informs;

/** True for an object that may start a back arrow and that leaves by outcomes. */
export function isDecisionCheckOrWait(node: S2PStageNode): boolean {
  return (
    node.nodeKind === 'approval' ||
    node.nodeKind === 'decision' ||
    node.nodeKind === 'check' ||
    (node.nodeKind === 'wait' && objectKindOf(node) !== 'time-limit' && objectKindOf(node) !== 'schedule') ||
    outcomesOf(node).length > 0
  );
}

/** A decision by a person, or a second approval (a person decides; a seeded step may hold one inside). */
export function isPersonDecision(node: S2PStageNode): boolean {
  return objectKindOf(node) !== 'digital' && (holdsObject(node, 'approval-gate') || holdsObject(node, 'second-approval'));
}

export const isErpWrite = (node: S2PStageNode): boolean =>
  objectKindOf(node) === 'system' && (systemKindOf(node) ?? '').toLowerCase() === 'erp' && systemActionOf(node) === 'write';

export const isPaymentFileSend = (node: S2PStageNode): boolean => objectKindOf(node) === 'system' && systemActionOf(node) === 'send-payment-file';

/** A digital employee step with a "May do alone" limit. */
export function hasDigitalLimit(node: S2PStageNode): boolean {
  if (objectKindOf(node) !== 'digital') return false;
  const limit = node.mayDoAlone ?? (node.objectKind ? undefined : node.authorityDetail);
  return hasMayDoAloneLimit(limit);
}

/** What an existing arrow means. */
export function arrowMeaningOf(c: S2PStageConnector, workflow: S2PStageWorkflow): ArrowMeaning {
  if (c.informs) return 'informs';
  const source = workflow.nodes.find((n) => n.id === c.sourceId);
  if (source && outcomesOf(source).length > 0 && outcomeOfConnector(c, source) !== undefined) return 'outcome';
  return c.dashed ? 'back' : 'forward';
}

const arrowsOf = (connectors: readonly S2PStageConnector[]): GraphArrow[] =>
  connectors.map((c) => ({ id: c.id, source: c.sourceId, target: c.targetId }));

/** Forward arrows of the workflow as graph arrows. */
export const forwardArrows = (workflow: S2PStageWorkflow, ignoreId?: string): GraphArrow[] =>
  arrowsOf(workflow.connectors.filter((c) => isForwardArrow(c) && c.id !== ignoreId));

/** Every node before this one along forward arrows. */
export function nodesBefore(nodeId: string, workflow: S2PStageWorkflow, ignoreId?: string): S2PStageNode[] {
  const ids = reachingTo(nodeId, forwardArrows(workflow, ignoreId));
  return workflow.nodes.filter((n) => ids.has(n.id));
}

/** True when a payment run release decision by a person is this node, or (for a second approval) right before it. */
function isPaymentReleaseDecision(node: S2PStageNode, workflow: S2PStageWorkflow): boolean {
  if (!isPersonDecision(node)) return false;
  const releases = (n: S2PStageNode) => caseTypeOf(n) === 'payment-run-release' || peopleOnlyActionOf(n) === 'payment-run-release';
  if (releases(node)) return true;
  if (objectKindOf(node) !== 'second-approval') return false;
  const into = workflow.connectors.filter((c) => c.targetId === node.id && isForwardArrow(c));
  return into.some((c) => {
    const from = workflow.nodes.find((n) => n.id === c.sourceId);
    return Boolean(from && isPersonDecision(from) && releases(from));
  });
}

/**
 * May an arrow go from `source` to `target`? Returns what it would be, or the exact message to
 * show beside the pointer (Rohan 15.2, Iris FE-03).
 */
export function canConnect(source: S2PStageNode, target: S2PStageNode, workflow: S2PStageWorkflow, opts: ConnectOptions = {}): ConnectResult {
  const org = opts.organisationName ?? DEFAULT_ORGANISATION_NAME;
  const sourceKind = objectKindOf(source);
  const targetKind = objectKindOf(target);
  const existing = workflow.connectors.filter((c) => c.id !== opts.ignoreConnectorId);
  const sourceName = stepName(source);

  if (sourceKind === 'end') return { ok: false, message: CONNECT_MESSAGES.end };
  if (targetKind === 'start') return { ok: false, message: CONNECT_MESSAGES.start };
  if (source.id === target.id) return { ok: false, message: CONNECT_MESSAGES.self };
  // The same two boxes, the same way round: one arrow is enough (never refused silently). Checked
  // after an outcome asked for by name, whose own message says more.
  const duplicate = existing.some((c) => c.sourceId === source.id && c.targetId === target.id);

  // An arrow from a disabled digital employee (Rohan 15.2, Kiran 14.4).
  if (sourceKind === 'digital' && opts.isEnabled) {
    const employee = employeeOfNode(source);
    if (employee && (employee.state !== 'Live' || !opts.isEnabled(employee.id))) {
      return { ok: false, message: CONNECT_MESSAGES.notEnabled(employee.name, org) };
    }
  }

  // Objects that take no arrows on that side.
  const sourceLimits = arrowLimitsOf(source);
  const targetLimits = arrowLimitsOf(target);
  if (sourceLimits && sourceLimits.out.max === 0) return { ok: false, message: CONNECT_MESSAGES.noWayOut(objectKindName(sourceKind)) };
  if (targetKind === 'note' && !opts.informs) return { ok: false, message: CONNECT_MESSAGES.noteInforms };
  if (targetLimits && targetLimits.in.max === 0 && targetKind !== 'note') {
    return { ok: false, message: CONNECT_MESSAGES.noWayIn(objectKindName(targetKind)) };
  }

  // Informs (dotted): only to "Inform a role" or a "Note"; it never carries the item.
  if (opts.informs) {
    if (targetKind !== 'inform' && targetKind !== 'note') return { ok: false, message: CONNECT_MESSAGES.informsTarget };
    return { ok: true, meaning: 'informs', label: '' };
  }

  // Back (dashed): from a decision, a check or a wait.
  if (opts.back && !isDecisionCheckOrWait(source)) return { ok: false, message: CONNECT_MESSAGES.backSource };

  // Outcome: the label comes from the source's outcome list; each outcome takes one arrow.
  const outcomes = outcomesOf(source);
  let outcome: string | undefined;
  if (outcomes.length > 0) {
    const taken = new Set(
      existing.filter((c) => c.sourceId === source.id && !c.informs).map((c) => outcomeOfConnector(c, source)).filter((o): o is string => Boolean(o))
    );
    if (opts.outcome !== undefined) {
      if (!outcomes.includes(opts.outcome)) return { ok: false, message: CONNECT_MESSAGES.notAnOutcome(opts.outcome, sourceName) };
      if (taken.has(opts.outcome)) return { ok: false, message: CONNECT_MESSAGES.outcomeTaken(sourceName, opts.outcome) };
      outcome = opts.outcome;
    } else {
      outcome = outcomes.find((o) => !taken.has(o));
      if (!outcome) return { ok: false, message: CONNECT_MESSAGES.allOutcomesTaken(sourceName) };
      if (duplicate) return { ok: false, message: CONNECT_MESSAGES.duplicate };
    }
  } else if (duplicate) {
    return { ok: false, message: CONNECT_MESSAGES.duplicate };
  } else if (sourceLimits?.out.max != null) {
    const out = existing.filter((c) => c.sourceId === source.id && !c.informs).length;
    if (out >= sourceLimits.out.max) return { ok: false, message: CONNECT_MESSAGES.outFull(sourceName) };
    // A digital employee's second arrow is the one to the person who decides what it raises.
    if (sourceKind === 'digital' && out === 1 && !isPersonDecision(target)) return { ok: false, message: CONNECT_MESSAGES.digitalSecondOut };
  }

  if (duplicate) return { ok: false, message: CONNECT_MESSAGES.duplicate };

  // A digital employee never takes the "approved" side of a case: a person decides it.
  const requested = (opts.outcome ?? outcome ?? '').trim().toLowerCase();
  if (sourceKind === 'digital' && requested === 'approved') return { ok: false, message: CONNECT_MESSAGES.ownCase };

  if (targetLimits?.in.max != null) {
    const into = existing.filter((c) => c.targetId === target.id && isForwardArrow(c)).length;
    if (!opts.back && into >= targetLimits.in.max) return { ok: false, message: CONNECT_MESSAGES.inFull(stepName(target)) };
  }
  if (targetKind === 'second-approval' && !opts.back && !isPersonDecision(source)) {
    return { ok: false, message: CONNECT_MESSAGES.secondApprovalSource };
  }

  if (!opts.back) {
    // "Bank: send payment file" only right after a person releases the run, on its "approved" side.
    if (isPaymentFileSend(target)) {
      const approvedSide = !outcome || outcome.toLowerCase() === 'approved';
      if (!isPaymentReleaseDecision(source, workflow) || !approvedSide) return { ok: false, message: CONNECT_MESSAGES.paymentFile };
    }
    // "ERP: write" needs a decision by a person or a "May do alone" limit on the path before it.
    if (isErpWrite(target)) {
      const before = [source, ...nodesBefore(source.id, workflow, opts.ignoreConnectorId)];
      if (!before.some((n) => isPersonDecision(n) || hasDigitalLimit(n))) return { ok: false, message: CONNECT_MESSAGES.erpWrite };
    }
    // Forward arrows never form a loop.
    const reached = reachableFrom([target.id], forwardArrows(workflow, opts.ignoreConnectorId));
    if (reached.has(source.id)) return { ok: false, message: CONNECT_MESSAGES.loop };
  }

  const meaning: ArrowMeaning = outcome !== undefined ? 'outcome' : opts.back ? 'back' : 'forward';
  return { ok: true, meaning, outcome, label: outcome ?? '' };
}
