import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './flowEditor.css';
import { Pin, PinOff, X } from 'lucide-react';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { useEditorState, type EditorStore } from './editorStore';
import { FlowCanvas, type CanvasTool } from './FlowCanvas';
import { FlowObjectsPanel } from './FlowObjectsPanel';
import { DraftSaveState, FlowToolbar } from './FlowToolbar';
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
import { useEditorFocusScope, useNoTextSelectionWhileDragging } from './useEditorFocus';
import { tourDid } from '../../../utils/tourKeys';

interface FlowEditorProps {
  editor: EditorStore;
  /** Validation problems per box id (red outline and badge). */
  nodeErrors: Record<string, string[]>;
  /** "Objects" groups. Default: the four kinds of the old palette. */
  objectGroups?: FlowObjectGroup[];
  /** The Properties panel's content (the page's S2PEditorProperties). */
  properties: React.ReactNode;
  /** Toolbar right side: "Discard draft", "Publish". */
  actions: React.ReactNode;
  /** The top bar's left: "Edit the Invoice stage" and its version line (the save state follows it). */
  heading?: { title: string; kicker?: string; line: string; tip?: string };
  /** More toolbar tools after "Undo" and "Redo" (the page's "Reset to default"). */
  extraTools?: React.ReactNode;
  /** "Close": back to the Flow page; the draft is kept. Stays usable when the draft could not be read. */
  onClose?: () => void;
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
  /** Iris FE-06: "Enable" on a "Not enabled" item, for a person who may enable; opens its switch. */
  onEnableEmployee?: (employeeId: string) => void;
}

interface EditorPrefs {
  tool: CanvasTool;
  snap: boolean;
  minimap: boolean;
  /** "Properties" stays open with nothing selected. */
  propertiesPinned: boolean;
}

const PREFS_KEY = 'wc_flow_editor_prefs_v2';
const DEFAULT_PREFS: EditorPrefs = {
  tool: 'select',
  snap: false,
  minimap: true,
  propertiesPinned: false,
};
const NARROW_QUERY = '(max-width: 899px)';
/** Under this window width "Objects" opens as its 48 px icon rail. */
const OBJECTS_RAIL_BELOW_PX = 1200;
/** The docked "Properties" panel's width (set as --fe-properties-w): narrower on a small window. */
export const PROPERTIES_PANEL_W = 340;
const PROPERTIES_PANEL_W_SMALL = 312;
const SMALL_QUERY = '(max-width: 1279px)';

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const change = () => setOn(mq.matches);
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, [query]);
  return on;
}

function loadPrefs(): EditorPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<EditorPrefs>;
    return {
      tool: p.tool === 'pan' ? 'pan' : 'select',
      snap: p.snap === true,
      minimap: p.minimap !== false,
      propertiesPinned: p.propertiesPinned === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function useNarrow(): boolean {
  return useMedia(NARROW_QUERY);
}

/**
 * The flow editor (iris-ui-ux.md "Flow editor, 9 December 2026"; lead review of the room, 9
 * December): a full-window workspace. A slim top bar (stage name and version, toolbar, status,
 * "Discard draft", "Publish", "Close"); "Objects" docked left (264 px, or a 48 px icon rail); the
 * canvas takes everything else; "Properties" slides in from the right while something is selected,
 * or stays when pinned. The panels push the canvas, never cover it (polish round A). Edits go through `editor` (editorStore.ts); this
 * component holds only view preferences, the toast, the shortcut list and the live region.
 */
export const FlowEditor: React.FC<FlowEditorProps> = (props) => {
  const narrow = useNarrow();
  if (narrow) {
    return (
      <div className="fe-root fe-workspace fe-narrow">
        <header className="fe-topbar">
          {props.heading && <TopbarHeading heading={props.heading} />}
          {props.onClose && <CloseButton onClose={props.onClose} />}
        </header>
        <div className="fe-narrow-body">
          <div className="fe-narrow-note" role="status">
            The flow editor needs a wider window. You can still view the flow.
          </div>
          {props.narrowView}
        </div>
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <FlowEditorInner {...props} />
    </ReactFlowProvider>
  );
};

const TopbarHeading: React.FC<{ heading: NonNullable<FlowEditorProps['heading']>; editor?: EditorStore }> = ({ heading, editor }) => (
  <div className="fe-topbar-heading">
    <h2 className="fe-topbar-title">{heading.title}</h2>
    <p className="fe-topbar-sub" title={heading.tip}>
      {heading.kicker && <span className="fe-topbar-kicker">{heading.kicker} ·</span>}
      <span className="fe-topbar-line">{heading.line}</span>
      {editor && (
        <>
          <span aria-hidden="true"> · </span>
          <DraftSaveState editor={editor} />
        </>
      )}
    </p>
  </div>
);

const CloseButton: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <button type="button" className="fe-close-btn" onClick={onClose} title="Close the editor. The draft is kept.">
    <X size={16} aria-hidden="true" />
    <span className="fe-close-label">Close</span>
  </button>
);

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
  onEnableEmployee,
  heading,
  extraTools,
  onClose,
}) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const [prefs, setPrefs] = useState<EditorPrefs>(loadPrefs);
  const [objectsRail, setObjectsRail] = useState<boolean>(() => window.innerWidth < OBJECTS_RAIL_BELOW_PX);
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
    (item: FlowObjectItem, topLeft: { x: number; y: number }, edgeId: string | null, altKey: boolean, size?: { w: number; h: number }) =>
      dropObject(editor, item, topLeft, edgeId, snapRef.current && !altKey, size),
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
    // A guided tour step done by hand moves the tour on (tourKeys.ts).
    if (lastAction?.kind !== 'apply') return;
    if (/^insert /.test(lastAction.label)) tourDid('flow-insert');
    else if (/^connect /.test(lastAction.label)) tourDid('flow-connect');
    else if (/^arrange /.test(lastAction.label)) tourDid('flow-arrange');
  }, [lastAction]);

  // "?" and "/" and the canvas's Tab order. Focus goes back where it was when the list closes
  // (the canvas when it was nowhere in particular).
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shortcutsTriggerRef = useRef<HTMLElement | null>(null);
  const closeShortcuts = useCallback(() => {
    setShortcutsOpen(false);
    const back = shortcutsTriggerRef.current;
    window.requestAnimationFrame(() => {
      if (back && back.isConnected && back !== document.body) back.focus({ preventScroll: true });
      else canvasRef.current?.focus({ preventScroll: true });
    });
  }, []);
  const toggleShortcuts = useCallback(() => {
    setShortcutsOpen((open) => {
      if (!open) shortcutsTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      return !open;
    });
  }, []);
  const objectsCollapsed = objectsRail && !forcePanelsOpen;
  const focusSearch = useCallback(() => {
    const find = () => canvasRef.current?.closest('.fe-root')?.querySelector<HTMLInputElement>('.fe-search input');
    const input = find();
    if (input) {
      input.focus();
      return;
    }
    setObjectsRail(false);
    window.requestAnimationFrame(() => find()?.focus());
  }, []);
  useEditorShellKeys({
    editor,
    canvasRef,
    onToggleShortcuts: toggleShortcuts,
    onSearch: focusSearch,
  });

  const externalGuides: Guide[] = dragView?.guides ?? [];
  const hasSelection = useEditorState(editor, (s) => s.selection.nodeIds.length + s.selection.connectorIds.length > 0);
  const propertiesOpen = !loadFailed && (hasSelection || prefs.propertiesPinned || Boolean(forcePanelsOpen));
  const panelW = useMedia(SMALL_QUERY) ? PROPERTIES_PANEL_W_SMALL : PROPERTIES_PANEL_W;
  const rootRef = useRef<HTMLDivElement | null>(null);
  // The full-window editor is the only thing Tab reaches; "Close" gives focus back to what opened it.
  useEditorFocusScope(rootRef);
  useNoTextSelectionWhileDragging(rootRef);
  useLayoutEffect(() => {
    rootRef.current?.style.setProperty('--fe-properties-w', `${panelW}px`);
  }, [panelW]);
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
      <div ref={rootRef} className={`fe-root fe-workspace ${propertiesOpen ? 'has-properties' : ''}`}>
        <header className="fe-topbar">
          {heading && <TopbarHeading heading={heading} editor={editor} />}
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
              extraTools={extraTools}
            />
          </div>
          {onClose && <CloseButton onClose={onClose} />}
        </header>
        {loadFailed ? (
          <div className="fe-load-failed-zone">
            <FlowLoadFailed {...loadFailed} />
          </div>
        ) : (
          <div className="fe-body">
            {/* Admin tour step 3 highlights "Objects" and the canvas together, not "Properties". */}
            <div data-tour="tour-s2p-decision-props" className="fe-work">
              <FlowObjectsPanel
                groups={objectGroups ?? DEFAULT_OBJECT_GROUPS}
                collapsed={objectsCollapsed}
                onToggleCollapsed={() => setObjectsRail(!objectsCollapsed)}
                onItemPointerDown={onItemPointerDown}
                onActivateItem={onActivateItem}
                suppressClick={suppressClick}
                onAskToEnable={onAskToEnable}
                onEnableEmployee={onEnableEmployee}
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
            <aside
              aria-label="Properties"
              className={`fe-properties ${propertiesOpen ? 'is-open' : ''}`}
              inert={!propertiesOpen}
              aria-hidden={!propertiesOpen || undefined}
            >
              <div className="fe-panel-head">
                <h3 className="fe-panel-title">Properties</h3>
                <button
                  type="button"
                  className={`fe-icon-btn ${prefs.propertiesPinned ? 'is-on' : ''}`}
                  onClick={() => updatePrefs({ propertiesPinned: !prefs.propertiesPinned })}
                  title={prefs.propertiesPinned ? 'Unpin: close when nothing is selected' : 'Pin open'}
                  aria-label={prefs.propertiesPinned ? 'Unpin properties' : 'Pin properties open'}
                  aria-pressed={prefs.propertiesPinned}
                >
                  {prefs.propertiesPinned ? <PinOff size={15} /> : <Pin size={15} />}
                </button>
              </div>
              <div className="fe-properties-body">{properties}</div>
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
