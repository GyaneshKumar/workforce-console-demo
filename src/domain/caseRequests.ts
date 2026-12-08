// Access spec section 10, R14: completing a request. A person who may (`request.complete`) marks a
// request done, or says they cannot do it with a reason. Either writes a log entry and wakes the
// digital employee that asked. Pure: no React, no real clock.

import type { AccessPerson } from '../access/can';
import { requestsFor } from '../access/requests';
import { ROLES_BY_ID } from '../data/access/roles';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { DOCK_RECEIPT_REQUEST_ID } from '../data/s2pCases';
import { S2P_STORY, money } from '../data/s2pStory';
import type { CaseRequest, CaseStatusName, RoleId } from '../types/access';
import type { CaseActivityLine, CaseActor } from '../types/caseDetail';
import type { OperationalCase } from '../types/console';
import { activityTime, type LifecycleEvent, type NamedPerson } from './caseLifecycle';

export type RequestOutcome = 'done' | 'cannot';

export type RequestResult =
  | { ok: true; cases: OperationalCase[]; events: LifecycleEvent[] }
  | { ok: false; why: string };

/** "Cannot do" needs a reason (R14). */
export const CANNOT_DO_REASON_WHY = 'Give a reason why it cannot be done.';

const clause = (reason: string) => reason.trim().replace(/[.\s]+$/, '');
const roleName = (id: RoleId) => ROLES_BY_ID[id].name;

/** What the digital employee does once woken by a done request, when its work then finishes the case. */
interface WakeEffect {
  status: CaseStatusName;
  text: string;
}

/** Section 10.3 b: once the dock receipt is recorded, the Exceptions analyst matches the invoices and the case moves on. */
function wakeEffect(request: CaseRequest): WakeEffect | null {
  if (request.id !== DOCK_RECEIPT_REQUEST_ID) return null;
  const w = S2P_STORY.waitingForReceipt;
  return {
    status: 'Resolved',
    text: `matched the ${w.invoices} invoices for ${w.po}, ${money(w.amount)} together, against the receipt and scheduled them for payment on their due dates.`,
  };
}

/**
 * R14: the person completes request `requestId` on case `caseId` at `nowIso`. Refused when the
 * request is not in the person's Inbox, when they may not complete it, or for "Cannot do" with
 * no reason.
 */
export function completeRequest(
  cases: readonly OperationalCase[],
  caseId: string,
  requestId: string,
  person: AccessPerson,
  outcome: RequestOutcome,
  reason: string,
  nowIso: string,
  people: readonly NamedPerson[],
): RequestResult {
  const target = cases.find((c) => c.id === caseId);
  const request = target?.requests?.find((r) => r.id === requestId);
  if (!target || !request) return { ok: false, why: 'This request no longer exists.' };
  if (request.done) return { ok: false, why: 'This request is already complete.' };
  const item = requestsFor(person, [target], nowIso).find((r) => r.id === requestId);
  if (!item) return { ok: false, why: 'This request is not addressed to a role you hold.' };
  if (!item.mayComplete) return { ok: false, why: `Only a ${roleName(item.toRoleId)} can complete this request.` };
  if (outcome === 'cannot' && reason.trim().length === 0) return { ok: false, why: CANNOT_DO_REASON_WHY };

  const at = activityTime(nowIso);
  const roleId = item.viaRoleId;
  const who = `${people.find((p) => p.id === person.id)?.name ?? person.id} (${roleName(roleId)})`;
  const actor: CaseActor = { kind: 'person', personId: person.id, roleId };
  // A cover request done names the cover (`reason` carries the name); left open, it carries the reason.
  const cover = outcome === 'done' && request.coverForRoleId ? { name: reason.trim(), role: roleName(request.coverForRoleId) } : null;
  if (cover && !cover.name) return { ok: false, why: 'Choose who covers the role.' };
  const done: CaseRequest = {
    ...request,
    done: { personId: person.id, at: nowIso, outcome, ...(outcome === 'cannot' ? { reason: clause(reason) } : cover ? { reason: cover.name } : {}) },
  };
  const personLine: CaseActivityLine = cover
    ? { at, actor, text: `named ${cover.name} as cover for ${cover.role}.` }
    : outcome === 'done'
      ? { at, actor, text: `did the request: ${request.text}.` }
      : request.coverForRoleId
        ? { at, actor, text: `left ${roleName(request.coverForRoleId)} without a cover for now: ${clause(reason)}.` }
        : { at, actor, text: `could not do the request "${request.text}": ${clause(reason)}.` };
  const lines: CaseActivityLine[] = [personLine];
  const events: LifecycleEvent[] = [
    {
      caseId,
      atIso: nowIso,
      actor,
      logEvent:
        cover
          ? `${who} named ${cover.name} as cover for ${cover.role} on ${caseId}.`
          : outcome === 'done'
          ? `${who} completed a request on ${caseId}: ${request.text}.`
          : `${who} could not complete a request on ${caseId}: ${request.text}. Reason: ${clause(reason)}.`,
      outcome: 'Completed',
    },
  ];

  // Wake the digital employee that asked.
  let status = target.status;
  const raiser = request.raisedBy;
  if (raiser.kind === 'digital') {
    const name = getDigitalEmployeeProfile(raiser.id)?.name ?? 'The digital employee';
    const digital: CaseActor = { kind: 'digital', employeeId: raiser.id, runningUnderRoleId: raiser.runningUnderRoleId ?? roleId };
    const effect = outcome === 'done' ? wakeEffect(request) : null;
    const text = effect
      ? effect.text
      : outcome === 'done'
        ? 'picked the case up again now the request is done.'
        : 'was told the request cannot be done and keeps the case open.';
    if (effect) status = effect.status;
    lines.unshift({ at, actor: digital, text });
    events.push({
      caseId,
      atIso: nowIso,
      actor: digital,
      logEvent: `${caseId} · ${name} ${text}`,
      outcome: 'Completed',
    });
  }

  const next: OperationalCase = {
    ...target,
    status,
    updatedAt: nowIso.slice(11, 16),
    requests: (target.requests ?? []).map((r) => (r.id === requestId ? done : r)),
    addedActivity: [...lines, ...(target.addedActivity ?? [])],
  };
  return { ok: true, cases: cases.map((c) => (c.id === caseId ? next : c)), events };
}
