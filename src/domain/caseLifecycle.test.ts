import { describe, expect, it } from 'vitest';
import { can, type AccessPerson } from '../access/can';
import { claimGate, decisionGate, mayTakeOver, outsideOwnRow, takeOverGate } from '../access/decision';
import { addWorkingDaysIso, escalationTarget, route } from '../access/route';
import { NORVIK_US } from '../data/access/assignments';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { caseAccessResource, casesToDecideFor } from '../data/s2pCases';
import type { RoleAssignment } from '../types/access';
import type { OperationalCase } from '../types/console';
import {
  advanceTo,
  claim,
  decideCase,
  decisionLogEvent,
  lifecycleLogEntries,
  release,
  takeOver,
  type LifecycleResult,
} from './caseLifecycle';

const NOW = '2026-11-17T11:30';
const priya = { id: 'priya-raman' };
const claire = { id: 'claire-bennett' };
const elena = { id: 'elena-marsh' };
const rafael = { id: 'rafael-costa' };
const owen = { id: 'owen-carter' };
const nadia = { id: 'nadia-reyes' };
const morgan = { id: 'morgan-ellis' };
const ingrid = { id: 'ingrid-larsen' };

/** A second holder of a role, for take-over and cover cases the seed does not hold. */
function holder(id: string, roleId: RoleAssignment['roleId'], cover = false): AccessPerson {
  return {
    id,
    borrowedAssignments: [
      { personId: id, roleId, scope: { stages: 'all', categories: 'all', entities: [NORVIK_US] }, source: 'directory', ...(cover ? { cover } : {}) },
    ],
  };
}

const byId = (cases: readonly OperationalCase[], id: string) => {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`${id} missing`);
  return c;
};

function ok(r: LifecycleResult): Extract<LifecycleResult, { ok: true }> {
  if (!r.ok) throw new Error(r.why);
  return r;
}

/** S2P-6105 released by Priya, so it is unclaimed. */
const dutyUnclaimed = () => ok(release(POST_CYCLE_CASES, 'S2P-6105', priya, NOW, PEOPLE)).cases;

describe('K5: Take this case and Release', () => {
  it('Rafael Costa takes the unclaimed bank change; the log names him and his role', () => {
    const r = ok(claim(POST_CYCLE_CASES, 'S2P-6109', rafael, NOW, PEOPLE));
    expect(byId(r.cases, 'S2P-6109').claimedBy).toEqual({ personId: 'rafael-costa', at: '11:30' });
    expect(r.events.map((e) => e.logEvent)).toEqual(['Rafael Costa (Supplier master lead) took S2P-6109.']);
    expect(byId(r.cases, 'S2P-6109').status).toBe('Needs a person');
  });
  it('refuses a claim on a case already taken, and by a person outside the role', () => {
    expect(claim(POST_CYCLE_CASES, 'S2P-6105', priya, NOW, PEOPLE)).toEqual({ ok: false, why: 'You have already taken this case.' });
    const r = claim(POST_CYCLE_CASES, 'S2P-6109', elena, NOW, PEOPLE);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.why).toMatch(/read-only/);
  });
  it('Admin and Auditor can never take a case', () => {
    expect(claimGate(morgan, byId(POST_CYCLE_CASES, 'S2P-6109')).ok).toBe(false);
    expect(claimGate(ingrid, byId(POST_CYCLE_CASES, 'S2P-6109')).ok).toBe(false);
  });
  it('Priya releases the duty case; only the claimer may release', () => {
    expect(release(POST_CYCLE_CASES, 'S2P-6105', claire, NOW, PEOPLE)).toEqual({
      ok: false,
      why: 'Only the person who took this case can release it.',
    });
    const r = ok(release(POST_CYCLE_CASES, 'S2P-6105', priya, NOW, PEOPLE));
    expect(byId(r.cases, 'S2P-6105').claimedBy).toBeUndefined();
    expect(r.events[0].logEvent).toBe('Priya Raman (Trade compliance lead) released S2P-6105.');
    expect(byId(r.cases, 'S2P-6105').addedActivity?.[0]).toMatchObject({ at: '11:30', text: 'released this case.' });
  });
});

describe('K5: decide() refusals, each with a plain reason', () => {
  it('refuses the wrong persona', () => {
    const r = decideCase(POST_CYCLE_CASES, 'S2P-6105', owen, 'wait-for-evidence', 'x', NOW, PEOPLE);
    expect(r).toEqual({ ok: false, why: 'This is outside your scope.' });
    const cfo = decideCase(POST_CYCLE_CASES, 'S2P-6105', elena, 'wait-for-evidence', 'x', NOW, PEOPLE);
    expect(!cfo.ok && cfo.why).toMatch(/The CFO sees this case read-only/);
  });
  it('refuses the raiser (R7): Nadia Reyes raised S2P-3102, even when she held the deciding role', () => {
    const nadiaAsOpsLead: AccessPerson = {
      id: 'nadia-reyes',
      borrowedAssignments: [
        { personId: 'nadia-reyes', roleId: 'procurement-operations-lead', scope: { stages: 'all', categories: 'all', entities: [NORVIK_US] }, source: 'exception' },
      ],
    };
    const c = byId(POST_CYCLE_CASES, 'S2P-3102');
    expect(can(nadiaAsOpsLead, 'case.decide', caseAccessResource(c))).toEqual({
      allowed: false,
      reason: 'You raised this case, so another person must decide this case.',
    });
    expect(can(nadia, 'case.decide', caseAccessResource(c)).allowed).toBe(false);
  });
  it('refuses the preparer (R7)', () => {
    const cases = POST_CYCLE_CASES.map((c) => (c.id === 'S2P-3102' ? { ...c, preparedByPersonId: 'owen-carter' } : c));
    const r = decideCase(cases, 'S2P-3102', owen, 'approve-purchase-order', '', NOW, PEOPLE);
    expect(r).toEqual({ ok: false, why: 'You prepared this case, so another person must decide this case.' });
  });
  it('refuses a decision without a claim', () => {
    expect(decideCase(dutyUnclaimed(), 'S2P-6105', priya, 'wait-for-evidence', 'x', NOW, PEOPLE)).toEqual({
      ok: false,
      why: 'Take this case before you decide it.',
    });
  });
  it('refuses a decision on a case another holder has taken', () => {
    const second = holder('second-tcl', 'trade-compliance-lead');
    expect(decideCase(POST_CYCLE_CASES, 'S2P-6105', second, 'wait-for-evidence', 'x', NOW, PEOPLE)).toEqual({
      ok: false,
      why: 'Another person has taken this case. Only they can decide it while it is claimed.',
    });
  });
  it('refuses Reject and Send back without a reason', () => {
    expect(decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'reject-purchase-order', '  ', NOW, PEOPLE)).toEqual({ ok: false, why: 'Give a reason to reject the purchase order.' });
    expect(decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'send-back-to-buyer', '', NOW, PEOPLE)).toEqual({ ok: false, why: 'Give a reason to send back to the buyer.' });
    expect(decideCase(POST_CYCLE_CASES, 'S2P-6105', priya, 'accept-declared-origin', '', NOW, PEOPLE).ok).toBe(false);
  });
  it('refuses an outcome the routing table does not give the case type', () => {
    const cases = POST_CYCLE_CASES.map((c) =>
      c.id === 'S2P-3102' ? { ...c, caseType: 'duplicate-invoice' as const } : c,
    );
    expect(decideCase(cases, 'S2P-3102', owen, 'send-back-to-buyer', 'x', NOW, PEOPLE)).toEqual({
      ok: false,
      why: 'This outcome does not belong to this case.',
    });
  });
});

describe('K5: three outcomes with the statuses of R6, and the real actor in the log', () => {
  it('Approve the purchase order: Resolved (section 4.6); the log names Owen Carter and his role', () => {
    const r = ok(decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'approve-purchase-order', '', NOW, PEOPLE));
    expect(byId(r.cases, 'S2P-3102').status).toBe('Resolved');
    expect(r.events[0].logEvent).toBe('Owen Carter (Procurement operations lead) approved the purchase order on S2P-3102. Outcome: PO-4502 is issued to Corvane Electronics for $31,800.');
    expect(r.events[0].actor).toEqual({ kind: 'person', personId: 'owen-carter', roleId: 'procurement-operations-lead' });
  });
  it('Reject: Returned in the lifecycle, Resolved on screen and in Logs, never approved', () => {
    const r = ok(decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'reject-purchase-order', 'No agreed price.', NOW, PEOPLE));
    const c = byId(r.cases, 'S2P-3102');
    expect(c.status).toBe('Returned');
    expect(r.events[0]).toMatchObject({ outcome: 'Resolved', logEvent: 'Owen Carter (Procurement operations lead) rejected the purchase order on S2P-3102. Reason: No agreed price. Outcome: PO-4502 is cancelled and the requester is told.' });
  });
  it('Send back: Sent back with five working days, then back in the same role queue with a fresh limit', () => {
    const r = ok(decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'send-back-to-buyer', 'Quote missing.', NOW, PEOPLE));
    const sent = byId(r.cases, 'S2P-3102');
    expect(sent.status).toBe('Sent back');
    expect(sent.returnsAt).toBe('2026-11-24T11:30');
    expect(casesToDecideFor(owen, r.cases).map((c) => c.id)).not.toContain('S2P-3102');
    // Four days on: still away. Seven days on (five working days): back with the same role.
    expect(byId(advanceTo(r.cases, '2026-11-21T11:30', PEOPLE).cases, 'S2P-3102').status).toBe('Sent back');
    const back = advanceTo(r.cases, '2026-11-24T11:30', PEOPLE);
    const returned = byId(back.cases, 'S2P-3102');
    expect(returned.status).toBe('Needs a person');
    expect(returned.timeLimitAt).toBe('2026-11-25T11:30');
    expect(returned.escalatedToRoleId).toBeUndefined();
    expect(back.events.filter((e) => e.caseId === 'S2P-3102').map((e) => e.logEvent)).toEqual([
      'S2P-3102 came back to the Procurement operations lead after 5 working days waiting on others. New time limit Wed 25 Nov 11:30.',
    ]);
    expect(casesToDecideFor(owen, back.cases).map((c) => c.id)).toContain('S2P-3102');
  });
  it('the duty case writes its own choice in the log line', () => {
    const r = ok(decideCase(POST_CYCLE_CASES, 'S2P-6105', priya, 'wait-for-evidence', 'Chasing Tembusu.', NOW, PEOPLE));
    expect(r.events[0].logEvent).toBe(
      'Priya Raman (Trade compliance lead) chose to wait for origin evidence on S2P-6105. Reason: Chasing Tembusu. Outcome: The analyst chases Tembusu for the origin evidence. The case comes back when it arrives, or after five working days.',
    );
  });
  it('Logs rows name the person and the role, and never say that one acts for another', () => {
    const r = ok(decideCase(POST_CYCLE_CASES, 'S2P-3102', owen, 'approve-purchase-order', '', NOW, PEOPLE));
    const rows = lifecycleLogEntries(r.events, r.cases, PEOPLE, (id) => id, 'log-test');
    // Newest first: the PO issued (the system's line), then Owen Carter's decision.
    expect(rows.map((row) => row.actorType)).toEqual(['System', 'Person']);
    expect(rows[1]).toMatchObject({ actor: 'Owen Carter', actorRole: 'Procurement operations lead', actorType: 'Person', timestamp: '11:30:00' });
    expect(JSON.stringify(rows)).not.toMatch(/on\s+behalf\s+of/i);
  });
});

describe('K5, section 8 K6: take-over', () => {
  it('a second holder of the role takes over a claimed case with a reason; the log says "taken over by"', () => {
    const second = holder('second-tcl', 'trade-compliance-lead');
    expect(takeOverGate(second, byId(POST_CYCLE_CASES, 'S2P-6105'), ' ')).toEqual({ ok: false, why: 'Give a reason to take over this case.' });
    const r = ok(takeOver(POST_CYCLE_CASES, 'S2P-6105', second, 'Priya is out today.', NOW, PEOPLE));
    const c = byId(r.cases, 'S2P-6105');
    expect(c.claimedBy?.personId).toBe('second-tcl');
    expect(c.escalatedToRoleId).toBeUndefined();
    expect(r.events[0].logEvent).toBe('S2P-6105 taken over by second-tcl (Trade compliance lead) from Priya Raman. Reason: Priya is out today.');
    expect(r.events[0].logEvent).not.toMatch(/escalated to/);
  });
  it('a holder of the same role cannot take over an unclaimed case: they take it', () => {
    const second = holder('second-tcl', 'trade-compliance-lead');
    expect(takeOverGate(second, byId(dutyUnclaimed(), 'S2P-6105'), 'x')).toEqual({ ok: false, why: 'Nobody has taken this case yet. Take it instead.' });
  });
  it('the Controller (role above) takes over before the time limit; the first role keeps read-only view', () => {
    expect(mayTakeOver(claire, byId(POST_CYCLE_CASES, 'S2P-6105'))).toBe(true);
    const r = ok(takeOver(POST_CYCLE_CASES, 'S2P-6105', claire, 'Needed before Friday.', NOW, PEOPLE));
    const c = byId(r.cases, 'S2P-6105');
    expect(c).toMatchObject({ escalatedToRoleId: 'controller', escalatedBecause: 'take-over', claimedBy: { personId: 'claire-bennett' } });
    expect(r.events[0].logEvent).toBe(
      'S2P-6105 taken over by Claire Bennett (Controller) from the Trade compliance lead. Reason: Needed before Friday.',
    );
    expect(can(priya, 'case.view', caseAccessResource(c)).allowed).toBe(true);
    expect(can(priya, 'case.decide', caseAccessResource(c)).allowed).toBe(false);
    expect(mayTakeOver(priya, c)).toBe(false);
  });
  it('after a take-over, Approve needs a reason too, and the log reads "Decided by ..., taken over from ..."', () => {
    const taken = ok(takeOver(POST_CYCLE_CASES, 'S2P-3102', claire, 'Owen is away.', NOW, PEOPLE)).cases;
    expect(outsideOwnRow(claire, byId(taken, 'S2P-3102'))).toEqual({ because: 'take-over', fromRoleId: 'procurement-operations-lead' });
    expect(decideCase(taken, 'S2P-3102', claire, 'approve-purchase-order', '', NOW, PEOPLE)).toEqual({
      ok: false,
      why: 'Give a reason: it was taken over from the Procurement operations lead.',
    });
    const r = ok(decideCase(taken, 'S2P-3102', claire, 'approve-purchase-order', 'Price agreed in the contract.', NOW, PEOPLE));
    expect(r.events[0].logEvent).toBe(
      'Decided by Claire Bennett (Controller), taken over from Procurement operations lead: approved the purchase order on S2P-3102. Reason: Price agreed in the contract. Outcome: PO-4502 is issued to Corvane Electronics for $31,800.',
    );
  });
  it('a cover holder must give a reason on Approve', () => {
    const cover = holder('cover-pol', 'procurement-operations-lead', true);
    const taken = ok(takeOver(POST_CYCLE_CASES, 'S2P-3102', cover, 'Owen is away.', NOW, PEOPLE)).cases;
    expect(decisionGate(cover, byId(taken, 'S2P-3102'), '')).toEqual({
      ok: false,
      why: 'Give a reason: you decide as cover for the Procurement operations lead.',
    });
  });
});

describe('K6: time limit and escalation (demo clock)', () => {
  it('an unclaimed and a claimed case both move to the role above when the limit passes', () => {
    const r = advanceTo(POST_CYCLE_CASES, '2026-11-18T11:30', PEOPLE);
    const bank = byId(r.cases, 'S2P-6109'); // unclaimed, Supplier master lead, limit 07:30
    const duty = byId(r.cases, 'S2P-6105'); // claimed by Priya, limit 08:22
    expect(bank).toMatchObject({ escalatedToRoleId: 'controller', escalatedBecause: 'time-limit', timeLimitAt: '2026-11-19T07:30' });
    expect(duty).toMatchObject({ escalatedToRoleId: 'controller', escalatedBecause: 'time-limit' });
    expect(duty.claimedBy).toBeUndefined();
    expect(r.events.find((e) => e.caseId === 'S2P-6105')?.logEvent).toBe(
      "S2P-6105 escalated from Trade compliance lead to Controller: time limit passed at Wed 18 Nov 08:22. Priya Raman's claim was released. Rule: 24-hour time limit from the routing table, then the role above.",
    );
    expect(r.events.every((e) => e.actor === undefined && e.outcome === 'Escalated')).toBe(true);
  });
  it('the first role keeps read-only view; the role above decides, with a reason and the escalation in the log', () => {
    const escalated = advanceTo(POST_CYCLE_CASES, '2026-11-18T11:30', PEOPLE).cases;
    const duty = byId(escalated, 'S2P-6105');
    expect(can(priya, 'case.view', caseAccessResource(duty)).allowed).toBe(true);
    expect(casesToDecideFor(priya, escalated).map((c) => c.id)).not.toContain('S2P-6105');
    expect(casesToDecideFor(claire, escalated).map((c) => c.id)).toContain('S2P-6105');
    const claimed = ok(claim(escalated, 'S2P-6105', claire, '2026-11-18T11:30', PEOPLE)).cases;
    const r = ok(decideCase(claimed, 'S2P-6105', claire, 'wait-for-evidence', 'Evidence first.', '2026-11-18T11:30', PEOPLE));
    expect(r.events[0].logEvent).toBe(
      'Decided by Claire Bennett (Controller), escalated from Trade compliance lead: chose to wait for origin evidence on S2P-6105. Reason: Evidence first. Outcome: The analyst chases Tembusu for the origin evidence. The case comes back when it arrives, or after five working days.',
    );
  });
  it('escalates again when the new role\'s limit passes, and stops at the CFO', () => {
    const r = advanceTo(POST_CYCLE_CASES, '2026-11-20T11:30', PEOPLE);
    const duty = byId(r.cases, 'S2P-6105');
    expect(duty.escalatedToRoleId).toBe('cfo');
    expect(r.events.filter((e) => e.caseId === 'S2P-6105')).toHaveLength(2);
    expect(escalationTarget('cfo')).toBeNull();
    expect(casesToDecideFor(elena, r.cases).map((c) => c.id)).toContain('S2P-6105');
  });
  it('nothing moves before the limit, and closed cases never escalate', () => {
    const r = advanceTo(POST_CYCLE_CASES, '2026-11-18T07:29', PEOPLE);
    expect(r.events).toEqual([]);
    expect(r.cases).toEqual(POST_CYCLE_CASES);
  });
  it('five working days skip the weekend', () => {
    expect(addWorkingDaysIso('2026-11-20T09:00', 5)).toBe('2026-11-27T09:00');
  });
});

describe('K6: second approver', () => {
  const bankClaimed = () => ok(claim(POST_CYCLE_CASES, 'S2P-6109', rafael, NOW, PEOPLE)).cases;
  const CALL_BACK = { callBack: { spokeTo: 'Dana Wu, accounts', time: '11:20' } };
  it('the first approval keeps the case open and moves it to the Controller', () => {
    const r = ok(decideCase(bankClaimed(), 'S2P-6109', rafael, 'confirm-call-back-and-approve', '', NOW, PEOPLE, CALL_BACK));
    const c = byId(r.cases, 'S2P-6109');
    expect(c).toMatchObject({
      status: 'Needs a person',
      decidingRoleId: 'controller',
      firstApproval: { personId: 'rafael-costa', roleId: 'supplier-master-lead', at: '11:30' },
      timeLimitAt: '2026-11-18T11:30',
    });
    expect(c.claimedBy).toBeUndefined();
    expect(r.events.map((e) => e.logEvent)).toEqual([
      'Rafael Costa (Supplier master lead) confirmed a call-back with Dana Wu, accounts at 11:20 on S2P-6109.',
      'Rafael Costa (Supplier master lead) confirmed the call-back and approved the bank detail change on S2P-6109. First of two approvals. Second approver: Controller.',
    ]);
    expect(c.callBack).toEqual({ personId: 'rafael-costa', roleId: 'supplier-master-lead', spokeTo: 'Dana Wu, accounts', time: '11:20' });
    expect(casesToDecideFor(rafael, r.cases).map((x) => x.id)).not.toContain('S2P-6109');
    expect(casesToDecideFor(claire, r.cases).map((x) => x.id)).toContain('S2P-6109');
  });
  it('the second approval completes it; the same person cannot give both', () => {
    const first = ok(decideCase(bankClaimed(), 'S2P-6109', rafael, 'confirm-call-back-and-approve', '', NOW, PEOPLE, CALL_BACK)).cases;
    // Rafael holding the Controller role as well is still refused the second approval.
    const both: AccessPerson = {
      id: 'rafael-costa',
      borrowedAssignments: [
        { personId: 'rafael-costa', roleId: 'controller', scope: { stages: 'all', categories: 'all', entities: [NORVIK_US] }, source: 'exception' },
      ],
    };
    expect(can(both, 'case.decide', caseAccessResource(byId(first, 'S2P-6109')))).toEqual({
      allowed: false,
      reason: 'You gave the first approval, so another person must give the second.',
    });
    const claimed = ok(claim(first, 'S2P-6109', claire, NOW, PEOPLE)).cases;
    const r = ok(decideCase(claimed, 'S2P-6109', claire, 'approve-bank-change', '', NOW, PEOPLE));
    expect(byId(r.cases, 'S2P-6109')).toMatchObject({
      status: 'Resolved',
      secondApproval: { roleId: 'controller', personId: 'claire-bennett', at: '11:30' },
    });
    expect(r.events[0].logEvent).toBe('Claire Bennett (Controller) approved the bank detail change on S2P-6109. Outcome: The Onboarding specialist updates the bank details in the ERP. The 3 invoices are released to the next payment run with a flag: first payment to a changed bank account.');
  });
  it('a payment run of $400,000 asks for the CFO only with a first payment to a changed bank account', () => {
    const facts = {
      caseType: 'payment-run-release' as const,
      stage: 'pay' as const,
      amount: 400_000,
      entity: NORVIK_US,
      raisedAt: NOW,
      raisedBy: { kind: 'person' as const, id: 'david-patel' },
    };
    expect(route({ ...facts, holdsFirstPaymentToChangedBankAccount: true }).secondApprover).toBe('cfo');
    expect(route(facts).secondApprover).toBeUndefined();
  });
});

describe('decisionLogEvent', () => {
  it('reads as the acceptance examples', () => {
    expect(
      decisionLogEvent({ caseId: 'S2P-6105', who: 'Priya Raman (Trade compliance lead)', did: 'chose to file the refund claim', outside: null, outcome: 'Outcome: The refund is due.', reason: '' }),
    ).toBe('Priya Raman (Trade compliance lead) chose to file the refund claim on S2P-6105. Outcome: The refund is due.');
    expect(
      decisionLogEvent({
        caseId: 'S2P-6105',
        who: 'Elena Marsh (CFO)',
        did: 'accepted China origin',
        outside: { because: 'time-limit', fromRoleId: 'trade-compliance-lead' },
        outcome: 'Outcome: The duty stays paid.',
        reason: 'Evidence supports China',
      }),
    ).toBe('Decided by Elena Marsh (CFO), escalated from Trade compliance lead: accepted China origin on S2P-6105. Reason: Evidence supports China. Outcome: The duty stays paid.');
  });
});

describe('QA (outcome wording): the Outcome says what the choice leads to', () => {
  it('accepting China origin names the duty, the landed cost and the follow-on case', () => {
    const r = ok(decideCase(POST_CYCLE_CASES, 'S2P-6105', priya, 'accept-declared-origin', 'Evidence supports China.', NOW, PEOPLE));
    const line = r.events[0].logEvent;
    expect(line).toMatch(/^Priya Raman \(Trade compliance lead\) accepted China origin on S2P-6105\. Reason: Evidence supports China\. Outcome: The duty stays paid\./);
    expect(line).toContain(`Case ${r.followOnId} is raised: The AP lead decides whether Norvik claims`);
    expect(line).not.toMatch(/Outcome: Returned/);
  });
  it('rejecting the bank detail change says the bank details stay as they are', () => {
    const cases = ok(claim(POST_CYCLE_CASES, 'S2P-6109', rafael, NOW, PEOPLE)).cases;
    const r = ok(decideCase(cases, 'S2P-6109', rafael, 'reject-bank-change', 'Not asked by the supplier.', NOW, PEOPLE));
    expect(r.events[0].logEvent).toBe(
      'Rafael Costa (Supplier master lead) rejected the bank detail change on S2P-6109. Reason: Not asked by the supplier. Outcome: The bank details stay as they are. The 3 invoices are paid to the current account on Friday and Orrin Plastics is told.',
    );
  });
});
