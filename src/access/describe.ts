import { AUTHORITY_ROWS, ownerDecidingRoleId } from '../data/access/authority';
import { findPerson } from '../data/workspacePeople';
import { directoryGroupOf } from '../data/access/directory';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import { FLOWS, PEOPLE } from '../data/mockData';
import { money } from '../data/s2pStory';
import type { AuthorityRow, CaseType, Permission, RoleAssignment, RoleId, Scope } from '../types/access';
import { assignmentsOf, rolesOf, type AccessPerson } from './can';
import { scopeDimensionPhrase } from './scope';
import { joinAnd, joinOr, stageLabel, stagesPhrase } from './wording';

// A9: the display facts about a person's access, derived from roles, scope and the
// authority table, so profile text no longer has to be typed by hand. Every amount comes
// from authority.ts. No screen uses this yet (K2 part B wires it).

/**
 * How a case type reads in a sentence. [decide] These phrases belong with Rohan's case type
 * labels (src/domain/caseTypes.ts) once that file exists; they live here until then.
 */
const CASE_TYPE_WORDS: Record<CaseType, { verb: string; object: string }> = {
  'sourcing-recommendation': { verb: 'approves', object: 'sourcing recommendations' },
  'supplier-award': { verb: 'approves', object: 'supplier awards' },
  'supplier-activation': { verb: 'activates', object: 'new suppliers' },
  'supplier-bank-change': { verb: 'approves', object: 'supplier bank account changes' },
  'po-above-buyer-cap': { verb: 'approves', object: 'purchase orders' },
  'invoice-match-exception': { verb: 'resolves', object: 'invoice match exceptions' },
  'duplicate-invoice': { verb: 'decides', object: 'suspected duplicate invoices' },
  'invoice-without-po': { verb: 'approves', object: 'invoices without a purchase order' },
  'duty-correction': { verb: 'approves', object: 'duty corrections' },
  'supplier-claim': { verb: 'decides', object: 'supplier claims' },
  'payment-run-release': { verb: 'releases', object: 'payment runs' },
  'config-change': { verb: 'approves', object: 'configuration changes' },
  'access-request': { verb: 'approves', object: 'access requests' },
  'agent-assignment': { verb: 'approves', object: 'digital employee assignments' },
  'agent-move-up': { verb: 'approves', object: 'digital employee move-ups' },
  'go-live': { verb: 'approves', object: 'go-live of a stage' },
  'draft-po-confirmation': { verb: 'confirms', object: 'draft purchase orders' },
  'agent-incident': { verb: 'decides', object: 'Supervisor incidents' },
};

/** The work a role does when no case is raised (the Buyer's own POs come from the authority table). */
const ROLE_WORK: Partial<Record<RoleId, string>> = {
  'receiving-clerk': 'records receipts',
  requester: 'raises purchase needs',
  'ap-clerk': 'prepares invoices for matching',
  admin: 'configures the console and proposes configuration, access and digital employee assignment changes, and does not decide business cases',
  auditor: 'reads everything, verifies the log and changes nothing',
  'platform-engineer': 'builds and runs the console and its integrations, and does not decide business cases',
};

/** "duty corrections", "new suppliers": a case type as the object of a sentence. */
export function caseTypeObject(caseType: CaseType): string {
  return CASE_TYPE_WORDS[caseType].object;
}

const PERMISSION_LABELS: Record<Permission, string> = {
  'case.view': 'See cases in scope',
  'case.claim': 'Take cases',
  'case.decide': 'Decide cases in own authority rows',
  'case.takeover': 'Take over cases',
  'config.propose': 'Propose configuration changes',
  'config.approve': 'Approve configuration changes for owned roles',
  'people.propose': 'Propose access changes',
  'people.approve': 'Approve access changes for owned roles',
  'agent.assign.propose': 'Propose digital employee assignments',
  'agent.assign.approve': 'Approve digital employee assignments for owned roles',
  'agent.moveup.propose': 'Propose a digital employee move-up for a held or owned role',
  'stop.all': 'Stop all digital employees',
  'stop.process': 'Stop a process',
  'stop.agent': 'Stop a digital employee',
  'log.view': 'View the log',
  'log.verify': 'Verify the log',
  'ask.use': 'Use Ask',
  'integrations.view': 'See integrations',
  'integrations.manage': 'Propose integration changes',
  'request.complete': 'Complete requests to own roles',
  'agent.enable': 'Enable a digital employee for the organisation',
  'agent.disable': 'Disable a digital employee for the organisation',
  'flow.view': 'See the process flow',
  'flow.edit': 'Edit a draft of the process flow',
  'flow.publish.propose': 'Propose publishing a process flow',
  'flow.publish.approve': 'Approve publishing a process flow for owned roles',
};

export interface AmountBand {
  /** USD, exclusive ("above"); 0 = from nothing. */
  min: number;
  /** USD, inclusive ("up to"); null = no upper bound. */
  max: number | null;
}

/** One case type a person decides (or is second approver for), with its bands. */
export interface DescribedDecision {
  caseType: CaseType;
  roleId: RoleId;
  /** The person's bands, adjacent rows merged. One band from 0 to null means "any amount". */
  bands: AmountBand[];
  /** For category-scoped case types: the categories the person's assignment covers. 'all' otherwise. */
  categories: string[] | 'all';
  /** Second approver of the rows the person decides, with when it applies. Empty if none. */
  secondApprovers: { roleId: RoleId; band: AmountBand | null; when: 'always' | 'changed-bank-account' }[];
  /** Ready text without a subject: "approves purchase orders above $25,000". */
  predicate: string;
}

export interface DescribedAssignment {
  roleId: RoleId;
  roleName: string;
  scope: Scope;
  /** "Sees cases in the Invoice and Pay stages, in every category, for Norvik Technologies Inc. (US). Also sees ..." */
  scopeSentence: string;
  source: RoleAssignment['source'];
  directoryGroup: string | null;
  approvedBy: string | null;
  /** "Holds AP lead through the directory group SG-AP-Leads." */
  sourceSentence: string;
  cover: boolean;
}

export interface AccessDescription {
  personId: string;
  /** Display name, from the person passed in or PEOPLE; null when unknown. */
  name: string | null;
  roleIds: RoleId[];
  /** "AP lead"; several roles joined with "and". "No role" when none. */
  roleNames: string;
  assignments: DescribedAssignment[];
  /** Short access level label, derived from role flags: "Decides cases", "Read only". */
  accessLevel: string;
  /** Case types the person decides through the authority table. */
  decides: DescribedDecision[];
  /** Case types where the person's role is the second approver. */
  secondApprovals: DescribedDecision[];
  /** Deciding roles whose cases come to this person after the time limit (their roleAboveId). */
  escalationsFrom: RoleId[];
  /** Roles whose configuration, access and assignment changes this person approves (A2). */
  approvesChangesFor: RoleId[];
  /** Union of the permissions of the person's roles, in a fixed order. */
  permissions: Permission[];
  /** Ready sentences, each starting with the person's name (or "This person"). */
  sentences: {
    roles: string;
    sees: string;
    does: string[];
    accessLevel: string;
    permissions: string;
    source: string;
  };
}

const PERMISSION_ORDER = Object.keys(PERMISSION_LABELS) as Permission[];

/** "up to $1,000", "above $1,000 up to $25,000", "above $25,000"; '' for any amount. */
export function bandText(band: AmountBand): string {
  if (band.min === 0 && band.max === null) return '';
  if (band.max === null) return `above ${money(band.min)}`;
  if (band.min === 0) return `up to ${money(band.max)}`;
  return `above ${money(band.min)} up to ${money(band.max)}`;
}

function mergeBands(rows: AuthorityRow[]): AmountBand[] {
  const bands: AmountBand[] = [];
  for (const row of [...rows].sort((a, b) => a.min - b.min)) {
    const last = bands[bands.length - 1];
    if (last && last.max === row.min) last.max = row.max;
    else bands.push({ min: row.min, max: row.max });
  }
  return bands;
}

function isCategoryScoped(caseType: CaseType): boolean {
  return ROUTING_ROWS.find((r) => r.caseType === caseType)?.scopeFrom === 'category';
}

function categoriesFor(caseType: CaseType, assignment: RoleAssignment | undefined): string[] | 'all' {
  if (!assignment || !isCategoryScoped(caseType)) return 'all';
  return assignment.scope.categories;
}

function withSpace(text: string): string {
  return text ? ` ${text}` : '';
}

function categoryText(categories: string[] | 'all'): string {
  if (categories === 'all') return '';
  return `in the ${joinAnd(categories)} ${categories.length === 1 ? 'category' : 'categories'}`;
}

function describeRows(
  caseType: CaseType,
  roleId: RoleId,
  rows: AuthorityRow[],
  assignment: RoleAssignment | undefined,
  asSecondApprover: boolean,
): DescribedDecision {
  const words = CASE_TYPE_WORDS[caseType];
  const bands = mergeBands(rows);
  const categories = categoriesFor(caseType, assignment);
  const amount = joinOr(bands.map(bandText).filter(Boolean));
  const secondApprovers: DescribedDecision['secondApprovers'] = [];
  if (!asSecondApprover) {
    for (const row of rows) {
      if (!row.secondApproverRoleId || !row.secondApproverWhen) continue;
      const wholeBand = bands.length === 1 && bands[0].min === row.min && bands[0].max === row.max;
      secondApprovers.push({
        roleId: row.secondApproverRoleId,
        band: wholeBand ? null : { min: row.min, max: row.max },
        when: row.secondApproverWhen,
      });
    }
  }

  let predicate: string;
  if (asSecondApprover) {
    const conditions = rows
      .map((row) => (row.secondApproverWhen === 'changed-bank-account' ? CHANGED_BANK : bandText(row)))
      .filter(Boolean);
    // 'always' bands first, then the changed bank account condition.
    conditions.sort((a, b) => Number(a === CHANGED_BANK) - Number(b === CHANGED_BANK));
    predicate = `is the second approver for ${words.object}${withSpace(joinOr(conditions))}`;
  } else {
    predicate = `${words.verb} ${words.object}${withSpace(amount)}${withSpace(categoryText(categories))}`;
    const byRole = new Map<RoleId, string[]>();
    for (const s of [...secondApprovers].sort((a, b) => Number(a.when !== 'always') - Number(b.when !== 'always'))) {
      const condition = s.when === 'changed-bank-account' ? CHANGED_BANK : s.band ? bandText(s.band) : '';
      byRole.set(s.roleId, [...(byRole.get(s.roleId) ?? []), condition]);
    }
    for (const [secondRoleId, conditions] of byRole) {
      const nonEmpty = conditions.filter(Boolean);
      const name = ROLES_BY_ID[secondRoleId].name;
      predicate += `, with the ${name} as second approver${withSpace(joinOr(nonEmpty))}`;
    }
  }
  return { caseType, roleId, bands, categories, secondApprovers, predicate };
}

const CHANGED_BANK = 'when the run holds a first payment to a changed bank account';

function nameOf(personId: string): string | null {
  return findPerson(personId)?.name ?? null;
}

/** Case types whose scope includes the category (A7); every other case type ignores it. */
const CATEGORY_SCOPED_OBJECTS = ROUTING_ROWS.filter((r) => r.scopeFrom === 'category').map((r) => CASE_TYPE_WORDS[r.caseType].object);

/**
 * Roles that routing can bring to a case outside their stages (K5 grant): deciding roles,
 * second approvers, informed roles, and the roles above deciding roles.
 */
function isRoutedRole(roleId: RoleId): boolean {
  const role = ROLES_BY_ID[roleId];
  if (!role.permissions.includes('case.view')) return false;
  if (role.decidesCases) return true;
  return AUTHORITY_ROWS.some((r) => r.secondApproverRoleId === roleId) || ROUTING_ROWS.some((r) => r.informedRoleIds.includes(roleId));
}

/**
 * Finding 9: true and short. "Sees cases in the Source and onboard stage, for Norvik
 * Technologies Inc. (US); sourcing recommendations and supplier awards only in the
 * Semiconductors category. Also sees a case in another stage when it is routed to the
 * Category manager role." A Platform engineer, who holds no case.view, sees no cases.
 */
function scopeSentence(roleId: RoleId, scope: Scope): string {
  if (!ROLES_BY_ID[roleId].permissions.includes('case.view')) return 'Sees no cases.';
  const stages = scopeDimensionPhrase(scope, 'stages');
  const entities = scopeDimensionPhrase(scope, 'entities');
  const where =
    scope.categories === 'all'
      ? `Sees cases in ${stages}, in every category, for ${entities}.`
      : `Sees cases in ${stages}, for ${entities}; ${joinAnd(CATEGORY_SCOPED_OBJECTS)} only in ${scopeDimensionPhrase(scope, 'categories')}.`;
  if (scope.stages === 'all' || !isRoutedRole(roleId)) return where;
  return `${where} Also sees a case in another stage when it is routed to the ${ROLES_BY_ID[roleId].name} role.`;
}

function sourceSentence(assignment: RoleAssignment): string {
  const role = ROLES_BY_ID[assignment.roleId];
  if (assignment.source === 'exception') {
    const approver = assignment.approvedBy ? (nameOf(assignment.approvedBy) ?? assignment.approvedBy) : null;
    return approver
      ? `Holds ${role.name} as an exception approved by ${approver}.`
      : `Holds ${role.name} as an exception with no approver recorded.`;
  }
  const group = directoryGroupOf(role.id, assignment.personId);
  return group
    ? `Holds ${role.name} through the directory group ${group}.`
    : `Holds ${role.name} with no directory group.`;
}

function accessLevelOf(roleIds: RoleId[]): string {
  const labels = roleIds.map((id) => {
    const role = ROLES_BY_ID[id];
    if (role.readOnly) return 'Read only';
    if (role.permissions.includes('config.propose')) return 'Configures, does not decide cases';
    if (role.permissions.includes('integrations.manage')) return 'Manages integrations, does not decide cases';
    if (role.permissions.includes('config.approve')) return 'Decides cases and approves changes';
    if (role.decidesCases) return 'Decides cases';
    return 'Sees cases, does not decide';
  });
  return [...new Set(labels)].join(' and ') || 'No access';
}

/** A9: the display facts about a person's access. */
export function describeAccess(person: AccessPerson & { name?: string }): AccessDescription {
  const assignments = assignmentsOf(person);
  const roleIds = rolesOf(person);
  const name = person.name ?? nameOf(person.id);
  const subject = name ?? 'This person';
  const assignmentFor = (roleId: RoleId) => assignments.find((a) => a.roleId === roleId);

  const decides: DescribedDecision[] = [];
  const secondApprovals: DescribedDecision[] = [];
  const ownWork: string[] = [];
  for (const roleId of roleIds) {
    const assignment = assignmentFor(roleId);
    const caseTypes = [...new Set(AUTHORITY_ROWS.map((r) => r.caseType))];
    for (const caseType of caseTypes) {
      const rows = AUTHORITY_ROWS.filter((r) => r.caseType === caseType && r.decidingRoleId === roleId);
      const raised = rows.filter((r) => !r.noCaseRaised);
      if (raised.length > 0) decides.push(describeRows(caseType, roleId, raised, assignment, false));
      // A band that raises no case is the role's own work (the Buyer's POs up to the buyer limit).
      // Section 10.1: a no-case band above another band (a draft above the buyer limit) is raised
      // as another case type, so it is nobody's own work.
      for (const row of rows.filter((r) => r.noCaseRaised && r.min === 0)) {
        ownWork.push(`places ${CASE_TYPE_WORDS[caseType].object}${withSpace(bandText({ min: row.min, max: row.max }))}`);
      }
      const seconded = AUTHORITY_ROWS.filter((r) => r.caseType === caseType && r.secondApproverRoleId === roleId);
      if (seconded.length > 0) secondApprovals.push(describeRows(caseType, roleId, seconded, assignment, true));
    }
    const work = ROLE_WORK[roleId];
    if (work) ownWork.push(work);
  }

  const escalationsFrom = ROLES.filter(
    (r) => r.decidesCases && r.roleAboveId !== null && roleIds.includes(r.roleAboveId) && roleIds.some((id) => ROLES_BY_ID[id].decidesCases),
  ).map((r) => r.id);

  const approvesChanges = roleIds.some((id) => ROLES_BY_ID[id].permissions.includes('config.approve'));
  const approvesChangesFor = approvesChanges
    ? ROLES.filter((r) => roleIds.includes(ownerDecidingRoleId(r.id, []))).map((r) => r.id)
    : [];

  const permissions = PERMISSION_ORDER.filter((p) => roleIds.some((id) => ROLES_BY_ID[id].permissions.includes(p)));
  const permissionLabels = permissions.map((p) => {
    if (p === 'stop.agent' && !permissions.includes('stop.all')) return 'Stop digital employees that run under own role';
    if (p === 'log.view' && !permissions.includes('log.verify')) {
      // Access spec section 8, K7: a role with no case.view sees integration entries only.
      return permissions.includes('case.view') ? 'View the log for own cases' : 'View the log for integration entries';
    }
    return PERMISSION_LABELS[p];
  });

  // "in the Receive stage of Source to Pay" for work limited to some stages.
  const stageLimited = assignments.find((a) => a.scope.stages !== 'all');
  const where = stageLimited && stageLimited.scope.stages !== 'all' ? ` in ${stagesPhrase(stageLimited.scope.stages)} of Source to Pay` : '';
  const does: string[] = [
    ...ownWork.map((w) => `${subject} ${w}${isStageWork(w) ? where : ''}.`),
    ...decides.map((d) => `${subject} ${d.predicate}.`),
    ...secondApprovals.map((d) => `${subject} ${d.predicate}.`),
  ];
  if (escalationsFrom.length > 0) {
    does.push(
      `${subject} decides cases escalated after the time limit from ${joinAnd(escalationsFrom.map((id) => `the ${ROLES_BY_ID[id].name}`))}.`,
    );
  }
  if (approvesChangesFor.length > 0) {
    does.push(
      `${subject} approves configuration, access and digital employee assignment changes for ${joinAnd(
        approvesChangesFor.map((id) => ROLES_BY_ID[id].name),
      )}.`,
    );
  }
  if (does.length === 0) does.push(`${subject} holds no role, so has no access in Workforce Console.`);

  const described: DescribedAssignment[] = assignments.map((a) => ({
    roleId: a.roleId,
    roleName: ROLES_BY_ID[a.roleId].name,
    scope: a.scope,
    scopeSentence: scopeSentence(a.roleId, a.scope),
    source: a.source,
    directoryGroup: directoryGroupOf(a.roleId, a.personId),
    approvedBy: a.approvedBy ?? null,
    sourceSentence: sourceSentence(a),
    cover: a.cover ?? false,
  }));
  const roleNames = joinAnd(roleIds.map((id) => ROLES_BY_ID[id].name)) || 'No role';
  const accessLevel = accessLevelOf(roleIds);

  return {
    personId: person.id,
    name,
    roleIds,
    roleNames,
    assignments: described,
    accessLevel,
    decides,
    secondApprovals,
    escalationsFrom,
    approvesChangesFor,
    permissions,
    sentences: {
      roles: roleIds.length > 0 ? `${subject} holds ${roleNames}.` : `${subject} holds no role.`,
      sees:
        described.length > 0
          ? described.map((a) => a.scopeSentence).join(' ')
          : 'Sees nothing: no role is assigned.',
      does,
      accessLevel,
      permissions: permissionLabels.join(' · '),
      source: described.map((a) => a.sourceSentence).join(' '),
    },
  };
}

/** Work tied to a stage (receipts, purchase needs, POs) is placed in the person's stages; admin and audit work is not. */
function isStageWork(work: string): boolean {
  return work !== ROLE_WORK.admin && work !== ROLE_WORK.auditor && work !== ROLE_WORK['platform-engineer'];
}

// ---- Short person line (Iris I3, cycle 3 ruling) ----

/** The process flow the console runs, read from the flow data (Source to Pay is the only one). */
const PROCESS_FLOW_NAME = FLOWS['source-to-pay'].name;

/**
 * [decide] Characters that fit in two rendered lines of the narrowest place the line is shown
 * (the signed-in block in the left pane, 12px text). Above it the line would wrap to three.
 */
export const PERSON_LINE_MAX_CHARS = 44;

/**
 * The short line under a person's name: role, then scope, never the role twice. Built from
 * the person's roles and assignment scope, not from the stored display text.
 * "CFO · all of Source to Pay", "Admin · configuration only",
 * "Trade compliance lead · Source to Pay", "AP lead · Source to Pay · Invoice and Pay".
 * When the full line would need more than two rendered lines, it keeps the role and the
 * process flow only.
 */
export function shortPersonLine(person: AccessPerson): string {
  const roleIds = rolesOf(person);
  if (roleIds.length === 0) return 'No role';
  const roleText = joinAnd(roleIds.map((id) => ROLES_BY_ID[id].name));
  const roles = roleIds.map((id) => ROLES_BY_ID[id]);
  const configuresOnly = roles.every(
    (r) => !r.decidesCases && (r.permissions.includes('config.propose') || r.permissions.includes('integrations.manage')),
  );
  if (configuresOnly) {
    // Admin and Platform engineer: they configure the console and see no business work as their own.
    return `${roleText} · configuration only`;
  }
  const scopes = assignmentsOf(person).map((a) => a.scope);
  const everything = scopes.some((s) => s.stages === 'all' && s.categories === 'all' && s.entities === 'all');
  if (roles.every((r) => r.readOnly)) return `${roleText} · all of ${PROCESS_FLOW_NAME}, read only`;
  if (everything) return `${roleText} · all of ${PROCESS_FLOW_NAME}`;

  const stages = [...new Set(scopes.flatMap((s) => (s.stages === 'all' ? [] : s.stages)))];
  const categories = [...new Set(scopes.flatMap((s) => (s.categories === 'all' ? [] : s.categories)))];
  const anyAllStages = scopes.some((s) => s.stages === 'all');
  const anyAllCategories = scopes.some((s) => s.categories === 'all');
  const details: string[] = [];
  if (!anyAllStages && stages.length > 0) details.push(joinAnd(stages.map(stageLabel)));
  if (!anyAllCategories && categories.length > 0) details.push(joinAnd(categories));
  const short = `${roleText} · ${PROCESS_FLOW_NAME}`;
  const full = [short, ...details].join(' · ');
  return full.length <= PERSON_LINE_MAX_CHARS ? full : short;
}
