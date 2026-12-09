import React, { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react';
import type { ConnectorEdge } from './flowMapping';

export const ARROW_MARKER_ID = 'fe-arrow';
export const ARROW_MARKER_ACTIVE_ID = 'fe-arrow-active';

/**
 * A connector: 1.5 px line in the edge colour, 2 px cobalt when selected or hovered, arrowhead at
 * the target, dashed for a "goes back" connector, a 12 px invisible hit area, and its label on the
 * line with the ground colour behind it.
 *
 * EXTENSION POINT (FE-03, connector drawing extras): bend points (`connector.bends`), the label's
 * place along the line (`connector.labelAt`), the midpoint handle, the re-attach dots at each end,
 * and double-click to type a label belong in this component. The three routings are drawn here
 * already from `data.routing`.
 */
function FlowConnectorEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<ConnectorEdge>) {
  const routing = data?.routing ?? 'curved';
  const params = { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition };
  const [path, labelX, labelY] =
    routing === 'straight'
      ? getStraightPath(params)
      : routing === 'right-angled'
        ? getSmoothStepPath({ ...params, borderRadius: 10, offset: 24 })
        : getBezierPath({ ...params, curvature: 0.3 });
  const connector = data?.connector;
  const active = Boolean(selected || data?.insertTarget);
  const className = [
    'fe-edge-path',
    connector?.dashed ? 'is-dashed' : '',
    active ? 'is-active' : '',
    data?.insertTarget ? 'is-insert-target' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        className={className}
        markerEnd={`url(#${active ? ARROW_MARKER_ACTIVE_ID : ARROW_MARKER_ID})`}
        interactionWidth={12}
      />
      {connector?.label && (
        <EdgeLabelRenderer>
          <div
            className={`fe-edge-label ${active ? 'is-active' : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {connector.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const FlowConnectorEdge = memo(FlowConnectorEdgeComponent);

/** The arrowheads, drawn once per editor. Colours come from tokens. */
export const FlowArrowMarkers: React.FC = () => (
  <svg className="fe-markers" aria-hidden="true" width="0" height="0">
    <defs>
      <marker
        id={ARROW_MARKER_ID}
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="10"
        markerHeight="10"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 0.5 L 9.5 5 L 0 9.5 z" style={{ fill: 'var(--wc-edge)' }} />
      </marker>
      <marker
        id={ARROW_MARKER_ACTIVE_ID}
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="11"
        markerHeight="11"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 0.5 L 9.5 5 L 0 9.5 z" style={{ fill: 'var(--wc-primary)' }} />
      </marker>
    </defs>
  </svg>
);
