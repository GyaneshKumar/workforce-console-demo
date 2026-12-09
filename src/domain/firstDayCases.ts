// Lead ruling on the end of the set-up tour (prompt first-cycle 14.3, part B):
// - the tour carries out, as the holders, the first day's five decisions before it moves the clock
//   to month-end, dated on the days they would have been decided (15 and 16 June);
// - by hand nothing is decided for anyone: when the clock jumps past the first day's time limits,
//   the open cases follow the time-limit rule (Kiran K6), as daily cases do.
// Pure: no React.

import type { AccessPerson } from '../access/can';
import { FIRST_CYCLE, FIRST_DAY_DUPLICATE, GO_LIVE_DAY_ISO } from '../data/firstDayCase';
import { firstDayCaseRecords, setupRoleHolderIds, type SetupState } from '../data/setupData';
import type { OperationalCase } from '../types/console';
import { ROLES_BY_ID } from '../data/access/roles';
import type { RoleId } from '../types/access';
import { advanceTo, claim, decideCase, type LifecycleEvent, type NamedPerson } from './caseLifecycle';

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;

const FC = FIRST_CYCLE;
/** The day after the first day, ISO. */
const NEXT_DAY_ISO = new Date(Date.parse(`${GO_LIVE_DAY_ISO}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The first day's five decisions as the tour makes them: who decides is whoever holds the case's role now. */
export const FIRST_DAY_TOUR_DECISIONS: readonly { caseId: string; outcomeId: string; at: string }[] = [
  { caseId: FIRST_DAY_DUPLICATE.caseId, outcomeId: 'confirm-duplicate', at: `${GO_LIVE_DAY_ISO}T09:05` },
  { caseId: FC.matched.caseId, outcomeId: 'confirm-matched-batch', at: `${GO_LIVE_DAY_ISO}T09:20` },
  { caseId: FC.priceDifference.caseId, outcomeId: 'accept-price-difference', at: `${GO_LIVE_DAY_ISO}T14:10` },
  { caseId: FC.shortReceipt.caseId, outcomeId: 'pay-for-received', at: `${NEXT_DAY_ISO}T07:55` },
  { caseId: FC.withoutPo.caseId, outcomeId: 'approve-without-po', at: `${NEXT_DAY_ISO}T08:05` },
];


const actingRole = (c: OperationalCase) => c.escalatedToRoleId ?? c.decidingRoleId;

/** Twenty minutes before `iso`: a decision kept inside a time limit shorter than the plan assumes. */
const before = (iso: string) => {
  const d = new Date(`${iso}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() - 20);
  return d.toISOString().slice(0, 16);
};

/**
 * The tour's first-day decisions: each open first-day case is taken (unless taken already) and
 * decided by the person who holds its role now, with its normal log lines. A case already decided
 * by hand is left as it is. Never later than the case's own time limit.
 */
export function decideFirstDayForTour(
  setup: SetupState,
  cases: readonly OperationalCase[],
  personOf: (personId: string) => AccessPerson | null,
  people: readonly NamedPerson[],
): { cases: OperationalCase[]; events: LifecycleEvent[] } {
  let next: OperationalCase[] = [...cases];
  const events: LifecycleEvent[] = [];
  for (const plan of FIRST_DAY_TOUR_DECISIONS) {
    const record = next.find((c) => c.id === plan.caseId);
    const roleId = record ? actingRole(record) : null;
    if (!record || !roleId || record.status !== 'Needs a person') continue;
    const personId = record.claimedBy?.personId ?? setupRoleHolderIds(setup, roleId)[0];
    const person = personId ? personOf(personId) : null;
    if (!person) continue;
    const at = record.timeLimitAt && plan.at >= record.timeLimitAt ? before(record.timeLimitAt) : plan.at;
    let base = next;
    if (!record.claimedBy) {
      const claimed = claim(base, record.id, person, before(at), people);
      if (!claimed.ok) continue;
      base = claimed.cases;
      events.push(...claimed.events);
    }
    // Kiran R6: a decision outside the case's own row (it went to the role above) carries a reason.
    const reason = record.escalatedToRoleId && record.decidingRoleId
      ? `No one holds the ${roleName(record.decidingRoleId)} role here; decided as ${roleName(roleId)}`
      : '';
    const decided = decideCase(base, record.id, person, plan.outcomeId, reason, at, people);
    if (!decided.ok) continue;
    next = decided.cases;
    events.push(...decided.events);
  }
  events.sort((a, b) => a.atIso.localeCompare(b.atIso));
  return { cases: next, events };
}

/**
 * The demo clock jumped to `nowIso` while first-day cases are open: their time limits run as on any
 * day (Kiran K6), so each moves to the role above, with a log line, until a role's limit has not
 * passed or there is no role above. Only the first day's cases move; the daily story keeps its clock.
 */
export function escalateFirstDay(
  setup: SetupState,
  cases: readonly OperationalCase[],
  nowIso: string,
  people: readonly NamedPerson[],
): { cases: OperationalCase[]; events: LifecycleEvent[] } {
  const ids = new Set(firstDayCaseRecords(setup).map((c) => c.id));
  const advanced = advanceTo(
    cases.filter((c) => ids.has(c.id)),
    nowIso,
    people,
  );
  const byId = new Map(advanced.cases.map((c) => [c.id, c]));
  return { cases: cases.map((c) => byId.get(c.id) ?? c), events: advanced.events };
}
