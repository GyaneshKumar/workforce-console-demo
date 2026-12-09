/**
 * Where the canvas opens (lead review, 9 December): fit the stage, but never below 75%, so box
 * text is readable on open. A stage that does not fit at 75% opens at 75% on its Start, with as
 * much of the flow as fits to the right of it. Pure.
 */

export const OPENING_MIN_ZOOM = 0.75;
export const OPENING_MAX_ZOOM = 1;
export const OPENING_PADDING_PX = 48;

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

/**
 * @param content the bounds of every box, in canvas units
 * @param start the Start box (or the first box), in canvas units
 * @param width the visible width of the canvas in px (without a panel that covers it)
 * @param height the visible height of the canvas in px
 */
export function openingViewport(content: Rect, start: Rect | null, width: number, height: number): Viewport {
  const pad = OPENING_PADDING_PX;
  const roomW = Math.max(1, width - pad * 2);
  const roomH = Math.max(1, height - pad * 2);
  const fit = Math.min(roomW / Math.max(1, content.w), roomH / Math.max(1, content.h), OPENING_MAX_ZOOM);
  if (fit >= OPENING_MIN_ZOOM) {
    return {
      zoom: fit,
      x: (width - content.w * fit) / 2 - content.x * fit,
      y: (height - content.h * fit) / 2 - content.y * fit,
    };
  }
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
