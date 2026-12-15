import React from 'react';
import { useReactFlow } from '@xyflow/react';
import { AlertCircle, X } from 'lucide-react';
import type { S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { createFromObject, type FlowObjectContext } from '../../../data/flowObjects';
import { EMPTY_SELECTION, type EditorState, type EditorStore } from './editorStore';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { addNodes, connect } from './stageOps';
import { boxWidth } from './boxGeometry';
import { fitEverything } from './arrangeActions';
import { ARRANGE_GAP_ACROSS } from './autoArrange';

/** FE-04 and FE-05 states drawn on the canvas: the empty stage, the load failure, the toast. */

// ---------------------------------------------------------------------------------------------
// Live region wording
// ---------------------------------------------------------------------------------------------

const PAST: Record<string, string> = {
  add: 'Added',
  align: 'Aligned',
  arrange: 'Arranged',
  connect: 'Connected',
  copy: 'Copied',
  delete: 'Deleted',
  duplicate: 'Duplicated',
  edit: 'Edited',
  insert: 'Inserted',
  move: 'Moved',
  paste: 'Pasted',
  rename: 'Renamed',
  reset: 'Reset',
  resize: 'Resized',
  space: 'Spaced',
  tidy: 'Tidied',
  start: 'Started',
};

/** "connect "Three-way match" to "Raise exception"" becomes "Connected Three-way match to Raise exception". */
export function announcementFor(action: NonNullable<EditorState['lastAction']>): string {
  const plain = action.label.replace(/"/g, '');
  if (action.kind === 'undo') return `Undone: ${plain}`;
  if (action.kind === 'redo') return `Redone: ${plain}`;
  const [verb, ...rest] = plain.split(' ');
  const past = PAST[verb];
  return past ? [past, ...rest].join(' ') : plain.charAt(0).toUpperCase() + plain.slice(1);
}

// ---------------------------------------------------------------------------------------------
// Empty stage
// ---------------------------------------------------------------------------------------------

const CREATE_CONTEXT: FlowObjectContext = { isEnabled: () => false, connectedSystems: [] };

function made(objectId: string, stage: S2PStageWorkflow, x: number, y: number): S2PStageNode | null {
  return createFromObject(objectId, { x, y, stageIndex: stage.stageIndex }, { ...CREATE_CONTEXT, workflow: stage }).nodes[0] ?? null;
}

/** "Start, one step, End": three boxes in a row at the centre of the view, connected. One undo step. */
export function startOneStepEnd(editor: EditorStore, centre: { x: number; y: number }): string | null {
  const { stage, defaultRouting } = editor.getState();
  const start = made('start', stage, 0, 0);
  const step = made('person', stage, 0, 0);
  const end = made('end', stage, 0, 0);
  if (!start || !step || !end) return null;
  const widths = [boxWidth(start), boxWidth(step), boxWidth(end)];
  const total = widths.reduce((a, b) => a + b, 0) + ARRANGE_GAP_ACROSS * 2;
  let x = Math.round(centre.x - total / 2);
  const placed = [start, step, end].map((n, i) => {
    const h = i === 1 ? 88 : 40;
    const p = { ...n, x, y: Math.round(centre.y - h / 2) };
    x += widths[i] + ARRANGE_GAP_ACROSS;
    return p;
  });
  let next = addNodes(stage, placed);
  next = connect(next, { sourceId: placed[0].id, targetId: placed[1].id, routing: defaultRouting }).stage;
  next = connect(next, { sourceId: placed[1].id, targetId: placed[2].id, routing: defaultRouting }).stage;
  editor.apply('start the stage with one step', () => next, {
    select: { nodeIds: [placed[1].id], connectorIds: [] },
    editTitle: placed[1].id,
  });
  return placed[1].id;
}

export function copyPublished(editor: EditorStore, published: S2PStageWorkflow): boolean {
  if (!published.nodes.length) return false;
  return editor.apply(
    'copy the published version',
    (s) => ({ ...s, nodes: structuredClone(published.nodes), connectors: structuredClone(published.connectors) }),
    { select: EMPTY_SELECTION }
  );
}

export const FlowEmptyStage: React.FC<{
  editor: EditorStore;
  publishedStage: S2PStageWorkflow | null;
  canvasRef: React.RefObject<HTMLDivElement | null>;
}> = ({ editor, publishedStage, canvasRef }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const canCopy = Boolean(publishedStage && publishedStage.nodes.length);
  const centre = () => {
    const box = canvasRef.current?.getBoundingClientRect();
    return box ? rf.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }) : { x: 300, y: 200 };
  };
  return (
    <div className="fe-empty" role="region" aria-label="Empty stage">
      <div className="fe-empty-card">
        <p className="fe-empty-title">This stage has no steps yet</p>
        <p className="fe-empty-line">Drag an object from the left, or start from one of these.</p>
        <div className="fe-empty-actions">
          <button type="button" className="wc-btn-primary fe-empty-btn" onClick={() => startOneStepEnd(editor, centre())}>
            Start, one step, End
          </button>
          <button
            type="button"
            className="wc-btn-secondary fe-empty-btn"
            disabled={!canCopy}
            title={canCopy ? undefined : 'The published version of this stage has no steps either'}
            onClick={() => {
              if (publishedStage && copyPublished(editor, publishedStage)) window.setTimeout(() => fitEverything(rf), 60);
            }}
          >
            Copy the published version
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------
// Load failure
// ---------------------------------------------------------------------------------------------

export const FlowLoadFailed: React.FC<{ onRetry: () => void; onOpenPublished: () => void }> = ({ onRetry, onOpenPublished }) => (
  <div className="fe-empty fe-load-failed" role="alertdialog" aria-modal="true" aria-labelledby="fe-load-failed-title">
    <div className="fe-empty-card">
      <AlertCircle size={20} aria-hidden="true" className="fe-load-failed-icon" />
      <p className="fe-empty-title" id="fe-load-failed-title">
        The draft could not be loaded.
      </p>
      <div className="fe-empty-actions">
        <button type="button" className="wc-btn-primary fe-empty-btn" onClick={onRetry} autoFocus>
          Try again
        </button>
        <button type="button" className="wc-btn-secondary fe-empty-btn" onClick={onOpenPublished}>
          Open the published version
        </button>
      </div>
    </div>
  </div>
);

// ---------------------------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------------------------

export interface ToastState {
  message: string;
  undo: boolean;
  key: number;
}

export const FlowToast: React.FC<{ toast: ToastState; editor: EditorStore; onClose: () => void }> = ({ toast, editor, onClose }) => (
  <div className="fe-toast" role="status" key={toast.key}>
    <span>{toast.message}</span>
    {toast.undo && (
      <>
        <span aria-hidden="true" className="fe-toast-dot">
          ·
        </span>
        <button
          type="button"
          className="fe-toast-undo"
          onClick={() => {
            editor.undo();
            onClose();
          }}
        >
          Undo
        </button>
      </>
    )}
    <button type="button" className="fe-toast-close" onClick={onClose} aria-label="Close">
      <X size={13} aria-hidden="true" />
    </button>
  </div>
);
