import type { S2PStageNode } from '../../../data/s2pStageWorkflows';

/**
 * Box sizes and shapes on the flow editor canvas (iris-ui-ux.md, FE-01 "Not rigid").
 * A box's width is `node.w` when set by hand, else its kind's default. Its height grows with its
 * text; `node.h` is the least height the person resized it to.
 */

export const GRID = 8;
export const BOX_MIN_W = 168;
export const BOX_MIN_H = 64;
export const PILL_MIN_W = 96;
export const PILL_MIN_H = 40;
/** Before a box is measured on screen, code that places things next to it assumes this height. */
export const BOX_ESTIMATED_H = 88;
/** Gap used when a box is added "to the right of" another (FE-02 click-to-add, matches FE-04's 80 across). */
export const GAP_ACROSS = 80;

export type BoxShape = 'rect' | 'decision' | 'pill';

/** Steps are rounded rectangles, "Decision" has pointed ends, "Start" and "End" are pills. */
export function boxShape(node: Pick<S2PStageNode, 'nodeKind' | 'objectId'>): BoxShape {
  if (node.nodeKind === 'decision') return 'decision';
  // [decide] The model has no Start or End kind yet; the object list (src/data/flowObjects.ts)
  // marks them by `objectId`, so a pill is drawn for those two ids.
  if (node.objectId === 'start' || node.objectId === 'end') return 'pill';
  return 'rect';
}

export function defaultBoxWidth(node: Pick<S2PStageNode, 'nodeKind' | 'objectId'>): number {
  const shape = boxShape(node);
  if (shape === 'pill') return 120;
  if (shape === 'decision') return 232;
  return 216;
}

export function boxWidth(node: S2PStageNode): number {
  return node.w ?? defaultBoxWidth(node);
}

export function boxMinHeight(node: S2PStageNode): number {
  if (node.h) return node.h;
  const shape = boxShape(node);
  return shape === 'pill' ? PILL_MIN_H : BOX_MIN_H;
}

export function resizeLimits(node: Pick<S2PStageNode, 'nodeKind' | 'objectId'>): { minWidth: number; minHeight: number } {
  return boxShape(node) === 'pill'
    ? { minWidth: PILL_MIN_W, minHeight: PILL_MIN_H }
    : { minWidth: BOX_MIN_W, minHeight: BOX_MIN_H };
}

export function snapToGrid(value: number, grid = GRID): number {
  return Math.round(value / grid) * grid;
}
