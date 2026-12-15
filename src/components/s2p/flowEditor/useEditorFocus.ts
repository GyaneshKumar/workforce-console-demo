import { useEffect, useState } from 'react';

/**
 * Focus and selection rules of the full-window editor (polish round A, items 4 and 7).
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0 && !el.closest('[inert]') && el.getAttribute('aria-hidden') !== 'true'
  );
}

/** The control focused last outside the editor (the trigger to give focus back to). */
let lastFocused: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusin',
    (e) => {
      const t = e.target;
      if (t instanceof HTMLElement && t !== document.body && !t.closest('.fe-workspace-layer')) lastFocused = t;
    },
    true
  );
}

/** The page may have drawn the opening control anew while the editor was open: find it again. */
function sameControl(el: HTMLElement): HTMLElement | null {
  if (el.id) return document.getElementById(el.id);
  const label = el.getAttribute('aria-label');
  if (label) return document.querySelector<HTMLElement>(`${el.tagName.toLowerCase()}[aria-label="${CSS.escape(label)}"]`);
  return null;
}

/** The guided tour's card sits over the editor and must stay usable. */
const KEEP_LIVE = '[data-tour-card]';

function isEditable(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

/**
 * The console behind the editor is inert (nothing there takes focus, clicks or text selection)
 * and Tab wraps inside the editor (and the tour card, when the tour runs). When the editor goes,
 * focus returns to the control that opened it.
 */
export function useEditorFocusScope(rootRef: React.RefObject<HTMLElement | null>): void {
  // What opened the editor: the control focused last before it (the opening button may be
  // disabled, and so blurred, by the time the editor is drawn).
  const [trigger] = useState<HTMLElement | null>(() => {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (active instanceof HTMLElement && active !== document.body && !active.closest('.fe-workspace-layer')) return active;
    return lastFocused && lastFocused.isConnected ? lastFocused : null;
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const layer = (root.closest('.fe-workspace-layer') as HTMLElement | null) ?? root;
    const made = new Set<HTMLElement>();

    // Everything outside the layer goes inert, except whatever holds the tour card.
    const apply = () => {
      const visit = (el: Element) => {
        if (!(el instanceof HTMLElement) || el === layer || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
        // The editor's own pieces drawn on the page (a refused-drop note, the dragged object).
        if (el.parentElement === document.body && /(^|\s)fe-/.test(el.className)) return;
        if (el.matches(KEEP_LIVE)) {
          if (made.has(el)) {
            el.inert = false;
            made.delete(el);
          }
          return;
        }
        if (el.contains(layer) || el.querySelector(KEEP_LIVE)) {
          if (made.has(el)) {
            el.inert = false;
            made.delete(el);
          }
          Array.from(el.children).forEach(visit);
          return;
        }
        if (!el.inert) {
          el.inert = true;
          made.add(el);
        }
      };
      Array.from(document.body.children).forEach(visit);
    };
    apply();
    // The tour can start, move or end while the editor is open: keep its card live.
    let queued = 0;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = window.requestAnimationFrame(() => {
        queued = 0;
        apply();
      });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.fe-root [aria-modal="true"]')) return;
      const card = document.querySelector(KEEP_LIVE);
      const list = [...focusables(layer), ...(card ? focusables(card) : [])];
      if (!list.length) return;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const i = active ? list.indexOf(active) : -1;
      const outside = !active || active === document.body || (!layer.contains(active) && !card?.contains(active));
      let next: HTMLElement | null = null;
      if (outside) next = e.shiftKey ? list[list.length - 1] : list[0];
      else if (e.shiftKey && i === 0) next = list[list.length - 1];
      else if (!e.shiftKey && i === list.length - 1) next = list[0];
      if (!next) return;
      e.preventDefault();
      next.focus();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mo.disconnect();
      if (queued) window.cancelAnimationFrame(queued);
      window.removeEventListener('keydown', onKeyDown);
      made.forEach((el) => {
        el.inert = false;
      });
      window.requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active && active !== document.body && document.contains(active)) return;
        const back = trigger ? (trigger.isConnected ? trigger : sameControl(trigger)) : null;
        if (back && !back.matches(':disabled')) back.focus({ preventScroll: true });
      });
    };
  }, [rootRef, trigger]);
}

/**
 * No browser text selection during a drag (a box, a marquee, a pan, a panel item): while a
 * pointer gesture that did not start in a field is active, nothing on the page can be selected,
 * and a stray selection left by it is cleared.
 */
export function useNoTextSelectionWhileDragging(rootRef: React.RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    const clearStray = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      const anchor = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement ?? null;
      if (anchor && (isEditable(anchor) || anchor.closest('input, textarea, [contenteditable="true"]'))) return;
      sel.removeAllRanges();
    };
    const end = () => {
      if (!html.classList.contains('fe-no-select')) return;
      html.classList.remove('fe-no-select');
      clearStray();
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1) return;
      if (isEditable(e.target instanceof Element ? e.target : null)) return;
      clearStray();
      html.classList.add('fe-no-select');
    };
    root.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    window.addEventListener('blur', end);
    return () => {
      root.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      window.removeEventListener('blur', end);
      html.classList.remove('fe-no-select');
    };
  }, [rootRef]);
}
