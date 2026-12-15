import type { KeyboardEvent } from 'react';

/**
 * Arrow-key movement for a `role="tablist"` (UI-15): Left and Right move to the previous or next
 * tab and open it, Home and End go to the first and last. Disabled tabs are skipped. Tabs stay in
 * the Tab order as well, so nothing that worked before stops working.
 */
export function handleTabListKeyDown(e: KeyboardEvent<HTMLElement>): void {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (!keys.includes(e.key)) return;
  const tabs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')].filter(
    (t) => !t.disabled && t.getAttribute('aria-disabled') !== 'true'
  );
  if (tabs.length === 0) return;
  const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
  let next: number;
  if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = tabs.length - 1;
  else if (current < 0) next = 0;
  else next = (current + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  e.preventDefault();
  tabs[next].focus();
  tabs[next].click();
}
