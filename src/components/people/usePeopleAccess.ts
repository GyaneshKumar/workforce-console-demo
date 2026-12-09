import { useCallback, useState } from 'react';
import { findPerson } from '../../data/workspacePeople';
import { can, rolesOf, type AccessPerson } from '../../access/can';
import { describeAccess } from '../../access/describe';
import {
  decideAccessRequest,
  raiseAccessRequest,
  recordPersonId,
  removeAccess,
  rolesFromDirectory,
  syncDirectory,
  type AccessRequest,
  type AccessRequestKind,
  type ConflictHit,
  type SyncResult,
} from '../../access/directorySync';
import { applyLiveAccess, resetLiveAccess, seededAssignments } from '../../access/liveAccess';
import { appendLogs } from '../../audit/ledgerStore';
import { DIRECTORY_SOURCE_NAME, NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, scopeFromDirectory, type DirectoryRecord } from '../../data/access/directory';
import { ROLES_BY_ID } from '../../data/access/roles';
import { PEOPLE } from '../../data/mockData';
import type { RoleAssignment, RoleId } from '../../types/access';
import type { LogDraft, PersonProfile } from '../../types/console';
import { clockTime } from '../../utils/caseView';
import { demoNow } from '../../utils/demoClock';

// K10 state for People and access: the console's assignments, the access requests, blocked
// attempts, removals and the last directory sync. Every write goes to the log chain with the
// demo clock's time, and every change is a request the role owner decides (directorySync.ts).

export type RoleSource = 'directory-groups' | 'iam-roles';

export interface BlockedAttempt {
  personId: string;
  roleId: RoleId;
  byId: string;
  at: string;
  conflict: ConflictHit;
}

export interface AccessRemoval {
  personId: string;
  byId: string | null;
  at: string;
  reason: string;
  released: string[];
}

export interface SyncRun {
  at: string;
  byId: string;
  result: SyncResult;
  /** Requests this sync raised, by request id. */
  requestIds: string[];
}

export interface PeopleAccessState {
  assignments: RoleAssignment[];
  requests: AccessRequest[];
  joined: PersonProfile[];
  blocked: BlockedAttempt[];
  removals: AccessRemoval[];
  syncs: SyncRun[];
  source: RoleSource;
}

const initialState = (): PeopleAccessState => ({
  assignments: seededAssignments(),
  requests: [],
  joined: [],
  blocked: [],
  removals: [],
  syncs: [],
  source: 'directory-groups',
});

/** "Morgan Ellis", or the directory's name for a person who is not a console persona. */
export function personNameOf(personId: string): string {
  const persona = findPerson(personId);
  if (persona) return persona.name;
  const record = NORVIK_DIRECTORY.find((r) => recordPersonId(r) === personId);
  return record?.name ?? personId;
}

/** "Morgan Ellis (Admin)", with the roles held now. */
export function personWithRoles(person: AccessPerson): string {
  return `${personNameOf(person.id)} (${describeAccess({ id: person.id }).roleNames})`;
}

export const directoryRecordOf = (personId: string): DirectoryRecord | undefined =>
  NORVIK_DIRECTORY.find((r) => recordPersonId(r) === personId);

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** The persona a joiner becomes once a role owner approves them: built from their directory record. */
function joinedProfile(record: DirectoryRecord, roleId: RoleId): PersonProfile {
  const name = record.name ?? record.id;
  const roleName = ROLES_BY_ID[roleId].name;
  return {
    id: recordPersonId(record),
    name,
    initials: initials(name),
    role: roleName,
    scope: `${roleName} · Source to Pay`,
    sees: `${roleName} work in Source to Pay, as the role allows.`,
    does: `${record.jobTitle}, ${record.department}. Joined from ${DIRECTORY_SOURCE_NAME}.`,
    avatarTone: 'sage',
    accessLevel: record.jobTitle,
    permissions: roleName,
    lastActive: 'Joined today',
  };
}

interface Options {
  /** Releases a person's claims on open cases; returns the ids released. */
  onReleaseClaims: (personId: string) => string[];
  toast: (message: string) => void;
  /** K19: the open workspace's People and access as last saved; the seeded state when absent. */
  initial?: PeopleAccessState | null;
}

/** One Change history entry by `actor`, at the demo clock. */
function accessEntry(actor: AccessPerson | null, event: string, outcome: LogDraft['outcome'] = 'Completed'): LogDraft {
  return {
    id: `log-access-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tab: 'Change history',
    at: demoNow(),
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    ...(actor
      ? { actor: personNameOf(actor.id), actorType: 'Person' as const, actorPersonId: actor.id }
      : { actor: `${DIRECTORY_SOURCE_NAME} sync`, actorType: 'System' as const, actorRole: 'scheduled' }),
    event,
    outcome,
  };
}

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;

/** K19: a fresh workspace's People and access: the seeded assignments, nothing requested. */
export const initialPeopleAccessState = initialState;

export function usePeopleAccess({ onReleaseClaims, toast, initial }: Options) {
  const [state, setState] = useState<PeopleAccessState>(() => {
    const start = initial ?? initialState();
    applyLiveAccess(start.assignments, start.joined);
    return start;
  });

  /** Apply the console's assignments everywhere `can()` reads them, then store the state. */
  const commit = useCallback((next: PeopleAccessState) => {
    applyLiveAccess(next.assignments, next.joined);
    setState(next);
  }, []);

  const nextRequestId = (requests: AccessRequest[]) => `ACC-${String(101 + requests.length).padStart(4, '0')}`;

  /** Roles held now plus roles already waiting for approval, for the conflict check. */
  const heldAndWaiting = (s: PeopleAccessState, personId: string): RoleId[] => [
    ...new Set([
      ...s.assignments.filter((a) => a.personId === personId).map((a) => a.roleId),
      ...s.requests.filter((r) => r.personId === personId && r.status === 'waiting' && r.kind !== 'exception').map((r) => r.roleId),
    ]),
  ];

  const endAccess = (s: PeopleAccessState, personId: string, by: AccessPerson | null, reason: string, logs: LogDraft[]): PeopleAccessState => {
    const held = rolesOf({ id: personId });
    const released = onReleaseClaims(personId);
    const name = personNameOf(personId);
    logs.push(accessEntry(by, `Access ended for ${name} (${held.map(roleName).join(', ') || 'no role'}): ${reason}`));
    for (const id of released) {
      logs.push({ ...accessEntry(by, `${id} returned to the ${held.map(roleName).join(', ')} queue: ${name}'s claim was released when access ended`), tab: 'Activity', caseId: id });
    }
    return {
      ...s,
      assignments: removeAccess(s.assignments, personId),
      requests: s.requests.map((r) =>
        r.personId === personId && r.status === 'waiting'
          ? { ...r, status: 'rejected', decision: { personId: by?.id ?? 'directory', roleId: r.deciderRoleId, at: demoNow(), reason: 'Access ended before a decision.' } }
          : r,
      ),
      removals: [...s.removals, { personId, byId: by?.id ?? null, at: demoNow(), reason, released }],
    };
  };

  /** "Sync now": reads the directory. Joiners and movers become requests; leavers lose access. */
  const syncNow = (person: PersonProfile): string | null => {
    const propose = can(person, 'people.propose');
    if (!propose.allowed) return propose.reason;
    if (state.source === 'iam-roles') return 'This demo simulates Microsoft Entra ID only. Choose Directory groups to test or sync.';
    const result = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, state.assignments);
    const at = demoNow();
    const logs: LogDraft[] = [];
    let s: PeopleAccessState = { ...state };
    const requestIds: string[] = [];
    logs.push(
      accessEntry(
        person,
        `${DIRECTORY_SOURCE_NAME} sync: ${result.peopleFound} people and ${result.groupsFound} groups read, ${result.joiners.length} joiner, ${result.movers.length} mover, ${result.leavers.length} leaver. A sync gives nobody access.`,
      ),
    );
    for (const change of [...result.joiners, ...result.movers]) {
      for (const add of change.add) {
        const already = s.requests.some((r) => r.personId === change.personId && r.roleId === add.roleId && r.status === 'waiting');
        if (already) continue;
        if (change.conflict) {
          logs.push(accessEntry(person, `${DIRECTORY_SOURCE_NAME} sync: ${personNameOf(change.personId)} is in groups that conflict rule ${change.conflict.rule} keeps apart. Nothing was proposed.`, 'Blocked'));
          continue;
        }
        const raised = raiseAccessRequest({
          id: nextRequestId(s.requests),
          kind: change.kind as AccessRequestKind,
          personId: change.personId,
          roleId: add.roleId,
          scope: add.scope,
          removeRoleIds: change.remove,
          group: add.group,
          raiser: person,
          at,
          heldRoleIds: s.assignments.filter((a) => a.personId === change.personId).map((a) => a.roleId),
        });
        if (!raised.ok) continue;
        s = { ...s, requests: [...s.requests, raised.request] };
        requestIds.push(raised.request.id);
        logs.push(
          accessEntry(
            person,
            `${DIRECTORY_SOURCE_NAME} sync: ${change.kind === 'joiner' ? 'new member of' : 'moved into'} ${add.group}: ${personNameOf(change.personId)}. ${roleName(add.roleId)} role proposed as ${raised.request.id}, waiting for the ${roleName(raised.request.deciderRoleId)} to approve.`,
          ),
        );
      }
    }
    for (const leaver of result.leavers) {
      s = endAccess(s, leaver.personId, null, `account disabled in ${DIRECTORY_SOURCE_NAME}`, logs);
    }
    s = { ...s, syncs: [...s.syncs, { at, byId: person.id, result, requestIds }] };
    commit(s);
    void appendLogs(logs);
    toast(`Synced at ${clockTime(at)}: ${requestIds.length} ${requestIds.length === 1 ? 'request' : 'requests'} for role owners`);
    return null;
  };

  /** "+ Add a role": proposed for the role owner, or blocked by a conflict rule and logged. */
  const proposeRole = (person: PersonProfile, personId: string, roleId: RoleId): { ok: true } | { ok: false; why: string; conflict?: ConflictHit } => {
    const record = directoryRecordOf(personId);
    const mapping = NORVIK_GROUP_MAPPING.find((m) => m.roleId === roleId);
    const fromGroup = record ? rolesFromDirectory(record, NORVIK_GROUP_MAPPING).find((r) => r.roleId === roleId) : undefined;
    const scope = fromGroup?.scope ?? (mapping && record ? scopeFromDirectory(mapping.scope, record) : { stages: 'all' as const, categories: 'all' as const, entities: 'all' as const });
    const raised = raiseAccessRequest({
      id: nextRequestId(state.requests),
      kind: 'add-role',
      personId,
      roleId,
      scope,
      group: fromGroup?.group ?? null,
      raiser: person,
      at: demoNow(),
      heldRoleIds: heldAndWaiting(state, personId),
    });
    if (!raised.ok) {
      if (raised.conflict) {
        const attempt: BlockedAttempt = { personId, roleId, byId: person.id, at: demoNow(), conflict: raised.conflict };
        commit({ ...state, blocked: [...state.blocked, attempt] });
        void appendLogs([
          accessEntry(person, `${personWithRoles(person)} tried to add ${roleName(roleId)} for ${personNameOf(personId)}. The conflict check blocked it (conflict rule ${raised.conflict.rule}).`, 'Blocked'),
        ]);
      }
      return raised;
    }
    commit({ ...state, requests: [...state.requests, raised.request] });
    void appendLogs([
      accessEntry(
        person,
        `${personWithRoles(person)} proposed ${roleName(roleId)} for ${personNameOf(personId)} as ${raised.request.id}${raised.request.group ? '' : ', as an exception: not in the directory group'}, waiting for the ${roleName(raised.request.deciderRoleId)} to approve.`,
      ),
    ]);
    toast(`${raised.request.id} sent to the ${roleName(raised.request.deciderRoleId)}`);
    return { ok: true };
  };

  /** An exception to a conflict rule: a request for the owner of the role (as any request), with the raiser's reason. */
  const requestException = (person: PersonProfile, personId: string, roleId: RoleId, reason: string): string | null => {
    const record = directoryRecordOf(personId);
    const mapping = NORVIK_GROUP_MAPPING.find((m) => m.roleId === roleId);
    const raised = raiseAccessRequest({
      id: nextRequestId(state.requests),
      kind: 'exception',
      personId,
      roleId,
      scope: mapping && record ? scopeFromDirectory(mapping.scope, record) : { stages: 'all', categories: 'all', entities: 'all' },
      group: null,
      raiser: person,
      at: demoNow(),
      reason,
      heldRoleIds: heldAndWaiting(state, personId),
    });
    if (!raised.ok) return raised.why;
    const req = raised.request;
    commit({ ...state, requests: [...state.requests, req] });
    void appendLogs([
      accessEntry(
        person,
        `${personWithRoles(person)} asked for an exception to conflict rule ${req.overridesRule?.rule}: ${roleName(roleId)} for ${personNameOf(personId)} as ${req.id}, waiting for the ${roleName(req.deciderRoleId)}. Reason: ${reason.trim()}`,
      ),
    ]);
    toast(`${req.id} sent to the ${roleName(req.deciderRoleId)}`);
    return null;
  };

  /** The decider approves or rejects; approval changes the assignments at once. */
  const decide = (person: PersonProfile, requestId: string, outcome: 'approve' | 'reject', reason: string): string | null => {
    const req = state.requests.find((r) => r.id === requestId);
    if (!req) return 'This request no longer exists.';
    const result = decideAccessRequest(req, person, outcome, reason, demoNow(), state.assignments);
    if (!result.ok) return result.why;
    const record = directoryRecordOf(req.personId);
    const joined =
      outcome === 'approve' && record && !record.personId && !state.joined.some((p) => p.id === req.personId)
        ? [...state.joined, joinedProfile(record, req.roleId)]
        : state.joined;
    commit({
      ...state,
      assignments: result.assignments,
      joined,
      requests: state.requests.map((r) => (r.id === requestId ? result.request : r)),
    });
    const who = `${personNameOf(person.id)} (${roleName(req.deciderRoleId)})`;
    const subject = personNameOf(req.personId);
    const ended = req.removeRoleIds.length > 0 ? ` ${req.removeRoleIds.map(roleName).join(', ')} ended.` : '';
    void appendLogs([
      accessEntry(
        person,
        outcome === 'approve'
          ? `${who} approved ${req.id}: ${subject} holds ${roleName(req.roleId)} from now.${ended}${reason.trim() ? ` Reason: ${reason.trim()}` : ''}`
          : `${who} rejected ${req.id}: ${subject} is not given ${roleName(req.roleId)}. Reason: ${reason.trim()}`,
        outcome === 'approve' ? 'Approved' : 'Resolved',
      ),
    ]);
    toast(outcome === 'approve' ? `${subject} now holds ${roleName(req.roleId)}` : `${req.id} rejected`);
    return null;
  };

  /** "Remove access": every role ends at once and claimed cases return to the queue. */
  const removeAccessFor = (person: PersonProfile, personId: string, reason: string): string | null => {
    const propose = can(person, 'people.propose');
    if (!propose.allowed) return propose.reason;
    if (person.id === personId) return 'You cannot remove your own access. Another Admin can.';
    if (!reason.trim()) return 'Say why access ends.';
    if (rolesOf({ id: personId }).length === 0) return 'This person holds no role.';
    const logs: LogDraft[] = [];
    commit(endAccess(state, personId, person, reason.trim(), logs));
    void appendLogs(logs);
    toast(`Access ended for ${personNameOf(personId)}`);
    return null;
  };

  const setSource = (source: RoleSource) => setState((s) => ({ ...s, source }));

  /** EO-05: a directory change applied at the sync (peopleChanges.ts): the new assignments and requests, written where can() reads them. */
  const applyDirectoryChange = (assignments: RoleAssignment[], requests: AccessRequest[]) => commit({ ...state, assignments, requests });

  /**
   * "A new person joins" (UI-14): the seeded demo with `personId`'s access not given yet, so the
   * next sync finds them as a joiner from their directory group. Reset demo gives it back.
   */
  const startJoiner = useCallback((personId: string) => {
    const next = { ...initialState(), assignments: seededAssignments().filter((a) => a.personId !== personId) };
    applyLiveAccess(next.assignments, next.joined);
    setState(next);
  }, []);

  const reset = useCallback(() => {
    resetLiveAccess();
    setState(initialState());
  }, []);

  /** K19: puts a workspace's own People and access back, where `can()` reads it. */
  const restore = useCallback((held: PeopleAccessState) => {
    applyLiveAccess(held.assignments, held.joined);
    setState(held);
  }, []);

  return { state, syncNow, proposeRole, requestException, decide, removeAccessFor, setSource, reset, restore, startJoiner, applyDirectoryChange };
}

export type PeopleAccess = ReturnType<typeof usePeopleAccess>;
