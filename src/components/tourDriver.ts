// SU-07 and IN-01: what Next does on a screen, done the way a person does it: open the case from
// its Inbox row, choose an outcome, give a reason, confirm. Each step presses the page's own
// controls, so a decision the tour makes goes through exactly the path a person's does.

import type { TourUiOp } from '../types/console';

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** The pause between two presses, so the presenter sees each one. */
export const TOUR_PRESS_PAUSE_MS = 380;

/** Waits until `find` returns something, or gives up after `timeoutMs`. */
export async function waitFor<T>(find: () => T | null | undefined | false, timeoutMs = 2500): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const found = find();
    if (found) return found;
    if (Date.now() > end) return null;
    await sleep(50);
  }
}

const textOf = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

/** The visible text of a button without its screen-reader-only part. */
function visibleText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('.sr-only').forEach((n) => n.remove());
  return textOf(clone);
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = Object.getPrototypeOf(el) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

function findOp(root: ParentNode, op: TourUiOp): HTMLElement | null {
  if ('choose' in op) {
    const radios = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]:not([disabled])')];
    return (
      radios.find((r) => r.value === op.choose) ??
      radios.find((r) => {
        const label = r.closest('label');
        return label ? textOf(label).toLowerCase().startsWith(op.choose.toLowerCase()) : false;
      }) ??
      null
    );
  }
  if ('click' in op) {
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button:not([disabled])')].filter((b) => {
      const t = visibleText(b);
      return op.exact ? t === op.click : t.startsWith(op.click);
    });
    return buttons[op.nth ?? 0] ?? null;
  }
  if ('fill' in op) {
    const active = document.activeElement;
    if ((active instanceof HTMLTextAreaElement || (active instanceof HTMLInputElement && active.type === 'text')) && root.contains(active)) return active;
    const fields = [...root.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input:not([type]), input[type="text"]')];
    return fields.find((f) => !f.disabled && f.value.trim() === '') ?? null;
  }
  if ('select' in op) {
    const scope = op.within ? root.querySelector(op.within) : root;
    return scope?.querySelector<HTMLSelectElement>('select:not([disabled])') ?? null;
  }
  // The decision card's confirm: the enabled button after the reason field.
  return root.querySelector<HTMLButtonElement>('textarea ~ button:not([disabled])');
}

/**
 * Presses `ops` in order inside `rootSelector` (default the main area). Returns null when every
 * one was done, or the reason it stopped (a control that did not appear).
 */
export async function runTourUiOps(
  ops: TourUiOp[],
  rootSelector = 'main',
  isCancelled: () => boolean = () => false,
  texts: Readonly<Record<string, string>> = {},
): Promise<string | null> {
  for (const op of ops) {
    if (isCancelled()) return 'The tour was left.';
    const root = await waitFor(() => document.querySelector(rootSelector));
    if (!root) return 'The page is not showing.';
    const optional = 'click' in op && op.optional === true;
    const el = await waitFor(() => findOp(root, op), optional ? 500 : 2500);
    // INT-11: an optional press ("Take this case" when the case is not taken yet) is skipped when absent.
    if (!el && optional) continue;
    if (!el) return `Could not find ${JSON.stringify(op)} on the page.`;
    el.scrollIntoView({ block: 'center', behavior: 'auto' });
    el.focus({ preventScroll: true });
    // A text starting with "@" is named in `texts`, so its words come from the data.
    if ('fill' in op) setNativeValue(el as HTMLTextAreaElement, op.fill.startsWith('@') ? (texts[op.fill] ?? '') : op.fill);
    else if ('select' in op) setNativeValue(el as HTMLSelectElement, op.select);
    else el.click();
    await sleep(TOUR_PRESS_PAUSE_MS);
  }
  return null;
}

/** The Inbox row of a set-up case: the list item holding the link to it. */
export function setupInboxRow(caseId: string): HTMLElement | null {
  const link = document.querySelector<HTMLElement>(`main a[href="#/setup/case/${encodeURIComponent(caseId)}"]`);
  return link?.closest<HTMLElement>('li') ?? null;
}

/** Presses "Open the case" on the row of `caseId`, as a person would. False when the row is not showing. */
export async function openCaseFromRow(caseId: string): Promise<boolean> {
  const row = await waitFor(() => setupInboxRow(caseId), 1500);
  const button = row ? [...row.querySelectorAll<HTMLButtonElement>('button')].find((b) => visibleText(b).startsWith('Open the case')) : null;
  if (!button) return false;
  button.focus({ preventScroll: true });
  await sleep(TOUR_PRESS_PAUSE_MS);
  button.click();
  return true;
}
