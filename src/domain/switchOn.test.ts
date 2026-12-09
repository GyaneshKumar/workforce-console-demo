import { describe, expect, it } from 'vitest';
import { NORVIK_US } from '../data/access/assignments';
import { NoCaseRaisedError } from '../data/access/authority';
import { badgeCount, queueFor } from '../access/queue';
import { route, type CaseFacts } from '../access/route';
import { getCaseDetail } from '../data/caseDetails';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { SWITCH_ON_CASES } from '../data/switchOnCases';
import type { OperationalCase } from '../types/console';
import { countNeedsAPerson } from '../utils/caseCounts';
import { caseTypeDef } from './decide';
import { claim, decideCase, type LifecycleResult } from './caseLifecycle';
import { caseTypeChoices, caseTypeState } from '../utils/caseView';
import type { AccessPerson } from '../access/can';
import { isSwitchedOn, switchOnMoreDigitalEmployees } from './switchOn';

const NOW = '2026-11-17T11:30';
const leila = { id: 'leila-haddad' };
const nadia = { id: 'nadia-reyes' };
const owen = { id: 'owen-carter' };
const claire = { id: 'claire-bennett' };
const elena = { id: 'elena-marsh' };
const hannah = { id: 'hannah-brooks' };

function ok(r: LifecycleResult): Extract<LifecycleResult, { ok: true }> {
  if (!r.ok) throw new Error(r.why);
  return r;
}
const byId = (cases: readonly OperationalCase[], id: string) => {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`${id} missing`);
  return c;
};

function switched(cases: readonly OperationalCase[] = POST_CYCLE_CASES) {
  const r = switchOnMoreDigitalEmployees({ cases, now: NOW });
  if (!r.ok) throw new Error(r.why);
  return r;
}

/** The opening state with S2P-6109 approved by both approvers. */
function bankChangeApproved(): OperationalCase[] {
  const rafael = { id: 'rafael-costa' };
  const claimed = ok(claim(POST_CYCLE_CASES, 'S2P-6109', rafael, NOW, PEOPLE)).cases;
  const first = ok(decideCase(claimed, 'S2P-6109', rafael, 'confirm-call-back-and-approve', '', NOW, PEOPLE, {
    callBack: { spokeTo: 'Dana Wu, accounts', time: '11:20' },
  })).cases;
  const second = ok(decideCase(ok(claim(first, 'S2P-6109', claire, NOW, PEOPLE)).cases, 'S2P-6109', claire, 'approve-bank-change', '', NOW, PEOPLE));
  expect(byId(second.cases, 'S2P-6109').status).toBe('Resolved');
  return second.cases;
}

describe('D2: draft-po-confirmation through route()', () => {
  const draft: CaseFacts = {
    caseType: 'draft-po-confirmation', stage: 'order', amount: 21_460, entity: NORVIK_US, raisedAt: NOW,
    raisedBy: { kind: 'digital', id: 'emp-buying-assistant', runningUnderRoleId: 'buyer' },
  };
  it('gives the Buyer at $21,460, informs the Procurement operations lead, and refuses it at $27,300', () => {
    expect(route(draft)).toMatchObject({ decidingRoleId: 'buyer', informedRoleIds: ['procurement-operations-lead'] });
    expect(route(draft).secondApprover).toBeUndefined();
    expect(() => route({ ...draft, amount: 27_300 })).toThrow(NoCaseRaisedError);
  });
});

describe('D2: the four seeded cases (not in the opening state)', () => {
  it('are not in the opening list, and the opening counts do not change', () => {
    const ids = SWITCH_ON_CASES.map((c) => c.id);
    expect(ids).toEqual(['S2P-6121', 'S2P-6122', 'S2P-6123', 'S2P-6124']);
    expect(POST_CYCLE_CASES.some((c) => ids.includes(c.id))).toBe(false);
    expect(isSwitchedOn(POST_CYCLE_CASES)).toBe(false);
  });

  it('route to the role holders of sections 4.1 to 4.3, each with a 24-hour limit', () => {
    const cases = switched().cases;
    expect(byId(cases, 'S2P-6121')).toMatchObject({ decidingRoleId: 'category-manager', category: 'Packaging and indirect', informedRoleIds: ['procurement-operations-lead'] });
    expect(byId(cases, 'S2P-6122').decidingRoleId).toBe('buyer');
    expect(byId(cases, 'S2P-6123').decidingRoleId).toBe('procurement-operations-lead');
    expect(byId(cases, 'S2P-6124')).toMatchObject({ decidingRoleId: 'controller', informedRoleIds: ['ap-lead'] });
    for (const id of ['S2P-6121', 'S2P-6122', 'S2P-6123', 'S2P-6124']) expect(byId(cases, id).timeLimitAt).toBe('2026-11-18T11:30');
  });

  it('S2P-6121 goes to Leila Haddad, whose scope covers Packaging and indirect, and not to Hannah Brooks', () => {
    const cases = switched().cases;
    expect(queueFor(leila, cases, NOW).toDecide.map((c) => c.id)).toContain('S2P-6121');
    expect(queueFor(hannah, cases, NOW).toDecide.map((c) => c.id)).not.toContain('S2P-6121');
  });

  it('badges rise by one for Leila Haddad, Nadia Reyes, Owen Carter and Claire Bennett', () => {
    const cases = switched().cases;
    for (const p of [leila, nadia, owen, claire]) {
      expect(badgeCount(queueFor(p, cases, NOW))).toBe(badgeCount(queueFor(p, POST_CYCLE_CASES, NOW)) + 1);
    }
    expect(badgeCount(queueFor(elena, cases, NOW))).toBe(badgeCount(queueFor(elena, POST_CYCLE_CASES, NOW)));
    expect(countNeedsAPerson(cases, 'source-to-pay')).toBe(countNeedsAPerson(POST_CYCLE_CASES, 'source-to-pay') + 4);
  });

  it('refuses a second switch-on', () => {
    expect(switchOnMoreDigitalEmployees({ cases: switched().cases, now: NOW })).toEqual({
      ok: false,
      why: 'Switched on. Reset the demo to switch them off.',
    });
  });

  it('S2P-6124 has the CFO as second approver only in the changed-bank-account variant', () => {
    const open = byId(switched().cases, 'S2P-6124');
    expect(open.secondApproval).toBeUndefined();
    expect(open.title).toBe("Approve Friday's payment proposal: 183 invoices, $594,160?");
    expect(getCaseDetail('S2P-6124', open)?.checks?.rows[1]).toEqual({ text: '3 invoices held · Orrin Plastics · $18,240 · bank change S2P-6109 is open', tone: 'amber' });

    const changed = byId(switched(bankChangeApproved()).cases, 'S2P-6124');
    expect(changed.secondApproval?.roleId).toBe('cfo');
    expect(changed.title).toBe("Approve Friday's payment proposal: 186 invoices, $612,400?");
    const rows = getCaseDetail('S2P-6124', changed)?.checks?.rows.map((r) => r.text) ?? [];
    expect(rows).toContain('1 first payment to a changed bank account · Orrin Plastics · $18,240');
    expect(rows.some((t) => t.includes('held'))).toBe(false);
  });

  it('the case pages read section 4: S2P-6123 shows the unit price with cents, S2P-6122 the held draft', () => {
    const cases = switched().cases;
    expect(getCaseDetail('S2P-6123', byId(cases, 'S2P-6123'))?.checks?.rows[0].text).toBe(
      'PO-4517 · Marlow Industrial Supply · 2,100 × NVK-HS-0420 heat sinks at $13.00 · $27,300',
    );
    expect(getCaseDetail('S2P-6122', byId(cases, 'S2P-6122'))?.checks?.rows[3]).toEqual({
      text: 'PO-4514 · Orrin Plastics · $3,120 · price matches the agreement · held: a bank change for this supplier is open (S2P-6109)',
      tone: 'amber',
    });
    expect(getCaseDetail('S2P-6121')?.checks?.rows[0]).toEqual({
      text: "Halden Packaging · $184,000 a year · 5% below today's price · 10-day lead time · 98% on-time last year",
      tone: 'ok',
    });
  });
});

/** Decide as a person who first takes the case (K5). */
function take(cases: readonly OperationalCase[], id: string, p: AccessPerson, outcome: string, reason: string): LifecycleResult {
  const claimed = claim(cases, id, p, NOW, PEOPLE);
  return decideCase(claimed.ok ? claimed.cases : cases, id, p, outcome, reason, NOW, PEOPLE);
}

describe('D2: outcomes, result states and reason rules', () => {
  const cases = switched().cases;

  it('outcome labels and the reason rule: required on every reject and send-back', () => {
    const labels = (id: string) => {
      const def = caseTypeDef(byId(cases, id).caseType);
      if (!def) throw new Error(`${id} has no outcomes`);
      return caseTypeChoices(def, caseTypeState(byId(cases, id)));
    };
    expect(labels('S2P-6121').map((c) => c.label)).toEqual(['Award to Halden Packaging', 'Send back for another quote', 'Reject the recommendation']);
    expect(labels('S2P-6122').map((c) => c.label)).toEqual(['Confirm and issue', 'Send back to change', 'Reject the drafts']);
    expect(labels('S2P-6124').map((c) => c.label)).toEqual(['Approve the proposal', 'Reject the proposal']);
    for (const t of ['sourcing-recommendation', 'draft-po-confirmation', 'payment-run-release'] as const) {
      for (const o of caseTypeDef(t)?.outcomes ?? []) expect(o.reasonRequired).toBe(o.kind !== 'carry-out');
    }
    expect(take(cases, 'S2P-6121', leila, 'reject-recommendation', ' ').ok).toBe(false);
    expect(take(cases, 'S2P-6122', nadia, 'send-back-to-change', '').ok).toBe(false);
    expect(take(cases, 'S2P-6124', claire, 'reject-proposal', '').ok).toBe(false);
  });

  it('S2P-6121: award resolves, send back and reject need a reason', () => {
    expect(byId(ok(take(cases, 'S2P-6121', leila, 'award', '')).cases, 'S2P-6121').status).toBe('Resolved');
    expect(byId(ok(take(cases, 'S2P-6121', leila, 'send-back-for-quote', 'One more quote.')).cases, 'S2P-6121').status).toBe('Sent back');
    expect(byId(ok(take(cases, 'S2P-6121', leila, 'reject-recommendation', 'Keep today.')).cases, 'S2P-6121').status).toBe('Returned');
  });

  it('S2P-6122: Nadia Reyes confirms; PO-4514 stays held while S2P-6109 is open; she cannot decide S2P-6123', () => {
    const r = ok(take(cases, 'S2P-6122', nadia, 'confirm-and-issue', ''));
    const c = byId(r.cases, 'S2P-6122');
    expect(c.status).toBe('Resolved');
    expect(c.addedActivity?.some((l) => l.text.startsWith('PO-4514 stays held while S2P-6109'))).toBe(true);
    expect(byId(ok(take(cases, 'S2P-6122', nadia, 'send-back-to-change', 'Wrong date.')).cases, 'S2P-6122').status).toBe('Sent back');
    expect(byId(ok(take(cases, 'S2P-6122', nadia, 'reject-drafts', 'Order by hand.')).cases, 'S2P-6122').status).toBe('Returned');
    expect(take(cases, 'S2P-6123', nadia, 'approve-purchase-order', '').ok).toBe(false);
  });

  it('S2P-6122 after the bank change is approved: no hold line', () => {
    const after = switched(bankChangeApproved()).cases;
    const c = byId(ok(take(after, 'S2P-6122', nadia, 'confirm-and-issue', '')).cases, 'S2P-6122');
    expect(c.addedActivity?.some((l) => l.text.includes('stays held'))).toBe(false);
  });

  it('S2P-6123: Owen Carter approves; send back returns it to the Buying assistant and Nadia Reyes', () => {
    expect(byId(ok(take(cases, 'S2P-6123', owen, 'approve-purchase-order', '')).cases, 'S2P-6123').status).toBe('Resolved');
    const back = byId(ok(take(cases, 'S2P-6123', owen, 'send-back-to-buyer', 'Split delivery.')).cases, 'S2P-6123');
    expect(back.status).toBe('Sent back');
    expect(back.addedActivity?.some((l) => l.text.includes('asked the Buying assistant and Nadia Reyes to change PO-4517'))).toBe(true);
  });

  it('S2P-6124: Claire Bennett approves and it resolves with the section 7 Activity line; reject returns it', () => {
    const c = byId(ok(take(cases, 'S2P-6124', claire, 'approve-proposal', '')).cases, 'S2P-6124');
    expect(c.status).toBe('Resolved');
    expect(c.addedActivity?.some((l) => l.text === "approved Friday's payment proposal: 183 invoices, $594,160.")).toBe(true);
    expect(byId(ok(take(cases, 'S2P-6124', claire, 'reject-proposal', 'Hold the discount.')).cases, 'S2P-6124').status).toBe('Returned');
    expect(take(cases, 'S2P-6124', owen, 'approve-proposal', '').ok).toBe(false);
  });

  it('S2P-6124 changed variant: Claire Bennett gives the first approval, then the CFO', () => {
    const after = switched(bankChangeApproved()).cases;
    const first = byId(ok(take(after, 'S2P-6124', claire, 'approve-proposal', '')).cases, 'S2P-6124');
    expect(first.status).toBe('Needs a person');
    expect(first.decidingRoleId).toBe('cfo');
  });
});
