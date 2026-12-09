import type { LogEntry } from '../types/console';

/**
 * Logs (Kiran K7, Iris on Logs): Change history is the record of configuration, access and set-up
 * approvals; Activity is the work. A set-up entry that records an approval (a stage, the mapping,
 * the connections, the policy, a person's access) goes to Change history, so a new organisation's
 * Change history holds what its set-up approved. Everything else from set-up is Activity.
 */
const APPROVAL = /\b(approved|acknowledged|agreed)\b/i;
/** QA item 4: the go-live signatures and the go-live itself, each naming who signed or carried it out. */
const GO_LIVE = /\b(signed|carried out)\b.*\bgo-live\b/i;

export function setupLogTab(event: string): LogEntry['tab'] {
  return APPROVAL.test(event) || GO_LIVE.test(event) ? 'Change history' : 'Activity';
}
