/**
 * View maths for the canvas. Pure.
 *
 * Opening view (lead review, 9 December; polish round A): fit the stage inside the visible canvas
 * with 48 px padding when that is at or above 75%, so box text is readable on open. A stage that
 * does not fit at 75% opens at 75% on its Start, with as much of the flow as fits to the right of
 * it; the canvas then shows that more lies beyond the edge (the minimap and a soft edge fade).
 * Fitting keeps clear of the minimap at the bottom right. The panels push the canvas, so the
 * canvas size given here is already what is visible.
 */

export const OPENING_MIN_ZOOM = 0.75;
export const OPENING_MAX_ZOOM = 1;
export const OPENING_PADDING_PX = 48;
/** The minimap: 160 by 104, 16 px from the bottom right of the canvas (FlowMinimap.tsx). */
export const MINIMAP_W = 160;
export const MINIMAP_H = 104;
export const MINIMAP_INSET = 16;
/** Least gap between the boxes and the minimap after a fit. */
const MINIMAP_CLEARANCE = 24;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface Frame {
  w: number;
  h: number;
}

/** Where the minimap sits on a canvas of this size, in screen pixels relative to the canvas. */
export function minimapRect(frame: Frame): Rect {
  return {
    x: frame.w - MINIMAP_INSET - MINIMAP_W,
    y: frame.h - MINIMAP_INSET - MINIMAP_H,
    w: MINIMAP_W,
    h: MINIMAP_H,
  };
}

/** Canvas-unit rectangle to screen pixels (relative to the canvas). */
export function toScreen(r: Rect, vp: Viewport): Rect {
  return { x: r.x * vp.zoom + vp.x, y: r.y * vp.zoom + vp.y, w: r.w * vp.zoom, h: r.h * vp.zoom };
}

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

interface FitOptions {
  pad?: number;
  minZoom?: number;
  maxZoom?: number;
  /** A screen area to keep the boxes off (the minimap). */
  avoid?: Rect | null;
}

/** Fits `content` centred in `area` (screen pixels) with `pad` all round, zoom clamped. */
function fitIn(content: Rect, area: Rect, pad: number, minZoom: number, maxZoom: number): Viewport {
  const roomW = Math.max(1, area.w - pad * 2);
  const roomH = Math.max(1, area.h - pad * 2);
  const raw = Math.min(roomW / Math.max(1, content.w), roomH / Math.max(1, content.h), maxZoom);
  const zoom = Math.max(minZoom, raw);
  return {
    zoom,
    x: area.x + (area.w - content.w * zoom) / 2 - content.x * zoom,
    y: area.y + (area.h - content.h * zoom) / 2 - content.y * zoom,
  };
}

/**
 * The view that shows all of `content` in a canvas of `frame` with `pad` all round, clear of
 * `avoid`: first centred in the whole canvas; if that puts a box under the minimap, fitted
 * beside it or above it, whichever is larger.
 */
export function fitViewport(content: Rect, frame: Frame, opts: FitOptions = {}): Viewport {
  const pad = opts.pad ?? OPENING_PADDING_PX;
  const minZoom = opts.minZoom ?? 0.25;
  const maxZoom = opts.maxZoom ?? 1;
  const whole = fitIn(content, { x: 0, y: 0, w: frame.w, h: frame.h }, pad, minZoom, maxZoom);
  const avoid = opts.avoid;
  if (!avoid || !intersects(toScreen(content, whole), avoid)) return whole;
  const beside = fitIn(content, { x: 0, y: 0, w: avoid.x - MINIMAP_CLEARANCE + pad, h: frame.h }, pad, minZoom, maxZoom);
  const above = fitIn(content, { x: 0, y: 0, w: frame.w, h: avoid.y - MINIMAP_CLEARANCE + pad }, pad, minZoom, maxZoom);
  return beside.zoom >= above.zoom ? beside : above;
}

/**
 * @param content the bounds of every box, in canvas units
 * @param start the Start box (or the first box), in canvas units
 * @param width the visible width of the canvas in px (the panels push it, so this is all visible)
 * @param height the visible height of the canvas in px
 * @param avoid the minimap's place on screen, when it is shown
 */
export function openingViewport(content: Rect, start: Rect | null, width: number, height: number, avoid: Rect | null = null): Viewport {
  const pad = OPENING_PADDING_PX;
  const fitted = fitViewport(content, { w: width, h: height }, { pad, minZoom: 0, maxZoom: OPENING_MAX_ZOOM, avoid });
  if (fitted.zoom >= OPENING_MIN_ZOOM) return fitted;
  const roomW = Math.max(1, width - pad * 2);
  const roomH = Math.max(1, height - pad * 2);
  const zoom = OPENING_MIN_ZOOM;
  const anchor = start ?? content;
  // Across: the Start at the left edge (or the whole width centred when it fits across).
  const x = content.w * zoom <= roomW ? (width - content.w * zoom) / 2 - content.x * zoom : pad - anchor.x * zoom;
  // Down: the whole height centred when it fits, else the Start centred, never leaving a gap above the top box.
  let y: number;
  if (content.h * zoom <= roomH) {
    y = (height - content.h * zoom) / 2 - content.y * zoom;
  } else {
    y = height / 2 - (anchor.y + anchor.h / 2) * zoom;
    y = Math.min(y, pad - content.y * zoom);
  }
  return { x, y, zoom };
}

/** Which edges of the canvas have boxes beyond them (the soft edge fade shows on those). */
export function overflowSides(content: Rect, vp: Viewport, frame: Frame): { left: boolean; right: boolean; top: boolean; bottom: boolean } {
  const s = toScreen(content, vp);
  return {
    left: s.x < -1,
    right: s.x + s.w > frame.w + 1,
    top: s.y < -1,
    bottom: s.y + s.h > frame.h + 1,
  };
}

/** True when all of `rect` is on screen, `margin` in from the edges and clear of `avoid`. */
export function isInView(rect: Rect, vp: Viewport, frame: Frame, avoid: Rect | null = null, margin = 0): boolean {
  const s = toScreen(rect, vp);
  const inside = s.x >= margin && s.y >= margin && s.x + s.w <= frame.w - margin && s.y + s.h <= frame.h - margin;
  return inside && !(avoid && intersects(s, avoid));
}

/**
 * The least pan (zoom kept) that brings `rect` on screen with `margin` from the edges and off
 * `avoid`; the same viewport when it is in view already. When it is larger than the canvas, its
 * top-left corner is shown.
 */
export function panToReveal(rect: Rect, vp: Viewport, frame: Frame, avoid: Rect | null = null, margin = 48): Viewport {
  const s = toScreen(rect, vp);
  const shift = (start: number, size: number, limit: number): number => {
    if (size > limit - margin * 2 || start < margin) return margin - start;
    if (start + size > limit - margin) return limit - margin - (start + size);
    return 0;
  };
  let dx = shift(s.x, s.w, frame.w);
  let dy = shift(s.y, s.h, frame.h);
  const moved = { ...s, x: s.x + dx, y: s.y + dy };
  if (avoid && intersects(moved, avoid)) {
    // Up above the minimap, or left of it, whichever is the smaller move.
    const up = avoid.y - MINIMAP_CLEARANCE - (moved.y + moved.h);
    const left = avoid.x - MINIMAP_CLEARANCE - (moved.x + moved.w);
    if (Math.abs(up) <= Math.abs(left) && moved.y + up >= margin) dy += up;
    else if (moved.x + left >= margin) dx += left;
  }
  return dx || dy ? { x: vp.x + dx, y: vp.y + dy, zoom: vp.zoom } : vp;
}

// ---- Panels opening and closing (fix round 3) ---------------------------------------------------
// "Properties" opening or closing and "Objects" collapsing change the canvas's size and place on
// screen. Nothing on the canvas moves with them: the pan is compensated so every box stays at the
// same screen position. Only when the selection ends up under a panel does the view pan, by the
// least amount that brings it 24 px clear.

/** The canvas element's place on screen (a DOMRect's left, top, width, height). */
export interface ScreenFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The viewport that keeps every box at the same screen position after the canvas moved from `was` to `now`. */
export function keepScreenPositions(vp: Viewport, was: ScreenFrame, now: ScreenFrame): Viewport {
  const dx = was.left - now.left;
  const dy = was.top - now.top;
  return dx || dy ? { x: vp.x + dx, y: vp.y + dy, zoom: vp.zoom } : vp;
}

/** Which edges of the canvas came inwards: a panel now covers what was there. */
export interface CoveredEdges {
  left: boolean;
  right: boolean;
}

export function coveredEdges(was: ScreenFrame, now: ScreenFrame): CoveredEdges {
  return { left: now.left > was.left, right: now.left + now.width < was.left + was.width };
}

export const REVEAL_MARGIN_PX = 24;

/**
 * When a panel now covers part of `rect` (canvas units), the least horizontal pan that brings it
 * `margin` px clear of the edge the panel came in from; null when no part of it is covered. Never pushes its other side out of view, unless
 * it is wider than the canvas.
 */
export function panClearOfPanels(
  rect: Rect,
  vp: Viewport,
  frame: Frame,
  edges: CoveredEdges,
  margin = REVEAL_MARGIN_PX
): Viewport | null {
  const s = toScreen(rect, vp);
  let dx = 0;
  // Only a selection a panel actually covers moves; one merely near the edge stays put.
  if (edges.right && s.x + s.w > frame.w) {
    dx = -Math.min(s.x + s.w - (frame.w - margin), Math.max(0, s.x - margin));
    if (s.w > frame.w - margin * 2) dx = margin - s.x;
  } else if (edges.left && s.x < 0) {
    dx = Math.min(margin - s.x, Math.max(0, frame.w - margin - (s.x + s.w)));
    if (s.w > frame.w - margin * 2) dx = margin - s.x;
  }
  dx = Math.round(dx);
  return dx ? { x: vp.x + dx, y: vp.y, zoom: vp.zoom } : null;
}

/** 160 ms ease for the reveal pan. */
export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
