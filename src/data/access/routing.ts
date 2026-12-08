import type { CaseOutcome, RoutingRow } from '../../types/access';

// Routing table: one row per case type. The full table (informed roles per case type)
// is on the access review page; this file holds only what the build spec states.
// Rows with an empty informedRoleIds are waiting for that table, not "nobody informed".

export const DEFAULT_TIME_LIMIT_HOURS = 24;

const ALL_OUTCOMES: CaseOutcome[] = ['approve', 'reject', 'send-back'];

const row = (
  caseType: RoutingRow['caseType'],
  scopeFrom: RoutingRow['scopeFrom'],
  informedRoleIds: RoutingRow['informedRoleIds'] = [],
): RoutingRow => ({
  caseType,
  scopeFrom,
  informedRoleIds,
  timeLimitHours: DEFAULT_TIME_LIMIT_HOURS,
  outcomes: ALL_OUTCOMES,
});

export const ROUTING_ROWS: RoutingRow[] = [
  row('sourcing-recommendation', 'category'),
  row('supplier-award', 'category'),
  row('supplier-activation', 'process'),
  row('supplier-bank-change', 'process'),
  row('po-above-buyer-cap', 'process'),
  row('invoice-match-exception', 'process'),
  row('duplicate-invoice', 'process'),
  row('invoice-without-po', 'cost-centre', ['ap-lead']),
  row('duty-correction', 'process'),
  row('supplier-claim', 'process'),
  row('payment-run-release', 'process'),
  row('config-change', 'process'),
  row('access-request', 'process'),
  row('agent-assignment', 'process'),
  row('agent-move-up', 'process'),
  row('go-live', 'process'),
];
