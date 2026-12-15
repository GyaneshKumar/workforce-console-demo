import { useEffect } from 'react';
import { useReactFlow } from '@xyflow/react';
import { EMPTY_SELECTION, type EditorStore } from './editorStore';
import { fitEverything, fitSelection } from './arrangeActions';
import { flowOrder } from './autoArrange';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import {
  copySelection,
  deleteSelection,
  duplicateSelection,
  nudgeSelection,
  pasteClipboard,
  selectAll,
} from './selectionActions';

export { FIT_PADDING } from './arrangeActions';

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
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && e.target instanceof HTMLElement && e.target.closest('.fe-search')) {
        // First Escape leaves "Search objects" (the panel clears and blurs it); focus goes to the
        // canvas, so the next Escape clears the selection.
        window.requestAnimationFrame(() => {
          const active = document.activeElement;
          if (!active || active === document.body) canvasRef.current?.focus({ preventScroll: true });
        });
        return;
      }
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
        // A control outside the canvas (the "Discard this draft?" question, a menu) owns its Escape.
        const canvas = canvasRef.current;
        if (target && target !== document.body && canvas && !canvas.contains(target)) return;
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
        if (e.code === 'Digit2') fitSelection(editor, rf);
        else fitEverything(rf);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [canvasRef, editor, pointerRef, rf]);
}

// ---------------------------------------------------------------------------------------------
// Keys of the editor shell: Tab order on the canvas, "?" and "/"
// ---------------------------------------------------------------------------------------------

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusablesIn(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0 && !el.closest('[inert]') && el.getAttribute('aria-hidden') !== 'true'
  );
}

/** Boxes in flow order (from "Start", "Yes" before "No"), then connectors in the order of their source. */
export function canvasTabOrder(stage: Parameters<typeof flowOrder>[0]): { id: string; kind: 'node' | 'edge' }[] {
  const nodes = flowOrder(stage);
  const rank = new Map(nodes.map((id, i) => [id, i]));
  const conns = [...stage.connectors]
    .filter((c) => rank.has(c.sourceId) && rank.has(c.targetId))
    .sort((a, b) => rank.get(a.sourceId)! - rank.get(b.sourceId)! || rank.get(a.targetId)! - rank.get(b.targetId)!);
  return [...nodes.map((id) => ({ id, kind: 'node' as const })), ...conns.map((c) => ({ id: c.id, kind: 'edge' as const }))];
}

interface ShellOptions {
  editor: EditorStore;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  /** "?": open or close the shortcut list. */
  onToggleShortcuts: () => void;
  /** "/": put the cursor in "Search objects" (opening the panel when it is collapsed). */
  onSearch: () => void;
}

/**
 * FE-05 keyboard: Tab and Shift+Tab move through the boxes in flow order, then the connectors,
 * selecting each; past the last (or before the first) focus leaves the canvas as usual. "?" opens
 * the shortcut list, "/" the object search.
 */
export function useEditorShellKeys({ editor, canvasRef, onToggleShortcuts, onSearch }: ShellOptions): void {
  useEffect(() => {
    const elementFor = (item: { id: string; kind: 'node' | 'edge' }): HTMLElement | null => {
      const cls = item.kind === 'node' ? 'react-flow__node' : 'react-flow__edge';
      return canvasRef.current?.querySelector<HTMLElement>(`.${cls}[data-id="${CSS.escape(item.id)}"]`) ?? null;
    };
    const focusItem = (item: { id: string; kind: 'node' | 'edge' }): boolean => {
      const el = elementFor(item);
      if (!el) return false;
      editor.select(item.kind === 'node' ? { nodeIds: [item.id], connectorIds: [] } : { nodeIds: [], connectorIds: [item.id] });
      el.focus();
      return true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const canvas = canvasRef.current;
      const root = canvas?.closest('.fe-root');
      if (!canvas || !root) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const inEditor = !target || target === document.body || root.contains(target);
      if (!inEditor) return;

      if (e.key === 'Tab') {
        if (target && isTyping(target)) {
          // A title being typed on the canvas: Tab leaves it like a blur.
          if (!canvas.contains(target)) return;
        }
        const order = canvasTabOrder(editor.getState().stage);
        if (!order.length) return;
        let onItem = target?.closest<HTMLElement>('.react-flow__node, .react-flow__edge') ?? null;
        // Focus fell to the page (a title was just typed): carry on from the selected box.
        if (!onItem && (!target || target === document.body)) {
          const sel = editor.getState().selection;
          const id = sel.nodeIds[0] ?? sel.connectorIds[0];
          if (id) onItem = elementFor({ id, kind: sel.nodeIds[0] ? 'node' : 'edge' });
        }
        if (onItem && canvas.contains(onItem)) {
          const id = onItem.getAttribute('data-id');
          const i = order.findIndex((o) => o.id === id);
          const next = i + (e.shiftKey ? -1 : 1);
          e.preventDefault();
          e.stopPropagation();
          if (i >= 0 && next >= 0 && next < order.length && focusItem(order[next])) return;
          // Out of the canvas: the focusable before or after it in the page.
          const all = focusablesIn(document).filter((el) => !canvas.contains(el));
          const after = all.find((el) => canvas.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
          const before = [...all].reverse().find((el) => canvas.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
          // The editor keeps Tab inside itself: past its last control, round to its first.
          const scope = focusablesIn(root.closest('.fe-workspace-layer') ?? root).filter((el) => !canvas.contains(el));
          (e.shiftKey ? before ?? scope[scope.length - 1] : after ?? scope[0])?.focus();
          return;
        }
        // Coming into the canvas from outside: start at the first box (or the last connector).
        if (target && !canvas.contains(target)) {
          const all = focusablesIn(document);
          const i = all.indexOf(target);
          const natural = all[i + (e.shiftKey ? -1 : 1)];
          if (natural && canvas.contains(natural)) {
            const item = e.shiftKey ? order[order.length - 1] : order[0];
            if (focusItem(item)) {
              e.preventDefault();
              e.stopPropagation();
            }
          }
        }
        return;
      }

      if (target && isTyping(target)) return;
      if (e.key === '?') {
        e.preventDefault();
        onToggleShortcuts();
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        onSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    // When a title typed on the canvas is finished, focus goes back to its box, not to the page.
    let editing = editor.getState().editingTitleId;
    const unsubscribe = editor.subscribe(() => {
      const now = editor.getState().editingTitleId;
      const was = editing;
      editing = now;
      if (!was || now) return;
      window.requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        elementFor({ id: was, kind: 'node' })?.focus({ preventScroll: true });
      });
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      unsubscribe();
    };
  }, [canvasRef, editor, onSearch, onToggleShortcuts]);
}
