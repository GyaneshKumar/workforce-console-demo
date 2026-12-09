// K5 and K6: the life of a case after it is raised. Take this case, Release, Take over, the
// decision itself (through decide()), the time limit with escalation to the role above, the
// second approver and the return of a Sent back case. Pure: no React, no real clock. Every
// time is the demo clock, passed in as an ISO local time "YYYY-MM-DDTHH:MM". Who may act is
// answered in src/access (`can()` through the gates in src/access/decision.ts).

import {
  claimGate,
  decisionGate,
  releaseGate,
  takeOverGate,
  actingRoleOf,
  type OutsideOwnRow,
} from '../access/decision';
import {
  SENT_BACK_WORKING_DAYS,
  addHoursIso,
  addWorkingDaysIso,
  escalationTarget,
  isPast,
  timeLimitHoursFor,
} from '../access/route';
import type { AccessPerson } from '../access/can';
import { ROLES_BY_ID } from '../data/access/roles';
import { DIGITAL_EMPLOYEES_ROSTER, getDigitalEmployeeProfile } from '../data/employeeRoster';
import { S2P_STORY } from '../data/s2pStory';
import { DEFAULT_TIME_LIMIT_HOURS } from '../data/access/routing';
import type { CaseRequest, CaseStatusName, RoleId } from '../types/access';

/** Section 10, R14: a request is due this many hours after it is raised; then the role above sees it too. */
export const REQUEST_DUE_HOURS = DEFAULT_TIME_LIMIT_HOURS;
import type { CaseActivityLine, CaseActor } from '../types/caseDetail';
import type { LogEntry, OperationalCase } from '../types/console';
import { caseScreenState, caseTypeState, raiseFollowOn, clockTime } from '../utils/caseView';
import { decide, caseTypeDef, type CallBack, type DecideResult } from './decide';
import { outcomeConsequence, outcomeDid, outcomeLine, type WordingContext } from './decisionWording';
import { personNameIn } from '../data/workspacePeople';

export interface NamedPerson {
  id: string;
  name: string;
}

/** One thing that happened to a case: an Activity line on the case and one Logs row. */
export interface LifecycleEvent {
  caseId: string;
  atIso: string;
  /** Who acted and in which role. Left out when the rules acted (escalation, return). */
  actor?: CaseActor;
  /** The Logs row, naming the real actor and role: "Priya Raman (Trade compliance lead) took S2P-6105." */
  logEvent: string;
  outcome: LogEntry['outcome'];
}

export type LifecycleResult =
  | { ok: true; cases: OperationalCase[]; events: LifecycleEvent[]; followOnId?: string }
  | { ok: false; why: string };

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
const nameOf = (id: string, people: readonly NamedPerson[]) => personNameIn(people, id);
/** "Priya Raman (Trade compliance lead)". */
const named = (personId: string, roleId: RoleId, people: readonly NamedPerson[]) =>
  `${nameOf(personId, people)} (${roleName(roleId)})`;
/** A reason as it ends a sentence: no doubled full stop. */
const clause = (reason: string) => reason.trim().replace(/[.\s]+$/, '');

/** "Wed 18 Nov 08:22" for an ISO local time. */
export function dayAndTime(iso: string): string {
  const d = new Date(`${iso}:00Z`);
  const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${day.replace(',', '')} ${clockTime(iso)}`;
}

/** The time on an Activity line: "11:30" on the story's day, "Wed 18 Nov 11:30" after it. */
export function activityTime(iso: string, storyDay = S2P_STORY.now.slice(0, 10)): string {
  return iso.slice(0, 10) === storyDay ? clockTime(iso) : dayAndTime(iso);
}

function update(cases: readonly OperationalCase[], id: string, next: OperationalCase): OperationalCase[] {
  return cases.map((c) => (c.id === id ? next : c));
}

/** The case with these optional fields removed. */
function without<K extends keyof OperationalCase>(c: OperationalCase, ...keys: K[]): OperationalCase {
  const copy: OperationalCase = { ...c };
  for (const k of keys) delete copy[k];
  return copy;
}

function withActivity(c: OperationalCase, lines: CaseActivityLine[], atIso: string): OperationalCase {
  return { ...c, updatedAt: clockTime(atIso), addedActivity: [...lines, ...(c.addedActivity ?? [])] };
}

function personActor(personId: string, roleId: RoleId): CaseActor {
  return { kind: 'person', personId, roleId };
}

// ---- Take this case and Release (R5) ----

/** "Take this case": the person claims it. The claim is a field, not a status (A8). */
export function claim(
  cases: readonly OperationalCase[],
  caseId: string,
  person: AccessPerson,
  nowIso: string,
  people: readonly NamedPerson[],
): LifecycleResult {
  const target = cases.find((c) => c.id === caseId);
  if (!target) return { ok: false, why: 'This case no longer exists.' };
  const gate = claimGate(person, target);
  if (!gate.ok) return gate;
  const actor = personActor(person.id, gate.roleId);
  const at = activityTime(nowIso);
  const next = withActivity({ ...target, claimedBy: { personId: person.id, at: clockTime(nowIso) } }, [{ at, actor, text: 'took this case.' }], nowIso);
  return {
    ok: true,
    cases: update(cases, caseId, next),
    events: [
      { caseId, atIso: nowIso, actor, logEvent: `${named(person.id, gate.roleId, people)} took ${caseId}.`, outcome: 'Completed' },
    ],
  };
}

/** Release: the claim is removed and the case is back in the role queue, unclaimed. */
export function release(
  cases: readonly OperationalCase[],
  caseId: string,
  person: AccessPerson,
  nowIso: string,
  people: readonly NamedPerson[],
): LifecycleResult {
  const target = cases.find((c) => c.id === caseId);
  if (!target) return { ok: false, why: 'This case no longer exists.' };
  const gate = releaseGate(person, target);
  if (!gate.ok) return gate;
  const actor = personActor(person.id, gate.roleId);
  const next = withActivity(without(target, 'claimedBy'), [{ at: activityTime(nowIso), actor, text: 'released this case.' }], nowIso);
  return {
    ok: true,
    cases: update(cases, caseId, next),
    events: [
      { caseId, atIso: nowIso, actor, logEvent: `${named(person.id, gate.roleId, people)} released ${caseId}.`, outcome: 'Completed' },
    ],
  };
}

// ---- Take over (R5, A6, section 8 K6) ----

/**
 * Take over with a reason: another holder of the role takes the claim, or a holder of the role
 * above takes the case to that role. The log says "taken over by", never "escalated to".
 */
export function takeOver(
  cases: readonly OperationalCase[],
  caseId: string,
  person: AccessPerson,
  reason: string,
  nowIso: string,
  people: readonly NamedPerson[],
): LifecycleResult {
  const target = cases.find((c) => c.id === caseId);
  if (!target) return { ok: false, why: 'This case no longer exists.' };
  const gate = takeOverGate(person, target, reason);
  if (!gate.ok) return gate;
  const actor = personActor(person.id, gate.roleId);
  const from = gate.escalate
    ? `the ${roleName(gate.escalate.fromRoleId)}`
    : target.claimedBy
      ? nameOf(target.claimedBy.personId, people)
      : `the ${roleName(gate.roleId)}`;
  const moved: OperationalCase = gate.escalate
    ? { ...target, escalatedToRoleId: gate.escalate.toRoleId, escalatedBecause: 'take-over' }
    : target;
  const next = withActivity(
    { ...moved, claimedBy: { personId: person.id, at: clockTime(nowIso) } },
    [{ at: activityTime(nowIso), actor, text: `took over this case from ${from}: ${clause(reason)}.` }],
    nowIso,
  );
  return {
    ok: true,
    cases: update(cases, caseId, next),
    events: [
      {
        caseId,
        atIso: nowIso,
        actor,
        logEvent: `${caseId} taken over by ${named(person.id, gate.roleId, people)} from ${from}. Reason: ${clause(reason)}.`,
        outcome: 'Escalated',
      },
    ],
  };
}

// ---- Decide (R6, K5, K6) ----

// QA: each kind's Logs outcome is the state it leads to, never a generic "rejected"; PR 17: in the
// five on-screen states (`caseScreenState`), never "Sent back" or "Returned".
const LOG_OUTCOME: Record<'carry-out', LogEntry['outcome']> = { 'carry-out': 'Approved' };

/**
 * The digital employee a case is about, for the Logs words: a first review names its own; a
 * Supervisor incident the one digital employee running under the role concerned. [decide] The
 * incident case does not store the employee, so with two under that role it stays unnamed.
 */
function wordingContext(c: OperationalCase): WordingContext {
  const id =
    c.firstReview?.employeeId ??
    (c.caseType === 'agent-incident' && c.concernsRoleId
      ? (() => {
          const under = DIGITAL_EMPLOYEES_ROSTER.filter((e) => e.runsUnderRoleId === c.concernsRoleId);
          return under.length === 1 ? under[0].id : undefined;
        })()
      : undefined);
  const name = id ? getDigitalEmployeeProfile(id)?.name : undefined;
  return name ? { employeeName: name } : {};
}

/**
 * The Logs sentence of a decision, saying what the person chose and what it leads to (R9 step 3):
 * "Priya Raman (Trade compliance lead) accepted China origin on S2P-6105. Reason: ... Outcome: The
 * duty stays paid. ... Case S2P-6110 is raised: ..." Outside the case's own row: "Decided by Elena
 * Marsh (CFO), escalated from Trade compliance lead: accepted China origin on S2P-6105. ..."
 */
export function decisionLogEvent(input: {
  caseId: string;
  who: string;
  /** What the person did, from `outcomeDid()`: "accepted China origin". */
  did: string;
  outside: OutsideOwnRow | null;
  /** "Outcome: ..." from `outcomeLine()`; left out for a first approval (the case waits for the second). */
  outcome?: string;
  reason: string;
}): string {
  const why = input.reason.trim() ? ` Reason: ${clause(input.reason)}.` : '';
  const end = input.outcome ? ` ${input.outcome}` : '';
  const o = input.outside;
  if (!o) return `${input.who} ${input.did} on ${input.caseId}.${why}${end}`;
  const how =
    o.because === 'take-over'
      ? `taken over from ${roleName(o.fromRoleId)}`
      : o.because === 'time-limit'
        ? `escalated from ${roleName(o.fromRoleId)}`
        : o.because === 'no-holder'
          ? `sent on because no one holds ${roleName(o.fromRoleId)}`
          : `as cover for ${roleName(o.fromRoleId)}`;
  return `Decided by ${input.who}, ${how}: ${input.did} on ${input.caseId}.${why}${end}`;
}

/**
 * K5: a decision on a case. The person must pass `decisionGate` (can, R7, claim, reason
 * outside the own row) and the case type's rules in decide(). A first approval moves the case
 * to the second approver (A8); Send back gives five working days; a follow-on case is raised
 * where the case type says so.
 */
export function decideCase(
  cases: readonly OperationalCase[],
  caseId: string,
  person: AccessPerson,
  outcomeId: string,
  reason: string,
  nowIso: string,
  people: readonly NamedPerson[],
  /** R8: what the person filled in beside the outcome (the call-back fields). */
  inputs: {
    callBack?: CallBack;
    /** K8: is this digital employee stopped? A stopped one raises no case and writes no line; the person still decides. */
    isStopped?: (employeeId: string) => boolean;
  } = {},
): LifecycleResult {
  const target = cases.find((c) => c.id === caseId);
  if (!target) return { ok: false, why: 'This case no longer exists.' };
  const gate = decisionGate(person, target, reason);
  if (!gate.ok) return gate;
  const actor = { personId: person.id, roleId: gate.roleId };
  const at = activityTime(nowIso);
  const state = { ...caseTypeState(target), ...(inputs.callBack ? { callBack: inputs.callBack } : {}) };
  const decided = decide(state, outcomeId, actor, reason, at);
  if (!decided.ok) return { ok: false, why: decided.why };
  const result = withoutStoppedEmployees(decided, inputs.isStopped);
  const who = named(person.id, gate.roleId, people);
  const ctx = wordingContext(target);
  const did = outcomeDid(result.outcome, ctx);
  // R8: the call-back is kept on the case and written to Logs as its own line, before the decision.
  const withCallBack = (c: OperationalCase): OperationalCase =>
    result.callBack ? { ...c, callBack: { personId: person.id, roleId: gate.roleId, ...result.callBack } } : c;
  const callBackEvents = callBackLogEvents(result, caseId, nowIso, person.id, gate.roleId, who);

  if (result.secondApproverRoleId) {
    const second = result.secondApproverRoleId;
    const base = without(target, 'escalatedToRoleId', 'escalatedBecause', 'claimedBy');
    const next = withActivity(
      {
        ...withCallBack(base),
        decidingRoleId: second,
        firstApproval: { personId: person.id, roleId: gate.roleId, at: clockTime(nowIso) },
        timeLimitAt: target.caseType ? addHoursIso(nowIso, timeLimitHoursFor(target.caseType)) : target.timeLimitAt,
      },
      result.activity,
      nowIso,
    );
    const first = decisionLogEvent({ caseId, who, did, outside: gate.outside, reason });
    return {
      ok: true,
      cases: update(cases, caseId, next),
      events: [
        ...callBackEvents,
        {
          caseId,
          atIso: nowIso,
          actor: personActor(person.id, gate.roleId),
          logEvent: `${first} First of two approvals. Second approver: ${roleName(second)}.`,
          outcome: 'Approved',
        },
      ],
    };
  }

  let next = withActivity({ ...withCallBack(target), status: result.status, decidedOutcomeId: result.outcome.id }, result.activity, nowIso);
  if (result.status === 'Sent back') next = { ...next, returnsAt: addWorkingDaysIso(nowIso, SENT_BACK_WORKING_DAYS) };
  if (result.outcome.kind === 'carry-out' && target.secondApproval) {
    next = { ...next, secondApproval: { ...target.secondApproval, personId: person.id, at: clockTime(nowIso) } };
  }
  const events: LifecycleEvent[] = [
    ...callBackEvents,
    {
      caseId,
      atIso: nowIso,
      actor: personActor(person.id, gate.roleId),
      // The Outcome words are written once the follow-on case, if any, has its id (below).
      logEvent: '',
      // PR 17: a send-back or a return reads as the state the case is in now, in the words every screen uses.
      outcome: result.outcome.kind === 'carry-out' ? LOG_OUTCOME['carry-out'] : caseScreenState(next).state,
    },
    // The case type's other lines (a digital employee carrying it out, an effect), oldest first.
    ...result.activity
      .filter((l) => l.actor?.kind !== 'person')
      .reverse()
      .map((l): LifecycleEvent => ({
        caseId,
        atIso: nowIso,
        ...(l.actor ? { actor: l.actor } : {}),
        logEvent: activityLogEvent(caseId, l),
        outcome: 'Completed',
      })),
  ];
  // Section 10, R14: an outcome that asks a role to do something raises a request on the case.
  if (result.request) {
    const existing = next.requests ?? [];
    const request: CaseRequest = {
      id: `REQ-${caseId.replace(/^S2P-/, '')}-${existing.length + 1}`,
      toRoleId: result.request.toRoleId,
      text: reason.trim() ? `${result.request.text}: ${clause(reason)}` : result.request.text,
      raisedBy: { kind: 'person', id: person.id },
      raisedAt: nowIso,
      dueAt: addHoursIso(nowIso, REQUEST_DUE_HOURS),
    };
    next = { ...next, requests: [...existing, request] };
    events.push({
      caseId,
      atIso: nowIso,
      actor: personActor(person.id, gate.roleId),
      logEvent: `${who} sent a request to the ${roleName(request.toRoleId)} on ${caseId}: ${request.text}.`,
      outcome: 'Completed',
    });
  }
  let all = update(cases, caseId, next);
  let followOnId: string | undefined;
  const consequence = outcomeConsequence(result.outcome, state, ctx);
  const decisionLine = (followOn?: { id: string; proposedAction: string }) =>
    decisionLogEvent({ caseId, who, did, outside: gate.outside, outcome: outcomeLine(consequence, followOn), reason });
  const decisionAt = callBackEvents.length;
  events[decisionAt] = { ...events[decisionAt], logEvent: decisionLine() };
  if (result.followOn) {
    const raised = raiseFollowOn(all, caseId, result.followOn, nowIso, people, actor);
    all = raised.cases;
    followOnId = raised.followOn.id;
    events[decisionAt] = { ...events[decisionAt], logEvent: decisionLine({ id: followOnId, proposedAction: result.followOn.proposedAction }) };
    events.push({
      caseId: followOnId,
      atIso: nowIso,
      actor: personActor(person.id, gate.roleId),
      logEvent: `${who} raised ${followOnId} from ${caseId}: ${raised.followOn.title}`,
      outcome: 'Completed',
    });
  }
  return { ok: true, cases: all, events, ...(followOnId ? { followOnId } : {}) };
}

/**
 * R9 step 3: a case type's own line as a Logs sentence. A digital employee's line names it and the
 * role it runs under, "Trade compliance analyst (running under Trade compliance lead) is preparing
 * the refund claim. Case S2P-6105."; an effect of the rules keeps the case first, "S2P-6105: Landed
 * cost ... updated".
 */
export function activityLogEvent(caseId: string, line: CaseActivityLine): string {
  const a = line.actor;
  if (a?.kind === 'digital') {
    const name = getDigitalEmployeeProfile(a.employeeId)?.name ?? 'A digital employee';
    const text = line.text.trim().replace(/\.$/, '');
    return `${name} (running under ${roleName(a.runningUnderRoleId)}) ${text}. Case ${caseId}.`;
  }
  return `${caseId}: ${line.text.charAt(0).toUpperCase()}${line.text.slice(1)}`;
}

/**
 * K8 with R8: the decision stands, but a stopped digital employee does not carry out its part.
 * Its lines are left off the case (so they are not written to Logs) and it raises no follow-on case.
 */
function withoutStoppedEmployees(
  result: Extract<DecideResult, { ok: true }>,
  isStopped: ((employeeId: string) => boolean) | undefined,
): Extract<DecideResult, { ok: true }> {
  if (!isStopped) return result;
  const activity = result.activity.filter((l) => !(l.actor?.kind === 'digital' && isStopped(l.actor.employeeId)));
  const followOnStopped = result.followOn?.raisedBy.kind === 'digital' && isStopped(result.followOn.raisedBy.id);
  if (activity.length === result.activity.length && !followOnStopped) return result;
  const { followOn, ...rest } = result;
  return { ...rest, activity, ...(followOn && !followOnStopped ? { followOn } : {}) };
}

/** R8: "Rafael Costa (Supplier master lead) confirmed a call-back with Dana Wu at 11:20." as a Logs row. */
function callBackLogEvents(
  result: Extract<DecideResult, { ok: true }>,
  caseId: string,
  nowIso: string,
  personId: string,
  roleId: RoleId,
  who: string,
): LifecycleEvent[] {
  if (!result.callBack) return [];
  return [
    {
      caseId,
      atIso: nowIso,
      actor: personActor(personId, roleId),
      logEvent: `${who} confirmed a call-back with ${result.callBack.spokeTo} at ${result.callBack.time} on ${caseId}.`,
      outcome: 'Completed',
    },
  ];
}

/** The outcome ids a person may choose on a case: its case type's own. */
export function outcomeIdsFor(c: OperationalCase): string[] {
  return caseTypeDef(c.caseType, { firstReview: Boolean(c.firstReview), caseId: c.id })?.outcomes.map((o) => o.id) ?? [];
}

// ---- The demo clock moves (K6) ----

/**
 * The cases at demo time `nowIso`. A Sent back case whose five working days have passed
 * returns to its role queue with a new time limit. A case waiting for a person whose time
 * limit has passed moves to the role above (claimed or not: a claim cannot park a case), and
 * again if that role's limit passes too. At the top (no role above) it stays.
 */
export function advanceTo(
  cases: readonly OperationalCase[],
  nowIso: string,
  people: readonly NamedPerson[],
): { cases: OperationalCase[]; events: LifecycleEvent[] } {
  const events: LifecycleEvent[] = [];
  const next = cases.map((original) => {
    let c = original;
    if (c.status === 'Sent back' && c.returnsAt && c.caseType && c.decidingRoleId && isPast(c.returnsAt, nowIso)) {
      const back = c.returnsAt;
      const role = actingRoleOf(c);
      const limit = addHoursIso(back, timeLimitHoursFor(c.caseType));
      c = withActivity(
        { ...without(c, 'returnsAt', 'decidedOutcomeId'), status: 'Needs a person', timeLimitAt: limit },
        [{ at: activityTime(back), text: `Five working days passed. The case returned to the ${role ? roleName(role) : 'deciding role'} with a new time limit.` }],
        back,
      );
      events.push({
        caseId: c.id,
        atIso: back,
        logEvent: `${c.id} came back to the ${role ? roleName(role) : 'deciding role'} after ${SENT_BACK_WORKING_DAYS} working days waiting on others. New time limit ${dayAndTime(limit)}.`,
        outcome: 'Completed',
      });
    }
    while (c.status === 'Needs a person' && c.decidingRoleId && c.timeLimitAt && c.caseType && isPast(c.timeLimitAt, nowIso)) {
      const current = actingRoleOf(c);
      const to = current ? escalationTarget(current) : null;
      if (!current || !to) break;
      const passedAt = c.timeLimitAt;
      const hours = timeLimitHoursFor(c.caseType);
      const released = c.claimedBy ? ` ${nameOf(c.claimedBy.personId, people)}'s claim was released.` : '';
      const rule = `Rule: ${hours}-hour time limit from the routing table, then the role above.`;
      c = withActivity(
        {
          ...without(c, 'claimedBy'),
          escalatedToRoleId: to,
          escalatedBecause: 'time-limit',
          timeLimitAt: addHoursIso(passedAt, hours),
        },
        [
          {
            at: activityTime(passedAt),
            text: `The time limit passed. The case moved from the ${roleName(current)} to the ${roleName(to)}, who can see and decide it now.${released}`,
          },
        ],
        passedAt,
      );
      events.push({
        caseId: c.id,
        atIso: passedAt,
        logEvent: `${c.id} escalated from ${roleName(current)} to ${roleName(to)}: time limit passed at ${dayAndTime(passedAt)}.${released} ${rule}`,
        outcome: 'Escalated',
      });
    }
    return c;
  });
  // Oldest first, whichever case it belongs to.
  events.sort((a, b) => a.atIso.localeCompare(b.atIso));
  return { cases: next, events };
}

// ---- Logs rows ----

/** "11:30:00" on the story's day, "Wed 18 Nov 11:30" after it. */
export function logTimestamp(iso: string, storyDay = S2P_STORY.now.slice(0, 10)): string {
  return iso.slice(0, 10) === storyDay ? `${clockTime(iso)}:00` : dayAndTime(iso);
}

function checksum(text: string): string {
  return `chk-${Math.abs(text.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 19))
    .toString(16)
    .slice(0, 4)
    .padStart(4, '0')}`;
}

/**
 * One Logs row per event, newest first. A person's row names them and the role they acted in;
 * a digital employee's row names the role it ran under; the rules' rows are the system's.
 */
export function lifecycleLogEntries(
  events: readonly LifecycleEvent[],
  cases: readonly OperationalCase[],
  people: readonly NamedPerson[],
  employeeName: (id: string) => string,
  idPrefix: string,
): LogEntry[] {
  return events
    .map((e, i): LogEntry => {
      const c = cases.find((x) => x.id === e.caseId);
      const base = {
        id: `${idPrefix}-${e.caseId}-${i}`,
        tab: 'Activity' as const,
        timestamp: logTimestamp(e.atIso),
        // K7: the demo-clock time and the case, so the log can date the row and show it to
        // exactly the people who may view the case.
        at: e.atIso,
        caseId: e.caseId,
        flow: 'Source to Pay',
        process: c?.process ?? 'source-to-pay',
        department: c?.department ?? 'Procurement',
        event: e.logEvent,
        outcome: e.outcome,
        checksum: checksum(e.logEvent),
      };
      const a = e.actor;
      if (!a) return { ...base, actor: 'Source to Pay', actorType: 'System' };
      if (a.kind === 'digital') {
        return { ...base, actor: employeeName(a.employeeId), actorType: 'Digital', actorRole: `running under ${roleName(a.runningUnderRoleId)}` };
      }
      return { ...base, actor: nameOf(a.personId, people), actorType: 'Person', actorRole: roleName(a.roleId), actorPersonId: a.personId };
    })
    .reverse();
}
