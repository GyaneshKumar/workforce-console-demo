import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import type { DirectoryPerson, NorvikDirectory } from '../data/setup/norvikDirectory';
import type { RoleId, S2PStage, Scope } from '../types/access';
import { CONFLICT_PAIRS } from '../data/access/conflicts';
import { holdsPair } from './directorySync';
import { joinAnd, stageLabel } from './wording';

/**
 * K15: stage 2 of set-up, Roles and scope (Kiran 9.4). Three steps, each with input:
 *
 * 1. Choose groups. The first sync read names and member counts only. Every group starts as
 *    "Leave out"; the console offers suggestions with a reason, and the Admin applies them.
 * 2. See the people. Members are read for the kept groups only. The Admin can leave a person out.
 * 3. Translate to roles. Per kept group: one console role, "People only, no role", and where the
 *    scope comes from. Nothing is pre-mapped. The result, live: gaps, conflicts, people with no
 *    role, roles with no cover. Nothing is assigned until the sponsor approves.
 *
 * Pure: no React, no clock, no storage. State holds group ids and choices, never members.
 */

export type GroupRoleChoice = RoleId | 'people-only' | null;

/** Where a role's scope comes from: everything, the legal entity attribute, or the category attribute as well. */
export type ScopeFrom = 'all' | 'entity' | 'category';

export interface GroupChoice {
  keep: boolean;
  /** null: not translated yet. */
  roleId: GroupRoleChoice;
  scopeFrom: ScopeFrom | null;
}

export type GroupChoices = Readonly<Record<string, GroupChoice>>;

export const NO_CHOICE: GroupChoice = { keep: false, roleId: null, scopeFrom: null };

export function choiceOf(groups: GroupChoices, groupId: string): GroupChoice {
  return groups[groupId] ?? NO_CHOICE;
}

/** The directory attributes scope is read from (Kiran 9.3; chosen on the Directory form). */
export interface ScopeAttributes {
  category: string;
  entity: string;
}

export const DEFAULT_SCOPE_ATTRIBUTES: ScopeAttributes = { category: 'extensionAttribute3', entity: 'companyName' };

/* ---------- Owner and cover ---------- */

export interface OwnerAndCover {
  ownerRoleId: RoleId;
  /** Null: nobody in the console stands above the owner, so the board sponsor covers. */
  coverRoleId: RoleId | null;
}

/**
 * Owner and cover of a role. The owner is the role's `ownerRoleId`. The cover is the first of the
 * owner's role above, the Controller, then the CFO, that is neither the owner nor the role
 * itself (the order of access spec section 8, K4), so owner and cover are always two roles held
 * by two different people.
 */
export function roleOwnerAndCover(roleId: RoleId): OwnerAndCover {
  const ownerRoleId = ROLES_BY_ID[roleId].ownerRoleId;
  const candidates: (RoleId | null)[] = [ROLES_BY_ID[ownerRoleId].roleAboveId, 'controller', 'cfo'];
  const coverRoleId = candidates.find((c): c is RoleId => c !== null && c !== ownerRoleId && c !== roleId) ?? null;
  return { ownerRoleId, coverRoleId };
}

/* ---------- Step 1: suggestions ---------- */

interface SuggestionRule {
  pattern: RegExp;
  /** The part of the name the reason quotes. */
  token: string;
  roleId: RoleId;
  /** A word in members' job titles that supports the suggestion. */
  title?: RegExp;
  titleText?: string;
}

/**
 * Name rules for Norvik's security groups ("SG-" prefix). Ordered: the first match wins. The
 * rules can be wrong, as a person's would be: a supplier portal group and a mail list both carry
 * finance names. [decide] Rohan to confirm the rules with Norvik IT's naming convention.
 */
const RULES: readonly SuggestionRule[] = [
  { pattern: /CFO/, token: 'CFO', roleId: 'cfo', title: /Chief Financial Officer/i, titleText: 'Chief Financial Officer' },
  { pattern: /Controllers/, token: 'Controllers', roleId: 'controller', title: /controller/i, titleText: 'Controller' },
  { pattern: /Finance-Leads/, token: 'Finance and Leads', roleId: 'controller', title: /controller/i, titleText: 'Controller' },
  { pattern: /AP-Leads/, token: 'AP-Leads', roleId: 'ap-lead', title: /Accounts Payable (lead|supervisor)/i, titleText: 'Accounts Payable lead' },
  { pattern: /^SG-AP-/, token: 'AP', roleId: 'ap-clerk', title: /Accounts Payable clerk/i, titleText: 'Accounts Payable clerk' },
  { pattern: /TradeCompliance/, token: 'TradeCompliance', roleId: 'trade-compliance-lead', title: /Trade compliance/i, titleText: 'Trade compliance' },
  { pattern: /CategoryMgrs/, token: 'CategoryMgrs', roleId: 'category-manager', title: /Category/i, titleText: 'Category' },
  { pattern: /Buyers/, token: 'Buyers', roleId: 'buyer', title: /buyer/i, titleText: 'Buyer' },
  { pattern: /SupplierMaster/, token: 'SupplierMaster', roleId: 'supplier-master-lead', title: /Supplier master/i, titleText: 'Supplier master' },
  { pattern: /OpsLeads/, token: 'OpsLeads', roleId: 'procurement-operations-lead', title: /Procurement operations/i, titleText: 'Procurement operations' },
  { pattern: /Receiving/, token: 'Receiving', roleId: 'receiving-clerk', title: /Receiving clerk/i, titleText: 'Receiving clerk' },
  { pattern: /InternalAudit/, token: 'InternalAudit', roleId: 'auditor', title: /auditor/i, titleText: 'Auditor' },
  { pattern: /WFC-Admins/, token: 'WFC-Admins', roleId: 'admin' },
  { pattern: /WFC-Engineers/, token: 'WFC-Engineers', roleId: 'platform-engineer' },
];

export interface GroupSuggestion {
  groupId: string;
  roleId: RoleId;
  scopeFrom: ScopeFrom;
  /** "3 of 3 members have Accounts Payable lead in their title", or "name contains AP". */
  why: string;
  /** A reason to doubt the suggestion: "it looks like a mail list". */
  caution: string | null;
}

/** The scope a suggestion proposes: everything for the roles over the whole process, the category for category managers. */
export function suggestedScopeFrom(roleId: RoleId): ScopeFrom {
  if (roleId === 'category-manager') return 'category';
  if (['cfo', 'admin', 'auditor', 'platform-engineer'].includes(roleId)) return 'all';
  return 'entity';
}

/**
 * Suggestions from the groups' names and, where the members are already known to the directory,
 * their job titles. Only security groups named "SG-" are considered: Norvik's convention for
 * access groups. Nothing is kept or mapped by a suggestion; the Admin applies it.
 */
export function suggestGroups(directory: NorvikDirectory): Record<string, GroupSuggestion> {
  const out: Record<string, GroupSuggestion> = {};
  for (const group of directory.groups) {
    if (!group.name.startsWith('SG-')) continue;
    const rule = RULES.find((r) => r.pattern.test(group.name));
    if (!rule) continue;
    // Job titles are part of what the sync reads about a group's owner and size; read here for the reason only.
    const members = group.memberCount <= 50 ? directory.membersOf(group.id) : [];
    const title = rule.title;
    const matching = title ? members.filter((m) => title.test(m.jobTitle)).length : 0;
    const why =
      title && members.length > 0 && matching * 2 >= members.length && matching > 0
        ? members.length === 1
          ? `its only member has ${rule.titleText} in their title`
          : `${matching} of ${members.length} members have ${rule.titleText} in their title`
        : `name contains ${rule.token}`;
    const caution = group.mailEnabled
      ? 'check: it looks like a mail list'
      : group.kind === 'external'
        ? 'check: its members are not Norvik staff'
        : null;
    out[group.id] = { groupId: group.id, roleId: rule.roleId, scopeFrom: suggestedScopeFrom(rule.roleId), why, caution };
  }
  return out;
}

/* ---------- Step 2: the people of the kept groups ---------- */

/** A person read from the kept groups, once, with the kept groups they are in. */
export interface ReadPerson extends DirectoryPerson {
  groupIds: string[];
}

/** Kept groups whose members have been read. A group kept after the last read is not read yet. */
export function readKeptGroupIds(groups: GroupChoices, readGroupIds: readonly string[] | null): string[] {
  if (!readGroupIds) return [];
  return readGroupIds.filter((id) => choiceOf(groups, id).keep);
}

export function keptGroupIds(directory: NorvikDirectory, groups: GroupChoices): string[] {
  return directory.groups.filter((g) => choiceOf(groups, g.id).keep).map((g) => g.id);
}

/** Everyone in the given groups, once each, in group order. */
export function peopleOfGroups(directory: NorvikDirectory, groupIds: readonly string[]): ReadPerson[] {
  const byKey = new Map<string, ReadPerson>();
  for (const groupId of groupIds) {
    for (const m of directory.membersOf(groupId)) {
      const hit = byKey.get(m.key);
      if (hit) hit.groupIds.push(groupId);
      else byKey.set(m.key, { ...m, groupIds: [groupId] });
    }
  }
  return [...byKey.values()];
}

/* ---------- Step 3: translate to roles ---------- */

const ALL_SCOPE: Scope = { stages: 'all', categories: 'all', entities: 'all' };

/** The stages a role covers at Norvik: from the role list's seeded holders, or its supporting stages. */
export function roleStages(roleId: RoleId): S2PStage[] | 'all' {
  const seeded = ROLE_ASSIGNMENTS.find((a) => a.roleId === roleId);
  if (seeded) return seeded.scope.stages;
  return ROLES_BY_ID[roleId].supportsStages ?? 'all';
}

function stagesText(stages: S2PStage[] | 'all'): string {
  if (stages === 'all') return 'All stages';
  const labels = stages.map(stageLabel);
  return `${joinAnd(labels)} ${labels.length === 1 ? 'stage' : 'stages'}`;
}

/** "All of Source to Pay", "Invoice and Pay stages · entity from companyName". */
export function scopeFromLabel(roleId: RoleId, scopeFrom: ScopeFrom, attrs: ScopeAttributes = DEFAULT_SCOPE_ATTRIBUTES): string {
  if (scopeFrom === 'all') return 'All of Source to Pay';
  const stages = stagesText(roleStages(roleId));
  if (scopeFrom === 'entity') return `${stages} · entity from ${attrs.entity}`;
  return `${stages} · category from ${attrs.category}, entity from ${attrs.entity}`;
}

export const SCOPE_FROM_OPTIONS: readonly ScopeFrom[] = ['all', 'entity', 'category'];

export function scopeFor(roleId: RoleId, scopeFrom: ScopeFrom, person: DirectoryPerson): Scope {
  if (scopeFrom === 'all') return ALL_SCOPE;
  const stages = roleStages(roleId);
  return {
    stages,
    categories: scopeFrom === 'category' && person.category ? [person.category] : 'all',
    entities: [person.entity],
  };
}

/** How a conflict was settled: one role kept (the other dropped in the directory), or a time-limited exception. */
export type ConflictOutcomeId = `keep:${RoleId}` | 'exception';

export interface ConflictDecision {
  personKey: string;
  /** The two roles the decision is about. */
  roleIds: [RoleId, RoleId];
  sentToDecider: boolean;
  outcome: ConflictOutcomeId | null;
  reason: string;
  decidedById: string | null;
}

export interface MappingConflict {
  /** `conflictKey(personKey, roleIds)`: where its decision is kept. */
  key: string;
  personKey: string;
  personId: string | null;
  name: string;
  jobTitle: string;
  roleIds: [RoleId, RoleId];
  rule: number;
  reason: string;
  /** The kept groups that give each of the two roles. */
  groupIds: string[];
}

export interface ProposedHolder {
  personKey: string;
  personId: string | null;
  name: string;
  jobTitle: string;
  roleId: RoleId;
  /** The kept groups that give the role. */
  groupIds: string[];
  scope: Scope;
  /** Held under a time-limited conflict exception. */
  exception: boolean;
  /** Dropped by a conflict decision: the directory removes the person from the group. */
  dropped: boolean;
}

export interface MappingInput {
  /** Groups whose members were read ("Read the people"); null before the first read. */
  readGroupIds: readonly string[] | null;
  /** People left out of the console, by key, with the reason. */
  leftOut: Readonly<Record<string, string>>;
  /** Conflict decisions, by `conflictKey(person, pair)`. */
  decisions: Readonly<Record<string, ConflictDecision>>;
  attrs?: ScopeAttributes;
}

export interface MappingResult {
  /** Kept groups whose members are read. */
  groupIds: string[];
  /** Kept groups not read yet (kept after the last read). */
  unreadGroupIds: string[];
  /** Read, kept groups with no translation yet. */
  untranslatedGroupIds: string[];
  /** Everyone read from the kept groups, left-out people included. */
  people: ReadPerson[];
  leftOutPeople: ReadPerson[];
  /** One row per person and role, dropped ones included (marked). */
  proposals: ProposedHolder[];
  /** Roles needing a group that no kept group gives. */
  gaps: RoleId[];
  /** Conflicts not settled yet: they block sending the mapping. */
  conflicts: MappingConflict[];
  /** Conflicts held under an exception. */
  exceptions: MappingConflict[];
  /** People in kept groups who receive no role (and are not left out). */
  unassignedPeople: ReadPerson[];
  /** Roles with a holder whose cover role has none. */
  noCover: RoleId[];
}

/** Roles a directory group can give: every role the role list maps to a group. */
export const GROUP_ROLE_IDS: readonly RoleId[] = ROLES.filter((r) => r.directoryGroups.length > 0 || r.id === 'ap-clerk').map((r) => r.id);

/** Every blocking rule the roles break, each as its two concrete roles, in rule order. */
function conflictPairs(roleIds: readonly RoleId[]): { pair: [RoleId, RoleId]; rule: number; reason: string }[] {
  const out: { pair: [RoleId, RoleId]; rule: number; reason: string }[] = [];
  CONFLICT_PAIRS.forEach((rule, index) => {
    if (!holdsPair(roleIds, rule)) return;
    const b = rule.b;
    const others = roleIds.filter((r) => r !== b);
    const as =
      rule.a === 'any-other-role'
        ? others
        : rule.a === 'any-deciding-role'
          ? others.filter((r) => ROLES_BY_ID[r].decidesCases)
          : [rule.a];
    for (const a of as) out.push({ pair: [a, b], rule: index + 1, reason: rule.reason });
  });
  return out;
}

/** The key of one person's conflict between two roles: "jun-ishikawa:ap-lead+supplier-master-lead". */
export function conflictKey(personKey: string, pair: readonly RoleId[]): string {
  return `${personKey}:${[...pair].sort().join('+')}`;
}

const samePair = (x: readonly RoleId[], y: readonly RoleId[]) => x.length === 2 && y.length === 2 && x.includes(y[0]) && x.includes(y[1]);

/**
 * The proposal of stage 2: who would hold which role, from the kept and read groups and their
 * translation, with the live checks of mockup s2c. Nothing is assigned by it.
 */
export function proposeAssignments(directory: NorvikDirectory, groups: GroupChoices, input: MappingInput): MappingResult {
  const kept = keptGroupIds(directory, groups);
  const read = new Set(input.readGroupIds ?? []);
  const groupIds = kept.filter((id) => read.has(id));
  const unreadGroupIds = kept.filter((id) => !read.has(id));
  const untranslatedGroupIds = groupIds.filter((id) => choiceOf(groups, id).roleId === null);
  const people = peopleOfGroups(directory, groupIds);
  const leftOutPeople = people.filter((p) => input.leftOut[p.key] !== undefined);
  const inPeople = people.filter((p) => input.leftOut[p.key] === undefined);

  const proposals: ProposedHolder[] = [];
  const conflicts: MappingConflict[] = [];
  const exceptions: MappingConflict[] = [];
  const unassignedPeople: ReadPerson[] = [];

  for (const p of inPeople) {
    const roleGroups = new Map<RoleId, { groupIds: string[]; scopeFrom: ScopeFrom }>();
    for (const g of p.groupIds) {
      const c = choiceOf(groups, g);
      if (!c.roleId || c.roleId === 'people-only') continue;
      const hit = roleGroups.get(c.roleId);
      if (hit) hit.groupIds.push(g);
      else roleGroups.set(c.roleId, { groupIds: [g], scopeFrom: c.scopeFrom ?? suggestedScopeFrom(c.roleId) });
    }
    if (roleGroups.size === 0) {
      unassignedPeople.push(p);
      continue;
    }
    // Settle conflicts in turn: a kept role drops the other; an exception keeps both, flagged.
    const held = [...roleGroups.keys()];
    const dropped = new Set<RoleId>();
    const excepted: [RoleId, RoleId][] = [];
    for (;;) {
      const live = held.filter((r) => !dropped.has(r));
      const hit = conflictPairs(live).find((h) => !excepted.some((pair) => samePair(pair, h.pair)));
      if (!hit) break;
      const conflict: MappingConflict = {
        key: conflictKey(p.key, hit.pair),
        personKey: p.key,
        personId: p.personId,
        name: p.name,
        jobTitle: p.jobTitle,
        roleIds: hit.pair,
        rule: hit.rule,
        reason: hit.reason,
        groupIds: hit.pair.flatMap((r) => roleGroups.get(r)?.groupIds ?? []),
      };
      const decision = input.decisions[conflictKey(p.key, hit.pair)];
      if (!decision?.outcome) {
        conflicts.push(conflict);
        break;
      }
      if (decision.outcome === 'exception') {
        excepted.push(hit.pair);
        exceptions.push(conflict);
        continue;
      }
      const keep = decision.outcome.slice('keep:'.length);
      for (const r of hit.pair) if (r !== keep) dropped.add(r);
    }
    for (const [roleId, info] of roleGroups) {
      proposals.push({
        personKey: p.key,
        personId: p.personId,
        name: p.name,
        jobTitle: p.jobTitle,
        roleId,
        groupIds: info.groupIds,
        scope: scopeFor(roleId, info.scopeFrom, p),
        exception: excepted.some((pair) => pair.includes(roleId)),
        dropped: dropped.has(roleId),
      });
    }
  }

  const given = groupIds.map((id) => choiceOf(groups, id).roleId).filter((r): r is RoleId => !!r && r !== 'people-only');
  return {
    groupIds,
    unreadGroupIds,
    untranslatedGroupIds,
    people,
    leftOutPeople,
    proposals,
    conflicts,
    exceptions,
    unassignedPeople,
    ...gapsAndCover(proposals, given),
  };
}

/** Roles needing a group that nothing gives, and roles with a holder whose cover role has none. */
function gapsAndCover(proposals: readonly ProposedHolder[], given: readonly RoleId[]): Pick<MappingResult, 'gaps' | 'noCover'> {
  const heldRoles = new Set(proposals.filter((h) => !h.dropped).map((h) => h.roleId));
  const gaps = ROLES.filter((r) => r.directoryGroups.length > 0 && !given.includes(r.id)).map((r) => r.id);
  const noCover = ROLES.map((r) => r.id).filter((roleId) => {
    if (!heldRoles.has(roleId)) return false;
    const { coverRoleId } = roleOwnerAndCover(roleId);
    return coverRoleId !== null && !heldRoles.has(coverRoleId);
  });
  return { gaps, noCover };
}

/** One person with roles already approved elsewhere (the IAM path): no groups, no translation. */
export interface AssignedPerson {
  key: string;
  personId: string | null;
  name: string;
  jobTitle: string;
  roleIds: RoleId[];
  scope: Scope;
}

/**
 * Path B (Kiran 9.3): the IAM tool sent people with roles and scope approved there, and the
 * console refused the conflicting ones in stage 1. The same live checks, with no group steps.
 */
export function mappingFromAssignments(people: readonly AssignedPerson[]): MappingResult {
  const proposals: ProposedHolder[] = people.flatMap((p) =>
    p.roleIds.map((roleId) => ({
      personKey: p.key,
      personId: p.personId,
      name: p.name,
      jobTitle: p.jobTitle,
      roleId,
      groupIds: [],
      scope: p.scope,
      exception: false,
      dropped: false,
    })),
  );
  return {
    groupIds: [],
    unreadGroupIds: [],
    untranslatedGroupIds: [],
    people: [],
    leftOutPeople: [],
    proposals,
    conflicts: [],
    exceptions: [],
    unassignedPeople: [],
    ...gapsAndCover(proposals, [...new Set(proposals.map((h) => h.roleId))]),
  };
}

/** People who would hold `roleId` under the proposal, in read order. */
export function proposedHolders(result: Pick<MappingResult, 'proposals'>, roleId: RoleId): ProposedHolder[] {
  return result.proposals.filter((h) => h.roleId === roleId && !h.dropped);
}

/** What a mapping change would cause for one group: the conflicts it creates, with the reason. */
export function conflictsFromGroup(result: Pick<MappingResult, 'conflicts'>, groupId: string): MappingConflict[] {
  return result.conflicts.filter((c) => c.groupIds.includes(groupId));
}
