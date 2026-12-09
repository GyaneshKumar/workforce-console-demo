import React, { memo } from 'react';
import { MiniMap } from '@xyflow/react';
import { boxShape } from './boxGeometry';
import { GHOST_PREFIX, type BoxNode } from './flowMapping';

/**
 * FE-04 minimap: bottom right, 160 by 104, 16 px in (it moves left with "Properties"). Boxes are filled shapes in their kind's colour (CSS
 * classes `fe-mm-*`, so the colours come from our tokens); the view is a cobalt frame that can be
 * dragged to move the view, and a click on the map moves the view there.
 */
function nodeClass(node: BoxNode): string {
  if (node.id.startsWith(GHOST_PREFIX)) return 'fe-mm-ghost';
  const n = node.data.node;
  const kind =
    boxShape(n) === 'pill'
      ? 'fe-mm-pill'
      : n.nodeKind === 'decision'
        ? 'fe-mm-decision'
        : n.nodeKind === 'invoke-digital'
          ? 'fe-mm-digital'
          : n.nodeKind === 'approval'
            ? 'fe-mm-approval'
            : 'fe-mm-step';
  const state = node.selected ? ' is-selected' : node.data.errors?.length ? ' has-errors' : '';
  return `${kind}${state}`;
}

const FlowMinimapComponent: React.FC = () => (
  <MiniMap<BoxNode>
    className="fe-minimap"
    position="bottom-right"
    style={{ width: 160, height: 104 }}
    pannable
    zoomable={false}
    nodeClassName={nodeClass}
    nodeBorderRadius={4}
    nodeStrokeWidth={0}
    maskColor="var(--fe-mm-mask)"
    maskStrokeColor="var(--wc-primary)"
    maskStrokeWidth={2}
    bgColor="var(--wc-card)"
    offsetScale={6}
    ariaLabel="Minimap. Drag the frame to move the view."
  />
);

export const FlowMinimap = memo(FlowMinimapComponent);
