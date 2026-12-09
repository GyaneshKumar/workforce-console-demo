import { useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import { EMPTY_SELECTION, type EditorStore } from './editorStore';
import {
  copySelection,
  deleteSelection,
  duplicateSelection,
  nudgeSelection,
  pasteClipboard,
  selectAll,
} from './selectionActions';

export const FIT_PADDING = '48px';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

interface Options {
  editor: EditorStore;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  pointerRef: React.MutableRefObject<{ x: number; y: number } | null>;
}

/**
 * Editor shortcuts: Ctrl or Cmd with Z, Shift+Z, Y, A, C, V, D; Delete and Backspace; Escape;
 * Enter to type the title; arrows nudge; Shift+1 fits everything, Shift+2 the selection.
 * Listens on the window in the capture phase so React Flow's own arrow moves do not run.
 * Keys typed in a field (a title, the Properties panel, "Search objects") are left alone.
 */
export function useCanvasKeyboard({ editor, canvasRef, pointerRef }: Options): void {
  const rf = useReactFlow();
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const target = e.target instanceof Node ? e.target : null;
      const root = canvasRef.current?.closest('.fe-root');
      // Only when focus is in the editor or nowhere in particular (body).
      if (target && target !== document.body && root && !root.contains(target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      // An object being dragged in from "Objects" owns Escape (it cancels the drag).
      if (document.body.classList.contains('fe-dragging-object')) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const done = () => {
        e.preventDefault();
        e.stopPropagation();
      };

      if (mod && key === 'z') {
        done();
        if (e.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (mod && key === 'y') {
        done();
        editor.redo();
        return;
      }
      if (mod && key === 'a') {
        done();
        selectAll(editor);
        return;
      }
      if (mod && key === 'c') {
        if (copySelection(editor)) done();
        return;
      }
      if (mod && key === 'v') {
        if (pasteClipboard(editor, pointerRef.current)) done();
        return;
      }
      if (mod && key === 'd') {
        done();
        duplicateSelection(editor);
        return;
      }
      if (mod) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (deleteSelection(editor)) done();
        return;
      }
      if (e.key === 'Escape') {
        const { selection } = editor.getState();
        if (selection.nodeIds.length || selection.connectorIds.length) {
          done();
          editor.select(EMPTY_SELECTION);
        }
        return;
      }
      if (e.key === 'Enter') {
        const { selection } = editor.getState();
        if (selection.nodeIds.length === 1 && target instanceof HTMLElement && target.closest('.react-flow__node')) {
          done();
          editor.setEditingTitle(selection.nodeIds[0]);
        }
        return;
      }
      if (e.key.startsWith('Arrow')) {
        const step = e.shiftKey ? 1 : 8;
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (d && nudgeSelection(editor, d[0], d[1])) done();
        return;
      }
      if (e.shiftKey && (e.code === 'Digit1' || e.code === 'Digit2')) {
        done();
        const ids = editor.getState().selection.nodeIds;
        rf.fitView({
          padding: FIT_PADDING,
          duration: 280,
          maxZoom: 1,
          nodes: e.code === 'Digit2' && ids.length ? ids.map((id) => ({ id })) : undefined,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [canvasRef, editor, pointerRef, rf]);
}
