import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './flowEditor.css';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { useEditorState, type EditorStore } from './editorStore';
import { FlowCanvas, type CanvasTool } from './FlowCanvas';
import { FlowObjectsPanel } from './FlowObjectsPanel';
import { FlowToolbar } from './FlowToolbar';
import { DEFAULT_OBJECT_GROUPS, type FlowObjectGroup, type FlowObjectItem } from './objectTypes';
import { useObjectDrag } from './useObjectDrag';
import { addObjectByClick, dropObject } from './objectPlacement';
import type { Guide } from './alignmentGuides';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { FlowUiContext, type FlowUi } from './arrangeActions';
import { FlowMinimap } from './FlowMinimap';
import { ShortcutList } from './ShortcutList';
import { useEditorShellKeys } from './useCanvasKeyboard';
import { FlowEmptyStage, FlowLoadFailed, FlowToast, announcementFor, type ToastState } from './FlowEditorStates';
import { addNextItemsFor, moreItemsFor } from './AddNextMenu';
import { useFlowChecksValue } from './flowChecksContext';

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
  /** FE-05 empty stage: "Copy the published version" copies this stage's boxes and connectors. */
  publishedStage?: S2PStageWorkflow | null;
  /** FE-05 "Too small": under 900 px wide the editor shows this read-only view instead. */
  narrowView?: React.ReactNode;
  /** FE-05 load failure: the kept draft could not be read. The canvas is covered until one is chosen. */
  loadFailed?: { onRetry: () => void; onOpenPublished: () => void } | null;
  /** Iris FE-06: "Ask to enable" on a "Not enabled for Norvik" item; left out when the person may not ask. */
  onAskToEnable?: (employeeId: string) => void;
}

interface EditorPrefs {
  tool: CanvasTool;
  snap: boolean;
  minimap: boolean;
  objectsCollapsed: boolean;
  propertiesCollapsed: boolean;
}

const PREFS_KEY = 'wc_flow_editor_prefs_v1';
const DEFAULT_PREFS: EditorPrefs = {
  tool: 'select',
  snap: false,
  minimap: true,
  objectsCollapsed: false,
  propertiesCollapsed: false,
};
const NARROW_QUERY = '(max-width: 899px)';

function loadPrefs(): EditorPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<EditorPrefs>;
    return {
      tool: p.tool === 'pan' ? 'pan' : 'select',
      snap: p.snap === true,
      minimap: p.minimap !== false,
      objectsCollapsed: p.objectsCollapsed === true,
      propertiesCollapsed: p.propertiesCollapsed === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/**
 * The flow editor (iris-ui-ux.md "Flow editor, 9 December 2026"): toolbar above; "Objects" on the
 * left, the open canvas in the centre, "Properties" on the right. Edits go through `editor`
 * (editorStore.ts); this component holds only view preferences, the toast, the shortcut list and
 * the screen reader's live region.
 */
export const FlowEditor: React.FC<FlowEditorProps> = (props) => {
  const narrow = useNarrow();
  if (narrow) {
    return (
      <div className="fe-root fe-narrow">
        <div className="fe-narrow-note" role="status">
          The flow editor needs a wider window. You can still view the flow.
        </div>
        {props.narrowView}
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <FlowEditorInner {...props} />
    </ReactFlowProvider>
  );
};

const FlowEditorInner: React.FC<FlowEditorProps> = ({
  editor,
  nodeErrors,
  objectGroups,
  properties,
  actions,
  forcePanelsOpen,
  publishedStage,
  loadFailed,
  onAskToEnable,
}) => {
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
    [editor],
  );
  const { view: dragView, onItemPointerDown, preview, suppressClick } = useObjectDrag({ canvasRef, getStage, onDrop });

  const onActivateItem = useCallback(
    (item: FlowObjectItem) => addObjectByClick(editor, rf, item, canvasRef.current, snapRef.current),
    [editor, rf],
  );

  // Toast ("Arranged left to right · Undo") and the polite live region.
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const ui = useMemo<FlowUi>(
    () => ({
      notify(message, opts) {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        setToast({ message, undo: Boolean(opts?.undo), key: Date.now() });
        toastTimer.current = window.setTimeout(() => setToast(null), 5000);
      },
    }),
    [],
  );
  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const lastAction = useEditorState(editor, (s) => s.lastAction);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    if (lastAction) setAnnouncement(announcementFor(lastAction));
  }, [lastAction]);

  // "?" and "/" and the canvas's Tab order.
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  const toggleShortcuts = useCallback(() => setShortcutsOpen((v) => !v), []);
  const objectsCollapsed = prefs.objectsCollapsed && !forcePanelsOpen;
  const focusSearch = useCallback(() => {
    const find = () => canvasRef.current?.closest('.fe-root')?.querySelector<HTMLInputElement>('.fe-search input');
    const input = find();
    if (input) {
      input.focus();
      return;
    }
    updatePrefs({ objectsCollapsed: false });
    window.requestAnimationFrame(() => find()?.focus());
  }, [updatePrefs]);
  useEditorShellKeys({
    editor,
    canvasRef,
    onToggleShortcuts: toggleShortcuts,
    onSearch: focusSearch,
  });

  const externalGuides: Guide[] = dragView?.guides ?? [];
  const propertiesCollapsed = prefs.propertiesCollapsed && !forcePanelsOpen;
  const empty = useEditorState(editor, (s) => s.stage.nodes.length === 0);

  // FE-03 "Add next": the workspace's own lists (enabled digital employees, connected systems),
  // from src/data/flowObjects.ts with the same context as "Objects" and "things to fix".
  const checksInput = useFlowChecksValue()?.input;
  const stageIndex = useEditorState(editor, (s) => s.stage.stageIndex);
  const addNext = useMemo(() => {
    if (!checksInput) return { items: undefined, more: undefined };
    const ctx = {
      isEnabled: checksInput.isEnabled,
      connectedSystems: checksInput.connectedSystems,
      organisationName: checksInput.organisationName,
    };
    const stageNow = editor.getState().stage;
    return { items: addNextItemsFor(stageNow, ctx), more: moreItemsFor(stageNow, ctx) };
    // The lists depend on the stage only through its index (stageIndex); a box is made from the live stage.
  }, [checksInput, stageIndex, editor]);

  return (
    <FlowUiContext.Provider value={ui}>
      <div className="fe-root">
        <div className="fe-toolbar-wrap" inert={Boolean(loadFailed)}>
          <FlowToolbar
            editor={editor}
            tool={prefs.tool}
            onTool={(tool) => updatePrefs({ tool })}
            snap={prefs.snap}
            onSnap={(snap) => updatePrefs({ snap })}
            minimap={prefs.minimap}
            onMinimap={(minimap) => updatePrefs({ minimap })}
            actions={actions}
          />
        </div>
        {loadFailed ? (
          <div className="fe-load-failed-zone">
            <FlowLoadFailed {...loadFailed} />
          </div>
        ) : (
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
                addNextItems={addNext.items}
                addNextMore={addNext.more}
              >
                {prefs.minimap && !empty && <FlowMinimap />}
                {empty && <FlowEmptyStage editor={editor} publishedStage={publishedStage ?? null} canvasRef={canvasRef} />}
                {toast && <FlowToast toast={toast} editor={editor} onClose={() => setToast(null)} />}
              </FlowCanvas>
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
        )}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
        {preview}
        {shortcutsOpen && <ShortcutList onClose={closeShortcuts} />}
      </div>
    </FlowUiContext.Provider>
  );
};
