import { createContext, useContext } from 'react';
import type { EditorStore } from './editorStore';

/** What a box on the canvas needs from the editor, without prop drilling through React Flow. */
export interface FlowEditorContextValue {
  editor: EditorStore;
  /** A finished resize: one undo step, size kept in `w` and `h`. */
  onResizeEnd: (nodeId: string, rect: { x: number; y: number; width: number; height: number }) => void;
  onResizeStart: () => void;
}

export const FlowEditorContext = createContext<FlowEditorContextValue | null>(null);

export function useFlowEditorContext(): FlowEditorContextValue {
  const value = useContext(FlowEditorContext);
  if (!value) throw new Error('FlowEditorContext is missing: render boxes inside FlowEditor.');
  return value;
}

/**
 * Pixels at the right of the canvas covered by the docked "Properties" panel while it is open.
 * The floating bars and the opening view keep clear of it.
 */
export const CanvasInsetContext = createContext<number>(0);

export function useCanvasInsetRight(): number {
  return useContext(CanvasInsetContext);
}
