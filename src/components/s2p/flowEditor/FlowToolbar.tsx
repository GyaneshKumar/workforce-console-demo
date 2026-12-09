import React, { useEffect, useRef, useState } from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import { ChevronDown, Hand, Minus, MousePointer2, Plus, Redo2, Undo2 } from 'lucide-react';
import type { S2PConnectorRouting } from '../../../data/s2pStageWorkflows';
import { useEditorState, type EditorStore } from './editorStore';
import type { CanvasTool } from './FlowCanvas';
import { FIT_PADDING } from './useCanvasKeyboard';

const ROUTINGS: S2PConnectorRouting[] = ['curved', 'right-angled', 'straight'];
const ROUTING_LABEL: Record<S2PConnectorRouting, string> = {
  curved: 'Curved',
  'right-angled': 'Right-angled',
  straight: 'Straight',
};

interface MenuItem {
  label: string;
  hint?: string;
  checked?: boolean;
  onSelect: () => void;
}

/** A toolbar button that opens a short list. Escape or a click outside closes it. */
const ToolbarMenu: React.FC<{ label: React.ReactNode; ariaLabel: string; items: MenuItem[]; title?: string }> = ({
  label,
  ariaLabel,
  items,
  title,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);
  return (
    <div className="fe-menu" ref={ref}>
      <button
        type="button"
        className="fe-tb-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={title}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="fe-menu-list" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              className={`fe-menu-item ${item.checked ? 'is-checked' : ''}`}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              <span>{item.label}</span>
              {item.hint && <span className="fe-menu-hint">{item.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

interface FlowToolbarProps {
  editor: EditorStore;
  tool: CanvasTool;
  onTool: (tool: CanvasTool) => void;
  snap: boolean;
  onSnap: (on: boolean) => void;
  /** Right side: the page's "Discard draft", version history and "Publish". */
  actions: React.ReactNode;
}

/**
 * The toolbar above the canvas, left to right: "Undo", "Redo" · "Select" / "Pan" · connector style ·
 * zoom "−", "100%", "+" · "Snap to grid". At the right: "Draft · saved 10:42" and the page's actions.
 *
 * EXTENSION POINTS: "Auto arrange" and "Align" menus (FE-04) go after the tool switch; the
 * "Minimap" toggle (FE-04) after "Snap to grid"; the "2 things to fix" / "Ready to publish" chip
 * (FE-05) before the actions.
 */
export const FlowToolbar: React.FC<FlowToolbarProps> = ({ editor, tool, onTool, snap, onSnap, actions }) => {
  const rf = useReactFlow();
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
      ? 'Draft · not saved during the tour'
      : save.state === 'saving'
        ? 'Saving…'
        : save.savedAt
          ? `Draft · saved ${save.savedAt}`
          : 'Draft · no changes yet';

  return (
    <div className="fe-toolbar" role="toolbar" aria-label="Flow editor">
      <div className="fe-toolbar-tools">
        <button type="button" className="fe-tb-btn" onClick={() => editor.undo()} disabled={!undoLabel} data-tip={undoTip} aria-label={undoTip}>
          <Undo2 size={15} aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button type="button" className="fe-tb-btn" onClick={() => editor.redo()} disabled={!redoLabel} data-tip={redoTip} aria-label={redoTip}>
          <Redo2 size={15} aria-hidden="true" />
          <span>Redo</span>
        </button>
        <span className="fe-tb-sep" aria-hidden="true" />
        <div className="fe-segment" role="radiogroup" aria-label="Tool">
          <button
            type="button"
            role="radio"
            aria-checked={tool === 'select'}
            className={`fe-tb-btn ${tool === 'select' ? 'is-on' : ''}`}
            onClick={() => onTool('select')}
            data-tip="Drag on empty canvas to select"
          >
            <MousePointer2 size={14} aria-hidden="true" />
            <span>Select</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={tool === 'pan'}
            className={`fe-tb-btn ${tool === 'pan' ? 'is-on' : ''}`}
            onClick={() => onTool('pan')}
            data-tip="Drag to move the view. Or hold Space with any tool"
          >
            <Hand size={14} aria-hidden="true" />
            <span>Pan</span>
          </button>
        </div>
        <span className="fe-tb-sep" aria-hidden="true" />
        <ToolbarMenu
          label={<span>{ROUTING_LABEL[routing]}</span>}
          ariaLabel={`Connector style for new connectors: ${ROUTING_LABEL[routing]}`}
          title="Style of new connectors"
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
            { label: 'Fit everything', hint: 'Shift+1', onSelect: () => rf.fitView({ padding: FIT_PADDING, duration: 280, maxZoom: 1 }) },
            {
              label: 'Fit the selection',
              hint: 'Shift+2',
              onSelect: () => {
                const ids = editor.getState().selection.nodeIds;
                rf.fitView({ padding: FIT_PADDING, duration: 280, maxZoom: 1, nodes: ids.length ? ids.map((id) => ({ id })) : undefined });
              },
            },
            { label: '50%', onSelect: () => zoomTo(0.5) },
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
          data-tip={snap ? 'Boxes settle on an 8 px grid when let go. Hold Alt to place freely.' : 'Boxes stay exactly where they are let go'}
        >
          Snap to grid
        </button>
      </div>
      <div className="fe-toolbar-right">
        <span className="fe-save-status" aria-live="polite">
          {status}
        </span>
        {actions}
      </div>
    </div>
  );
};
