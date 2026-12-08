import type { RoleAssignment, Scope } from '../../types/access';

// Seeded role assignments: the "Holder (seed)" and "Scope" columns of the Roles table
// (build spec, section 3). Requester, Budget owner and AP clerk have no holder.

export const NORVIK_US = 'Norvik Technologies Inc. (US)';

export const PURCHASING_CATEGORIES = ['Semiconductors', 'Packaging and indirect'] as const;

const ALL: Scope = { stages: 'all', categories: 'all', entities: 'all' };

/** Seeded personas that work in Source to Pay. Others stay in PEOPLE and are hidden later (D2). */
export const S2P_PERSONA_IDS = [
  'elena-marsh',
  'claire-bennett',
  'priya-raman',
  'david-patel',
  'hannah-brooks',
  'leila-haddad',
  'rafael-costa',
  'owen-carter',
  'nadia-reyes',
  'tom-gallagher',
  'morgan-ellis',
  'yusuf-demir',
  'ingrid-larsen',
  // Interim ruling K2 (Lead), confirmed in the access spec section 8: Sam Okafor holds Platform engineer.
  'sam-okafor',
] as const;

export const ROLE_ASSIGNMENTS: RoleAssignment[] = [
  // CFO: all
  { personId: 'elena-marsh', roleId: 'cfo', scope: ALL, source: 'directory' },
  // Controller: all stages, entity
  {
    personId: 'claire-bennett',
    roleId: 'controller',
    scope: { stages: 'all', categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // Trade compliance lead (A7): all stages, all categories, one entity. Reached by case type
  // through the authority table; her profile text may still say "trade matters".
  {
    personId: 'priya-raman',
    roleId: 'trade-compliance-lead',
    scope: { stages: 'all', categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // AP lead: invoice, pay
  {
    personId: 'david-patel',
    roleId: 'ap-lead',
    scope: { stages: ['invoice', 'pay'], categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // Category manager: source, own category
  {
    personId: 'hannah-brooks',
    roleId: 'category-manager',
    scope: { stages: ['source'], categories: ['Semiconductors'], entities: [NORVIK_US] },
    source: 'directory',
  },
  {
    personId: 'leila-haddad',
    roleId: 'category-manager',
    scope: { stages: ['source'], categories: ['Packaging and indirect'], entities: [NORVIK_US] },
    source: 'directory',
  },
  // Supplier master lead: source
  {
    personId: 'rafael-costa',
    roleId: 'supplier-master-lead',
    scope: { stages: ['source'], categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // Procurement operations lead: need, order
  {
    personId: 'owen-carter',
    roleId: 'procurement-operations-lead',
    scope: { stages: ['need', 'order'], categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // Buyer: order
  {
    personId: 'nadia-reyes',
    roleId: 'buyer',
    scope: { stages: ['order'], categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // Receiving clerk: receive
  {
    personId: 'tom-gallagher',
    roleId: 'receiving-clerk',
    scope: { stages: ['receive'], categories: 'all', entities: [NORVIK_US] },
    source: 'directory',
  },
  // Admin: all, configuration only (the limit is in the role's permissions)
  { personId: 'morgan-ellis', roleId: 'admin', scope: ALL, source: 'directory' },
  // Second Admin (Iris I1, Rohan section 12): Yusuf Demir, Identity and access manager.
  { personId: 'yusuf-demir', roleId: 'admin', scope: ALL, source: 'directory' },
  // Auditor: all, read only (the limit is in the role's permissions)
  { personId: 'ingrid-larsen', roleId: 'auditor', scope: ALL, source: 'directory' },
  // Interim ruling K2 (Lead), confirmed in the access spec section 8, K2: Platform engineer,
  // all stages, configuration only (the limit is in the role's permissions: no case.view).
  { personId: 'sam-okafor', roleId: 'platform-engineer', scope: ALL, source: 'directory' },
];
