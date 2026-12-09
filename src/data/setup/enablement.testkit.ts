import type { SetupState } from '../setupData';
import { catalogueLiveIds, type EnabledEmployees } from './enablement';

/**
 * Tests only. Access spec section 14.1: a new organisation starts with nothing enabled, and set-up
 * enables a digital employee before proposing it. Tests about proposing and deciding assignments
 * start from a state where the Admin has enabled every live one, with a reason.
 */
export function enabledForTest<S extends Pick<SetupState, 'enabledEmployees'>>(state: S, ids: readonly string[] = catalogueLiveIds()): S {
  const added: EnabledEmployees = Object.fromEntries(
    ids.map((id) => [id, { enabled: true, by: 'morgan-ellis', at: '2026-06-09T15:45', reason: 'Enabled for the test before proposing.' }]),
  );
  return { ...state, enabledEmployees: { ...state.enabledEmployees, ...added } };
}
