import { describe, expect, it } from 'vitest';
import { NORVIK_US } from '../data/access/assignments';
import { NoCaseRaisedError, NoValidDeciderError } from '../data/access/authority';
import { ROUTING_ROWS } from '../data/access/routing';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { S2P_HISTORY_CASES, S2P_LISTED_CASES } from '../data/s2pCases';
import { ALL_CASE_TYPES } from '../types/access';
import type { OperationalCase } from '../types/console';
import { getDecisionsForUser } from '../utils/inboxDecisions';
import { casesVisibleTo } from '../utils/visibleCases';
import { countNeedsAPerson } from '../utils/caseCounts';
import { can } from './can';
import { caseResource } from './caseResource';
import { badgeCount, queueFor } from './queue';
import { route, WithinDigitalEmployeeLimitError, type CaseFacts } from './route';

const DUTY: CaseFacts = {
  caseType: 'duty-correction', stage: 'invoice', amount: 10_500, category: 'Semiconductors', entity: NORVIK_US,
  raisedAt: '2026-11-17T08:22', raisedBy: { kind: 'digital', id: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' },
};
const OTHER_ENTITY = 'Norvik Technologies GmbH (DE)';
const ALL_SEEDED = [...S2P_LISTED_CASES, ...S2P_HISTORY_CASES];

const factsOf = (c: OperationalCase): CaseFacts => ({
  caseType: c.caseType!, stage: c.stage!, amount: c.amount, category: c.category, entity: c.entity!,
  raisedAt: c.raisedAt!, raisedBy: c.raisedBy!, needsDecision: c.needsDecision,
  ...(c.concernsRoleId ? { concernsRoleId: c.concernsRoleId } : {}),
});

describe('route() (R4, K4)', () => {
  it('every seeded case that needs a person routes to exactly one role, and the case carries what route() returned', () => {
    const deciding = ALL_SEEDED.filter((c) => c.needsDecision);
    expect(deciding.length).toBeGreaterThan(0);
    for (const c of deciding) {
      const r = route(factsOf(c));
      expect(r.decidingRoleId, c.id).not.toBeNull();
      expect(c.decidingRoleId, c.id).toBe(r.decidingRoleId);
      expect(c.secondApproval?.roleId, c.id).toBe(r.secondApprover);
      expect(c.informedRoleIds, c.id).toEqual(r.informedRoleIds);
      expect(r.noHolder, c.id).toBeUndefined();
    }
  });

  it('every seeded case with no decision has no deciding role and an informed role (A8)', () => {
    for (const c of ALL_SEEDED.filter((x) => !x.needsDecision)) {
      expect(c.decidingRoleId, c.id).toBeNull();
      expect(c.informedRoleIds?.length, c.id).toBeGreaterThan(0);
      expect(c.informedRoleIds, c.id).toEqual([c.raisedBy?.runningUnderRoleId]);
    }
  });

  it('the $10,500 duty correction goes to the Trade compliance lead, 24 hours from raised at', () => {
    const r = route(DUTY);
    expect(r.decidingRoleId).toBe('trade-compliance-lead');
    expect(r.secondApprover).toBeUndefined();
    expect(r.informedRoleIds).toEqual(['ap-lead']);
    expect(r.timeLimitAt).toBe('2026-11-18T08:22');
    expect(r.roleAboveId).toBe('controller');
  });

  it.each([
    [1_000, null],
    [1_000.01, 'trade-compliance-lead'],
    [25_000, 'trade-compliance-lead'],
    [25_000.01, 'controller'],
    [100_000, 'controller'],
    [100_000.01, 'cfo'],
  ] as const)('duty correction at %s routes to %s (A3 band edges)', (amount, expected) => {
    if (expected === null) expect(() => route({ ...DUTY, amount })).toThrow(WithinDigitalEmployeeLimitError);
    else expect(route({ ...DUTY, amount }).decidingRoleId).toBe(expected);
  });

  it('a duty correction within the digital employee limit routes when no person is asked (A8)', () => {
    const r = route({ ...DUTY, amount: 800, needsDecision: false });
    expect(r).toMatchObject({ decidingRoleId: null, informedRoleIds: ['trade-compliance-lead'], timeLimitAt: null });
  });

  it('second approvers: always on a bank change and on duty $25,000 to $100,000', () => {
    const bank: CaseFacts = { ...DUTY, caseType: 'supplier-bank-change', stage: 'source', amount: undefined, category: undefined };
    expect(route(bank)).toMatchObject({ decidingRoleId: 'supplier-master-lead', secondApprover: 'controller', informedRoleIds: ['ap-lead'] });
    expect(route({ ...DUTY, amount: 60_000 })).toMatchObject({ decidingRoleId: 'controller', secondApprover: 'trade-compliance-lead' });
  });

  it('a $400,000 payment run asks for the CFO only when it holds a first payment to a changed bank account', () => {
    const run: CaseFacts = { ...DUTY, caseType: 'payment-run-release', stage: 'pay', amount: 400_000 };
    expect(route(run).secondApprover).toBeUndefined();
    expect(route({ ...run, holdsFirstPaymentToChangedBankAccount: true }).secondApprover).toBe('cfo');
    expect(route({ ...run, amount: 1_000_000.01 }).secondApprover).toBe('cfo');
    expect(route({ ...run, amount: 1_000_000 }).secondApprover).toBeUndefined();
  });

  it('a PO up to the buyer limit raises no case; above it the Procurement operations lead decides', () => {
    const po: CaseFacts = { ...DUTY, caseType: 'po-above-buyer-cap', stage: 'order', amount: 25_000 };
    expect(() => route(po)).toThrow(NoCaseRaisedError);
    expect(route({ ...po, amount: 25_000.01 }).decidingRoleId).toBe('procurement-operations-lead');
  });

  it('owner-decided cases go to the owner, or past the raiser and the role concerned (A2, section 8 K4)', () => {
    const change: CaseFacts = {
      ...DUTY, caseType: 'config-change', amount: undefined, concernsRoleId: 'ap-lead',
      raisedBy: { kind: 'person', id: 'morgan-ellis' },
    };
    expect(route(change)).toMatchObject({ decidingRoleId: 'controller', informedRoleIds: ['admin'] });
    expect(route({ ...change, concernsRoleId: 'cfo' }).decidingRoleId).toBe('controller');
    expect(route({ ...change, concernsRoleId: 'controller' }).decidingRoleId).toBe('cfo');
    // agent-move-up proposed by the owner (the Controller holder) goes to the role above.
    expect(route({ ...change, caseType: 'agent-move-up', raisedBy: { kind: 'person', id: 'claire-bennett' } }).decidingRoleId).toBe('cfo');
    expect(() => route({ ...change, concernsRoleId: undefined })).toThrow();
    expect(() => route({ ...change, concernsRoleId: 'controller', raiserRoleIds: ['cfo'] })).toThrow(NoValidDeciderError);
  });

  it('A4 and interim ruling Q1: no holder is flagged, by role and by entity', () => {
    const noPo: CaseFacts = { ...DUTY, caseType: 'invoice-without-po', amount: 4_000 };
    expect(route(noPo)).toMatchObject({ decidingRoleId: 'budget-owner', noHolder: 'No one holds Budget owner', roleAboveId: 'controller' });
    expect(route({ ...noPo, amount: 50_000.01 })).toMatchObject({ decidingRoleId: 'cfo' });
    expect(route({ ...noPo, amount: 50_000.01 }).noHolder).toBeUndefined();
    const sourcing: CaseFacts = { ...DUTY, caseType: 'sourcing-recommendation', stage: 'source', amount: 0, category: 'Packaging and indirect' };
    expect(route(sourcing).noHolder).toBeUndefined();
    expect(route({ ...sourcing, entity: OTHER_ENTITY }).noHolder).toBe('No one holds Category manager for this entity');
    expect(route({ ...sourcing, category: 'Logistics' }).noHolder).toBe('No one holds Category manager for this category');
  });

  it('a Category manager is informed only when the case names a category (A1)', () => {
    const activation: CaseFacts = { ...DUTY, caseType: 'supplier-activation', stage: 'source', amount: undefined };
    expect(route(activation).informedRoleIds).toEqual(['category-manager']);
    expect(route({ ...activation, category: undefined }).informedRoleIds).toEqual([]);
  });

  it('every case type has exactly one routing row', () => {
    for (const t of ALL_CASE_TYPES) expect(ROUTING_ROWS.filter((r) => r.caseType === t), t).toHaveLength(1);
  });
});

describe('queueFor() (K4)', () => {
  const pkgSourcing: OperationalCase = {
    ...POST_CYCLE_CASES.find((c) => c.id === 'S2P-6104')!,
    id: 'TEST-SR-PKG',
    caseType: 'sourcing-recommendation',
    category: 'Packaging and indirect',
    ...(() => {
      const r = route({ ...DUTY, caseType: 'sourcing-recommendation', stage: 'source', amount: 0, category: 'Packaging and indirect' });
      return { decidingRoleId: r.decidingRoleId, informedRoleIds: r.informedRoleIds, timeLimitAt: r.timeLimitAt };
    })(),
  };
  const semiSourcing: OperationalCase = { ...pkgSourcing, id: 'TEST-SR-SEMI', category: 'Semiconductors' };
  const cases = [...POST_CYCLE_CASES, pkgSourcing, semiSourcing];
  const ids = (xs: OperationalCase[]) => xs.map((c) => c.id);

  it('a Packaging and indirect sourcing case is for Leila Haddad, not Hannah Brooks, and the other way round', () => {
    expect(ids(queueFor({ id: 'leila-haddad' }, cases).toDecide)).toContain('TEST-SR-PKG');
    expect(ids(queueFor({ id: 'leila-haddad' }, cases).toDecide)).not.toContain('TEST-SR-SEMI');
    expect(ids(queueFor({ id: 'hannah-brooks' }, cases).toDecide)).toContain('TEST-SR-SEMI');
    const hannah = queueFor({ id: 'hannah-brooks' }, cases);
    expect([...hannah.toDecide, ...hannah.information, ...hannah.readOnly].map((c) => c.id)).not.toContain('TEST-SR-PKG');
  });

  it('Owen Carter is informed on sourcing recommendations and, as the role above, may take one over (Q4)', () => {
    const owen = queueFor({ id: 'owen-carter' }, cases);
    expect(ids(owen.information)).toEqual(expect.arrayContaining(['TEST-SR-PKG', 'TEST-SR-SEMI']));
    expect(can({ id: 'owen-carter' }, 'case.takeover', caseResource(pkgSourcing)).allowed).toBe(true);
  });

  it('Elena Marsh sees every open case read-only and decides none of them', () => {
    const elena = queueFor({ id: 'elena-marsh' }, POST_CYCLE_CASES);
    const open = POST_CYCLE_CASES.filter((c) => c.status === 'Needs a person' && c.listed !== false);
    expect(elena.toDecide).toEqual([]);
    expect(ids(elena.readOnly).sort()).toEqual(ids(open).sort());
    // She decides CFO rows and escalations.
    const bigDuty = { ...open[0], id: 'TEST-DUTY-CFO', ...route({ ...DUTY, amount: 150_000 }), secondApproval: undefined };
    expect(ids(queueFor({ id: 'elena-marsh' }, [bigDuty]).toDecide)).toEqual(['TEST-DUTY-CFO']);
  });

  it('Morgan Ellis has an empty "to decide" list', () => {
    expect(queueFor({ id: 'morgan-ellis' }, cases).toDecide).toEqual([]);
  });

  it('the $10,500 duty correction is decided by the Trade compliance lead: in Priya Raman\'s queue only', () => {
    for (const p of PEOPLE) {
      const mine = ids(queueFor(p, POST_CYCLE_CASES).toDecide).includes('S2P-6105');
      expect(mine, p.id).toBe(p.id === 'priya-raman');
    }
  });

  // Access spec section 10: Claire Bennett decides the Supervisor incident S2P-6103; the badge is
  // decisions plus requests (Tom Gallagher's dock receipt, Morgan Ellis's "Budget owner has no holder").
  it('for each persona, the Inbox list and Home count are the toDecide list, and the badge adds the requests', () => {
    const expected: Record<string, number> = { 'priya-raman': 1, 'rafael-costa': 2, 'owen-carter': 1, 'claire-bennett': 1 };
    const expectedRequests: Record<string, number> = { 'tom-gallagher': 1, 'morgan-ellis': 1 };
    for (const p of PEOPLE) {
      const q = queueFor(p, POST_CYCLE_CASES);
      const inbox = getDecisionsForUser({ currentUser: p, cycleRan: true, cases: POST_CYCLE_CASES });
      expect(ids(inbox), p.id).toEqual(ids(q.toDecide));
      expect(q.toDecide.length, p.id).toBe(expected[p.id] ?? 0);
      expect(q.requests.length, p.id).toBe(expectedRequests[p.id] ?? 0);
      expect(badgeCount(q), p.id).toBe(q.toDecide.length + q.requests.length);
      // No case is in two parts of a queue.
      const all = [...q.toDecide, ...q.information, ...q.readOnly].map((c) => c.id);
      expect(new Set(all).size, p.id).toBe(all.length);
      // Everything in the queue is a case the person may open; what waits for a person is counted on the Cases badge.
      const visible = casesVisibleTo(p, POST_CYCLE_CASES, 'source-to-pay');
      for (const id of all) expect(visible.some((c) => c.id === id), `${p.id} ${id}`).toBe(true);
      const waiting = [...q.toDecide, ...q.information, ...q.readOnly].filter((c) => c.status === 'Needs a person');
      expect(waiting.length, p.id).toBe(countNeedsAPerson(visible, 'source-to-pay'));
    }
  });
});
