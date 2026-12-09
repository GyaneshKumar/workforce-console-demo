/**
 * Where the floating bar over a selection goes (lead review, 9 December): above the selection's
 * bounding box with an 8 px gap; below it when there is no room above; beside it when there is
 * room on neither; it never covers the selected boxes while any of those fits. Screen pixels,
 * relative to the canvas. Pure.
 */

export const FLOATING_BAR_GAP_PX = 8;
const EDGE_PX = 8;

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type BarSide = 'above' | 'below' | 'right' | 'left' | 'inside';

export interface BarPlace {
  x: number;
  y: number;
  side: BarSide;
}

/**
 * @param sel the selection's bounding box on screen
 * @param bar the bar's size
 * @param viewW the canvas width that is not covered (a docked panel excluded)
 * @param viewH the canvas height
 */
export function placeFloatingBar(sel: ScreenRect, bar: { w: number; h: number }, viewW: number, viewH: number): BarPlace {
  const g = FLOATING_BAR_GAP_PX;
  const clampX = (x: number) => Math.max(EDGE_PX, Math.min(x, viewW - EDGE_PX - bar.w));
  const clampY = (y: number) => Math.max(EDGE_PX, Math.min(y, viewH - EDGE_PX - bar.h));
  const cx = clampX(sel.x + sel.w / 2 - bar.w / 2);
  const above = sel.y - g - bar.h;
  if (above >= EDGE_PX) return { x: cx, y: above, side: 'above' };
  const below = sel.y + sel.h + g;
  if (below + bar.h <= viewH - EDGE_PX) return { x: cx, y: below, side: 'below' };
  const midY = clampY(sel.y + sel.h / 2 - bar.h / 2);
  const right = sel.x + sel.w + g;
  if (right + bar.w <= viewW - EDGE_PX) return { x: right, y: midY, side: 'right' };
  const left = sel.x - g - bar.w;
  if (left >= EDGE_PX) return { x: left, y: midY, side: 'left' };
  // The selection fills the view: the top edge of the view.
  return { x: cx, y: EDGE_PX, side: 'inside' };
}
