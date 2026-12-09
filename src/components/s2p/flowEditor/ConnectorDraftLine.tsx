import React, { useEffect, useMemo } from 'react';
import { ViewportPortal, useReactFlow, useStore, type ConnectionLineComponentProps } from '@xyflow/react';
import { useEditorState } from './editorStore';
import { useFlowEditorContext } from './editorContext';
import { connectorGeometry, sidePoint, type Box, type Pt, type Side } from './connectorPath';
import { findEndTarget, shapedBox, internalBox, ARROW_MARKER_ACTIVE_ID, ARROW_MARKER_MUTED_ID } from './FlowConnectorEdge';
import { useConnectorUi, useConnectorUiState } from './connectorUi';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import type { S2PConnectorRouting } from '../../../data/s2pStageWorkflows';

/**
 * The line that follows the pointer while a connector is drawn from a side dot (FE-03). Over a
 * box, or within 24 px of one that can take it, it snaps to the side nearest the pointer and
 * shows where it will attach; cobalt when the box can take it, grey when it cannot; over empty
 * canvas it ends at the pointer.
 */
export const ConnectorDraftLine: React.FC<ConnectionLineComponentProps<BoxNode>> = ({
  fromNode,
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  toNode,
  toHandle,
}) => {
  const { editor } = useFlowEditorContext();
  const ui = useConnectorUi();
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const routing = useEditorState(editor, (s) => s.defaultRouting);
  const nodeIds = useStore((s) => s.nodes.map((n) => n.id).join('|'));
  const pointer: Pt = { x: toX, y: toY };

  const hit = useMemo(() => {
    if (toNode && toHandle && toNode.id !== fromNode.id) {
      const box = shapedBox(toNode) ?? internalBox(toNode);
      return { id: toNode.id, box, side: (toHandle.id as Side | null) ?? 'left' };
    }
    const verdicts = ui.getState().drag?.verdicts;
    return findEndTarget((id) => rf.getInternalNode(id), nodeIds.split('|'), pointer, {
      fixedId: fromNode.id,
      from: { x: fromX, y: fromY },
      zoom: rf.getZoom(),
      accept: (id) => Boolean(verdicts?.get(id)?.ok),
    });
    // pointer is rebuilt from toX and toY.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toNode, toHandle, fromNode.id, nodeIds, rf, toX, toY, fromX, fromY, ui]);

  const hitId = hit?.id ?? null;
  useEffect(() => {
    ui.setHover(hitId);
  }, [ui, hitId]);
  const ok = useConnectorUiState((s) => (hitId ? s.drag?.verdicts.get(hitId)?.ok ?? null : null));

  const fromBox = shapedBox(fromNode);
  const fromSide = fromPosition as Side;
  const start: Pt = fromBox ? sidePoint(fromBox, fromSide) : { x: fromX, y: fromY };
  const end: Pt = hit ? sidePoint(hit.box, hit.side) : pointer;
  const avoid: Box[] = [fromBox ?? internalBox(fromNode)];
  if (hit) avoid.push(hit.box);
  const geo = connectorGeometry({
    source: start,
    sourceSide: fromSide,
    target: end,
    targetSide: hit ? hit.side : null,
    routing,
    avoid,
    sourceBox: fromBox,
    targetBox: hit?.box,
  });
  const refused = hit && ok === false;
  const zoom = rf.getZoom();
  return (
    <g className={`fe-draft-line ${refused ? 'is-refused' : ''} ${hit && ok ? 'is-snapped' : ''}`}>
      <path d={geo.d} className="fe-draft-path" markerEnd={`url(#${refused ? ARROW_MARKER_MUTED_ID : ARROW_MARKER_ACTIVE_ID})`} />
      {hit && ok && (
        // Where the line will attach: a ring on the side's middle, constant size on screen.
        <circle cx={geo.end.x} cy={geo.end.y} r={7 / zoom} className="fe-draft-attach" style={{ strokeWidth: 2 / zoom }} />
      )}
      {!hit && <circle cx={pointer.x} cy={pointer.y} r={3.5} className="fe-draft-tip" />}
    </g>
  );
};

/** The line kept on the canvas while "Add next" is open. */
export const PendingConnector: React.FC<{ from: Pt; fromSide: Side; to: Pt; routing: S2PConnectorRouting; avoid: Box[] }> = ({
  from,
  fromSide,
  to,
  routing,
  avoid,
}) => {
  const geo = connectorGeometry({ source: from, sourceSide: fromSide, target: to, targetSide: null, routing, avoid });
  return (
    <ViewportPortal>
      <svg className="fe-pending-line" aria-hidden="true">
        <path d={geo.d} className="fe-draft-path" markerEnd={`url(#${ARROW_MARKER_ACTIVE_ID})`} />
        <circle cx={to.x} cy={to.y} r={4} className="fe-draft-tip" />
      </svg>
    </ViewportPortal>
  );
};

/** The refusal shown beside the pointer for two seconds ("Start has no way in and End has no way out."). */
export const ConnectorRefusalTip: React.FC = () => {
  const refusal = useConnectorUiState((s) => s.refusal);
  if (!refusal) return null;
  return (
    <div key={refusal.key} className="fe-refusal-tip" role="status" aria-live="polite" style={{ left: refusal.x + 14, top: refusal.y + 12 }}>
      {refusal.text}
    </div>
  );
};
