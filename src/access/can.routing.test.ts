import { describe, expect, it } from 'vitest';
import { NORVIK_US } from '../data/access/assignments';
import { AUTHORITY_ROWS } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import type { AccessResource, CaseType, Permission, RoleId, S2PStage } from '../types/access';
import { can, currentDecidingRoleId, holdersOf, OUT_OF_SCOPE_REASON } from './can';
import { OTHER_ENTITY } from './matrix.testkit';

// Fix cycle on K2a: escalation (finding 1, K6), the routing grant (finding 6, K5), a case
// with no valid decider (finding 4), neutral out-of-scope reasons (finding 5) and QA's 42
// failing cells, written as tests.

const US = NORVIK_US;
const SEMI = 'Semiconductors';
const PKG = 'Packaging and indirect';
const DECIDE: Permission[] = ['case.claim', 'case.decide', 'case.takeover'];

/** Where each deciding role's cases sit, so the seeded holder's scope covers them. */
const HOME: Partial<Record<RoleId, { stage: S2PStage; caseType: CaseType; category?: string }>> = {
  cfo: { stage: 'invoice', caseType: 'duty-correction', category: SEMI },
  controller: { stage: 'pay', caseType: 'payment-run-release' },
  'trade-compliance-lead': { stage: 'invoice', caseType: 'duty-correction', category: SEMI },
  'ap-lead': { stage: 'invoice', caseType: 'invoice-match-exception', category: SEMI },
  'category-manager': { stage: 'source', caseType: 'sourcing-recommendation', category: SEMI },
  'supplier-master-lead': { stage: 'source', caseType: 'supplier-activation', category: SEMI },
  'procurement-operations-lead': { stage: 'order', caseType: 'po-above-buyer-cap', category: SEMI },
  // Access spec section 10.1: the Buyer decides draft purchase order confirmations only.
  buyer: { stage: 'order', caseType: 'draft-po-confirmation', category: SEMI },
};

/** Deciding roles named in the authority table (no digital employee, no owner-decided, no no-case band). */
const AUTHORITY_DECIDERS = [
  ...new Set(
    AUTHORITY_ROWS.filter((r) => !r.noCaseRaised)
      .map((r) => r.decidingRoleId)
      .filter((r): r is RoleId => r !== 'digital-employee' && r !== 'owner-of-role-concerned'),
  ),
];

function caseFor(roleId: RoleId, extra: Partial<AccessResource> = {}): AccessResource {
  const home = HOME[roleId] ?? { stage: 'invoice' as const, caseType: 'invoice-without-po' as const };
  return { ...home, entity: US, caseId: `T-${roleId}`, decidingRoleId: roleId, ...extra };
}

describe('finding 1: after escalation only the escalated-to role claims and decides (K6)', () => {
  // Access spec section 10.1: the Buyer decides the draft-po-confirmation row.
  it('the authority table names these deciding roles', () => {
    expect(AUTHORITY_DECIDERS.sort()).toEqual(
      ['ap-lead', 'budget-owner', 'buyer', 'category-manager', 'cfo', 'controller', 'procurement-operations-lead', 'supplier-master-lead', 'trade-compliance-lead'].sort(),
    );
  });

  // Budget owner has no seeded holder; can.gaproles.test.ts covers it with a test holder.
  for (const roleId of AUTHORITY_DECIDERS.filter((r) => holdersOf(r).length > 0)) {
    const above = ROLES_BY_ID[roleId].roleAboveId;
    if (above === null) {
      it(`${roleId}: no role above, so its cases never escalate`, () => {
        expect(roleId).toBe('cfo');
      });
      continue;
    }
    it(`${roleId}: every holder keeps view only once its case is escalated to the ${above}`, () => {
      const escalated = caseFor(roleId, { escalatedToRoleId: above });
      expect(currentDecidingRoleId(escalated)).toBe(above);
      for (const personId of holdersOf(roleId)) {
        const p = { id: personId };
        // The holder's own (not escalated) case is theirs: the probe really is in their scope.
        if (roleId !== 'category-manager' || personId === 'hannah-brooks') {
          expect(can(p, 'case.decide', caseFor(roleId)).allowed, `${personId} before`).toBe(true);
          expect(can(p, 'case.view', escalated).allowed, `${personId} view after`).toBe(true);
        }
        for (const permission of DECIDE) {
          expect(can(p, permission, escalated).allowed, `${personId} ${permission} after`).toBe(false);
        }
      }
    });
  }

  it('names the right role and why: escalated from the Trade compliance lead after the time limit', () => {
    const duty = caseFor('trade-compliance-lead', { escalatedToRoleId: 'controller' });
    expect(can({ id: 'priya-raman' }, 'case.decide', duty)).toEqual({
      allowed: false,
      reason: 'Only the Controller can decide this case. It was escalated from the Trade compliance lead after the time limit.',
    });
    expect(can({ id: 'priya-raman' }, 'case.takeover', duty).reason).toBe(
      'Only the Controller or the CFO can take over this case. It was escalated from the Trade compliance lead after the time limit.',
    );
    expect(can({ id: 'priya-raman' }, 'case.decide', { ...duty, escalatedBecause: 'take-over' }).reason).toBe(
      'Only the Controller can decide this case. The Controller took it over from the Trade compliance lead.',
    );
  });

  it('take over goes to another holder of the current role and to the role above the current role', () => {
    const duty = caseFor('trade-compliance-lead', { escalatedToRoleId: 'controller' });
    expect(can({ id: 'claire-bennett' }, 'case.takeover', duty).allowed).toBe(true);
    expect(can({ id: 'claire-bennett' }, 'case.decide', duty).allowed).toBe(true);
    // Elena can take over a case escalated to the Controller (the role above the Controller).
    expect(can({ id: 'elena-marsh' }, 'case.takeover', duty).allowed).toBe(true);
    expect(can({ id: 'elena-marsh' }, 'case.decide', duty)).toEqual({
      allowed: false,
      reason:
        'The CFO sees this case read-only. Only the Controller can decide this case. ' +
        'It was escalated from the Trade compliance lead after the time limit.',
    });
    // Category manager case escalated to the Procurement operations lead: the Controller is above.
    const sourcing = caseFor('category-manager', { escalatedToRoleId: 'procurement-operations-lead' });
    expect(can({ id: 'claire-bennett' }, 'case.takeover', sourcing).allowed).toBe(true);
    expect(can({ id: 'elena-marsh' }, 'case.takeover', sourcing).allowed).toBe(false);
    expect(can({ id: 'hannah-brooks' }, 'case.takeover', sourcing).allowed).toBe(false);
  });

  it('CFO row: nothing above the CFO, so only the CFO acts; no one takes over from the CFO', () => {
    const cfoRow = caseFor('cfo');
    expect(can({ id: 'elena-marsh' }, 'case.decide', cfoRow).allowed).toBe(true);
    expect(can({ id: 'elena-marsh' }, 'case.takeover', cfoRow).allowed).toBe(true);
    expect(can({ id: 'claire-bennett' }, 'case.takeover', cfoRow)).toEqual({
      allowed: false,
      reason: 'Only the CFO can take over this case.',
    });
  });

  it('Controller row: escalated to the CFO, the Controller keeps view only and the CFO decides', () => {
    for (const caseType of ['payment-run-release', 'go-live', 'duty-correction'] as const) {
      const run = caseFor('controller', { caseType, escalatedToRoleId: 'cfo' });
      expect(can({ id: 'claire-bennett' }, 'case.view', run).allowed, caseType).toBe(true);
      for (const permission of DECIDE) expect(can({ id: 'claire-bennett' }, permission, run).allowed, caseType).toBe(false);
      expect(can({ id: 'claire-bennett' }, 'case.decide', run).reason).toBe(
        'Only the CFO can decide this case. It was escalated from the Controller after the time limit.',
      );
      expect(can({ id: 'elena-marsh' }, 'case.decide', run).allowed, caseType).toBe(true);
      expect(can({ id: 'elena-marsh' }, 'case.takeover', run).allowed, caseType).toBe(true);
    }
  });
});

describe('finding 4: a case routed to a role that cannot decide has no valid decider', () => {
  const NO_DECIDER =
    'This case has no valid decider: it was routed to a role that does not decide cases. An Admin should check its routing.';
  it.each<[string, RoleId]>([
    ['nadia-reyes', 'buyer'],
    ['tom-gallagher', 'receiving-clerk'],
    ['owen-carter', 'buyer'],
    ['claire-bennett', 'admin'],
    ['elena-marsh', 'auditor'],
  ])('%s, case routed to %s', (personId, roleId) => {
    const stage: S2PStage = personId === 'tom-gallagher' ? 'receive' : 'order';
    const resource: AccessResource = { stage, entity: US, category: SEMI, caseId: 'T', decidingRoleId: roleId };
    for (const permission of DECIDE) {
      const result = can({ id: personId }, permission, resource);
      expect(result, permission).toEqual({ allowed: false, reason: NO_DECIDER });
    }
  });

  it('never names a role that lacks the permission', () => {
    const reason = can({ id: 'nadia-reyes' }, 'case.decide', { stage: 'order', entity: US, decidingRoleId: 'buyer' }).reason;
    expect(reason).not.toMatch(/Buyer/);
  });
});

describe('finding 5: out-of-scope view reasons reveal nothing', () => {
  const base: AccessResource = { stage: 'source', category: SEMI, entity: US, caseType: 'sourcing-recommendation', caseId: 'SR-1' };
  const probes: [string, AccessResource][] = [
    ['stage', { ...base, stage: 'pay' }],
    ['category', { ...base, category: PKG }],
    ['entity', { ...base, entity: OTHER_ENTITY }],
    ['no category named', { ...base, category: undefined }],
    ['a case that does not exist', { caseId: 'NO-SUCH-CASE' }],
  ];

  it.each(['case.view', 'log.view'] as const)('%s: one identical sentence for every mismatch', (permission) => {
    const reasons = probes.map(([label, r]) => {
      const result = can({ id: 'hannah-brooks' }, permission, r);
      expect(result.allowed, label).toBe(false);
      return result.reason;
    });
    expect(new Set(reasons)).toEqual(new Set([OUT_OF_SCOPE_REASON]));
    for (const word of ['Source', 'Pay', SEMI, PKG, OTHER_ENTITY, 'category', 'stage', 'entity']) {
      expect(OUT_OF_SCOPE_REASON).not.toContain(word);
    }
  });

  it('claim, decide and take over on a case the person cannot see give the same sentence', () => {
    // The stage probe is left out: a case routed to her role is hers to see in any stage (K5).
    for (const [label, r] of probes.filter(([label]) => label !== 'stage')) {
      for (const permission of DECIDE) {
        expect(can({ id: 'hannah-brooks' }, permission, { ...r, decidingRoleId: 'category-manager' }).reason, label).toBe(
          OUT_OF_SCOPE_REASON,
        );
      }
    }
  });

  it('keeps the detailed reason where the person can already see the case', () => {
    // Owen is informed on sourcing recommendations (A1), so he sees this Packaging case; he
    // does not decide it. Hannah sees a process-scoped case outside her category but routed to her role.
    const pkg: AccessResource = { ...base, category: PKG, decidingRoleId: 'category-manager', informedRoleIds: ['procurement-operations-lead'] };
    expect(can({ id: 'owen-carter' }, 'case.view', pkg).allowed).toBe(true);
    expect(can({ id: 'owen-carter' }, 'case.decide', pkg).reason).toBe('Only a Category manager can decide this case.');
  });
});

describe('finding 6: routing grants view of one case whatever the stage (interim ruling K5)', () => {
  const owen = { id: 'owen-carter' };
  const hannah = { id: 'hannah-brooks' };
  const sourcing: AccessResource = {
    stage: 'source', category: SEMI, entity: US, caseType: 'sourcing-recommendation', caseId: 'SR-9', decidingRoleId: 'category-manager',
  };

  it('Owen Carter can view and decide a Category manager case escalated to him', () => {
    const escalated = { ...sourcing, escalatedToRoleId: 'procurement-operations-lead' as const };
    expect(can(owen, 'case.view', escalated).allowed).toBe(true);
    expect(can(owen, 'case.claim', escalated).allowed).toBe(true);
    expect(can(owen, 'case.decide', escalated).allowed).toBe(true);
    expect(can(owen, 'log.view', escalated).allowed).toBe(true);
    expect(can(owen, 'case.view', { ...escalated, entity: OTHER_ENTITY }).allowed).toBe(false);
  });

  it('Owen Carter cannot see other Source cases (access spec section 8, K5)', () => {
    // Routed as route() would: an activation is decided by the Supplier master lead, whose
    // role above is the Controller, and informs the Category manager.
    const activation: AccessResource = {
      stage: 'source', entity: US, caseType: 'supplier-activation', caseId: 'SV-9',
      decidingRoleId: 'supplier-master-lead', informedRoleIds: ['category-manager'],
    };
    expect(can(owen, 'case.view', activation)).toEqual({ allowed: false, reason: OUT_OF_SCOPE_REASON });
  });

  it('interim ruling Q4: Owen Carter, the role above the Category manager, sees its cases read-only and may take over', () => {
    const award: AccessResource = {
      stage: 'source', category: SEMI, entity: US, caseType: 'supplier-award', caseId: 'SA-9',
      decidingRoleId: 'category-manager', informedRoleIds: ['supplier-master-lead'],
    };
    expect(can(owen, 'case.view', award).allowed).toBe(true);
    expect(can(owen, 'case.claim', award).allowed).toBe(false);
    expect(can(owen, 'case.decide', award).allowed).toBe(false);
    expect(can(owen, 'case.takeover', award).allowed).toBe(true);
    // The entity check stays (interim ruling Q1).
    expect(can(owen, 'case.view', { ...award, entity: OTHER_ENTITY }).allowed).toBe(false);
  });

  it('Hannah Brooks can view but not decide a po-above-buyer-cap case she is informed on', () => {
    const po: AccessResource = {
      stage: 'order', category: SEMI, entity: US, caseType: 'po-above-buyer-cap', caseId: 'S2P-3102',
      decidingRoleId: 'procurement-operations-lead', informedRoleIds: ['category-manager'],
    };
    expect(can(hannah, 'case.view', po).allowed).toBe(true);
    expect(can(hannah, 'case.decide', po)).toEqual({
      allowed: false,
      reason: 'Only a Procurement operations lead can decide this case.',
    });
    expect(can(hannah, 'case.view', { ...po, informedRoleIds: [] }).allowed).toBe(false);
  });

  it('interim ruling Q2: when the case names a category, only the Category manager for it is informed', () => {
    const po: AccessResource = {
      stage: 'order', category: PKG, entity: US, caseType: 'po-above-buyer-cap', caseId: 'PO-PKG',
      decidingRoleId: 'procurement-operations-lead', informedRoleIds: ['category-manager'],
    };
    expect(can({ id: 'leila-haddad' }, 'case.view', po).allowed).toBe(true);
    expect(can(hannah, 'case.view', po)).toEqual({ allowed: false, reason: OUT_OF_SCOPE_REASON });
  });

  it('interim ruling Q5: after two escalations the middle role keeps view only', () => {
    const duty: AccessResource = {
      stage: 'invoice', category: SEMI, entity: US, caseType: 'duty-correction', caseId: 'D-2',
      decidingRoleId: 'trade-compliance-lead', escalatedToRoleId: 'cfo',
    };
    for (const id of ['priya-raman', 'claire-bennett']) {
      expect(can({ id }, 'case.view', duty).allowed, id).toBe(true);
      expect(can({ id }, 'case.decide', duty).allowed, id).toBe(false);
    }
    expect(can({ id: 'elena-marsh' }, 'case.decide', duty).allowed).toBe(true);
  });

  it('the second approver role sees the case; the raiser sees it too (section 8, K5)', () => {
    const bank: AccessResource = {
      stage: 'source', entity: US, caseType: 'supplier-bank-change', caseId: 'S2P-6109',
      decidingRoleId: 'supplier-master-lead', secondApproverRoleId: 'controller', informedRoleIds: ['ap-lead'],
    };
    // Authority table: the Controller approves second; routing informs the AP lead.
    expect(can({ id: 'claire-bennett' }, 'case.view', bank).allowed).toBe(true);
    expect(can({ id: 'david-patel' }, 'case.view', bank).allowed).toBe(true);
    expect(can({ id: 'david-patel' }, 'case.view', { ...bank, informedRoleIds: [] }).allowed).toBe(false);
    expect(can({ id: 'david-patel' }, 'case.decide', bank).allowed).toBe(false);
    expect(can({ id: 'tom-gallagher' }, 'case.view', bank).allowed).toBe(false);
    expect(can({ id: 'tom-gallagher' }, 'case.view', { ...bank, raisedByPersonId: 'tom-gallagher' }).allowed).toBe(true);
    expect(can({ id: 'tom-gallagher' }, 'case.decide', { ...bank, raisedByPersonId: 'tom-gallagher' }).allowed).toBe(false);
  });

  it('someone neither in scope nor routed cannot view', () => {
    const escalated = { ...sourcing, escalatedToRoleId: 'procurement-operations-lead' as const };
    for (const id of ['tom-gallagher', 'nadia-reyes', 'david-patel', 'leila-haddad']) {
      expect(can({ id }, 'case.view', escalated), id).toEqual({ allowed: false, reason: OUT_OF_SCOPE_REASON });
    }
  });
});

describe("QA's failing scenario and its 42 cells (K2a QA probe), now as tests", () => {
  // QA's cases, from scratch/qa/k2a/copy/src/qa/indep.test.ts.
  const C: Record<string, AccessResource> = {
    'duty 10.5k': { stage: 'invoice', caseType: 'duty-correction', category: SEMI, entity: US, caseId: 'S2P-6105', decidingRoleId: 'trade-compliance-lead' },
    'duty 60k': { stage: 'invoice', caseType: 'duty-correction', category: SEMI, entity: US, caseId: 'D2', decidingRoleId: 'controller' },
    'sourcing PKG': { stage: 'source', caseType: 'sourcing-recommendation', category: PKG, entity: US, caseId: 'SR1', decidingRoleId: 'category-manager' },
    'sourcing SEMI': { stage: 'source', caseType: 'sourcing-recommendation', category: SEMI, entity: US, caseId: 'SR2', decidingRoleId: 'category-manager' },
    'award SEMI': { stage: 'source', caseType: 'supplier-award', category: SEMI, entity: US, caseId: 'SA1', decidingRoleId: 'category-manager' },
    activation: { stage: 'source', caseType: 'supplier-activation', category: SEMI, entity: US, caseId: 'AC1', decidingRoleId: 'supplier-master-lead' },
    'bank change': { stage: 'source', caseType: 'supplier-bank-change', entity: US, caseId: 'BC1', decidingRoleId: 'supplier-master-lead' },
    'PO 31.8k': { stage: 'order', caseType: 'po-above-buyer-cap', category: SEMI, entity: US, caseId: 'PO1', decidingRoleId: 'procurement-operations-lead' },
    'match exc': { stage: 'invoice', caseType: 'invoice-match-exception', category: SEMI, entity: US, caseId: 'ME1', decidingRoleId: 'ap-lead' },
    'inv w/o PO 20k': { stage: 'invoice', caseType: 'invoice-without-po', entity: US, caseId: 'NP1', decidingRoleId: 'budget-owner' },
    'pay run': { stage: 'pay', caseType: 'payment-run-release', entity: US, caseId: 'PR1', decidingRoleId: 'controller' },
    'go-live': { stage: 'invoice', caseType: 'go-live', entity: US, caseId: 'GL1', decidingRoleId: 'controller' },
  };
  const escalated = (label: string): AccessResource => {
    const r = C[label];
    const above = r.decidingRoleId ? ROLES_BY_ID[r.decidingRoleId].roleAboveId : null;
    if (!above) throw new Error(`${label} has no role above`);
    return { ...r, escalatedToRoleId: above };
  };

  const CELLS: [string, Permission, string, boolean][] = [
    ['elena-marsh', 'case.takeover', 'duty 10.5k', true],
    ['elena-marsh', 'case.takeover', 'activation', true],
    ['elena-marsh', 'case.takeover', 'bank change', true],
    ['elena-marsh', 'case.takeover', 'PO 31.8k', true],
    ['elena-marsh', 'case.takeover', 'match exc', true],
    ['elena-marsh', 'case.takeover', 'inv w/o PO 20k', true],
    ['claire-bennett', 'case.claim', 'duty 60k', false],
    ['claire-bennett', 'case.decide', 'duty 60k', false],
    ['claire-bennett', 'case.takeover', 'duty 60k', false],
    ['claire-bennett', 'case.takeover', 'sourcing PKG', true],
    ['claire-bennett', 'case.takeover', 'sourcing SEMI', true],
    ['claire-bennett', 'case.takeover', 'award SEMI', true],
    ['claire-bennett', 'case.claim', 'pay run', false],
    ['claire-bennett', 'case.decide', 'pay run', false],
    ['claire-bennett', 'case.takeover', 'pay run', false],
    ['claire-bennett', 'case.claim', 'go-live', false],
    ['claire-bennett', 'case.decide', 'go-live', false],
    ['claire-bennett', 'case.takeover', 'go-live', false],
    ['priya-raman', 'case.claim', 'duty 10.5k', false],
    ['priya-raman', 'case.decide', 'duty 10.5k', false],
    ['priya-raman', 'case.takeover', 'duty 10.5k', false],
    ['david-patel', 'case.claim', 'match exc', false],
    ['david-patel', 'case.decide', 'match exc', false],
    ['david-patel', 'case.takeover', 'match exc', false],
    ['hannah-brooks', 'case.claim', 'sourcing SEMI', false],
    ['hannah-brooks', 'case.decide', 'sourcing SEMI', false],
    ['hannah-brooks', 'case.takeover', 'sourcing SEMI', false],
    ['hannah-brooks', 'case.claim', 'award SEMI', false],
    ['hannah-brooks', 'case.decide', 'award SEMI', false],
    ['hannah-brooks', 'case.takeover', 'award SEMI', false],
    ['leila-haddad', 'case.claim', 'sourcing PKG', false],
    ['leila-haddad', 'case.decide', 'sourcing PKG', false],
    ['leila-haddad', 'case.takeover', 'sourcing PKG', false],
    ['rafael-costa', 'case.claim', 'activation', false],
    ['rafael-costa', 'case.decide', 'activation', false],
    ['rafael-costa', 'case.takeover', 'activation', false],
    ['rafael-costa', 'case.claim', 'bank change', false],
    ['rafael-costa', 'case.decide', 'bank change', false],
    ['rafael-costa', 'case.takeover', 'bank change', false],
    ['owen-carter', 'case.claim', 'PO 31.8k', false],
    ['owen-carter', 'case.decide', 'PO 31.8k', false],
    ['owen-carter', 'case.takeover', 'PO 31.8k', false],
  ];

  it('has the 42 cells', () => {
    expect(CELLS).toHaveLength(42);
  });

  it.each(CELLS)('%s %s on "%s", escalated to the role above: %s', (personId, permission, label, expected) => {
    expect(can({ id: personId }, permission, escalated(label)).allowed).toBe(expected);
  });

  it("QA's scenario: Priya after escalation is read-only; Elena takes over a case escalated to the Controller", () => {
    const duty = C['duty 10.5k'];
    const toController = { ...duty, escalatedToRoleId: 'controller' as const };
    expect(can({ id: 'priya-raman' }, 'case.decide', duty).allowed).toBe(true);
    expect(can({ id: 'priya-raman' }, 'case.decide', toController).allowed).toBe(false);
    expect(can({ id: 'priya-raman' }, 'case.view', toController).allowed).toBe(true);
    expect(can({ id: 'claire-bennett' }, 'case.decide', toController).allowed).toBe(true);
    expect(can({ id: 'elena-marsh' }, 'case.takeover', toController).allowed).toBe(true);
    expect(can({ id: 'elena-marsh' }, 'case.decide', duty).allowed).toBe(false);
  });
});
