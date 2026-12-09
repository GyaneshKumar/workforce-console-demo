import React from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import { Grid3x3, Hand, Map as MapIcon, Minus, MousePointer2, Plus, Redo2, Undo2 } from 'lucide-react';
import type { S2PConnectorRouting } from '../../../data/s2pStageWorkflows';
import { useEditorState, type EditorStore } from './editorStore';
import type { CanvasTool } from './FlowCanvas';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { ToolbarMenu } from './ToolbarMenu';
import { AlignMenu, AutoArrangeMenu } from './FlowArrangeMenus';
import { fitEverything, fitSelection } from './arrangeActions';
import { ToolbarStatus } from './ToolbarStatus';

const ROUTINGS: S2PConnectorRouting[] = ['curved', 'right-angled', 'straight'];
const ROUTING_LABEL: Record<S2PConnectorRouting, string> = {
  curved: 'Curved',
  'right-angled': 'Right-angled',
  straight: 'Straight',
};

interface FlowToolbarProps {
  editor: EditorStore;
  tool: CanvasTool;
  onTool: (tool: CanvasTool) => void;
  snap: boolean;
  onSnap: (on: boolean) => void;
  minimap: boolean;
  onMinimap: (on: boolean) => void;
  /** Validation problems per box id, for the "things to fix" chip. */
  nodeErrors: Record<string, string[]>;
  /** Right side: the page's "Discard draft", version history and "Publish". */
  actions: React.ReactNode;
}

/**
 * The toolbar above the canvas, left to right: "Undo", "Redo" · "Select" / "Pan" · "Auto arrange",
 * "Align" · connector style · zoom "−", "100%", "+" · "Snap to grid", "Minimap". At the right:
 * "Draft · saved 10:42", the "things to fix" chip (ToolbarStatus) and the page's actions.
 * Narrower than 1600 px, Undo, Redo, Select and Pan show their icons only (the name is the tooltip).
 */
export const FlowToolbar: React.FC<FlowToolbarProps> = ({
  editor,
  tool,
  onTool,
  snap,
  onSnap,
  minimap,
  onMinimap,
  nodeErrors,
  actions,
}) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const zoom = useStore((s) => s.transform[2]);
  const undoLabel = useEditorState(editor, (s) => s.undoLabel);
  const redoLabel = useEditorState(editor, (s) => s.redoLabel);
  const routing = useEditorState(editor, (s) => s.defaultRouting);
  const save = useEditorState(editor, (s) => s.save);

  const zoomTo = (z: number) => rf.zoomTo(z, { duration: 200 });
  const pct = Math.round(zoom * 100);
  const undoTip = undoLabel ? `Undo: ${undoLabel}` : 'Nothing to undo';
  const redoTip = redoLabel ? `Redo: ${redoLabel}` : 'Nothing to redo';

  const status =
    save.state === 'off'
      ? 'Draft · not saved'
      : save.state === 'saving'
        ? 'Saving…'
        : save.savedAt
          ? `Draft · saved ${save.savedAt}`
          : 'Draft · no changes';

  return (
    <div className="fe-toolbar" role="toolbar" aria-label="Flow editor">
      <div className="fe-toolbar-tools">
        <button type="button" className="fe-tb-btn" onClick={() => editor.undo()} disabled={!undoLabel} data-tip={undoTip} aria-label={undoTip}>
          <Undo2 size={15} aria-hidden="true" />
          <span className="fe-tb-label">Undo</span>
        </button>
        <button type="button" className="fe-tb-btn" onClick={() => editor.redo()} disabled={!redoLabel} data-tip={redoTip} aria-label={redoTip}>
          <Redo2 size={15} aria-hidden="true" />
          <span className="fe-tb-label">Redo</span>
        </button>
        <span className="fe-tb-sep" aria-hidden="true" />
        <div className="fe-segment" role="radiogroup" aria-label="Tool">
          <button
            type="button"
            role="radio"
            aria-checked={tool === 'select'}
            className={`fe-tb-btn ${tool === 'select' ? 'is-on' : ''}`}
            onClick={() => onTool('select')}
            data-tip="Select: drag on empty canvas to select several"
            aria-label="Select"
          >
            <MousePointer2 size={14} aria-hidden="true" />
            <span className="fe-tb-label">Select</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={tool === 'pan'}
            className={`fe-tb-btn ${tool === 'pan' ? 'is-on' : ''}`}
            onClick={() => onTool('pan')}
            data-tip="Pan: drag to move the view. Or hold Space with any tool"
            aria-label="Pan"
          >
            <Hand size={14} aria-hidden="true" />
            <span className="fe-tb-label">Pan</span>
          </button>
        </div>
        <span className="fe-tb-sep" aria-hidden="true" />
        <AutoArrangeMenu editor={editor} />
        <AlignMenu editor={editor} />
        <span className="fe-tb-sep" aria-hidden="true" />
        <ToolbarMenu
          label={<span>{ROUTING_LABEL[routing]}</span>}
          ariaLabel={`Connector style for new connectors: ${ROUTING_LABEL[routing]}`}
          tip="Style of new connectors"
          items={ROUTINGS.map((r) => ({
            label: ROUTING_LABEL[r],
            checked: r === routing,
            onSelect: () => editor.setDefaultRouting(r),
          }))}
        />
        <span className="fe-tb-sep" aria-hidden="true" />
        <button type="button" className="fe-tb-btn fe-tb-icon" onClick={() => rf.zoomOut({ duration: 160 })} disabled={zoom <= 0.25} aria-label="Zoom out" data-tip="Zoom out">
          <Minus size={15} aria-hidden="true" />
        </button>
        <ToolbarMenu
          label={<span className="tabular-nums fe-zoom-pct">{pct}%</span>}
          ariaLabel={`Zoom ${pct}%`}
          items={[
            { label: 'Fit everything', hint: 'Shift+1', onSelect: () => fitEverything(rf) },
            { label: 'Fit the selection', hint: 'Shift+2', onSelect: () => fitSelection(editor, rf) },
            { label: '50%', divider: true, onSelect: () => zoomTo(0.5) },
            { label: '100%', onSelect: () => zoomTo(1) },
            { label: '150%', onSelect: () => zoomTo(1.5) },
          ]}
        />
        <button type="button" className="fe-tb-btn fe-tb-icon" onClick={() => rf.zoomIn({ duration: 160 })} disabled={zoom >= 2} aria-label="Zoom in" data-tip="Zoom in">
          <Plus size={15} aria-hidden="true" />
        </button>
        <span className="fe-tb-sep" aria-hidden="true" />
        <button
          type="button"
          className={`fe-tb-btn ${snap ? 'is-on' : ''}`}
          aria-pressed={snap}
          onClick={() => onSnap(!snap)}
          aria-label="Snap to grid"
          data-tip={snap ? 'Snap to grid: boxes settle on an 8 px grid. Hold Alt to place freely.' : 'Snap to grid is off: boxes stay where they are let go'}
        >
          <Grid3x3 size={14} aria-hidden="true" className="fe-tb-toggle-glyph" />
          <span className="fe-tb-label">Snap to grid</span>
        </button>
        <button
          type="button"
          className={`fe-tb-btn ${minimap ? 'is-on' : ''}`}
          aria-pressed={minimap}
          onClick={() => onMinimap(!minimap)}
          aria-label="Minimap"
          data-tip={minimap ? 'Minimap: shown' : 'Minimap: hidden'}
        >
          <MapIcon size={14} aria-hidden="true" className="fe-tb-toggle-glyph" />
          <span className="fe-tb-label">Minimap</span>
        </button>
      </div>
      <div className="fe-toolbar-right">
        <span
          className="fe-save-status"
          aria-live="polite"
          title={save.state === 'off' ? 'The guided tour’s draft is not kept' : undefined}
        >
          {status}
        </span>
        <ToolbarStatus editor={editor} nodeErrors={nodeErrors} />
        {actions}
      </div>
    </div>
  );
};
