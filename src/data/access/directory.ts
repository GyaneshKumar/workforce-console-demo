import type { RoleId, S2PStage, Scope } from '../../types/access';
import { NORVIK_US } from './assignments';
import { ROLES } from './roles';

// K10: the seeded "Norvik directory", simulated as Microsoft Entra ID. Nothing connects to a
// real directory and nothing here is fetched: "Sync now" reads these records.
//
// The records are the directory as it stands at the demo's "today" (Tue 17 Nov). Against the
// console's assignments they hold three changes, one of each kind (access spec, review page
// "Sync now"): a joiner (a second AP lead), a mover (the Receiving clerk moves to the Buyers
// group) and a leaver (the Buyer's account is disabled). Everyone else matches the last sync.
// People without console access are in the directory too: in no mapped group, they get no role.

export const DIRECTORY_SOURCE_NAME = 'Microsoft Entra ID';

/** The last scheduled sync before the demo's day starts, ISO local demo-clock time. */
export const DIRECTORY_LAST_SYNC_AT = '2026-11-17T09:00';

/** The sync schedule, shown on the Identity card. */
export const DIRECTORY_SYNC_SCHEDULE = 'Daily at 09:00, or on demand';

/** What the console reads from the directory, shown on the Identity card. */
export const DIRECTORY_READS = 'People, groups, job title, department, category, entity, manager, status';

/** One person as the directory holds them. */
export interface DirectoryRecord {
  /** Directory id. For a console persona it is the persona id, so names come from PEOPLE. */
  id: string;
  /** Set when the person is a console persona in PEOPLE; their name is read from there. */
  personId?: string;
  /** Name, for people who are not console personas. */
  name?: string;
  jobTitle: string;
  department: string;
  /** Purchasing category attribute, for category-scoped roles. */
  category?: string;
  /** Legal entity attribute. */
  entity: string;
  /** Directory id of the manager. */
  managerId?: string;
  /** Group names, e.g. 'SG-AP-Leads'. */
  groups: string[];
  /** 'disabled': the account was switched off in the directory (a leaver). */
  status: 'active' | 'disabled';
  /** The directory's own date for the change, shown beside a joiner, mover or leaver. */
  changedOn?: string;
}

/** How a mapped group's scope is built from the person's directory attributes. */
export interface GroupScopeRule {
  stages: S2PStage[] | 'all';
  categories: 'all' | 'from-category';
  entities: 'all' | 'from-entity';
  /** "Invoice and Pay stages", for the mapping table. */
  text: string;
}

/**
 * Scope rule per role, from the Roles table (access spec section 3, "Scope" column) and the
 * scope texts of section 8, K9. The groups a role maps from are the role's own `directoryGroups`.
 */
const SCOPE_RULES: Partial<Record<RoleId, GroupScopeRule>> = {
  cfo: { stages: 'all', categories: 'all', entities: 'all', text: 'All of Source to Pay' },
  controller: { stages: 'all', categories: 'all', entities: 'from-entity', text: 'All stages, from the entity attribute' },
  'trade-compliance-lead': { stages: 'all', categories: 'all', entities: 'from-entity', text: 'All stages, from the entity attribute' },
  'ap-lead': { stages: ['invoice', 'pay'], categories: 'all', entities: 'from-entity', text: 'Invoice and Pay stages' },
  'category-manager': { stages: ['source'], categories: 'from-category', entities: 'from-entity', text: 'Source stage, from the category attribute' },
  'supplier-master-lead': { stages: ['source'], categories: 'all', entities: 'from-entity', text: 'Source stage' },
  'procurement-operations-lead': { stages: ['need', 'order'], categories: 'all', entities: 'from-entity', text: 'Need and Order stages' },
  buyer: { stages: ['order'], categories: 'all', entities: 'from-entity', text: 'Order stage' },
  'receiving-clerk': { stages: ['receive'], categories: 'all', entities: 'from-entity', text: 'Receive stage' },
  admin: { stages: 'all', categories: 'all', entities: 'all', text: 'Configuration only' },
  auditor: { stages: 'all', categories: 'all', entities: 'all', text: 'Read only' },
  'platform-engineer': { stages: 'all', categories: 'all', entities: 'all', text: 'Configuration only' },
};

/** One row of the group-to-role mapping: a directory group gives one console role. */
export interface GroupMapping {
  group: string;
  roleId: RoleId;
  scope: GroupScopeRule;
}

/** The group-to-role mapping in force: every role that has a directory group, in Roles table order. */
export const NORVIK_GROUP_MAPPING: readonly GroupMapping[] = ROLES.flatMap((role) => {
  const scope = SCOPE_RULES[role.id];
  return scope ? role.directoryGroups.map((group) => ({ group, roleId: role.id, scope })) : [];
});

/** The scope a mapped group gives a person, from their directory attributes. */
export function scopeFromDirectory(rule: GroupScopeRule, record: Pick<DirectoryRecord, 'category' | 'entity'>): Scope {
  return {
    stages: rule.stages,
    categories: rule.categories === 'all' ? 'all' : record.category ? [record.category] : [],
    entities: rule.entities === 'all' ? 'all' : [record.entity],
  };
}

const person = (
  personId: string,
  jobTitle: string,
  department: string,
  groups: string[],
  extra: Partial<DirectoryRecord> = {},
): DirectoryRecord => ({ id: personId, personId, jobTitle, department, entity: NORVIK_US, groups, status: 'active', ...extra });

const groupOf = (roleId: RoleId): string => {
  const mapping = NORVIK_GROUP_MAPPING.find((m) => m.roleId === roleId);
  if (!mapping) throw new Error(`No directory group gives ${roleId}`);
  return mapping.group;
};

/** The joiner: a second AP lead (access spec review page, "A walk-through for the demo"). */
export const DIRECTORY_JOINER_ID = 'amara-osei';
/** The mover: moved from Receiving to the Buyers group. */
export const DIRECTORY_MOVER_ID = 'tom-gallagher';
/** The leaver: account disabled in the directory. */
export const DIRECTORY_LEAVER_ID = 'nadia-reyes';

/**
 * The directory group through which a person holds a role: the role's group the person's
 * directory record is in, else the role's first group (null when the role has none).
 */
export function directoryGroupOf(roleId: RoleId, personId: string): string | null {
  const groups = ROLES.find((r) => r.id === roleId)?.directoryGroups ?? [];
  const record = NORVIK_DIRECTORY.find((r) => r.personId === personId);
  return groups.find((g) => record?.groups.includes(g)) ?? groups[0] ?? null;
}

/** Norvik's directory today, as "Sync now" reads it. */
export const NORVIK_DIRECTORY: readonly DirectoryRecord[] = [
  person('elena-marsh', 'Chief Financial Officer', 'Finance', [groupOf('cfo')]),
  person('claire-bennett', 'Financial controller', 'Finance', [groupOf('controller')], { managerId: 'elena-marsh' }),
  person('priya-raman', 'Trade compliance lead', 'Operations', [groupOf('trade-compliance-lead')], { managerId: 'claire-bennett' }),
  person('david-patel', 'AP lead', 'Finance', [groupOf('ap-lead')], { managerId: 'claire-bennett' }),
  {
    id: DIRECTORY_JOINER_ID,
    name: 'Amara Osei',
    jobTitle: 'AP lead',
    department: 'Finance',
    entity: NORVIK_US,
    managerId: 'claire-bennett',
    groups: [groupOf('ap-lead')],
    status: 'active',
    changedOn: 'Tue 17 Nov',
  },
  person('hannah-brooks', 'Category manager', 'Procurement', [groupOf('category-manager')], { category: 'Semiconductors', managerId: 'owen-carter' }),
  person('leila-haddad', 'Category manager', 'Procurement', [groupOf('category-manager')], { category: 'Packaging and indirect', managerId: 'owen-carter' }),
  person('rafael-costa', 'Supplier master lead', 'Procurement', [groupOf('supplier-master-lead')], { managerId: 'claire-bennett' }),
  person('owen-carter', 'Procurement operations lead', 'Procurement', [groupOf('procurement-operations-lead')], { managerId: 'elena-marsh' }),
  person(DIRECTORY_LEAVER_ID, 'Buyer', 'Procurement', [groupOf('buyer')], { managerId: 'owen-carter', status: 'disabled', changedOn: 'Mon 16 Nov' }),
  // Moved from the Receiving dock to Buying: in the Buyers group, out of the Receiving group.
  person(DIRECTORY_MOVER_ID, 'Buyer', 'Procurement', [groupOf('buyer')], { managerId: 'owen-carter', changedOn: 'Mon 16 Nov' }),
  person('morgan-ellis', 'Workforce Console administrator', 'IT', [groupOf('admin')]),
  person('ingrid-larsen', 'Internal auditor', 'Internal audit', [groupOf('auditor')]),
  person('sam-okafor', 'Platform engineer', 'IT', [groupOf('platform-engineer')]),
  // In the directory, in no group the console maps: no console access.
  { id: 'ben-okoro', name: 'Ben Okoro', jobTitle: 'Treasury analyst', department: 'Finance', entity: NORVIK_US, groups: ['SG-Finance-Treasury'], status: 'active' },
  { id: 'ana-sousa', name: 'Ana Sousa', jobTitle: 'Warehouse supervisor', department: 'Operations', entity: NORVIK_US, groups: ['SG-Ops-Warehouse'], status: 'active' },
  { id: 'chloe-martin', name: 'Chloe Martin', jobTitle: 'Facilities coordinator', department: 'Operations', entity: NORVIK_US, groups: [], status: 'active' },
];

/** Every group name the directory holds, mapped or not, in first-seen order. */
export function directoryGroups(records: readonly DirectoryRecord[]): string[] {
  return [...new Set(records.flatMap((r) => r.groups))];
}
