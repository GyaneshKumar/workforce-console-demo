import type { CaseOutcome, RoleId, RoutingRow } from '../../types/access';

// Routing table (build spec, section 7, A1), row for row. One row per case type.
// The role a case goes to after the time limit is the deciding role's roleAboveId.
// Outcome ids are generic; labels per case type belong to Rohan's caseTypes.ts.
// The CFO is informed nowhere: the CFO already sees every open case read-only.

export const DEFAULT_TIME_LIMIT_HOURS = 24;

const ALL: CaseOutcome[] = ['approve', 'reject', 'send-back'];
const NO_SEND_BACK: CaseOutcome[] = ['approve', 'reject'];

const row = (
  caseType: RoutingRow['caseType'],
  scopeFrom: RoutingRow['scopeFrom'],
  informedRoleIds: RoleId[],
  outcomes: CaseOutcome[],
): RoutingRow => ({ caseType, scopeFrom, informedRoleIds, timeLimitHours: DEFAULT_TIME_LIMIT_HOURS, outcomes });

export const ROUTING_ROWS: RoutingRow[] = [
  row('sourcing-recommendation', 'category', ['procurement-operations-lead'], ALL),
  row('supplier-award', 'category', ['supplier-master-lead'], ALL),
  row('supplier-activation', 'process', ['category-manager'], ALL),
  row('supplier-bank-change', 'process', ['ap-lead'], ALL),
  row('po-above-buyer-cap', 'process', ['category-manager'], ALL),
  row('invoice-match-exception', 'process', [], ALL),
  row('duplicate-invoice', 'process', [], NO_SEND_BACK),
  row('invoice-without-po', 'process', ['ap-lead'], ALL),
  row('duty-correction', 'process', ['ap-lead'], ALL),
  row('supplier-claim', 'process', ['category-manager'], ALL),
  row('payment-run-release', 'process', ['ap-lead'], NO_SEND_BACK),
  row('config-change', 'process', ['admin'], NO_SEND_BACK),
  row('access-request', 'process', ['admin'], NO_SEND_BACK),
  row('agent-assignment', 'process', ['admin'], NO_SEND_BACK),
  row('agent-move-up', 'process', ['admin', 'auditor'], NO_SEND_BACK),
  row('go-live', 'process', ['admin', 'auditor'], NO_SEND_BACK),
  // Section 10.1: informed Procurement operations lead, 24 hours, approve, reject, send back.
  row('draft-po-confirmation', 'process', ['procurement-operations-lead'], ALL),
  // Section 10.3 a: informed the holders of the role concerned and Admin. Outcomes Resume,
  // Keep paused and Ask for a fix (labels in src/domain/decide.ts).
  { ...row('agent-incident', 'process', ['admin'], ALL), informsRoleConcerned: true },
];
