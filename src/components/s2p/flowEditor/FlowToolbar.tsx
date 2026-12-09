import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import {
  Check,
  CloudOff,
  CornerDownRight,
  Grid3x3,
  Hand,
  Loader2,
  Map as MapIcon,
  Minus,
  MousePointer2,
  MoveUpRight,
  Plus,
  Redo2,
  Spline,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { S2PConnectorRouting } from '../../../data/s2pStageWorkflows';
import { useEditorState, type EditorStore } from './editorStore';
import type { CanvasTool } from './FlowCanvas';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { ToolbarMenu, type MenuItem } from './ToolbarMenu';
import { AlignMenu, AutoArrangeMenu } from './FlowArrangeMenus';
import { fitEverything, fitSelection } from './arrangeActions';
import { ToolbarStatus } from './ToolbarStatus';

const ROUTINGS: S2PConnectorRouting[] = ['curved', 'right-angled', 'straight'];
const ROUTING_LABEL: Record<S2PConnectorRouting, string> = {
  curved: 'Curved',
  'right-angled': 'Right-angled',
  straight: 'Straight',
};
const ROUTING_ICON: Record<S2PConnectorRouting, LucideIcon> = {
  curved: Spline,
  'right-angled': CornerDownRight,
  straight: MoveUpRight,
};

/**
 * How much the toolbar shows, by its own width (not the window's: the side panels take their
 * share). One line at every width from 1024 up:
 * - full: every button named.
 * - compact: Undo, Redo, Select, Pan, Snap, Minimap, Align and the connector style as icons
 *   (their name is the tooltip); "Saved 10:42".
 * - tight: "Auto arrange" and "Discard draft" as icons too; zoom in and out, Snap to grid and
 *   Minimap move into the zoom menu; the save state is an icon with its words as the tooltip.
 */
export type ToolbarDensity = 'full' | 'compact' | 'tight';
const FULL_MIN_PX = 1600;
const COMPACT_MIN_PX = 1080;

export const ToolbarDensityContext = createContext<ToolbarDensity>('full');
export const useToolbarDensity = (): ToolbarDensity => useContext(ToolbarDensityContext);

function densityFor(width: number): ToolbarDensity {
  if (width >= FULL_MIN_PX) return 'full';
  if (width >= COMPACT_MIN_PX) return 'compact';
  return 'tight';
}

interface FlowToolbarProps {
  editor: EditorStore;
  tool: CanvasTool;
  onTool: (tool: CanvasTool) => void;
  snap: boolean;
  onSnap: (on: boolean) => void;
  minimap: boolean;
  onMinimap: (on: boolean) => void;
  /** Right side: the page's "Discard draft", version history and "Publish". */
  actions: React.ReactNode;
}

/**
 * The toolbar above the canvas, on one line, left to right: "Undo", "Redo" · "Select" / "Pan" ·
 * "Auto arrange", "Align" · connector style · zoom "−", "100%", "+" · "Snap to grid", "Minimap".
 * At the right: the save state, the "things to fix" chip (ToolbarStatus) and the page's actions.
 */
export const FlowToolbar: React.FC<FlowToolbarProps> = ({ editor, tool, onTool, snap, onSnap, minimap, onMinimap, actions }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const zoom = useStore((s) => s.transform[2]);
  const undoLabel = useEditorState(editor, (s) => s.undoLabel);
  const redoLabel = useEditorState(editor, (s) => s.redoLabel);
  const routing = useEditorState(editor, (s) => s.defaultRouting);
  const save = useEditorState(editor, (s) => s.save);

  const barRef = useRef<HTMLDivElement>(null);
  const [density, setDensity] = useState<ToolbarDensity>('full');
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    setDensity(densityFor(el.clientWidth));
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      setDensity(densityFor(width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A long chip or save time can still overflow at a width's edge: then show one step less.
  useLayoutEffect(() => {
    const el = barRef.current;
    if (el && density !== 'tight' && el.scrollWidth > el.clientWidth + 1) setDensity(density === 'full' ? 'compact' : 'tight');
  });
  const tight = density === 'tight';
  const named = density === 'full';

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
  const shortStatus =
    save.state === 'off' ? 'Not saved' : save.state === 'saving' ? 'Saving…' : save.savedAt ? `Saved ${save.savedAt}` : 'No changes';
  const statusTip = save.state === 'off' ? 'The guided tour’s draft is not kept' : status;
  const StatusIcon = save.state === 'off' ? CloudOff : save.state === 'saving' ? Loader2 : Check;

  const RoutingIcon = ROUTING_ICON[routing];
  const zoomItems: MenuItem[] = [
    { label: 'Fit everything', hint: 'Shift+1', onSelect: () => fitEverything(rf) },
    { label: 'Fit the selection', hint: 'Shift+2', onSelect: () => fitSelection(editor, rf) },
    ...(tight
      ? [
          { label: 'Zoom in', hint: 'Ctrl +', divider: true, onSelect: () => rf.zoomIn({ duration: 160 }) },
          { label: 'Zoom out', hint: 'Ctrl −', onSelect: () => rf.zoomOut({ duration: 160 }) },
        ]
      : []),
    { label: '50%', divider: true, onSelect: () => zoomTo(0.5) },
    { label: '100%', onSelect: () => zoomTo(1) },
    { label: '150%', onSelect: () => zoomTo(1.5) },
    ...(tight
      ? [
          { label: 'Snap to grid', toggle: true, checked: snap, divider: true, onSelect: () => onSnap(!snap) },
          { label: 'Minimap', toggle: true, checked: minimap, onSelect: () => onMinimap(!minimap) },
        ]
      : []),
  ];

  return (
    <ToolbarDensityContext.Provider value={density}>
      <div ref={barRef} className="fe-toolbar" role="toolbar" aria-label="Flow editor" data-density={density}>
        <div className="fe-toolbar-tools">
          <button type="button" className="fe-tb-btn" onClick={() => editor.undo()} disabled={!undoLabel} data-tip={undoTip} aria-label={undoTip}>
            <Undo2 size={15} aria-hidden="true" />
            {named && <span className="fe-tb-label">Undo</span>}
          </button>
          <button type="button" className="fe-tb-btn" onClick={() => editor.redo()} disabled={!redoLabel} data-tip={redoTip} aria-label={redoTip}>
            <Redo2 size={15} aria-hidden="true" />
            {named && <span className="fe-tb-label">Redo</span>}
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
              <MousePointer2 size={15} aria-hidden="true" />
              {named && <span className="fe-tb-label">Select</span>}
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
              <Hand size={15} aria-hidden="true" />
              {named && <span className="fe-tb-label">Pan</span>}
            </button>
          </div>
          <span className="fe-tb-sep" aria-hidden="true" />
          <AutoArrangeMenu editor={editor} iconOnly={tight} />
          <AlignMenu editor={editor} iconOnly={!named} />
          <span className="fe-tb-sep" aria-hidden="true" />
          <ToolbarMenu
            label={
              <>
                <RoutingIcon size={15} aria-hidden="true" className="fe-tb-glyph" />
                {named && <span>{ROUTING_LABEL[routing]}</span>}
              </>
            }
            ariaLabel={`Connector style for new connectors: ${ROUTING_LABEL[routing]}`}
            tip={named ? 'Style of new connectors' : `New connectors: ${ROUTING_LABEL[routing].toLowerCase()}`}
            items={ROUTINGS.map((r) => ({
              label: ROUTING_LABEL[r],
              checked: r === routing,
              onSelect: () => editor.setDefaultRouting(r),
            }))}
          />
          <span className="fe-tb-sep" aria-hidden="true" />
          {!tight && (
            <button type="button" className="fe-tb-btn fe-tb-icon" onClick={() => rf.zoomOut({ duration: 160 })} disabled={zoom <= 0.25} aria-label="Zoom out" data-tip="Zoom out">
              <Minus size={15} aria-hidden="true" />
            </button>
          )}
          <ToolbarMenu
            label={<span className="tabular-nums fe-zoom-pct">{pct}%</span>}
            ariaLabel={`Zoom ${pct}%`}
            tip={tight ? 'Zoom, fit, snap to grid and minimap' : 'Zoom and fit'}
            items={zoomItems}
          />
          {!tight && (
            <button type="button" className="fe-tb-btn fe-tb-icon" onClick={() => rf.zoomIn({ duration: 160 })} disabled={zoom >= 2} aria-label="Zoom in" data-tip="Zoom in">
              <Plus size={15} aria-hidden="true" />
            </button>
          )}
          {!tight && (
            <>
              <span className="fe-tb-sep" aria-hidden="true" />
              <button
                type="button"
                className={`fe-tb-btn ${snap ? 'is-on' : ''}`}
                aria-pressed={snap}
                onClick={() => onSnap(!snap)}
                aria-label="Snap to grid"
                data-tip={snap ? 'Snap to grid: boxes settle on an 8 px grid. Hold Alt to place freely.' : 'Snap to grid is off: boxes stay where they are let go'}
              >
                <Grid3x3 size={15} aria-hidden="true" />
                {named && <span className="fe-tb-label">Snap to grid</span>}
              </button>
              <button
                type="button"
                className={`fe-tb-btn ${minimap ? 'is-on' : ''}`}
                aria-pressed={minimap}
                onClick={() => onMinimap(!minimap)}
                aria-label="Minimap"
                data-tip={minimap ? 'Minimap: shown' : 'Minimap: hidden'}
              >
                <MapIcon size={15} aria-hidden="true" />
                {named && <span className="fe-tb-label">Minimap</span>}
              </button>
            </>
          )}
        </div>
        <div className="fe-toolbar-right">
          {tight ? (
            <span className={`fe-save-status is-icon is-${save.state}`} data-tip={statusTip} tabIndex={0} aria-label={status}>
              <StatusIcon size={15} aria-hidden="true" className={save.state === 'saving' ? 'fe-spin' : undefined} />
            </span>
          ) : (
            <span className="fe-save-status" aria-live="polite" title={statusTip}>
              {named ? status : shortStatus}
            </span>
          )}
          <ToolbarStatus editor={editor} />
          {actions}
        </div>
      </div>
    </ToolbarDensityContext.Provider>
  );
};
