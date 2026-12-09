import { canConnect, CONNECT_MESSAGES, isDecisionCheckOrWait, type ConnectOptions } from '../../../data/flowConnectionRules';
import { outcomeOfConnector, outcomesOf } from '../../../data/flowObjects';
import type {
  S2PConnectorRouting,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
} from '../../../data/s2pStageWorkflows';
import type { Pt, Side } from './connectorPath';
import { newConnectorId } from './stageOps';
import { sourceSideOf, targetSideOf } from './flowMapping';
import { BOX_ESTIMATED_H, boxShape, boxWidth } from './boxGeometry';

/**
 * Pure connector edits for FE-03 (drawn by hand): connect from a side, re-attach either end,
 * bend points, label text and place, routing. Each returns a new stage, or the same stage when
 * nothing changes, so `editor.apply` makes one undo step per gesture. Whether an arrow may exist
 * is Ravi's `canConnect` (src/data/flowConnectionRules.ts); this file only adds the one fallback
 * below and writes the result into the model.
 */

/** The outcome a side dot stands for: a box with outcomes shows the first on its right, the second at the bottom, more on top. */
const OUTCOME_SIDES: readonly Side[] = ['right', 'bottom', 'top'];

export function outcomeForSide(node: S2PStageNode, side: Side | null | undefined): string | undefined {
  const outcomes = outcomesOf(node);
  if (outcomes.length < 2 || !side) return undefined;
  const i = OUTCOME_SIDES.indexOf(side);
  return i >= 0 ? outcomes[i] : undefined;
}

/** The labelled dots of a box ("Yes" on the right, "No" at the bottom), by side. */
export function sideTags(node: S2PStageNode): Partial<Record<Side, string>> {
  const outcomes = outcomesOf(node);
  const tags: Partial<Record<Side, string>> = {};
  if (outcomes.length < 2) return tags;
  OUTCOME_SIDES.forEach((side, i) => {
    if (outcomes[i]) tags[side] = outcomes[i];
  });
  return tags;
}

export type Verdict =
  | { ok: true; back: boolean; outcome?: string; label: string }
  | { ok: false; message: string };

export interface VerdictOptions extends Pick<ConnectOptions, 'isEnabled' | 'organisationName' | 'ignoreConnectorId'> {
  outcome?: string;
  /** Keep a re-attached connector a back arrow. */
  back?: boolean;
  informs?: boolean;
}

/**
 * May a connector go from `source` to `target`? Ravi's rules decide. One addition: an arrow that
 * would close a loop, drawn from a decision, a check or a wait, becomes a "goes back" arrow
 * (dashed) when the rules allow that, instead of being refused. [decide]
 */
export function connectVerdict(stage: S2PStageWorkflow, source: S2PStageNode, target: S2PStageNode, opts: VerdictOptions = {}): Verdict {
  const base: ConnectOptions = {
    isEnabled: opts.isEnabled,
    organisationName: opts.organisationName,
    ignoreConnectorId: opts.ignoreConnectorId,
    outcome: opts.outcome,
    back: opts.back,
    informs: opts.informs,
  };
  const first = canConnect(source, target, stage, base);
  if (first.ok) return { ok: true, back: Boolean(opts.back), outcome: first.outcome, label: first.label };
  if (!opts.back && !opts.informs && first.message === CONNECT_MESSAGES.loop && isDecisionCheckOrWait(source)) {
    const back = canConnect(source, target, stage, { ...base, back: true });
    if (back.ok) return { ok: true, back: true, outcome: back.outcome, label: back.label };
  }
  return { ok: false, message: first.message };
}

/** Verdicts for every other box, for the cobalt outline and dimming while a connector is drawn. */
export function connectVerdicts(
  stage: S2PStageWorkflow,
  fixedId: string,
  moving: 'target' | 'source',
  opts: VerdictOptions = {}
): Map<string, Verdict> {
  const fixed = stage.nodes.find((n) => n.id === fixedId);
  const out = new Map<string, Verdict>();
  if (!fixed) return out;
  for (const n of stage.nodes) {
    if (n.id === fixedId) continue;
    out.set(n.id, moving === 'target' ? connectVerdict(stage, fixed, n, opts) : connectVerdict(stage, n, fixed, { ...opts, outcome: undefined }));
  }
  return out;
}

/**
 * When the source itself can lead nowhere (an End, a box whose ways out are all taken), the
 * message to show instead of opening "Add next". Tested against a plain step.
 */
export function sourceRefusal(stage: S2PStageWorkflow, source: S2PStageNode, opts: VerdictOptions = {}): string | null {
  const probe: S2PStageNode = {
    id: '__probe__',
    code: '',
    stageIndex: stage.stageIndex,
    nodeKind: 'process',
    objectKind: 'person',
    title: 'Step',
    description: '',
    owner: '',
    slaHours: 0,
    x: 0,
    y: 0,
    live: false,
  };
  const v = connectVerdict({ ...stage, nodes: [...stage.nodes, probe] }, source, probe, opts);
  return v.ok ? null : v.message;
}

function branchFor(source: S2PStageNode, outcome: string | undefined): 'out' | 'yes' | 'no' {
  if (source.nodeKind !== 'decision' || outcome === undefined) return 'out';
  const i = outcomesOf(source).indexOf(outcome);
  return i === 0 ? 'yes' : i === 1 ? 'no' : 'out';
}

export interface AddConnectorRequest {
  sourceId: string;
  targetId: string;
  sourceSide: Side;
  targetSide: Side;
  routing: S2PConnectorRouting;
  verdict: Extract<Verdict, { ok: true }>;
}

/** Adds the connector a verdict allowed. The same connector drawn twice is not added again. */
export function addConnector(stage: S2PStageWorkflow, req: AddConnectorRequest): { stage: S2PStageWorkflow; connectorId: string | null } {
  const source = stage.nodes.find((n) => n.id === req.sourceId);
  if (!source || req.sourceId === req.targetId || !stage.nodes.some((n) => n.id === req.targetId)) return { stage, connectorId: null };
  const outcome = req.verdict.outcome;
  const branch = branchFor(source, outcome);
  const twin = stage.connectors.find(
    (c) =>
      c.sourceId === req.sourceId &&
      c.targetId === req.targetId &&
      (c.sourceBranch ?? 'out') === branch &&
      outcomeOfConnector(c, source) === outcome &&
      Boolean(c.dashed) === req.verdict.back
  );
  if (twin) return { stage, connectorId: twin.id };
  const connector: S2PStageConnector = {
    id: newConnectorId(),
    sourceId: req.sourceId,
    targetId: req.targetId,
    sourceBranch: branch,
    label: req.verdict.label,
    dashed: req.verdict.back,
    sourceSide: req.sourceSide,
    targetSide: req.targetSide,
  };
  if (outcome !== undefined && branch === 'out') connector.outcome = outcome;
  if (req.routing !== 'curved') connector.routing = req.routing;
  return { stage: { ...stage, connectors: [...stage.connectors, connector] }, connectorId: connector.id };
}

function patch(stage: S2PStageWorkflow, id: string, fn: (c: S2PStageConnector) => S2PStageConnector): S2PStageWorkflow {
  let changed = false;
  const connectors = stage.connectors.map((c) => {
    if (c.id !== id) return c;
    const next = fn(c);
    if (next !== c) changed = true;
    return next;
  });
  return changed ? { ...stage, connectors } : stage;
}

function without<K extends keyof S2PStageConnector>(c: S2PStageConnector, ...keys: K[]): S2PStageConnector {
  const copy = { ...c };
  for (const k of keys) delete copy[k];
  return copy;
}

/**
 * Moves one end of a connector to another box or side. Moving the source to another box takes
 * that box's outcome (and label) from the verdict.
 */
export function reattachConnector(
  stage: S2PStageWorkflow,
  connectorId: string,
  end: 'source' | 'target',
  nodeId: string,
  side: Side,
  verdict: Extract<Verdict, { ok: true }>
): S2PStageWorkflow {
  return patch(stage, connectorId, (c) => {
    if (end === 'target') {
      if (c.targetId === nodeId && c.targetSide === side) return c;
      return { ...c, targetId: nodeId, targetSide: side, dashed: verdict.back };
    }
    if (c.sourceId === nodeId) return c.sourceSide === side ? c : { ...c, sourceSide: side };
    const oldSource = stage.nodes.find((n) => n.id === c.sourceId);
    const newSource = stage.nodes.find((n) => n.id === nodeId);
    if (!newSource) return c;
    const hadOutcomeLabel = oldSource ? outcomeOfConnector(c, oldSource) !== undefined : false;
    const branch = branchFor(newSource, verdict.outcome);
    let next: S2PStageConnector = without({ ...c, sourceId: nodeId, sourceSide: side, sourceBranch: branch, dashed: verdict.back }, 'outcome');
    if (verdict.outcome !== undefined && branch === 'out') next = { ...next, outcome: verdict.outcome };
    next.label = verdict.label || (hadOutcomeLabel ? '' : c.label);
    return next;
  });
}

/** Bend points, rounded to whole canvas units. An empty list removes the field. */
export function setBends(stage: S2PStageWorkflow, connectorId: string, bends: readonly Pt[]): S2PStageWorkflow {
  const rounded = bends.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y) }));
  return patch(stage, connectorId, (c) => {
    const before = c.bends ?? [];
    if (before.length === rounded.length && before.every((b, i) => b.x === rounded[i].x && b.y === rounded[i].y)) return c;
    return rounded.length ? { ...c, bends: rounded } : without(c, 'bends');
  });
}

export function insertBend(bends: readonly Pt[], at: number, p: Pt): Pt[] {
  const next = [...bends];
  next.splice(Math.max(0, Math.min(at, next.length)), 0, p);
  return next;
}

export function moveBend(bends: readonly Pt[], index: number, p: Pt): Pt[] {
  return bends.map((b, i) => (i === index ? p : b));
}

export function removeBend(bends: readonly Pt[], index: number): Pt[] {
  return bends.filter((_, i) => i !== index);
}

/** "Straighten": removes every bend point. */
export function straighten(stage: S2PStageWorkflow, connectorId: string): S2PStageWorkflow {
  return setBends(stage, connectorId, []);
}

/** The label typed on the line. Spaces around are trimmed; an empty label means no label. */
export function setConnectorLabel(stage: S2PStageWorkflow, connectorId: string, label: string): S2PStageWorkflow {
  const text = label.trim();
  return patch(stage, connectorId, (c) => (c.label === text ? c : { ...c, label: text }));
}

/** Where the label sits along the line, 0 to 1. The middle removes the field. */
export function setLabelAt(stage: S2PStageWorkflow, connectorId: string, at: number): S2PStageWorkflow {
  const t = Math.round(Math.max(0.04, Math.min(0.96, at)) * 1000) / 1000;
  return patch(stage, connectorId, (c) => {
    const current = c.labelAt ?? 0.5;
    if (Math.abs(current - t) < 0.001) return c;
    return Math.abs(t - 0.5) < 0.001 ? without(c, 'labelAt') : { ...c, labelAt: t };
  });
}

/** One connector's routing. "Curved", the default, removes the field. */
export function setRouting(stage: S2PStageWorkflow, connectorId: string, routing: S2PConnectorRouting): S2PStageWorkflow {
  return patch(stage, connectorId, (c) => {
    if ((c.routing ?? 'curved') === routing) return c;
    return routing === 'curved' ? without(c, 'routing') : { ...c, routing };
  });
}

/**
 * Where a connector sits along its box's side when several connectors share that side: an index
 * from the middle (0 alone; -0.5 and 0.5 for two; -1, 0, 1 for three), ordered by where their
 * other ends are, so they fan out without crossing. The pointed ends of a decision and the round
 * ends of a pill keep every connector at the tip.
 */
export function sideSlot(stage: S2PStageWorkflow, connectorId: string, end: 'source' | 'target'): { slot: number; count: number } {
  const none = { slot: 0, count: 1 };
  const c = stage.connectors.find((x) => x.id === connectorId);
  if (!c) return none;
  const nodeId = end === 'source' ? c.sourceId : c.targetId;
  const side = end === 'source' ? sourceSideOf(c) : targetSideOf(c);
  const node = stage.nodes.find((n) => n.id === nodeId);
  if (!node) return none;
  const shape = boxShape(node);
  if ((side === 'left' || side === 'right') && shape !== 'rect') return none;
  const byId = new Map(stage.nodes.map((n) => [n.id, n]));
  const along = side === 'top' || side === 'bottom' ? 'x' : 'y';
  const entries: { id: string; key: number }[] = [];
  for (const x of stage.connectors) {
    const atSource = x.sourceId === nodeId && sourceSideOf(x) === side;
    const atTarget = x.targetId === nodeId && targetSideOf(x) === side;
    if (!atSource && !atTarget) continue;
    const other = byId.get(atSource ? x.targetId : x.sourceId);
    if (!other || !byId.has(x.sourceId) || !byId.has(x.targetId)) continue;
    const key = along === 'x' ? other.x + boxWidth(other) / 2 : other.y + (other.h ?? BOX_ESTIMATED_H) / 2;
    entries.push({ id: `${x.id}:${atSource ? 's' : 't'}`, key });
  }
  if (entries.length < 2) return none;
  entries.sort((a, b) => a.key - b.key || (a.id < b.id ? -1 : 1));
  const i = entries.findIndex((e) => e.id === `${connectorId}:${end === 'source' ? 's' : 't'}`);
  return i < 0 ? none : { slot: i - (entries.length - 1) / 2, count: entries.length };
}
