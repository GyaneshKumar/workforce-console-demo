import type { SetupInboxItem } from '../domain/setupInbox';
import { accessRequestRoleIds, ownRequestProgress, type SetupState } from './setupData';

/** The noun for one item of a kind the tour decides one after another ("Proposal 2 of 2"). */
const ITEM_NOUN: Record<string, string> = {
  people: 'Request',
  'agent-assignment': 'Proposal',
  gap: 'Gap',
};

/**
 * A tour step that decides every item of a kind in a person's Inbox (`inbox.all`) shows where it
 * stands on its card, so each Next visibly moves it on: "Request 3 of 4: Claire Bennett, Buyer",
 * then "4 of 4 requests approved". `open` are the person's open items of the step's kind, first the
 * one on screen; `startTotal` is how many were open when the step began. Null with fewer than two.
 */
export function tourAllProgressText(
  state: SetupState,
  personId: string,
  kind: string,
  open: readonly SetupInboxItem[],
  startTotal: number,
): string | null {
  const noun = ITEM_NOUN[kind] ?? 'Item';
  if (kind === 'people') {
    const roleId = open[0]?.roleId;
    if (roleId) return ownRequestProgress(state, personId, roleId)?.text ?? null;
    const decided = accessRequestRoleIds(state).filter(
      (r) => state.people.requests[r]?.status === 'approved' && state.people.requests[r]?.decidedById === personId,
    ).length;
    return decided >= 2 ? `${decided} of ${decided} requests approved` : null;
  }
  const total = Math.max(startTotal, open.length);
  if (total < 2) return null;
  if (open.length === 0) return `${total} of ${total} done`;
  return `${noun} ${total - open.length + 1} of ${total}: ${open[0].question}`;
}
