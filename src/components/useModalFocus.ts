import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusablesIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

/**
 * Keyboard behaviour for a modal dialog or drawer (UI-15): on open, focus moves into it; Tab and
 * Shift+Tab stay inside it; Escape calls `onEscape` when given; on close, focus goes back to where it
 * was. When a guided tour has focus in its own card (the tour opens Demo controls itself), focus is
 * left there, so the tour can still be driven from the keyboard.
 */
export function useModalFocus<T extends HTMLElement>(open: boolean, onEscape?: () => void) {
  const ref = useRef<T | null>(null);
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    if (!open) return;
    const root = ref.current;
    if (!root) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const tourHasFocus = Boolean(before?.closest('[data-tour-card]'));
    if (!tourHasFocus && !root.contains(document.activeElement)) {
      (focusablesIn(root)[0] ?? root).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escapeRef.current) {
        e.stopPropagation();
        escapeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusablesIn(root);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    root.addEventListener('keydown', onKeyDown);
    return () => {
      root.removeEventListener('keydown', onKeyDown);
      const active = document.activeElement;
      const lost = !active || active === document.body || root.contains(active) || !active.isConnected;
      if (lost && before?.isConnected) before.focus();
    };
  }, [open]);

  return ref;
}
