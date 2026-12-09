// iris-ui-ux.md EO-02 with Kiran's ruling: a person's welcome page on first sign-in, kept as
// "My role". Nothing on it is typed in: the role, scope and what the person can and cannot do come
// from the same assignments and authority table can() reads (describeAccess), during set-up from
// the people the owner of each role approved in stage 6. "Ask <owner> to change it" raises an
// access-request case to the owner of the role and changes nothing itself. Pure.

import { can, holdersOf, rolesOf, type AccessPerson } from '../../access/can';
import { caseTypeObject, describeAccess } from '../../access/describe';
import { roleOwnerAndCover } from '../../access/groupMapping';
import { joinAnd } from '../../access/wording';
import { setupApprovalCase } from '../../domain/setupApproval';
import type { CaseType, RoleAssignment, RoleId, Scope } from '../../types/access';
import type { OperationalCase } from '../../types/console';
import { nextFreeCaseId } from '../../utils/caseView';
import { ROLE_ASSIGNMENTS } from '../access/assignments';
import { AUTHORITY_ROWS, findDecidingRow } from '../access/authority';
import { ROLES, ROLES_BY_ID } from '../access/roles';
import { DEFAULT_TIME_LIMIT_HOURS } from '../access/routing';
import { DIGITAL_EMPLOYEES_ROSTER } from '../employeeRoster';
import { money } from '../s2pStory';
import {
  confirmedMembers,
  entityShortName,
  personName,
  personWithRole,
  roleSourceText,
  scopeChips,
  setupHolds,
  setupInProgress,
  setupRoleHolderIds,
  type SetupLogDraft,
  type SetupState,
  workspaceLiveEmployeeIds,
} from '../setupData';
import { FIRST_REVIEW_DAY, joiningRecord } from './joining';

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const capitalise = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const ALL_SCOPE: Scope = { stages: 'all', categories: 'all', entities: 'all' };

/** Who holds a role: during set-up, the set-up's holders; otherwise the seeded assignments. */
function holders(state: SetupState, roleId: RoleId): string[] {
  return state.running ? setupRoleHolderIds(state, roleId) : holdersOf(roleId);
}

/**
 * The person's assignments as can() should read them. During set-up: each role the person holds
 * in the set-up, with the scope and cover the owner approved in stage 6 (or the seeded one for a
 * role with no request). Outside set-up: the seeded assignments.
 */
export function welcomeAssignments(state: SetupState, personId: string): RoleAssignment[] {
  if (!state.running) return ROLE_ASSIGNMENTS.filter((a) => a.personId === personId);
  const out: RoleAssignment[] = [];
  for (const role of ROLES) {
    if (!setupRoleHolderIds(state, role.id).includes(personId)) continue;
    const confirmed = confirmedMembers(state, role.id).find((h) => h.personId === personId);
    const seeded = ROLE_ASSIGNMENTS.find((a) => a.personId === personId && a.roleId === role.id);
    const decidedById = state.people.requests[role.id]?.decidedById ?? null;
    out.push({
      personId,
      roleId: role.id,
      scope: confirmed?.scope ?? seeded?.scope ?? ALL_SCOPE,
      ...((confirmed?.cover ?? seeded?.cover) ? { cover: true } : {}),
      source: confirmed?.origin === 'exception' ? 'exception' : 'directory',
      ...(confirmed && decidedById ? { approvedBy: decidedById } : {}),
    });
  }
  return out;
}

/** The person as can() sees them on this page. */
export function welcomePerson(state: SetupState, personId: string): AccessPerson {
  return state.running ? { id: personId, borrowedAssignments: welcomeAssignments(state, personId) } : { id: personId };
}

export interface WelcomeRole {
  roleId: RoleId;
  roleName: string;
  scopeChips: string[];
  approvedBy: string;
  cover: string;
  youCover: string;
  from: string;
  /** The owner of the role, who decides a change to it; null when the person owns it themself or nobody holds the owner role. */
  ownerId: string | null;
}

export interface WelcomeDigitalEmployee {
  employeeId: string;
  name: string;
  mode: string;
  /** "It prepares ... It decides nothing: every case it raises comes to you or ...". */
  text: string;
  /** "First review with Claire Bennett on Wed 15 Jul", or null outside set-up. */
  review: string | null;
  /** True when it has a joining record (set-up), else link to its profile. */
  joining: boolean;
}

export interface WelcomeView {
  firstName: string;
  roles: WelcomeRole[];
  can: string[];
  cannot: string[];
  /** "Above $25,000 invoice match exceptions go to the Controller (Claire Bennett). Every decision ...". */
  limitLine: string;
  workingUnder: WelcomeDigitalEmployee[];
}

/** What a person cannot do, worded as an action, and the case type whose authority row names who can. */
const CANNOT_CANDIDATES: readonly { caseType: CaseType; text: string }[] = [
  { caseType: 'payment-run-release', text: 'Release a payment run' },
  { caseType: 'supplier-bank-change', text: "Change a supplier's bank details" },
  { caseType: 'supplier-activation', text: 'Activate a new supplier' },
  { caseType: 'po-above-buyer-cap', text: 'Approve a purchase order above the buyer limit' },
  { caseType: 'invoice-match-exception', text: 'Resolve an invoice match exception' },
];

/** "resolves invoice match exceptions up to $25,000" to "Resolve invoice match exceptions up to $25,000". */
function imperative(predicate: string): string {
  return capitalise(predicate.replace(/^(\w+)s\b/, (_w, stem: string) => stem));
}

function namesOf(ids: string[]): string {
  return joinAnd(ids.map(personName));
}

/** The welcome page for `personId`, from the same data can() uses. */
export function welcomeView(state: SetupState, personId: string): WelcomeView {
  const person = welcomePerson(state, personId);
  const access = describeAccess(person);
  const assignments = welcomeAssignments(state, personId);
  const roleIds = rolesOf(person);

  const roles: WelcomeRole[] = access.assignments.map((a) => {
    const others = holders(state, a.roleId).filter((id) => id !== personId);
    // The cover the owner named in the set-up role data (a marked holder, with or without a persona); else the seeded one.
    const coverNames = state.running
      ? confirmedMembers(state, a.roleId)
          .filter((h) => h.cover && h.personId !== personId)
          // A holder without a console account is named as such: only confirmed people are in People and Switch person.
          .map((h) => (h.personId && state.accounts.some((x) => x.personId === h.personId) ? personName(h.personId) : `${h.name} (not yet confirmed in the console)`))
      : others.filter((id) => ROLE_ASSIGNMENTS.some((x) => x.personId === id && x.roleId === a.roleId && x.cover)).map(personName);
    const { ownerRoleId, coverRoleId } = roleOwnerAndCover(a.roleId);
    const coverText = coverNames.length ? joinAnd(coverNames) : coverRoleId ? namesOf(holders(state, coverRoleId).filter((id) => id !== personId)) : '';
    const ownerIds = holders(state, ownerRoleId);
    const ownerId = ownerIds.includes(personId) ? null : (ownerIds[0] ?? null);
    const own = assignments.find((x) => x.roleId === a.roleId);
    const request = state.running ? state.people.requests[a.roleId] : undefined;
    const approver = own?.approvedBy ?? (request?.status === 'approved' ? request.decidedById : null);
    const approvedBy = approver
      ? `${personName(approver)}, ${roleName(ROLES_BY_ID[a.roleId].ownerRoleId)}, owner of this role${request?.decidedAt ? `, on ${request.decidedAt.split(/, | · /)[0]}` : ''}`
      : a.approvedBy
        ? a.approvedBy
        : 'No approval needed: held through the directory';
    const group = state.running ? roleSourceText(state, a.roleId) : a.directoryGroup;
    return {
      roleId: a.roleId,
      roleName: a.roleName,
      scopeChips: scopeChips(a.scope).map(entityShortName),
      approvedBy,
      cover: coverText ? `${coverText}, when you are away or do not answer in ${DEFAULT_TIME_LIMIT_HOURS} hours` : 'Nobody yet',
      youCover: own?.cover ? `The other holders of ${a.roleName}` : 'Nobody',
      from: group && group !== 'no group' ? `Group ${group} in Norvik's directory` : a.sourceSentence,
      ownerId,
    };
  });

  // What they can do: what they see, what they decide, and stopping a digital employee under their role.
  const canList: string[] = [];
  const firstScope = access.assignments[0]?.scopeSentence.split('. Also ')[0].replace(/\.$/, '');
  if (firstScope) canList.push(imperative(firstScope.replace(/^Sees\b/, 'sees')));
  for (const d of access.decides.slice(0, 2)) canList.push(imperative(d.predicate));
  // QA connectors-fix2 item 1: in a new organisation, only the digital employees live in it.
  const liveHere = state.running ? new Set(workspaceLiveEmployeeIds(state)) : null;
  const underRoles = DIGITAL_EMPLOYEES_ROSTER.filter((e) => (liveHere ? liveHere.has(e.id) : e.state === 'Live') && roleIds.includes(e.runsUnderRoleId));
  if (underRoles.some((e) => can(person, 'stop.agent', { runsUnderRoleId: e.runsUnderRoleId }).allowed)) {
    canList.push('Stop a digital employee that works under your role');
  }

  // What they cannot do, each naming the role that can.
  const decided = new Set([...access.decides, ...access.secondApprovals].map((d) => d.caseType));
  const cannot: string[] = [];
  for (const c of CANNOT_CANDIDATES) {
    if (cannot.length === 2) break;
    if (decided.has(c.caseType)) continue;
    const row = AUTHORITY_ROWS.find((r) => r.caseType === c.caseType && !r.noCaseRaised);
    if (!row || row.decidingRoleId === 'digital-employee' || row.decidingRoleId === 'owner-of-role-concerned') continue;
    cannot.push(`${c.text}. That is the ${roleName(row.decidingRoleId)}.`);
  }
  cannot.push('Decide a case you raised yourself');

  // The amount limit, and where larger cases go.
  let limitLine = 'Every decision you make is logged with your name.';
  const bounded = access.decides.find((d) => d.bands.length > 0 && d.bands[d.bands.length - 1].max !== null);
  if (bounded) {
    const max = bounded.bands[bounded.bands.length - 1].max ?? 0;
    try {
      const above = findDecidingRow(bounded.caseType, max + 1).decidingRoleId;
      if (above !== 'digital-employee' && above !== 'owner-of-role-concerned') {
        const who = holders(state, above)[0];
        limitLine = `Above ${money(max)}, ${caseTypeObject(bounded.caseType)} go to the ${roleName(above)}${who ? ` (${personName(who)})` : ''}. ${limitLine}`;
      }
    } catch {
      // No row above the person's band: the line stays as it is.
    }
  }

  // Digital employees working under their roles: during set-up, the ones approved for the role.
  const workingUnder: WelcomeDigitalEmployee[] = [];
  if (state.running) {
    for (const a of state.digital.assignments.filter((x) => x.status === 'approved' && roleIds.includes(x.roleId))) {
      const rec = joiningRecord(state, a.employeeId);
      if (!rec) continue;
      const others = holders(state, a.roleId).filter((id) => id !== personId);
      const prepares = rec.job.find((j) => j.label === 'Prepares')?.value ?? '';
      workingUnder.push({
        employeeId: a.employeeId,
        name: rec.name,
        mode: rec.pause ? 'paused' : 'proposes only',
        text: `It prepares ${prepares.charAt(0).toLowerCase()}${prepares.slice(1)}. It decides nothing: every case it raises comes to you${others.length ? ` or ${namesOf(others)}` : ''}.`,
        review: rec.ownerId ? `First review with ${personName(rec.ownerId)} on ${FIRST_REVIEW_DAY}.` : null,
        joining: true,
      });
    }
  } else {
    for (const e of underRoles) {
      const others = holders(state, e.runsUnderRoleId).filter((id) => id !== personId);
      workingUnder.push({
        employeeId: e.id,
        name: e.name,
        mode: e.mode === 'acts-within-limits' ? 'acts within limits' : 'proposes only',
        text: `${e.brief} It decides nothing outside its limits: every case it raises comes to you${others.length ? ` or ${namesOf(others)}` : ''}.`,
        review: null,
        joining: false,
      });
    }
  }

  return {
    firstName: personName(personId).split(' ')[0],
    roles,
    can: canList.slice(0, 4),
    cannot: cannot.slice(0, 3),
    limitLine,
    workingUnder,
  };
}

/* ---------- "Ask <owner> to change it" ---------- */

/** Why `personId` may not ask for a change to `roleId` now, or null. */
export function roleChangeRefusal(state: SetupState, personId: string, roleId: RoleId): string | null {
  if (setupInProgress(state)) return 'Opens after go-live. During set-up the owner of the role changes it in People.';
  const owner = ROLES_BY_ID[roleId].ownerRoleId;
  if (state.running ? setupHolds(state, personId, owner) : holdersOf(owner).includes(personId)) return 'You own this role: change it in People and access.';
  if (holders(state, owner).length === 0) return `Nobody holds ${roleName(owner)}, which owns this role.`;
  return null;
}

/**
 * Raises an access-request case to the owner of the role with the person's words. It changes
 * nothing itself; the owner decides on the case.
 */
export function raiseRoleChangeRequest(
  state: SetupState,
  personId: string,
  roleId: RoleId,
  what: string,
  cases: readonly Pick<OperationalCase, 'id'>[],
  nowIso: string,
): { ok: true; record: OperationalCase; log: SetupLogDraft } | { ok: false; reason: string } {
  const refusal = roleChangeRefusal(state, personId, roleId);
  if (refusal) return { ok: false, reason: refusal };
  const trimmed = what.trim();
  if (!trimmed) return { ok: false, reason: 'Say what should change.' };
  const id = nextFreeCaseId(cases);
  const name = personName(personId);
  const record = setupApprovalCase({
    id,
    kind: 'role-change-request',
    question: `${name} asks for a change to their ${roleName(roleId)} role`,
    concernsRoleId: roleId,
    raisedBy: { kind: 'person', id: personId },
    raisedByLabel: personWithRole(personId),
    raiserRoleIds: rolesOf(welcomePerson(state, personId)),
    raisedAt: nowIso,
    stageLine: `My role · ${roleName(roleId)}`,
    summary: `${name} asks: ${trimmed}. Nothing changes until the owner of the role decides.`,
  });
  return {
    ok: true,
    record: { ...record, proposedAction: 'Nothing changes until you decide. Make the change in People and access if you agree.' },
    log: { event: `${id}: ${personWithRole(personId)} asked the owner of the ${roleName(roleId)} role for a change: ${trimmed}`, timestamp: '' },
  };
}
