// iris-ui-ux.md EO-05 with Kiran's rulings: what the console does after go-live when the
// directory changes. Built on K10 (directorySync.ts): the same requests, the same conflict
// check, the same claim release. Pure: no React, no clock, no storage.
//
// - Joined: no access from the sync alone. A K10 access request for the owner of the role, and
//   an access-request case in the owner's Inbox.
// - Left: access ends at the sync. Cases belong to the role: the leaver's claims are released and
//   the cases stay in the role's queue. With no holder left, the digital employee under the role
//   pauses (actor System, rule named) and the role's open cases go to the role above.
// - Moved: split by direction. Narrowing applies at the sync, the owner is informed and claims
//   outside the new scope are released; widening waits for the owner and the old scope stays.
// Every effect is a log entry.

import { DIRECTORY_JOINER_ID, DIRECTORY_SOURCE_NAME, directoryGroupOf, NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, type DirectoryRecord } from '../data/access/directory';
import { ROLES_BY_ID } from '../data/access/roles';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import { PURCHASING_CATEGORIES } from '../data/access/assignments';
import { setupApprovalCase } from '../domain/setupApproval';
import type { RoleAssignment, RoleId, Scope } from '../types/access';
import type { OperationalCase, PersonProfile } from '../types/console';
import { nextFreeCaseId } from '../utils/caseView';
import { joinAnd } from './wording';
import { raiseAccessRequest, recordPersonId, releaseClaimsOf, removeAccess, rolesFromDirectory, type AccessRequest } from './directorySync';
import { applyStop, isEmployeeStopped, type Stops } from './stops';
import { seededAssignments } from './liveAccess';

/** Who the three Demo controls act on: the directory's joiner, then a holder of each role. */
export const PEOPLE_CHANGES_DEMO = {
  joinerId: DIRECTORY_JOINER_ID,
  /** "A person leaves": a holder of the role a live digital employee works under. */
  leaverRoleId: 'ap-lead' as RoleId,
  /** "A person's category changes": a holder whose scope is one purchasing category. */
  moverRoleId: 'category-manager' as RoleId,
};

/** The rule a pause names in the log. */
export const NO_HOLDER_PAUSE_RULE = 'a digital employee pauses when nobody holds the role it works under';

export type PeopleChangeKind = 'joined' | 'left' | 'moved';

export interface PeopleChangeRow {
  id: string;
  kind: PeopleChangeKind;
  personId: string;
  name: string;
  jobTitle: string;
  /** What the directory says changed. */
  what: string;
  /** What the console did, in words. */
  consequence: string;
  /** Inbox cases the change raised (joiner, widened scope). */
  caseIds: string[];
  /** The owner the case waits on, or null when nothing waits. */
  waitsOnId: string | null;
  at: string;
}

export interface PeopleChangeContext {
  assignments: readonly RoleAssignment[];
  cases: readonly OperationalCase[];
  requests: readonly AccessRequest[];
  stops: Stops;
  rows: readonly PeopleChangeRow[];
  people: readonly Pick<PersonProfile, 'id' | 'name'>[];
  /** Demo clock, ISO local. */
  at: string;
}

export interface PeopleChangeLog {
  event: string;
  caseId?: string;
}

export interface PeopleChangeResult {
  ok: true;
  assignments: RoleAssignment[];
  cases: OperationalCase[];
  requests: AccessRequest[];
  stops: Stops;
  row: PeopleChangeRow;
  logs: PeopleChangeLog[];
  /** People who left: gone from Switch person. */
  leftId?: string;
}

export type PeopleChangeOutcome = PeopleChangeResult | { ok: false; reason: string };

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;

function nameOf(ctx: Pick<PeopleChangeContext, 'people'>, personId: string): string {
  return ctx.people.find((p) => p.id === personId)?.name ?? NORVIK_DIRECTORY.find((r) => recordPersonId(r) === personId)?.name ?? personId;
}

const recordOf = (personId: string): DirectoryRecord | undefined => NORVIK_DIRECTORY.find((r) => recordPersonId(r) === personId);

const holdersIn = (assignments: readonly RoleAssignment[], roleId: RoleId) => [...new Set(assignments.filter((a) => a.roleId === roleId).map((a) => a.personId))];

/** The admin the sync raises requests as (K10: people.propose). */
function syncRaiser(assignments: readonly RoleAssignment[]) {
  const id = holdersIn(assignments, 'admin')[0];
  return id ? { id, borrowedAssignments: assignments.filter((a) => a.personId === id) } : null;
}

const nextRequestId = (requests: readonly AccessRequest[]) => `ACC-${String(101 + requests.length).padStart(4, '0')}`;
const rowId = (rows: readonly PeopleChangeRow[]) => `CHG-${String(rows.length + 1).padStart(3, '0')}`;

/** The Inbox case for a K10 request: an access-request case for the owner of the role. */
function requestCase(
  ctx: PeopleChangeContext,
  cases: readonly OperationalCase[],
  kind: 'joiner' | 'scope-widen',
  req: AccessRequest,
  question: string,
  summary: string,
): OperationalCase {
  const record = setupApprovalCase({
    id: nextFreeCaseId(cases),
    kind,
    question,
    concernsRoleId: req.roleId,
    raisedBy: { kind: 'person', id: req.raisedById },
    raisedByLabel: `${DIRECTORY_SOURCE_NAME} sync`,
    raiserRoleIds: req.raisedByRoleIds,
    raisedAt: ctx.at,
    stageLine: `People changes · ${kind === 'joiner' ? 'Joined' : 'Moved'}`,
    summary,
  });
  return { ...record, peopleRequest: { requestId: req.id }, proposedAction: `Approving gives the access in ${req.id}. Nothing changes until you decide.` };
}

/**
 * INT-11, IN-01 row 16: "For your information" for the owner of the role (a leaver's access removed,
 * a scope narrowed at a sync). Not a decision: it never counts in the badge. Row 15: when the role
 * is left without cover, it carries a request to the owner, "Name a new cover for <role>".
 */
function informationCase(
  ctx: PeopleChangeContext,
  cases: readonly OperationalCase[],
  roleId: RoleId,
  title: string,
  summary: string,
  coverRequest: boolean,
): OperationalCase | null {
  const raiser = syncRaiser(ctx.assignments);
  if (!raiser) return null;
  const ownerRoleId = ROLES_BY_ID[roleId].ownerRoleId;
  const record = setupApprovalCase({
    id: nextFreeCaseId(cases),
    kind: 'joiner',
    question: title,
    concernsRoleId: roleId,
    raisedBy: { kind: 'person', id: raiser.id },
    raisedByLabel: `${DIRECTORY_SOURCE_NAME} sync`,
    raiserRoleIds: ['admin'],
    raisedAt: ctx.at,
    stageLine: 'People changes · For your information',
    summary,
  });
  const dueAt = record.timeLimitAt ?? ctx.at;
  return {
    ...record,
    status: 'In progress',
    needsDecision: false,
    forInformationOf: ownerRoleId,
    proposedAction: 'Nothing to decide. Removing access never waits for approval.',
    ...(coverRequest
      ? {
          requests: [
            {
              id: `${record.id}-R1`,
              toRoleId: ownerRoleId,
              text: `Who covers ${roleName(roleId)} now?`,
              raisedBy: { kind: 'person' as const, id: raiser.id },
              raisedAt: ctx.at,
              dueAt,
              actionLabel: 'Name the cover',
              coverForRoleId: roleId,
            },
          ],
        }
      : {}),
  };
}

/** Owner of a role in the console now (first holder of the owner role). */
const ownerOf = (assignments: readonly RoleAssignment[], roleId: RoleId) => holdersIn(assignments, ROLES_BY_ID[roleId].ownerRoleId)[0] ?? null;

/* ---------- Joined ---------- */

export function joinRefusal(ctx: PeopleChangeContext): string | null {
  const id = PEOPLE_CHANGES_DEMO.joinerId;
  if (ctx.assignments.some((a) => a.personId === id)) return `${nameOf(ctx, id)} already holds a role.`;
  if (ctx.requests.some((r) => r.personId === id && r.status === 'waiting')) return `${nameOf(ctx, id)} is waiting for the owner of the role.`;
  if (!syncRaiser(ctx.assignments)) return 'Nobody holds Admin, so the sync cannot raise a request.';
  return null;
}

/** "A person joins a kept group": a request to the owner of the role, and nothing else. */
export function personJoins(ctx: PeopleChangeContext): PeopleChangeOutcome {
  const refusal = joinRefusal(ctx);
  if (refusal) return { ok: false, reason: refusal };
  const record = recordOf(PEOPLE_CHANGES_DEMO.joinerId)!;
  const personId = recordPersonId(record);
  const name = nameOf(ctx, personId);
  const want = rolesFromDirectory(record, NORVIK_GROUP_MAPPING)[0];
  if (!want) return { ok: false, reason: 'No kept group gives this person a role.' };
  const raiser = syncRaiser(ctx.assignments)!;
  const raised = raiseAccessRequest({
    id: nextRequestId(ctx.requests),
    kind: 'joiner',
    personId,
    roleId: want.roleId,
    scope: want.scope,
    group: want.group,
    raiser,
    at: ctx.at,
    heldRoleIds: [],
  });
  if (!raised.ok) return { ok: false, reason: raised.why };
  const req = raised.request;
  const role = roleName(want.roleId);
  const ownerId = ownerOf(ctx.assignments, want.roleId);
  const owner = ownerId ? nameOf(ctx, ownerId) : `the ${roleName(req.deciderRoleId)}`;
  const record2 = requestCase(ctx, ctx.cases, 'joiner', req, `Give ${name} the ${role} role?`, `${name} was added to ${want.group} in ${DIRECTORY_SOURCE_NAME}. That group gives the ${role} role. The sync gave no access: approving gives it, with the same checks as in set-up (${req.id}).`);
  return {
    ok: true,
    assignments: [...ctx.assignments],
    cases: [...ctx.cases, record2],
    requests: [...ctx.requests, req],
    stops: ctx.stops,
    row: {
      id: rowId(ctx.rows),
      kind: 'joined',
      personId,
      name,
      jobTitle: record.jobTitle,
      what: `Added to ${want.group}${record.changedOn ? ` on ${record.changedOn}` : ''}. That group gives the ${role} role.`,
      consequence: `No access yet. A request went to ${owner}, owner of ${role}, with the same checks as in set-up.`,
      caseIds: [record2.id],
      waitsOnId: ownerId,
      at: ctx.at,
    },
    logs: [
      { event: `${DIRECTORY_SOURCE_NAME} sync: ${name} joined ${want.group}. No access given. ${role} role proposed as ${req.id}, waiting for ${owner}` },
      { event: `${record2.id} raised in ${owner}'s Inbox: give ${name} the ${role} role?`, caseId: record2.id },
    ],
  };
}

/* ---------- Left ---------- */

function leaverId(ctx: PeopleChangeContext): string | undefined {
  return holdersIn(ctx.assignments, PEOPLE_CHANGES_DEMO.leaverRoleId).find((id) => !ctx.rows.some((r) => r.kind === 'left' && r.personId === id));
}

export function leaveRefusal(ctx: PeopleChangeContext): string | null {
  return leaverId(ctx) ? null : `Nobody holds ${roleName(PEOPLE_CHANGES_DEMO.leaverRoleId)} any more.`;
}

/**
 * "A person leaves": access ends at the sync, without waiting. Claims are released and the cases
 * stay in the role's queue; never reassigned to a person. A role left with no holder pauses its
 * digital employees and sends its open cases to the role above.
 */
export function personLeaves(ctx: PeopleChangeContext): PeopleChangeOutcome {
  const personId = leaverId(ctx);
  if (!personId) return { ok: false, reason: leaveRefusal(ctx) ?? 'Nobody to remove.' };
  const name = nameOf(ctx, personId);
  const heldRoles = [...new Set(ctx.assignments.filter((a) => a.personId === personId).map((a) => a.roleId))];
  const wasCover = ctx.assignments.filter((a) => a.personId === personId && a.cover).map((a) => a.roleId);
  const assignments = removeAccess(ctx.assignments, personId);
  const released = releaseClaimsOf(ctx.cases, personId);
  let cases = released.cases;
  let stops = ctx.stops;
  const logs: PeopleChangeLog[] = [
    { event: `${DIRECTORY_SOURCE_NAME} sync: ${name}'s account is disabled. Access to ${joinAnd(heldRoles.map(roleName))} removed at the sync, without waiting for approval` },
  ];
  const sentences: string[] = ['Access removed at the sync, without waiting for anyone.'];
  const roleQueue = joinAnd(heldRoles.map(roleName));
  for (const id of released.released) {
    logs.push({ event: `${id}: ${name}'s claim released. The case stays in the ${roleQueue} queue`, caseId: id });
  }
  const others = heldRoles.flatMap((r) => holdersIn(assignments, r));
  if (released.released.length) {
    sentences.push(
      `The ${released.released.length === 1 ? 'case' : `${released.released.length} cases`} ${name} had taken went back to the ${roleQueue} queue${others.length ? `, where ${joinAnd([...new Set(others)].map((id) => nameOf(ctx, id)))} ${others.length === 1 ? 'sees' : 'see'} ${released.released.length === 1 ? 'it' : 'them'}` : ''}.`,
    );
  } else {
    sentences.push(`${name} had taken no case.`);
  }
  for (const roleId of heldRoles) {
    if (holdersIn(assignments, roleId).length > 0) {
      if (wasCover.includes(roleId)) sentences.push(`${name} was the cover: ${roleName(roleId)} now has no cover.`);
      continue;
    }
    const above = ROLES_BY_ID[roleId].roleAboveId;
    const des = DIGITAL_EMPLOYEES_ROSTER.filter((e) => e.state === 'Live' && e.runsUnderRoleId === roleId);
    for (const e of des) {
      if (isEmployeeStopped(stops, { id: e.id, process: 'source-to-pay' })) continue;
      stops = applyStop(stops, { level: 'employee', employee: { id: e.id, name: e.name, process: 'source-to-pay', runsUnderRoleId: roleId } }, true);
      logs.push({ event: `${e.name} paused: nobody holds ${roleName(roleId)} after ${name} left. Rule: ${NO_HOLDER_PAUSE_RULE}` });
    }
    const moved: string[] = [];
    if (above) {
      cases = cases.map((c) => {
        const acting = c.escalatedToRoleId ?? c.decidingRoleId;
        if (c.status !== 'Needs a person' || acting !== roleId) return c;
        moved.push(c.id);
        return { ...c, escalatedToRoleId: above, escalatedBecause: 'no-holder' as const, noHolderLine: `No one holds ${roleName(roleId)}. Sent to ${roleName(above)}.` };
      });
      for (const id of moved) logs.push({ event: `${id}: nobody holds ${roleName(roleId)}, so the case went to the ${roleName(above)}`, caseId: id });
    }
    sentences.push(
      `Nobody holds ${roleName(roleId)} now${des.length ? `: the ${joinAnd(des.map((e) => e.name))} ${des.length === 1 ? 'is' : 'are'} paused` : ''}${above ? ` and ${moved.length ? `its ${moved.length} open ${moved.length === 1 ? 'case' : 'cases'}` : 'its open cases'} went to the ${roleName(above)}` : ''}.`,
    );
  }
  // INT-11: the owner of each role is told, in "For your information"; a role left without cover asks for one.
  const infoIds: string[] = [];
  for (const roleId of heldRoles) {
    const left = holdersIn(assignments, roleId);
    const noCover = left.length > 0 && (wasCover.includes(roleId) || !assignments.some((x) => x.roleId === roleId && x.cover));
    const info = informationCase(
      ctx,
      cases,
      roleId,
      `${name}'s access to ${roleName(roleId)} ended at the sync`,
      `${name}'s account is disabled in ${DIRECTORY_SOURCE_NAME}. Access ended at the sync, without waiting. ${left.length ? `${roleName(roleId)} is held by ${joinAnd(left.map((id) => nameOf(ctx, id)))}.` : `Nobody holds ${roleName(roleId)} now.`}${noCover ? ` ${roleName(roleId)} has no cover: name a new one.` : ''}`,
      noCover,
    );
    if (!info) continue;
    cases = [...cases, info];
    infoIds.push(info.id);
    logs.push({ event: `${info.id}: ${ownerOf(ctx.assignments, roleId) ? nameOf(ctx, ownerOf(ctx.assignments, roleId) ?? '') : 'the owner of the role'} informed that ${name}'s access to ${roleName(roleId)} ended${noCover ? `, and asked to name a new cover` : ''}`, caseId: info.id });
  }
  const record = recordOf(personId);
  return {
    ok: true,
    assignments,
    cases,
    requests: ctx.requests.map((r) => (r.personId === personId && r.status === 'waiting' ? { ...r, status: 'rejected' as const, decision: { personId: 'directory', roleId: r.deciderRoleId, at: ctx.at, reason: 'Access ended before a decision.' } } : r)),
    stops,
    row: {
      id: rowId(ctx.rows),
      kind: 'left',
      personId,
      name,
      jobTitle: record?.jobTitle ?? roleQueue,
      what: 'Account disabled in the directory.',
      consequence: sentences.join(' '),
      caseIds: infoIds,
      waitsOnId: null,
      at: ctx.at,
    },
    logs,
    leftId: personId,
  };
}

/* ---------- Moved ---------- */

function moverOf(ctx: PeopleChangeContext): RoleAssignment | undefined {
  return ctx.assignments.find(
    (a) =>
      a.roleId === PEOPLE_CHANGES_DEMO.moverRoleId &&
      a.scope.categories !== 'all' &&
      a.scope.categories.length > 0 &&
      !ctx.rows.some((r) => r.kind === 'moved' && r.personId === a.personId),
  );
}

export function moveRefusal(ctx: PeopleChangeContext): string | null {
  return moverOf(ctx) ? null : `No ${roleName(PEOPLE_CHANGES_DEMO.moverRoleId)} left whose category can change.`;
}

/**
 * "A person's category changes": the old category is narrowed away at the sync (the owner is
 * informed, claims outside the new scope are released); the new one would widen the scope, so it
 * is a request for the owner and the old scope stays until then.
 */
export function categoryChanges(ctx: PeopleChangeContext): PeopleChangeOutcome {
  const a = moverOf(ctx);
  if (!a || a.scope.categories === 'all') return { ok: false, reason: moveRefusal(ctx) ?? 'Nobody to move.' };
  const personId = a.personId;
  const name = nameOf(ctx, personId);
  const from = a.scope.categories[0];
  const to = PURCHASING_CATEGORIES.find((c) => c !== from && !(a.scope.categories as string[]).includes(c));
  if (!to) return { ok: false, reason: 'No other purchasing category to move to.' };
  const role = roleName(a.roleId);
  const narrowed: Scope = { ...a.scope, categories: (a.scope.categories as string[]).filter((c) => c !== from) };
  const assignments = ctx.assignments.map((x) => (x === a ? { ...x, scope: narrowed } : x));
  // Claims outside the new scope are released to the role queue.
  const releasedIds: string[] = [];
  const cases = ctx.cases.map((c) => {
    if (c.claimedBy?.personId !== personId || c.status !== 'Needs a person' || c.category !== from) return c;
    releasedIds.push(c.id);
    const copy = { ...c };
    delete copy.claimedBy;
    return copy;
  });
  const ownerId = ownerOf(ctx.assignments, a.roleId);
  const owner = ownerId ? nameOf(ctx, ownerId) : `the ${roleName(ROLES_BY_ID[a.roleId].ownerRoleId)}`;
  const raiser = syncRaiser(assignments);
  const logs: PeopleChangeLog[] = [
    { event: `${DIRECTORY_SOURCE_NAME} sync: ${name}'s purchasing category changed from ${from} to ${to}. ${from} removed from the ${role} scope at the sync; ${owner}, owner of ${role}, informed` },
    ...releasedIds.map((id) => ({ event: `${id}: ${name}'s claim released, outside the new scope. The case stays in the ${role} queue`, caseId: id })),
  ];
  let requests = [...ctx.requests];
  let newCase: OperationalCase | null = null;
  if (raiser) {
    const raised = raiseAccessRequest({
      id: nextRequestId(requests),
      kind: 'mover',
      personId,
      roleId: a.roleId,
      scope: { ...narrowed, categories: [...(narrowed.categories as string[]), to] },
      group: directoryGroupOf(a.roleId, personId),
      raiser,
      at: ctx.at,
      heldRoleIds: [],
    });
    if (raised.ok) {
      requests = [...requests, raised.request];
      newCase = requestCase(
        { ...ctx, assignments },
        cases,
        'scope-widen',
        raised.request,
        `Widen ${name}'s scope to ${to}?`,
        `${name}'s purchasing category changed from ${from} to ${to} in ${DIRECTORY_SOURCE_NAME}. ${from} was removed at the sync. ${to} would widen the scope, so it waits for you (${raised.request.id}).`,
      );
      logs.push({ event: `${newCase.id} raised in ${owner}'s Inbox: widen ${name}'s scope to ${to}? Until then ${name} keeps only the narrowed scope`, caseId: newCase.id });
    }
  }
  // INT-11: the narrowing applied at the sync is "For your information" for the owner.
  const withNew = newCase ? [...cases, newCase] : cases;
  const info = informationCase(
    { ...ctx, assignments },
    withNew,
    a.roleId,
    `${name}'s ${role} scope narrowed at the sync`,
    `${from} was removed from ${name}'s ${role} scope at the sync, without waiting. ${to} would widen it, so it waits for your decision.`,
    false,
  );
  if (info) logs.push({ event: `${info.id}: ${owner} informed that ${from} was removed from ${name}'s ${role} scope`, caseId: info.id });
  const record = recordOf(personId);
  return {
    ok: true,
    assignments,
    cases: info ? [...withNew, info] : withNew,
    requests,
    stops: ctx.stops,
    row: {
      id: rowId(ctx.rows),
      kind: 'moved',
      personId,
      name,
      jobTitle: record?.jobTitle ?? role,
      what: `Purchasing category changed from ${from} to ${to} in the directory.`,
      consequence: `${name} lost ${from} at the sync, and ${owner} was told. ${to} would widen the scope, so it waits for ${owner}.${releasedIds.length ? ` The ${from} ${releasedIds.length === 1 ? 'case' : 'cases'} ${name} had taken, ${joinAnd(releasedIds)}, went back to the ${role} queue.` : ''}`,
      caseIds: newCase ? [newCase.id] : [],
      waitsOnId: newCase ? ownerId : null,
      at: ctx.at,
    },
    logs,
  };
}

/* ---------- What this leaves open ---------- */

export interface OpenCheck {
  ok: boolean;
  text: string;
}

/** Computed: cover, holders, and whether each live digital employee still has holders to send cases to. */
export function whatThisLeavesOpen(assignments: readonly RoleAssignment[], stops: Stops): OpenCheck[] {
  const checks: OpenCheck[] = [];
  const live = DIGITAL_EMPLOYEES_ROSTER.filter((e) => e.state === 'Live');
  const roles = [...new Set(live.map((e) => e.runsUnderRoleId))];
  for (const roleId of roles) {
    const holders = holdersIn(assignments, roleId);
    const names = live.filter((e) => e.runsUnderRoleId === roleId).map((e) => e.name);
    if (holders.length === 0) {
      const paused = live.filter((e) => e.runsUnderRoleId === roleId && isEmployeeStopped(stops, { id: e.id, process: 'source-to-pay' }));
      checks.push({ ok: false, text: `Nobody holds ${roleName(roleId)}: the ${joinAnd(names)} ${paused.length ? 'is paused' : 'has nobody to send cases to'}` });
    } else {
      checks.push({ ok: true, text: `The ${joinAnd(names)} still ${names.length === 1 ? 'has' : 'have'} holders of ${roleName(roleId)} to send cases to` });
    }
  }
  const seededCover = new Set(seededAssignments().filter((a) => a.cover).map((a) => a.roleId));
  for (const roleId of seededCover) {
    if (!assignments.some((a) => a.roleId === roleId && a.cover)) checks.push({ ok: false, text: `${roleName(roleId)} has no cover` });
  }
  return checks;
}
