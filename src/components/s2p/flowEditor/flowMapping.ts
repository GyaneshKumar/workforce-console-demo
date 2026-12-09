import type { Edge, Node } from '@xyflow/react';
import type {
  S2PBoxSide,
  S2PConnectorRouting,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
} from '../../../data/s2pStageWorkflows';
import { BOX_ESTIMATED_H, boxWidth } from './boxGeometry';
import type { Rect } from './alignmentGuides';
import type { FlowSelection } from './editorStore';

/**
 * The model (S2PStageWorkflow) to React Flow and back. React Flow never owns the data: the canvas
 * renders these, and every finished gesture writes back to the model through the editor store.
 */

export interface BoxData extends Record<string, unknown> {
  node: S2PStageNode;
  /** Least height in canvas units: `node.h`, or the live height while resizing. */
  minH?: number;
  errors?: string[];
  editingTitle: boolean;
  /** Alt+drag: the box left behind while its copy is dragged out. */
  ghost?: boolean;
}
export type BoxNode = Node<BoxData, 'box'>;

export interface ConnectorData extends Record<string, unknown> {
  connector: S2PStageConnector;
  routing: S2PConnectorRouting;
  /** FE-02: an object dragged over this connector will be inserted into it. */
  insertTarget: boolean;
}
export type ConnectorEdge = Edge<ConnectorData, 'connector'>;

export const GHOST_PREFIX = 'ghost:';
export const SIDES: S2PBoxSide[] = ['top', 'right', 'bottom', 'left'];

/** A connector with no side set leaves on the right, a decision's "No" leaves at the bottom. */
export function sourceSideOf(c: S2PStageConnector): S2PBoxSide {
  if (c.sourceSide) return c.sourceSide;
  return c.sourceBranch === 'no' ? 'bottom' : 'right';
}

export function targetSideOf(c: S2PStageConnector): S2PBoxSide {
  return c.targetSide ?? 'left';
}

function kindWord(node: S2PStageNode): string {
  if (node.nodeKind === 'decision') return 'decision';
  if (node.nodeKind === 'approval') return 'approval';
  if (node.nodeKind === 'invoke-digital') return 'digital employee step';
  return 'process step';
}

export function boxAriaLabel(node: S2PStageNode): string {
  return `Step ${node.code}, ${node.title}, ${kindWord(node)}`;
}

/** Re-uses a box's data object while nothing it shows has changed, so unchanged boxes do not re-render. */
export class BoxDataCache {
  private cache = new Map<string, BoxData>();

  get(node: S2PStageNode, errors: string[] | undefined, editingTitle: boolean): BoxData {
    const prev = this.cache.get(node.id);
    if (prev && prev.node === node && prev.errors === errors && prev.editingTitle === editingTitle && !prev.ghost) {
      return prev;
    }
    const data: BoxData = { node, minH: node.h, errors, editingTitle };
    this.cache.set(node.id, data);
    return data;
  }
}

export function stageToNodes(
  stage: S2PStageWorkflow,
  selection: FlowSelection,
  nodeErrors: Record<string, string[]>,
  editingTitleId: string | null,
  cache: BoxDataCache
): BoxNode[] {
  const selected = new Set(selection.nodeIds);
  return stage.nodes.map((node) => ({
    id: node.id,
    type: 'box',
    position: { x: node.x, y: node.y },
    width: boxWidth(node),
    selected: selected.has(node.id),
    ariaLabel: boxAriaLabel(node),
    data: cache.get(node, nodeErrors[node.id], editingTitleId === node.id),
  }));
}

export function stageToEdges(
  stage: S2PStageWorkflow,
  selection: FlowSelection,
  insertEdgeId: string | null
): ConnectorEdge[] {
  const selected = new Set(selection.connectorIds);
  const titles = new Map(stage.nodes.map((n) => [n.id, n.title]));
  return stage.connectors
    .filter((c) => titles.has(c.sourceId) && titles.has(c.targetId))
    .map((c) => ({
      id: c.id,
      type: 'connector',
      source: c.sourceId,
      target: c.targetId,
      sourceHandle: sourceSideOf(c),
      targetHandle: targetSideOf(c),
      selected: selected.has(c.id),
      ariaLabel: `Connector from ${titles.get(c.sourceId)} to ${titles.get(c.targetId)}${c.label ? `, ${c.label}` : ''}`,
      interactionWidth: 12,
      data: { connector: c, routing: c.routing ?? 'curved', insertTarget: c.id === insertEdgeId },
    }));
}

/** A box's rectangle in canvas units, from what React Flow measured. */
export function nodeRect(n: Pick<BoxNode, 'position' | 'measured' | 'width'>): Rect {
  return {
    x: n.position.x,
    y: n.position.y,
    w: n.measured?.width ?? n.width ?? 216,
    h: n.measured?.height ?? BOX_ESTIMATED_H,
  };
}
