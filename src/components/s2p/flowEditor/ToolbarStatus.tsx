import React, { useEffect, useRef, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import { X } from 'lucide-react';
import { useEditorState, type EditorStore } from './editorStore';
import { useFlowChecksValue } from './flowChecksContext';
import { thingsToFixLabel, type CheckedIssue } from './flowChecks';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { ThingsToFix } from './ThingsToFix';
import './flowObjectsUi.css';

/** Opens the "things to fix" list (a press on "Publish" while it is unavailable). */
export const OPEN_THINGS_TO_FIX_EVENT = 'fe-open-things-to-fix';
export function openThingsToFix(): void {
  window.dispatchEvent(new CustomEvent(OPEN_THINGS_TO_FIX_EVENT));
}

/**
 * The toolbar chip (FE-05): "2 things to fix" or "Ready to publish". It opens the list; choosing a
 * row centres the canvas on that box or connector and selects it. It also outlines connectors
 * with a problem (red for errors, amber for warnings). Reads the checks from FlowChecks context.
 */
export const ToolbarStatus: React.FC<{ editor: EditorStore }> = ({ editor }) => {
  const checks = useFlowChecksValue();
  const stage = useEditorState(editor, (s) => s.stage);
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);

  // "Publish" pressed while there are things to fix: the list opens, its first row focused.
  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      window.requestAnimationFrame(() => {
        const root = wrapRef.current;
        (root?.querySelector<HTMLElement>('.fe-ttf-pick') ?? root?.querySelector<HTMLElement>('.fe-ttf-head button'))?.focus();
      });
    };
    window.addEventListener(OPEN_THINGS_TO_FIX_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_THINGS_TO_FIX_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        chipRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  if (!checks) return null;
  const { result, input } = checks;
  const errors = result.blocking.length;
  const toRead = result.warnings.length + result.inPublished.length;

  const centreOn = (ids: string[]) => {
    const nodes = ids.map((id) => rf.getNode(id)).filter((n): n is BoxNode => Boolean(n));
    if (!nodes.length) return;
    const xs = nodes.flatMap((n) => [n.position.x, n.position.x + (n.measured?.width ?? 216)]);
    const ys = nodes.flatMap((n) => [n.position.y, n.position.y + (n.measured?.height ?? 88)]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    rf.setCenter(cx, cy, { zoom: Math.max(rf.getZoom(), 0.75), duration: 320 });
  };

  const pick = (issue: CheckedIssue) => {
    setOpen(false);
    if (issue.nodeId) {
      editor.select({ nodeIds: [issue.nodeId], connectorIds: [] });
      centreOn([issue.nodeId]);
    } else if (issue.connectorId) {
      const c = stage.connectors.find((x) => x.id === issue.connectorId);
      editor.select({ nodeIds: [], connectorIds: [issue.connectorId] });
      if (c) centreOn([c.sourceId, c.targetId]);
    } else {
      void rf.fitView({ padding: 0.12, duration: 320 });
    }
  };

  const label = errors > 0 ? thingsToFixLabel(errors) : 'Ready to publish';
  return (
    <div className="fe-status" ref={wrapRef}>
      <ConnectorIssueStyles levels={result.connectorLevels} />
      <button
        ref={chipRef}
        type="button"
        className={`fe-status-chip ${errors > 0 ? 'is-bad' : 'is-ok'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={toRead > 0 ? `${label}, ${toRead} to read` : label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="fe-status-dot" aria-hidden="true" />
        <span>{label}</span>
        {toRead > 0 && (
          <span className="fe-status-more tabular-nums" aria-hidden="true" title={`${toRead} to read`}>
            {toRead}
          </span>
        )}
      </button>
      {open && (
        <div className="fe-ttf" role="dialog" aria-label="Things to fix">
          <div className="fe-ttf-head">
            <h3>Things to fix</h3>
            <button type="button" className="fe-icon-btn" aria-label="Close" onClick={() => setOpen(false)}>
              <X size={15} />
            </button>
          </div>
          <ThingsToFix result={result} stage={stage} editor={editor} isEnabled={input.isEnabled} onPick={pick} />
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {label}
      </span>
    </div>
  );
};

/** Red or amber connectors, by id, without touching the connector component. */
const ConnectorIssueStyles: React.FC<{ levels: Record<string, 'error' | 'warning'> }> = ({ levels }) => {
  const entries = Object.entries(levels);
  if (!entries.length) return null;
  const css = entries
    .map(([id, level]) => {
      const sel = `.fe-canvas .react-flow__edge[data-id="${CSS.escape(id)}"]`;
      const colour = level === 'error' ? 'var(--wc-bad)' : 'var(--wc-accent)';
      return `${sel} .react-flow__edge-path{stroke:${colour} !important;stroke-width:2px !important;}`;
    })
    .join('\n');
  return <style>{css}</style>;
};
