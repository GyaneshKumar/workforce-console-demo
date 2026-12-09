import React, { memo, useCallback } from 'react';
import { Handle, NodeResizeControl, Position, ResizeControlVariant, type NodeProps } from '@xyflow/react';
import { patchNode } from './stageOps';
import { resizeLimits } from './boxGeometry';
import { FlowBoxVisual } from './FlowBoxVisual';
import type { BoxNode } from './flowMapping';
import { useFlowEditorContext } from './editorContext';
import { sideTags } from './connectorOps';
import { useConnectTargetLook } from './connectorUi';
import { boxShape } from './boxGeometry';

const SIDE_POSITION = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
} as const;

const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;
const EDGES = ['top', 'right', 'bottom', 'left'] as const;

/**
 * A box on the canvas: its look, four side handles (ids `top|right|bottom|left`, a source and a
 * target on each, so connectors can leave and arrive on any side), and, when it is the only box
 * selected, eight resize controls: four corner squares and the four sides.
 *
 * EXTENSION POINT (FE-03, connector drawing): a decision's pre-labelled "Yes" and "No" dots, the
 * cobalt outline of a box that can accept a connector being drawn, and the "Add next" menu are
 * added here and in FlowCanvas (onConnectEnd). The handle ids above stay as they are.
 */
function FlowBoxNodeComponent({ id, data, selected }: NodeProps<BoxNode>) {
  const { editor, onResizeEnd, onResizeStart } = useFlowEditorContext();
  const node = data.node;
  const limits = resizeLimits(node);
  const singleSelected = useSingleSelected(id);
  const showResize = Boolean(selected && singleSelected && !data.ghost && !data.editingTitle);
  // FE-03: outcome dots ("Yes" on the right, "No" at the bottom) and the outline while a connector is drawn.
  const tags = React.useMemo(() => sideTags(node), [node]);
  const connectLook = useConnectTargetLook(id);

  const commitTitle = useCallback(
    (title: string) => {
      editor.setEditingTitle(null);
      if (title !== node.title) {
        editor.apply(`rename "${node.title}"`, (s) => patchNode(s, id, { title }));
      }
    },
    [editor, id, node.title]
  );
  const cancelTitle = useCallback(() => editor.setEditingTitle(null), [editor]);

  const resizeEnd = useCallback(
    (_: unknown, p: { x: number; y: number; width: number; height: number }) => onResizeEnd(id, p),
    [id, onResizeEnd]
  );

  return (
    <>
      {showResize &&
        CORNERS.map((pos) => (
          <NodeResizeControl
            key={pos}
            position={pos}
            minWidth={limits.minWidth}
            minHeight={limits.minHeight}
            className="fe-resize-corner"
            onResizeStart={onResizeStart}
            onResizeEnd={resizeEnd}
          />
        ))}
      {showResize &&
        EDGES.map((pos) => (
          <NodeResizeControl
            key={pos}
            position={pos}
            variant={ResizeControlVariant.Line}
            minWidth={limits.minWidth}
            minHeight={limits.minHeight}
            className={`fe-resize-line fe-resize-line-${pos}`}
            onResizeStart={onResizeStart}
            onResizeEnd={resizeEnd}
          />
        ))}
      <FlowBoxVisual
        node={node}
        minH={data.minH}
        selected={selected}
        errors={data.errors}
        ghost={data.ghost}
        editingTitle={data.editingTitle}
        onCommitTitle={commitTitle}
        onCancelTitle={cancelTitle}
      />
      {connectLook && <div className={`fe-connect-ring is-${connectLook} fe-connect-ring-${boxShape(node)}`} aria-hidden="true" />}
      {!data.ghost &&
        EDGES.map((side) => (
          <React.Fragment key={side}>
            <Handle id={side} type="target" position={SIDE_POSITION[side]} className={`fe-handle fe-handle-${side} fe-handle-target`} />
            <Handle
              id={side}
              type="source"
              position={SIDE_POSITION[side]}
              className={`fe-handle fe-handle-${side} ${tags[side] ? 'has-tag' : ''}`}
              title={tags[side] ? `Drag to draw the "${tags[side]}" path` : 'Drag to connect'}
            >
              {tags[side] && <span className={`fe-handle-tag fe-handle-tag-${side}`}>{tags[side]}</span>}
            </Handle>
          </React.Fragment>
        ))}
    </>
  );
}

/** True when exactly one box is selected (resize controls show on a single box only). */
function useSingleSelected(id: string): boolean {
  const { editor } = useFlowEditorContext();
  const sel = React.useSyncExternalStore(editor.subscribe, () => editor.getState().selection);
  return sel.nodeIds.length === 1 && sel.nodeIds[0] === id;
}

/**
 * A box re-renders only when what it shows changes. React Flow passes the box's place on the
 * canvas (`positionAbsoluteX`, `positionAbsoluteY`) as props, and those change on every frame of
 * a drag; the box does not draw them (its wrapper is moved), so they are left out of the check.
 */
function sameBoxProps(a: NodeProps<BoxNode>, b: NodeProps<BoxNode>): boolean {
  for (const key of Object.keys(b) as (keyof NodeProps<BoxNode>)[]) {
    if (key === 'positionAbsoluteX' || key === 'positionAbsoluteY') continue;
    if (!Object.is(a[key], b[key])) return false;
  }
  return Object.keys(a).length === Object.keys(b).length;
}

export const FlowBoxNode = memo(FlowBoxNodeComponent, sameBoxProps);
