import { NORVIK_US, PURCHASING_CATEGORIES } from '../access/assignments';

/**
 * K15: Norvik Technologies' simulated Microsoft Entra ID directory, as the first sync of set-up
 * finds it (Kiran 9.4). Fictional throughout.
 *
 * About 240 groups, most of them nothing to do with the console: mail lists, door access,
 * licences, project teams and other departments' security groups. Sixteen are about Source to
 * Pay; fourteen of those match the console's suggestion rules (two of them wrongly, on purpose),
 * and one useful group (`Procurement-Buyers-NA`) has no "SG-" prefix and must be found by search.
 *
 * [decide] Rohan has not checked this seeded directory story yet: group names, member counts,
 * the directory-only people and the size of Norvik's staff (2,000) are placeholders.
 *
 * Members are generated only when a group's members are read (`membersOf`). Nothing here is
 * held in set-up state: state keeps group ids and choices, never the members of a group left out.
 */

export const NORVIK_DE = 'Norvik Technologies GmbH (DE)';

export type DirectoryGroupKind = 'security' | 'mail' | 'door' | 'licence' | 'project' | 'external';

export interface DirectoryGroup {
  id: string;
  /** The group's name in the directory; the same as its id. */
  name: string;
  description: string;
  kind: DirectoryGroupKind;
  /** Read by the first sync with the names: member counts only, never the members. */
  memberCount: number;
  /** The group's owner in the directory, as a name. */
  owner: string;
  /** Mail-enabled: a distribution list as well as (or instead of) a security group. */
  mailEnabled: boolean;
}

/** A person as the directory holds them. `personId` is set for the console's seeded people. */
export interface DirectoryPerson {
  key: string;
  personId: string | null;
  name: string;
  jobTitle: string;
  department: string;
  managerKey: string | null;
  /** Purchasing category (extensionAttribute3), when the directory holds one. */
  category: string | null;
  /** Legal entity (companyName). */
  entity: string;
  /** Not on Norvik's payroll (supplier portal accounts). */
  external: boolean;
}

export interface NorvikDirectory {
  groups: readonly DirectoryGroup[];
  group(id: string): DirectoryGroup | undefined;
  /** Every member of a group, read from the directory. Called only for groups the Admin keeps. */
  membersOf(groupId: string): DirectoryPerson[];
  person(key: string): DirectoryPerson | undefined;
}

/* ---------- People who matter to Source to Pay ---------- */

const [SEMICONDUCTORS, PACKAGING] = PURCHASING_CATEGORIES;

type P = Omit<DirectoryPerson, 'external' | 'entity' | 'category' | 'managerKey'> &
  Partial<Pick<DirectoryPerson, 'entity' | 'category' | 'managerKey'>>;

const person = (p: P): DirectoryPerson => ({
  managerKey: null,
  category: null,
  entity: NORVIK_US,
  external: false,
  ...p,
});

const persona = (personId: string, name: string, jobTitle: string, department: string, more: Partial<P> = {}) =>
  person({ key: personId, personId, name, jobTitle, department, ...more });
const staff = (key: string, name: string, jobTitle: string, department: string, more: Partial<P> = {}) =>
  person({ key, personId: null, name, jobTitle, department, ...more });

/** The people of the Source to Pay groups: the thirteen console personas and the directory-only staff around them. */
const S2P_PEOPLE: readonly DirectoryPerson[] = [
  // Finance
  persona('elena-marsh', 'Elena Marsh', 'Chief Financial Officer', 'Finance'),
  persona('claire-bennett', 'Claire Bennett', 'Financial controller', 'Finance', { managerKey: 'elena-marsh' }),
  staff('grace-lindqvist', 'Grace Lindqvist', 'Assistant financial controller', 'Finance', { managerKey: 'claire-bennett' }),
  persona('david-patel', 'David Patel', 'Accounts Payable lead', 'Finance', { managerKey: 'claire-bennett' }),
  staff('marta-nowak', 'Marta Nowak', 'Accounts Payable lead', 'Finance', { managerKey: 'claire-bennett' }),
  staff('jun-ishikawa', 'Jun Ishikawa', 'Accounts Payable supervisor', 'Finance', { managerKey: 'claire-bennett' }),
  staff('ap-clerk-1', 'Amara Osei', 'Accounts Payable clerk', 'Finance', { managerKey: 'david-patel' }),
  staff('ap-clerk-2', 'Lukas Brandt', 'Accounts Payable clerk', 'Finance', { managerKey: 'david-patel' }),
  staff('ap-clerk-3', 'Sofia Marini', 'Accounts Payable clerk', 'Finance', { managerKey: 'david-patel' }),
  staff('ap-clerk-4', 'Tariq Haddou', 'Accounts Payable clerk', 'Finance', { managerKey: 'david-patel' }),
  staff('ap-clerk-5', 'Hana Kobayashi', 'Accounts Payable clerk', 'Finance', { managerKey: 'marta-nowak' }),
  staff('ap-clerk-6', 'Peter Lindgren', 'Accounts Payable clerk', 'Finance', { managerKey: 'marta-nowak' }),
  staff('ap-clerk-7', 'Ruth Adeyemi', 'Accounts Payable clerk', 'Finance', { managerKey: 'marta-nowak' }),
  staff('ap-clerk-8', 'Carlos Mendes', 'Accounts Payable clerk', 'Finance', { managerKey: 'marta-nowak', entity: NORVIK_DE }),
  staff('ap-clerk-9', 'Ines Vogel', 'Accounts Payable clerk', 'Finance', { managerKey: 'marta-nowak', entity: NORVIK_DE }),
  staff('ben-okoro', 'Ben Okoro', 'Treasury analyst', 'Finance', { managerKey: 'elena-marsh' }),
  staff('treasury-2', 'Olivia Strand', 'Treasury manager', 'Finance', { managerKey: 'elena-marsh' }),
  staff('treasury-3', 'Rami Aziz', 'Cash manager', 'Finance', { managerKey: 'treasury-2' }),
  staff('fp-1', 'Nora Fitzgerald', 'Head of financial planning', 'Finance', { managerKey: 'elena-marsh' }),
  staff('fp-2', 'Victor Lam', 'Tax manager', 'Finance', { managerKey: 'elena-marsh' }),
  staff('fp-3', 'Aisha Rahman', 'Payroll lead', 'Finance', { managerKey: 'elena-marsh' }),
  staff('fp-4', 'Jonas Weber', 'Finance business partner', 'Finance', { managerKey: 'fp-1', entity: NORVIK_DE }),
  staff('fp-5', 'Leah Goldberg', 'Revenue accounting lead', 'Finance', { managerKey: 'claire-bennett' }),
  staff('fp-6', 'Mateus Silva', 'Fixed assets lead', 'Finance', { managerKey: 'claire-bennett' }),
  // Operations and trade compliance
  persona('priya-raman', 'Priya Raman', 'Trade compliance lead', 'Operations', { managerKey: 'claire-bennett' }),
  staff('kofi-mensah', 'Kofi Mensah', 'Trade compliance lead', 'Operations', { managerKey: 'claire-bennett' }),
  // Procurement
  persona('owen-carter', 'Owen Carter', 'Procurement operations lead', 'Procurement', { managerKey: 'elena-marsh' }),
  persona('hannah-brooks', 'Hannah Brooks', 'Category manager', 'Procurement', { managerKey: 'owen-carter', category: SEMICONDUCTORS }),
  persona('leila-haddad', 'Leila Haddad', 'Category manager', 'Procurement', { managerKey: 'owen-carter', category: PACKAGING }),
  staff('cat-3', 'Daniel Kowalski', 'Category manager', 'Procurement', { managerKey: 'owen-carter', category: SEMICONDUCTORS }),
  staff('cat-4', 'Mei Chen', 'Category manager', 'Procurement', { managerKey: 'owen-carter', category: PACKAGING }),
  staff('cat-5', 'Henrik Olsen', 'Category manager', 'Procurement', { managerKey: 'owen-carter', category: SEMICONDUCTORS, entity: NORVIK_DE }),
  persona('nadia-reyes', 'Nadia Reyes', 'Buyer', 'Procurement', { managerKey: 'owen-carter' }),
  staff('buyer-na-2', 'Marcus Bell', 'Buyer', 'Procurement', { managerKey: 'owen-carter', category: SEMICONDUCTORS }),
  staff('buyer-na-3', 'Priscilla Ade', 'Buyer', 'Procurement', { managerKey: 'owen-carter', category: PACKAGING }),
  staff('buyer-na-4', 'Tomás Ruiz', 'Buyer', 'Procurement', { managerKey: 'owen-carter' }),
  staff('buyer-na-5', 'Hailey Brooks', 'Senior buyer', 'Procurement', { managerKey: 'owen-carter' }),
  staff('buyer-na-6', 'Samuel Ortiz', 'Buyer', 'Procurement', { managerKey: 'owen-carter' }),
  staff('buyer-na-7', 'Yara Haddad', 'Buyer', 'Procurement', { managerKey: 'owen-carter' }),
  staff('buyer-na-8', 'Ethan Clarke', 'Buyer', 'Procurement', { managerKey: 'owen-carter' }),
  staff('buyer-eu-1', 'Clara Hoffmann', 'Buyer', 'Procurement', { managerKey: 'owen-carter', entity: NORVIK_DE }),
  staff('buyer-eu-2', 'Matteo Ricci', 'Buyer', 'Procurement', { managerKey: 'owen-carter', entity: NORVIK_DE }),
  staff('buyer-eu-3', 'Elif Demir', 'Buyer', 'Procurement', { managerKey: 'owen-carter', entity: NORVIK_DE }),
  staff('buyer-eu-4', 'Anouk de Vries', 'Senior buyer', 'Procurement', { managerKey: 'owen-carter', entity: NORVIK_DE }),
  staff('buyer-eu-5', 'Piotr Zielinski', 'Buyer', 'Procurement', { managerKey: 'owen-carter', entity: NORVIK_DE }),
  staff('buyer-eu-6', 'Johanna Berg', 'Buyer', 'Procurement', { managerKey: 'owen-carter', entity: NORVIK_DE }),
  persona('rafael-costa', 'Rafael Costa', 'Supplier master lead', 'Procurement', { managerKey: 'claire-bennett' }),
  staff('sm-2', 'Irene Papadakis', 'Supplier master data analyst', 'Procurement', { managerKey: 'rafael-costa' }),
  // Receiving (Plant North)
  persona('tom-gallagher', 'Tom Gallagher', 'Receiving clerk', 'Operations', { managerKey: 'dock-5' }),
  staff('dock-2', 'Lina Petrova', 'Receiving clerk', 'Operations', { managerKey: 'dock-5' }),
  staff('dock-3', 'Kwame Asante', 'Receiving clerk', 'Operations', { managerKey: 'dock-5' }),
  staff('dock-4', 'Rosa Jimenez', 'Forklift operator', 'Operations', { managerKey: 'dock-5' }),
  staff('dock-5', 'Gareth Hughes', 'Dock supervisor', 'Operations'),
  // Audit and IT
  persona('ingrid-larsen', 'Ingrid Larsen', 'Internal auditor', 'Internal audit', { managerKey: 'elena-marsh' }),
  staff('audit-2', 'Felix Moreau', 'Internal auditor', 'Internal audit', { managerKey: 'ingrid-larsen' }),
  persona('morgan-ellis', 'Morgan Ellis', 'Workforce Console administrator', 'IT'),
  persona('sam-okafor', 'Sam Okafor', 'Platform engineer', 'IT'),
];

/* ---------- The rest of Norvik: generated, deterministic ---------- */

const FIRST = [
  'Adam', 'Beatriz', 'Chen', 'Dana', 'Emil', 'Fatima', 'Gustav', 'Helena', 'Ivan', 'Julia', 'Kenji', 'Laila', 'Mateo',
  'Nina', 'Oscar', 'Paula', 'Quentin', 'Rania', 'Stefan', 'Talia', 'Umar', 'Vera', 'Wen', 'Ximena', 'Yusra', 'Zoltan',
  'Alice', 'Bruno', 'Celia', 'Dmitri', 'Esther', 'Farid', 'Gemma', 'Hugo', 'Ilse', 'Jorge', 'Kira', 'Liam', 'Maya', 'Niko',
];
const LAST = [
  'Abbott', 'Baker', 'Castillo', 'Dubois', 'Eriksen', 'Fischer', 'Garcia', 'Hansen', 'Ibrahim', 'Jansen', 'Kaur', 'Lopez',
  'Meyer', 'Nakamura', 'Ortega', 'Popescu', 'Quinn', 'Rossi', 'Schmidt', 'Tanaka', 'Usman', 'Varga', 'Walsh', 'Xu',
  'Yilmaz', 'Zhang', 'Andersen', 'Bianchi', 'Costa', 'Dalton', 'Evans', 'Ferreira', 'Grant', 'Hall', 'Iqbal', 'Jovanovic',
  'Kim', 'Lund', 'Morris', 'Novak', 'Owusu', 'Park', 'Reid', 'Santos', 'Torres', 'Ueda', 'Vidal', 'Weiss', 'Young', 'Ziegler',
];
const OTHER_DEPARTMENTS: readonly { department: string; titles: readonly string[] }[] = [
  { department: 'Engineering', titles: ['Hardware engineer', 'Firmware engineer', 'Test engineer', 'Design engineer'] },
  { department: 'Manufacturing', titles: ['Production operator', 'Line supervisor', 'Process technician', 'Shift lead'] },
  { department: 'Sales', titles: ['Account manager', 'Sales engineer', 'Inside sales representative'] },
  { department: 'Marketing', titles: ['Product marketing manager', 'Content lead', 'Events coordinator'] },
  { department: 'Human resources', titles: ['HR partner', 'Recruiter', 'Learning coordinator'] },
  { department: 'IT', titles: ['Service desk analyst', 'Network engineer', 'Systems administrator'] },
  { department: 'Quality', titles: ['Quality engineer', 'Quality inspector'] },
  { department: 'Customer support', titles: ['Support specialist', 'Field service technician'] },
  { department: 'Legal', titles: ['Counsel', 'Paralegal'] },
  { department: 'Facilities', titles: ['Facilities coordinator', 'Maintenance technician'] },
];

/** Norvik's staff beyond the Source to Pay groups [decide]. */
export const NORVIK_STAFF_SIZE = 2000;

function generatedPerson(i: number): DirectoryPerson {
  const first = FIRST[i % FIRST.length];
  const last = LAST[Math.floor(i / FIRST.length) % LAST.length];
  const dept = OTHER_DEPARTMENTS[i % OTHER_DEPARTMENTS.length];
  return staff(`staff-${String(i + 1).padStart(4, '0')}`, `${first} ${last}`, dept.titles[i % dept.titles.length], dept.department, {
    entity: i % 4 === 3 ? NORVIK_DE : NORVIK_US,
  });
}

/** Supplier portal accounts: suppliers' staff, not Norvik's. */
const SUPPLIERS = ['Tembusu Microdevices', 'Kestrel Packaging', 'Arden Components', 'Halvard Logistics', 'Mirelle Plastics', 'Osprey Circuits'];
function externalPerson(i: number): DirectoryPerson {
  const first = FIRST[(i * 7) % FIRST.length];
  const last = LAST[(i * 3) % LAST.length];
  return {
    key: `ext-${String(i + 1).padStart(3, '0')}`,
    personId: null,
    name: `${first} ${last}`,
    jobTitle: `Supplier contact, ${SUPPLIERS[i % SUPPLIERS.length]}`,
    department: 'External',
    managerKey: null,
    category: null,
    entity: SUPPLIERS[i % SUPPLIERS.length],
    external: true,
  };
}

/* ---------- Groups ---------- */

const s2pKeys = (...keys: string[]) => keys;
const range = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

interface SeedGroup {
  name: string;
  description: string;
  kind: DirectoryGroupKind;
  owner: string;
  mailEnabled?: boolean;
  /** Named members, by key. */
  members: string[];
  /** Total members: named ones first, then generated staff (or supplier accounts for an external group). */
  memberCount?: number;
}

/** The groups that concern Source to Pay [decide]. */
const S2P_GROUPS: readonly SeedGroup[] = [
  { name: 'SG-Finance-CFO', description: 'Chief Financial Officer', kind: 'security', owner: 'Norvik IT', members: s2pKeys('elena-marsh') },
  { name: 'SG-Finance-Controllers', description: 'Controllership', kind: 'security', owner: 'Claire Bennett', members: s2pKeys('claire-bennett', 'grace-lindqvist') },
  { name: 'SG-AP-Leads', description: 'Accounts payable leads', kind: 'security', owner: 'Claire Bennett', members: s2pKeys('david-patel', 'marta-nowak', 'jun-ishikawa') },
  // The AP clerks capture invoices in the ERP and have no access group, only a mail list: AP clerk stays a gap in the story.
  { name: 'DL-AP-Team', description: 'Accounts payable team (mail)', kind: 'mail', owner: 'David Patel', mailEnabled: true, members: range('ap-clerk-', 9) },
  {
    name: 'SG-AP-Vendors-External',
    description: 'Supplier portal accounts',
    kind: 'external',
    owner: 'Norvik IT',
    members: [],
    memberCount: 212,
  },
  {
    name: 'SG-Finance-Leads',
    description: 'Finance leadership mail list',
    kind: 'mail',
    owner: 'Elena Marsh',
    mailEnabled: true,
    members: s2pKeys(
      'elena-marsh', 'claire-bennett', 'grace-lindqvist', 'david-patel', 'marta-nowak', 'treasury-2', 'fp-1', 'fp-2', 'fp-3',
      'fp-4', 'fp-5', 'fp-6', 'priya-raman', 'owen-carter', 'rafael-costa', 'ingrid-larsen', 'jun-ishikawa',
    ),
  },
  { name: 'SG-TradeCompliance-Leads', description: 'Trade compliance', kind: 'security', owner: 'Claire Bennett', members: s2pKeys('priya-raman', 'kofi-mensah') },
  {
    name: 'SG-Procurement-CategoryMgrs',
    description: 'Category managers',
    kind: 'security',
    owner: 'Owen Carter',
    members: s2pKeys('hannah-brooks', 'leila-haddad', 'cat-3', 'cat-4', 'cat-5'),
  },
  { name: 'SG-Procurement-Buyers-EU', description: 'Buyers, Europe', kind: 'security', owner: 'Owen Carter', members: range('buyer-eu-', 6) },
  {
    name: 'Procurement-Buyers-NA',
    description: 'Buyers, North America',
    kind: 'security',
    owner: 'Owen Carter',
    members: ['nadia-reyes', ...range('buyer-na-', 8).slice(1)],
  },
  { name: 'SG-SupplierMaster-Leads', description: 'Supplier master data', kind: 'security', owner: 'Claire Bennett', members: s2pKeys('rafael-costa', 'jun-ishikawa', 'sm-2') },
  { name: 'SG-Procurement-OpsLeads', description: 'Procurement operations leads', kind: 'security', owner: 'Elena Marsh', members: s2pKeys('owen-carter') },
  { name: 'SG-InternalAudit', description: 'Internal audit', kind: 'security', owner: 'Elena Marsh', members: s2pKeys('ingrid-larsen', 'audit-2') },
  { name: 'SG-WFC-Admins', description: 'Workforce Console administrators', kind: 'security', owner: 'Norvik IT', members: s2pKeys('morgan-ellis') },
  { name: 'SG-WFC-Engineers', description: 'Workforce Console platform engineers', kind: 'security', owner: 'Norvik IT', members: s2pKeys('sam-okafor') },
  {
    name: 'SG-Receiving',
    description: 'Goods receiving, Plant North dock',
    kind: 'security',
    owner: 'Gareth Hughes',
    members: s2pKeys('tom-gallagher', 'dock-2', 'dock-3'),
  },
  { name: 'SG-Finance-Treasury', description: 'Treasury', kind: 'security', owner: 'Elena Marsh', members: s2pKeys('ben-okoro', 'treasury-2', 'treasury-3') },
  {
    name: 'DL-All-Finance',
    description: 'Everyone in Finance (mail)',
    kind: 'mail',
    owner: 'Elena Marsh',
    mailEnabled: true,
    members: S2P_PEOPLE.filter((p) => p.department === 'Finance').map((p) => p.key),
    memberCount: 64,
  },
];

/** The other groups of Norvik's directory: mail lists, doors, licences, projects and other departments. */
function otherGroups(): SeedGroup[] {
  const out: SeedGroup[] = [];
  const add = (name: string, description: string, kind: DirectoryGroupKind, memberCount: number, owner = 'Norvik IT') =>
    out.push({ name, description, kind, owner, members: [], memberCount, mailEnabled: kind === 'mail' });
  const sites = ['HQ', 'PlantNorth', 'PlantSouth', 'Munich', 'Austin'];
  const depts = ['Engineering', 'Manufacturing', 'Sales', 'Marketing', 'HR', 'IT', 'Quality', 'Support', 'Legal', 'Facilities'];
  add('DL-All-Staff', 'Everyone at Norvik (mail)', 'mail', 1900);
  for (const site of sites) add(`DL-${site}-All`, `Everyone at ${site} (mail)`, 'mail', 120 + site.length * 23);
  for (const dept of depts) add(`DL-${dept}-All`, `Everyone in ${dept} (mail)`, 'mail', 40 + dept.length * 11);
  for (const dept of depts) add(`DL-${dept}-Managers`, `${dept} managers (mail)`, 'mail', 6 + dept.length);
  for (const site of sites) for (let floor = 1; floor <= 6; floor++) add(`DOOR-${site}-Floor${floor}`, `Door access, ${site} floor ${floor}`, 'door', 30 + ((floor * 37 + site.length * 13) % 140));
  for (const site of sites) add(`DOOR-${site}-Car-Park`, `Car park access, ${site}`, 'door', 90 + site.length * 9);
  const licences = ['M365-E5', 'M365-E3', 'M365-F3', 'DesignSuite', 'CAD-Pro', 'Simulation', 'PLM', 'CRM-Sales', 'CRM-Service', 'Analytics', 'Visio', 'Project', 'PDF-Pro', 'Whiteboard', 'Video-Pro', 'ScreenReader'];
  licences.forEach((l, i) => add(`LIC-${l}`, `Licence assignment, ${l.replace(/-/g, ' ')}`, 'licence', l === 'M365-E5' ? 1840 : 15 + ((i * 53) % 260)));
  const projects = ['ERP-Upgrade', 'Plant-Expansion', 'Brand-Refresh', 'Cloud-Migration', 'New-Sensor-Line', 'Warehouse-Automation', 'Intranet', 'Cost-Down', 'Lab-Move', 'Safety-Week', 'Hackathon', 'Graduate-Intake', 'Office-Refit', 'Data-Retention', 'Carbon-Report'];
  projects.forEach((p, i) => {
    add(`PRJ-${p}-2025`, `Project team, ${p.replace(/-/g, ' ').toLowerCase()} 2025`, 'project', 6 + ((i * 17) % 30));
    add(`PRJ-${p}-2026`, `Project team, ${p.replace(/-/g, ' ').toLowerCase()} 2026`, 'project', 5 + ((i * 11) % 28));
  });
  const teams: Record<string, string[]> = {
    Engineering: ['Hardware', 'Firmware', 'Test', 'Design', 'Reliability', 'Prototyping', 'Validation', 'Architecture'],
    Manufacturing: ['LineA', 'LineB', 'LineC', 'Maintenance', 'Planning', 'Shift-Night', 'Shift-Day', 'Tooling'],
    Sales: ['NA', 'EMEA', 'APAC', 'Key-Accounts', 'Inside', 'Engineering-Support', 'Partners', 'Pricing'],
    Marketing: ['Product', 'Content', 'Events', 'Digital', 'Brand', 'Analytics', 'Comms'],
    HR: ['Partners', 'Recruiting', 'Learning', 'Benefits', 'Payroll-Viewers', 'Wellbeing'],
    IT: ['Helpdesk', 'Network', 'Servers', 'Security-Ops', 'Endpoint', 'Identity-Ops', 'Backup', 'Telephony', 'Printing'],
    Quality: ['Inspectors', 'Engineers', 'Lab', 'Supplier-Quality-Viewers', 'Calibration'],
    Support: ['Tier1', 'Tier2', 'Field', 'Returns', 'Knowledge'],
    Legal: ['Contracts', 'Privacy', 'IP'],
    Facilities: ['HQ', 'PlantNorth', 'PlantSouth', 'Catering', 'Security-Guards'],
  };
  for (const [dept, list] of Object.entries(teams)) {
    list.forEach((team, i) => add(`SG-${dept}-${team}`, `${dept}, ${team.replace(/-/g, ' ').toLowerCase()}`, 'security', 4 + ((i * 29 + dept.length * 7) % 60)));
  }
  const apps = ['Wiki', 'Ticketing', 'Expenses', 'Timesheets', 'Travel', 'Intranet-Editors', 'Survey', 'Code-Repo', 'CI', 'Monitoring', 'BI-Viewers', 'Room-Booking', 'Visitor-Badges', 'Mobile-Devices', 'VPN', 'Remote-Desktop', 'Shared-Drive-Eng', 'Shared-Drive-Sales', 'Shared-Drive-HR', 'Print-Colour'];
  apps.forEach((a, i) => add(`APP-${a}-Users`, `Application access, ${a.replace(/-/g, ' ').toLowerCase()}`, 'security', 20 + ((i * 71) % 400)));
  for (const site of sites) for (const dept of depts.slice(0, 7)) add(`DL-${site}-${dept}`, `${dept} at ${site} (mail)`, 'mail', 8 + ((site.length * 13 + dept.length * 5) % 50));
  return out;
}

/** Norvik's directory has 240 groups [decide]. */
export const NORVIK_GROUP_COUNT = 240;

function buildGroups(): { groups: DirectoryGroup[]; seeds: Map<string, SeedGroup> } {
  const all = [...S2P_GROUPS, ...otherGroups()].slice(0, NORVIK_GROUP_COUNT);
  const seeds = new Map(all.map((g) => [g.name, g]));
  const groups = all.map((g) => ({
    id: g.name,
    name: g.name,
    description: g.description,
    kind: g.kind,
    memberCount: Math.max(g.memberCount ?? 0, g.members.length),
    owner: g.owner,
    mailEnabled: Boolean(g.mailEnabled),
  }));
  return { groups, seeds };
}

/** A stable number from a name, to spread generated members across Norvik's staff. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Steps coprime with 2,000, so a walk visits each generated person at most once. */
const STEPS = [7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];

function createNorvikDirectory(): NorvikDirectory {
  const { groups, seeds } = buildGroups();
  const byId = new Map(groups.map((g) => [g.id, g]));
  const named = new Map(S2P_PEOPLE.map((p) => [p.key, p]));
  const generated = new Map<string, DirectoryPerson>();
  const generatedAt = (i: number) => {
    const key = `staff-${String(i + 1).padStart(4, '0')}`;
    let p = generated.get(key);
    if (!p) {
      p = generatedPerson(i);
      generated.set(key, p);
    }
    return p;
  };
  const externals = new Map<string, DirectoryPerson>();
  const externalAt = (i: number) => {
    const p = externalPerson(i);
    externals.set(p.key, p);
    return p;
  };
  const cache = new Map<string, DirectoryPerson[]>();
  return {
    groups,
    group: (id) => byId.get(id),
    membersOf(groupId) {
      const hit = cache.get(groupId);
      if (hit) return hit;
      const seed = seeds.get(groupId);
      const group = byId.get(groupId);
      if (!seed || !group) return [];
      const members = seed.members.map((k) => named.get(k)).filter((p): p is DirectoryPerson => Boolean(p));
      const rest = group.memberCount - members.length;
      if (rest > 0) {
        if (group.kind === 'external') {
          for (let i = 0; i < rest; i++) members.push(externalAt(i));
        } else {
          const h = hash(groupId);
          const step = STEPS[h % STEPS.length];
          for (let i = 0; i < rest; i++) members.push(generatedAt((h + i * step) % NORVIK_STAFF_SIZE));
        }
      }
      cache.set(groupId, members);
      return members;
    },
    person(key) {
      return named.get(key) ?? generated.get(key) ?? externals.get(key);
    },
  };
}

export const NORVIK_DIRECTORY: NorvikDirectory = createNorvikDirectory();

/** The seeded people of the Source to Pay groups, for tests and the story. */
export const NORVIK_S2P_PEOPLE = S2P_PEOPLE;

/** The story's named groups (Kiran 9.4): the two wrong suggestions and the one found by search. */
export const NORVIK_STORY_GROUPS = {
  supplierPortal: 'SG-AP-Vendors-External',
  financeMailList: 'SG-Finance-Leads',
  foundBySearch: 'Procurement-Buyers-NA',
} as const;
