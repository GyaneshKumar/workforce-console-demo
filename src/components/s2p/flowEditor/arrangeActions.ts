import { createContext, useContext } from 'react';
import type { FitViewOptions, ReactFlowInstance } from '@xyflow/react';

type Padding = NonNullable<FitViewOptions['padding']>;
import { objectsPhrase, type EditorStore } from './editorStore';
import { nodeRect, GHOST_PREFIX, type BoxNode, type ConnectorEdge } from './flowMapping';
import {
  ALIGN_LABELS,
  alignRects,
  arrangeStage,
  DIRECTION_WORDS,
  spaceRects,
  type AlignMode,
  type ArrangeDirection,
  type BoxSize,
  type SpaceAxis,
} from './autoArrange';
import { moveNodes } from './stageOps';
import type { Rect } from './alignmentGuides';
import { fitViewport, isInView, minimapRect } from './openingView';

/**
 * FE-04 toolbar and floating-bar actions: auto arrange, tidy, align, space evenly, fit. Each is
 * one undo step; boxes glide to their places. Layout maths is in autoArrange.ts.
 */

type Flow = ReactFlowInstance<BoxNode, ConnectorEdge>;

export const ARRANGE_GLIDE_MS = 300;
export const FIT_DURATION_MS = 300;
export const FIT_PADDING: Padding = '48px';

/** What the toolbar and the floating bar tell the editor shell (a toast, the live region). */
export interface FlowUi {
  /** A toast at the foot of the canvas; with `undo` it carries an "Undo" button. */
  notify(message: string, opts?: { undo?: boolean }): void;
}

export const FlowUiContext = createContext<FlowUi>({ notify: () => {} });
export const useFlowUi = (): FlowUi => useContext(FlowUiContext);

/** Each box's size on screen, in canvas units (what React Flow measured). */
export function measuredSizes(rf: Flow): Record<string, BoxSize> {
  const out: Record<string, BoxSize> = {};
  for (const n of rf.getNodes()) {
    if (n.id.startsWith(GHOST_PREFIX)) continue;
    const r = nodeRect(n);
    out[n.id] = { w: r.w, h: r.h };
  }
  return out;
}

function selectedRects(editor: EditorStore, rf: Flow): Record<string, Rect> {
  const { stage, selection } = editor.getState();
  const sizes = measuredSizes(rf);
  const ids = new Set(selection.nodeIds);
  const out: Record<string, Rect> = {};
  for (const n of stage.nodes) {
    if (!ids.has(n.id)) continue;
    const s = sizes[n.id] ?? { w: n.w ?? 216, h: n.h ?? 88 };
    out[n.id] = { x: n.x, y: n.y, ...s };
  }
  return out;
}

/** "Left to right" / "Top to bottom": the whole stage. Fits the view to the result. */
export function arrangeAll(editor: EditorStore, rf: Flow, ui: FlowUi, dir: ArrangeDirection): boolean {
  const { stage } = editor.getState();
  const result = arrangeStage(stage, measuredSizes(rf), dir);
  const same = JSON.stringify(result.stage) === JSON.stringify(stage);
  const changed = editor.apply(`arrange ${DIRECTION_WORDS[dir]}`, () => (same ? stage : result.stage), {
    animateMs: ARRANGE_GLIDE_MS,
  });
  if (!changed) {
    ui.notify(`Already arranged ${DIRECTION_WORDS[dir]}`);
    return false;
  }
  ui.notify(`Arranged ${DIRECTION_WORDS[dir]}`, { undo: true });
  window.setTimeout(() => fitIfOffView(rf), ARRANGE_GLIDE_MS + 20);
  return true;
}

/** "Tidy the selection": the selected boxes only, left to right, where they were. */
export function tidySelection(editor: EditorStore, rf: Flow, ui: FlowUi): boolean {
  const { stage, selection } = editor.getState();
  if (selection.nodeIds.length < 2) return false;
  const result = arrangeStage(stage, measuredSizes(rf), 'LR', selection.nodeIds);
  const what = objectsPhrase(selection.nodeIds.length);
  const same = JSON.stringify(result.stage) === JSON.stringify(stage);
  const changed = editor.apply(`tidy ${what}`, () => (same ? stage : result.stage), { animateMs: ARRANGE_GLIDE_MS });
  ui.notify(changed ? `Tidied ${what}` : `${what.charAt(0).toUpperCase()}${what.slice(1)} already tidy`, { undo: changed });
  if (changed) window.setTimeout(() => fitIfOffView(rf), ARRANGE_GLIDE_MS + 20);
  return changed;
}

export function alignSelection(editor: EditorStore, rf: Flow, mode: AlignMode): boolean {
  const rects = selectedRects(editor, rf);
  const positions = alignRects(rects, mode);
  if (!Object.keys(positions).length) return false;
  return editor.apply(
    `align ${objectsPhrase(Object.keys(rects).length)} ${ALIGN_LABELS[mode].toLowerCase()}`,
    (s) => moveNodes(s, positions),
    { animateMs: 160 }
  );
}

export function spaceSelection(editor: EditorStore, rf: Flow, axis: SpaceAxis): boolean {
  const rects = selectedRects(editor, rf);
  const positions = spaceRects(rects, axis);
  if (!Object.keys(positions).length) return false;
  return editor.apply(`space ${objectsPhrase(Object.keys(rects).length)} evenly ${axis}`, (s) => moveNodes(s, positions), {
    animateMs: 160,
  });
}

/** The canvas on screen, its size, and where the minimap is when it is shown. */
function canvasFrame(): { w: number; h: number; avoid: Rect | null } | null {
  const el = document.querySelector<HTMLElement>('.fe-canvas');
  if (!el || !el.clientWidth) return null;
  const frame = { w: el.clientWidth, h: el.clientHeight };
  return { ...frame, avoid: el.querySelector('.fe-minimap') ? minimapRect(frame) : null };
}

function allBounds(rf: Flow): Rect | null {
  const list = rf.getNodes().filter((n) => !n.id.startsWith(GHOST_PREFIX));
  if (!list.length) return null;
  const b = rf.getNodesBounds(list);
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}

/**
 * "Fit everything" (Shift+1): every box with 48 px padding, clear of the minimap. The panels push
 * the canvas, so its size is what is visible. Animated.
 */
export function fitEverything(rf: Flow): void {
  const frame = canvasFrame();
  const bounds = allBounds(rf);
  if (!frame || !bounds) {
    rf.fitView({ padding: FIT_PADDING, duration: FIT_DURATION_MS, maxZoom: 1 });
    return;
  }
  void rf.setViewport(fitViewport(bounds, frame, { pad: 48, minZoom: 0.25, maxZoom: 1, avoid: frame.avoid }), {
    duration: FIT_DURATION_MS,
  });
}

/** After auto arrange or tidy: fit only when a box would be off the view or under the minimap. */
export function fitIfOffView(rf: Flow): void {
  const frame = canvasFrame();
  const bounds = allBounds(rf);
  if (!frame || !bounds) return;
  if (!isInView(bounds, rf.getViewport(), frame, frame.avoid, 8)) fitEverything(rf);
}

/** "Fit the selection" (Shift+2): 48 px padding, animated. */
export function fitSelection(editor: EditorStore, rf: Flow): void {
  const ids = editor.getState().selection.nodeIds;
  if (!ids.length) {
    fitEverything(rf);
    return;
  }
  rf.fitView({ padding: FIT_PADDING, duration: FIT_DURATION_MS, maxZoom: 1.5, nodes: ids.map((id) => ({ id })) });
}
