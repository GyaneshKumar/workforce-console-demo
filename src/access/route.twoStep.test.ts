import { describe, expect, it } from 'vitest';
import { NORVIK_US } from '../data/access/assignments';
import { AUTHORITY_ROWS } from '../data/access/authority';
import { ROLES } from '../data/access/roles';
import type { RoleId } from '../types/access';
import { route, type CaseFacts } from './route';

// Kiran 14.7 (R7): a two-step decision never resolves both steps to one person. route() blocks and
// names the role to fill; single-step no-holder routing (S2P-0005 to the Controller, the top role
// to the sponsor) is unchanged.

const ALL_BUT = (...left: RoleId[]): RoleId[] => ROLES.map((r) => r.id).filter((r) => !left.includes(r));

/** The approval policy: Admin loads, Controller reviews, the owner of Controller (CFO) approves. */
const POLICY: CaseFacts = {
  caseType: 'config-change', stage: 'need', entity: NORVIK_US, raisedAt: '2026-06-05T09:20',
  raisedBy: { kind: 'person', id: 'morgan-ellis' }, raiserRoleIds: ['admin'], concernsRoleId: 'controller', reviewRoleId: 'controller',
};

describe('route(): a two-step decision is never one person (Kiran 14.7)', () => {
  it('nobody holds Controller: the review would escalate to the CFO who approves, so it blocks and names Controller', () => {
    const r = route({ ...POLICY, heldRoleIds: ALL_BUT('controller') });
    expect(r.decidingRoleId).toBe('cfo');
    expect(r.reviewRoleId).toBe('controller');
    expect(r.twoStepBlock).toEqual({ roleId: 'controller', line: 'Nobody holds Controller.' });
  });

  it('someone holds Controller: review and approval are two people, no block', () => {
    expect(route({ ...POLICY, heldRoleIds: ALL_BUT() }).twoStepBlock).toBeUndefined();
    expect(route({ ...POLICY, heldRoleIds: ALL_BUT(), heldBy: { controller: ['Grace Lindqvist'], cfo: ['Elena Marsh'] } }).twoStepBlock).toBeUndefined();
  });

  it('with holders given: one person holding both roles blocks; a second holder of either role clears it', () => {
    const one = route({ ...POLICY, heldRoleIds: ALL_BUT(), heldBy: { controller: ['Elena Marsh'], cfo: ['Elena Marsh'] } });
    expect(one.twoStepBlock).toEqual({ roleId: 'controller', line: 'Elena Marsh holds both Controller and CFO: nobody else holds Controller.' });
    expect(route({ ...POLICY, heldRoleIds: ALL_BUT(), heldBy: { controller: ['Elena Marsh', 'Grace Lindqvist'], cfo: ['Elena Marsh'] } }).twoStepBlock).toBeUndefined();
  });

  it('the general form: a decider and second approver that resolve to one role block (go-live without a Controller)', () => {
    const goLive: CaseFacts = { caseType: 'go-live', stage: 'invoice', entity: NORVIK_US, raisedAt: '2026-06-10T10:00', raisedBy: { kind: 'person', id: 'morgan-ellis' } };
    expect(route({ ...goLive, heldRoleIds: ALL_BUT() }).twoStepBlock).toBeUndefined();
    expect(route({ ...goLive, heldRoleIds: ALL_BUT('controller') }).twoStepBlock).toEqual({ roleId: 'controller', line: 'Nobody holds Controller.' });
  });

  it('single-step no-holder paths are still allowed: S2P-0005 goes to the Controller for a missing Budget owner; the top role goes to the sponsor', () => {
    const noPo: CaseFacts = {
      caseType: 'invoice-without-po', stage: 'invoice', amount: 4_000, entity: NORVIK_US, raisedAt: '2026-06-15T08:00',
      raisedBy: { kind: 'digital', id: 'emp-exceptions-analyst', runningUnderRoleId: 'ap-lead' },
    };
    const r = route({ ...noPo, heldRoleIds: ALL_BUT('budget-owner') });
    expect(r).toMatchObject({ decidingRoleId: 'budget-owner', escalatedToRoleId: 'controller' });
    expect(r.twoStepBlock).toBeUndefined();
    // The top role is never empty in set-up: an access request about the CFO is decided by the sponsor's role.
    const top = route({ ...POLICY, reviewRoleId: undefined, caseType: 'access-request', concernsRoleId: 'ap-lead', sponsorDecides: true });
    expect(top.decidingRoleId).toBe('cfo');
    expect(top.twoStepBlock).toBeUndefined();
  });

  it('the sample organisation (seeded holders): no two-step authority row blocks', () => {
    for (const row of AUTHORITY_ROWS.filter((a) => a.secondApproverRoleId && a.decidingRoleId !== 'owner-of-role-concerned' && a.decidingRoleId !== 'digital-employee')) {
      const facts: CaseFacts = {
        caseType: row.caseType, stage: 'invoice', amount: row.min + 1, entity: NORVIK_US, raisedAt: '2026-11-17T08:00', category: 'Semiconductors',
        raisedBy: { kind: 'person', id: 'morgan-ellis' }, holdsFirstPaymentToChangedBankAccount: true,
      };
      expect(route(facts).twoStepBlock, `${row.caseType} ${row.min}`).toBeUndefined();
    }
  });
});
