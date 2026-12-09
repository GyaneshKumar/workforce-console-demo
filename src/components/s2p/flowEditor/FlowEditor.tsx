import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './flowEditor.css';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { EditorStore } from './editorStore';
import { FlowCanvas, type CanvasTool } from './FlowCanvas';
import { FlowObjectsPanel } from './FlowObjectsPanel';
import { FlowToolbar } from './FlowToolbar';
import { DEFAULT_OBJECT_GROUPS, type FlowObjectGroup, type FlowObjectItem } from './objectTypes';
import { useObjectDrag } from './useObjectDrag';
import { addObjectByClick, dropObject } from './objectPlacement';
import type { Guide } from './alignmentGuides';
import type { BoxNode, ConnectorEdge } from './flowMapping';

interface FlowEditorProps {
  editor: EditorStore;
  /** Validation problems per box id (red outline and badge). */
  nodeErrors: Record<string, string[]>;
  /** "Objects" groups. Default: the four kinds of the old palette. */
  objectGroups?: FlowObjectGroup[];
  /** The Properties panel's content (the page's S2PEditorProperties). */
  properties: React.ReactNode;
  /** Toolbar right side: "Discard draft", version history, "Publish". */
  actions: React.ReactNode;
  /** The guided tour points at both panels: they open while it runs. */
  forcePanelsOpen?: boolean;
  /** FE-06 "Ask to enable" in "Objects"; the link shows only when given. */
  onAskToEnable?: (employeeId: string) => void;
}

interface EditorPrefs {
  tool: CanvasTool;
  snap: boolean;
  objectsCollapsed: boolean;
  propertiesCollapsed: boolean;
}

const PREFS_KEY = 'wc_flow_editor_prefs_v1';
const DEFAULT_PREFS: EditorPrefs = { tool: 'select', snap: false, objectsCollapsed: false, propertiesCollapsed: false };

function loadPrefs(): EditorPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<EditorPrefs>;
    return {
      tool: p.tool === 'pan' ? 'pan' : 'select',
      snap: p.snap === true,
      objectsCollapsed: p.objectsCollapsed === true,
      propertiesCollapsed: p.propertiesCollapsed === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/**
 * The flow editor (iris-ui-ux.md "Flow editor, 9 December 2026"): toolbar above; "Objects" on the
 * left, the open canvas in the centre, "Properties" on the right. Edits go through `editor`
 * (editorStore.ts); this component holds only view preferences.
 */
export const FlowEditor: React.FC<FlowEditorProps> = (props) => (
  <ReactFlowProvider>
    <FlowEditorInner {...props} />
  </ReactFlowProvider>
);

const FlowEditorInner: React.FC<FlowEditorProps> = ({ editor, nodeErrors, objectGroups, properties, actions, forcePanelsOpen, onAskToEnable }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const [prefs, setPrefs] = useState<EditorPrefs>(loadPrefs);
  const updatePrefs = useCallback((patch: Partial<EditorPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // Preferences are a convenience only.
      }
      return next;
    });
  }, []);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const snapRef = useRef(prefs.snap);
  snapRef.current = prefs.snap;

  const getStage = useCallback(() => editor.getState().stage, [editor]);
  const onDrop = useCallback(
    (item: FlowObjectItem, topLeft: { x: number; y: number }, edgeId: string | null, altKey: boolean) =>
      dropObject(editor, item, topLeft, edgeId, snapRef.current && !altKey),
    [editor]
  );
  const { view: dragView, onItemPointerDown, preview, suppressClick } = useObjectDrag({ canvasRef, getStage, onDrop });

  const onActivateItem = useCallback(
    (item: FlowObjectItem) => addObjectByClick(editor, rf, item, canvasRef.current, snapRef.current),
    [editor, rf]
  );

  // "/" puts the cursor in "Search objects".
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const input = canvasRef.current?.closest('.fe-root')?.querySelector<HTMLInputElement>('.fe-search input');
      if (input) {
        e.preventDefault();
        input.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const externalGuides: Guide[] = dragView?.guides ?? [];
  const objectsCollapsed = prefs.objectsCollapsed && !forcePanelsOpen;
  const propertiesCollapsed = prefs.propertiesCollapsed && !forcePanelsOpen;

  return (
    <div className="fe-root">
      <FlowToolbar
        editor={editor}
        tool={prefs.tool}
        onTool={(tool) => updatePrefs({ tool })}
        snap={prefs.snap}
        onSnap={(snap) => updatePrefs({ snap })}
        actions={actions}
      />
      <div className="fe-zones">
        {/* Admin tour step 3 highlights "Objects" and the canvas together, not "Properties". */}
        <div data-tour="tour-s2p-decision-props" className="fe-work">
          <FlowObjectsPanel
            groups={objectGroups ?? DEFAULT_OBJECT_GROUPS}
            collapsed={objectsCollapsed}
            onToggleCollapsed={() => updatePrefs({ objectsCollapsed: !objectsCollapsed })}
            onItemPointerDown={onItemPointerDown}
            onActivateItem={onActivateItem}
            suppressClick={suppressClick}
            onAskToEnable={onAskToEnable}
          />
          <FlowCanvas
            editor={editor}
            nodeErrors={nodeErrors}
            tool={prefs.tool}
            snap={prefs.snap}
            insertEdgeId={dragView?.edgeId ?? null}
            externalGuides={externalGuides}
            canvasRef={canvasRef}
            pointerRef={pointerRef}
          />
        </div>
        <aside aria-label="Properties" className={`fe-properties ${propertiesCollapsed ? 'is-collapsed' : ''}`}>
          <div className="fe-panel-head">
            {!propertiesCollapsed && <h3 className="fe-panel-title">Properties</h3>}
            <button
              type="button"
              className="fe-icon-btn"
              onClick={() => updatePrefs({ propertiesCollapsed: !propertiesCollapsed })}
              title={propertiesCollapsed ? 'Show properties' : 'Hide properties'}
              aria-label={propertiesCollapsed ? 'Show properties' : 'Hide properties'}
              aria-expanded={!propertiesCollapsed}
            >
              {propertiesCollapsed ? <ChevronsLeft size={16} /> : <ChevronsRight size={16} />}
            </button>
          </div>
          {!propertiesCollapsed && <div className="fe-properties-body">{properties}</div>}
        </aside>
      </div>
      {preview}
    </div>
  );
};
