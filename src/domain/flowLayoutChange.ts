import type { S2PStageConnector, S2PStageNode, S2PStageWorkflow, S2PWorkflowVersion } from '../data/s2pStageWorkflows';
import type { LogDraft } from '../types/console';

/**
 * Kiran 14.4: "Free placement, hand-drawn connectors and auto-arrange change layout only; a version
 * that differs only in layout is saved without a case and logged as 'Layout changed'."
 *
 * Layout is where things sit and how they are drawn: a box's position and size (and its compact
 * look), a connector's sides, bend points, routing and label position. Everything else (titles,
 * roles, limits, which boxes exist and what connects to what) is a change of the flow itself.
 */

const NODE_LAYOUT_KEYS: readonly (keyof S2PStageNode)[] = ['x', 'y', 'w', 'h', 'compact'];
const CONNECTOR_LAYOUT_KEYS: readonly (keyof S2PStageConnector)[] = ['sourceSide', 'targetSide', 'bends', 'routing', 'labelAt'];

/** JSON with sorted keys and no undefined values, so key order and absent-versus-undefined do not count. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function without<T extends object>(o: T, keys: readonly (keyof T)[]): Partial<T> {
  const copy: Partial<T> = { ...o };
  for (const k of keys) delete copy[k];
  return copy;
}

/** A node with its layout taken out: two nodes with the same content mean the same step. */
export function nodeContent(node: S2PStageNode): string {
  return stable(without(node, NODE_LAYOUT_KEYS));
}

/** A connector with its layout taken out. */
export function connectorContent(connector: S2PStageConnector): string {
  return stable(without(connector, CONNECTOR_LAYOUT_KEYS));
}

function flowContent(w: S2PStageWorkflow): string {
  const rest = without(w, ['nodes', 'connectors']);
  const nodes = w.nodes.map(nodeContent).sort();
  const connectors = w.connectors.map(connectorContent).sort();
  return stable({ rest, nodes, connectors });
}

/**
 * True when `b` differs from `a` in layout only (or not at all): the same boxes with the same
 * content, the same connectors between the same boxes, in any order. Pure.
 */
export function isLayoutOnlyChange(a: S2PStageWorkflow, b: S2PStageWorkflow): boolean {
  return flowContent(a) === flowContent(b);
}

/** True when nothing at all changed, layout included. */
export function isSameFlow(a: S2PStageWorkflow, b: S2PStageWorkflow): boolean {
  const all = (w: S2PStageWorkflow) =>
    stable({ ...w, nodes: w.nodes.map(stable).sort(), connectors: w.connectors.map(stable).sort() });
  return all(a) === all(b);
}

/**
 * Kiran 14.4: a layout-only publish. The new version is in use at once, with no case, and the log
 * says "Layout changed". `inUse` are the stage workflows of the version in use.
 */
export function layoutOnlyPublish(args: {
  inUse: readonly S2PStageWorkflow[];
  latestVersion: number;
  stage: S2PStageWorkflow;
  person: { id: string; name: string; role?: string };
  savedAt: string;
  nowIso: string;
}): { version: S2PWorkflowVersion; log: LogDraft; banner: string } {
  const { inUse, latestVersion, stage, person, savedAt, nowIso } = args;
  const number = latestVersion + 1;
  const version: S2PWorkflowVersion = {
    version: number,
    savedBy: person.name,
    savedAt,
    stageIndex: stage.stageIndex,
    summary: `Layout changed: Source to Pay stage ${stage.stageIndex} (${stage.name}), by ${person.name}. Layout only, so no approval was needed.`,
    workflows: inUse.map((w) => (w.stageIndex === stage.stageIndex ? (JSON.parse(JSON.stringify(stage)) as S2PStageWorkflow) : w)),
  };
  const log: LogDraft = {
    id: `log-layout-changed-${stage.stageIndex}-${number}`,
    tab: 'Change history',
    at: nowIso,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: person.name,
    actorType: 'Person',
    ...(person.role ? { actorRole: person.role } : {}),
    actorPersonId: person.id,
    event: `Layout changed: ${person.name} rearranged the ${stage.name} stage of Source to Pay. Version ${number} is in use. Nothing but positions, sizes and connector shapes changed, so no approval was needed.`,
    outcome: 'Completed',
  };
  return {
    version,
    log,
    banner: `Layout saved as version ${number}. Only positions, sizes and connector shapes changed, so it needed no approval.`,
  };
}
