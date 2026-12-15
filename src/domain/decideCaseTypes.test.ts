import { describe, expect, it } from 'vitest';
import { can, type AccessPerson } from '../access/can';
import { NORVIK_US } from '../data/access/assignments';
import { ROUTING_ROWS } from '../data/access/routing';
import { homeControls, payStageLine } from '../data/cfoData';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { caseAccessResource, caseFilterCounts, casesToDecideFor } from '../data/s2pCases';
import type { OperationalCase } from '../types/console';
import { caseContext, caseTypeChoices, caseTypeState } from '../utils/caseView';
import { claim, decideCase, type LifecycleResult } from './caseLifecycle';
import {
  BANK_DETAIL_CHANGE,
  CASE_TYPE_DEFS,
  PURCHASE_ORDER_APPROVAL,
  SUPPLIER_ACTIVATION,
  SUPPLIER_CLAIM,
  caseTypeDef,
  decide,
  type CaseState,
} from './decide';

// Prompt R8: the bank change, the supplier activation and the purchase order above the buyer
// limit (rohan-s2p-process.md sections 4.3, 4.5, 4.6), and the cases no person decides (4.4, 4.7).

const NOW = '2026-11-17T11:30';
const RAFAEL = { personId: 'rafael-costa', roleId: 'supplier-master-lead' } as const;
const CLAIRE = { personId: 'claire-bennett', roleId: 'controller' } as const;
const OWEN = { personId: 'owen-carter', roleId: 'procurement-operations-lead' } as const;
const CALL_BACK = { spokeTo: 'Dana Wu', time: '11:20' };

const base = (caseType: CaseState['caseType'], extra: Partial<CaseState> = {}): CaseState => ({
  caseType,
  status: 'Needs a person',
  evidenceComplete: false,
  documentCount: 0,
  ...extra,
});
const BANK = base('supplier-bank-change', { secondApproverRoleId: 'controller' });
const BANK_SECOND = { ...BANK, firstApproval: { personId: 'rafael-costa', roleId: 'supplier-master-lead' as const, at: '11:30' } };
const ACTIVATION = base('supplier-activation');
const PO = base('po-above-buyer-cap');

const byId = (cases: readonly OperationalCase[], id: string) => {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`${id} missing`);
  return c;
};
function ok(r: LifecycleResult): Extract<LifecycleResult, { ok: true }> {
  if (!r.ok) throw new Error(r.why);
  return r;
}
const texts = (r: ReturnType<typeof decide>) => (r.ok ? r.activity.map((l) => l.text).reverse() : []);
const person = (id: string) => PEOPLE.find((p) => p.id === id) ?? { id };

describe('every case type outcome fits the routing table', () => {
  it('each kind is one the routing row allows, and every outcome to send back or reject needs a reason', () => {
    const kindToOutcome = { 'carry-out': 'approve', 'send-back': 'send-back', return: 'reject' } as const;
    for (const def of CASE_TYPE_DEFS) {
      const row = ROUTING_ROWS.find((r) => r.caseType === def.id);
      for (const o of def.outcomes) {
        expect(row?.outcomes, `${def.id} ${o.id}`).toContain(kindToOutcome[o.kind]);
        if (o.kind !== 'carry-out') expect(o.reasonRequired, o.id).toBe(true);
      }
    }
  });
  it('no outcome is a plain Approve or Reject', () => {
    const labels = CASE_TYPE_DEFS.flatMap((d) => d.outcomes.map((o) => o.label));
    expect(labels).not.toContain('Approve');
    expect(labels).not.toContain('Reject');
  });
  it('the match exceptions have no outcomes; a duplicate invoice that reaches a person has the two A1 allows', () => {
    expect(caseTypeDef('invoice-match-exception')).toBeUndefined();
    const dup = caseTypeDef('duplicate-invoice');
    expect(dup?.outcomes.map((o) => [o.label, o.kind, o.resultState])).toEqual([
      ['Confirm it is a duplicate', 'carry-out', 'Resolved'],
      ['Post the invoice', 'return', 'Returned'],
    ]);
  });
  it('S2P-0001: confirming the duplicate resolves it; posting it needs a reason and returns it', () => {
    const state = { caseType: 'duplicate-invoice' as const, status: 'Needs a person' as const, evidenceComplete: true, documentCount: 0 };
    const actor = { personId: 'david-patel', roleId: 'ap-lead' as const };
    const confirmed = decide(state, 'confirm-duplicate', actor, '', '08:30');
    expect(confirmed.ok && confirmed.status).toBe('Resolved');
    expect(decide(state, 'not-a-duplicate', actor, ' ', '08:30').ok).toBe(false);
    const posted = decide(state, 'not-a-duplicate', actor, 'Credit note issued by the supplier.', '08:30');
    expect(posted.ok && posted.status).toBe('Returned');
  });
});

describe('bank detail change (section 4.3)', () => {
  it('first approver: three outcomes, the call-back one first', () => {
    expect(caseTypeChoices(BANK_DETAIL_CHANGE, BANK).map((c) => c.label)).toEqual([
      'Confirm the call-back and approve',
      'Ask the supplier for a bank letter',
      'Reject the change',
    ]);
    expect(caseTypeChoices(BANK_DETAIL_CHANGE, BANK)[0].callBackRequired).toBe(true);
  });
  it('call-back gate: refused until both fields are filled', () => {
    expect(decide(BANK, 'confirm-call-back-and-approve', RAFAEL, '', '11:30')).toEqual({
      ok: false,
      why: 'Opens when you fill in who you spoke to and the time of call.',
    });
    expect(decide({ ...BANK, callBack: { spokeTo: 'Dana Wu', time: ' ' } }, 'confirm-call-back-and-approve', RAFAEL, '', '11:30').ok).toBe(false);
    expect(decide({ ...BANK, callBack: { spokeTo: '', time: '11:20' } }, 'confirm-call-back-and-approve', RAFAEL, '', '11:30').ok).toBe(false);
  });
  it('call-back gate: the time of call must be a 24-hour HH:MM time (UI-15)', () => {
    for (const time of ['soon', '11', '25:00', '11:6', 'eleven twenty']) {
      expect(decide({ ...BANK, callBack: { spokeTo: 'Dana Wu', time } }, 'confirm-call-back-and-approve', RAFAEL, '', '11:30').ok).toBe(false);
    }
    expect(decide({ ...BANK, callBack: { spokeTo: 'Dana Wu', time: '09:05' } }, 'confirm-call-back-and-approve', RAFAEL, '', '11:30').ok).toBe(true);
  });
  it('Confirm the call-back and approve: stays Needs a person, goes to the Controller, records the call-back', () => {
    const r = decide({ ...BANK, callBack: CALL_BACK }, 'confirm-call-back-and-approve', RAFAEL, '', '11:30');
    expect(r.ok && r.status).toBe('Needs a person');
    expect(r.ok && r.secondApproverRoleId).toBe('controller');
    expect(r.ok && r.callBack).toEqual(CALL_BACK);
    expect(texts(r)).toEqual([
      'confirmed a call-back with Dana Wu at 11:20.',
      'gave the first approval. The case goes to the Controller as second approver.',
    ]);
  });
  it('Ask the supplier for a bank letter: reason required, Sent back, the invoices stay held', () => {
    expect(decide(BANK, 'ask-for-bank-letter', RAFAEL, ' ', '11:30').ok).toBe(false);
    const r = decide(BANK, 'ask-for-bank-letter', RAFAEL, 'Email domain changed last month', '11:30');
    expect(r.ok && r.status).toBe('Sent back');
    expect(texts(r)).toEqual([
      'asked for a bank letter: Email domain changed last month.',
      'asked Orrin Plastics for a letter from the bank. The 3 invoices stay held.',
    ]);
    expect(BANK_DETAIL_CHANGE.sentBackLine).toBe("Waiting for Orrin Plastics' bank letter · returns by Tue 24 Nov");
  });
  it('Reject the change: reason required, Returned', () => {
    expect(decide(BANK, 'reject-bank-change', RAFAEL, '', '11:30').ok).toBe(false);
    const r = decide(BANK, 'reject-bank-change', RAFAEL, 'Caller could not confirm', '11:30');
    expect(r.ok && r.status).toBe('Returned');
  });
  it('second approver: Approve the change and Reject the change only', () => {
    expect(caseTypeChoices(BANK_DETAIL_CHANGE, BANK_SECOND).map((c) => c.label)).toEqual(['Approve the change', 'Reject the change']);
    expect(decide(BANK_SECOND, 'ask-for-bank-letter', CLAIRE, 'x', '11:40').ok).toBe(false);
    expect(decide(BANK, 'approve-bank-change', RAFAEL, '', '11:30').ok).toBe(false);
  });
  it('Approve the change: Resolved, the invoices carry the changed-bank-account flag', () => {
    const r = decide(BANK_SECOND, 'approve-bank-change', CLAIRE, '', '11:40');
    expect(r.ok && r.status).toBe('Resolved');
    expect(texts(r).join(' ')).toMatch(/first payment to a changed bank account/);
  });
  it('Reject the change as second approver: reason required, Returned', () => {
    expect(decide(BANK_SECOND, 'reject-bank-change', CLAIRE, '', '11:40').ok).toBe(false);
    expect(decide(BANK_SECOND, 'reject-bank-change', CLAIRE, 'Letter not on bank paper', '11:40')).toMatchObject({ ok: true, status: 'Returned' });
  });
});

describe('bank change on the seeded cases: second approver, badges and Home', () => {
  const rafael = person('rafael-costa');
  const claire = person('claire-bennett');
  const firstApproved = () => {
    const claimed = ok(claim(POST_CYCLE_CASES, 'S2P-6109', rafael, NOW, PEOPLE)).cases;
    return ok(decideCase(claimed, 'S2P-6109', rafael, 'confirm-call-back-and-approve', '', NOW, PEOPLE, { callBack: CALL_BACK })).cases;
  };

  it('Rafael cannot approve without the call-back fields', () => {
    const claimed = ok(claim(POST_CYCLE_CASES, 'S2P-6109', rafael, NOW, PEOPLE)).cases;
    expect(decideCase(claimed, 'S2P-6109', rafael, 'confirm-call-back-and-approve', '', NOW, PEOPLE).ok).toBe(false);
  });
  // Access spec section 10.3 a: Claire also decides the Supervisor incident S2P-6103.
  it('after Rafael approves: Claire 2, Rafael 1; the Pay line still holds 3', () => {
    const cases = firstApproved();
    expect(casesToDecideFor(claire, cases).map((c) => c.id)).toEqual(['S2P-6109', 'S2P-6103']);
    expect(casesToDecideFor(rafael, cases).map((c) => c.id)).toEqual(['S2P-6104']);
    expect(payStageLine(cases)).toBe('Next run Fri · 186 invoices, $612,400 · 3 held ($18,240) for a bank change');
    expect(caseTypeChoices(BANK_DETAIL_CHANGE, caseTypeState(byId(cases, 'S2P-6109'))).map((c) => c.id)).toEqual([
      'approve-bank-change',
      'reject-bank-change',
    ]);
  });
  it('the person who confirmed the call-back cannot be the second approver', () => {
    const cases = firstApproved();
    const rafaelAsController: AccessPerson = {
      id: 'rafael-costa',
      borrowedAssignments: [
        { personId: 'rafael-costa', roleId: 'controller', scope: { stages: 'all', categories: 'all', entities: [NORVIK_US] }, source: 'exception' },
      ],
    };
    expect(can(rafaelAsController, 'case.decide', caseAccessResource(byId(cases, 'S2P-6109'))).allowed).toBe(false);
    expect(decideCase(cases, 'S2P-6109', rafaelAsController, 'approve-bank-change', '', NOW, PEOPLE).ok).toBe(false);
  });
  it('after Claire approves: Resolved, "none held", and the controls row turns green', () => {
    const claimed = ok(claim(firstApproved(), 'S2P-6109', claire, NOW, PEOPLE)).cases;
    const done = ok(decideCase(claimed, 'S2P-6109', claire, 'approve-bank-change', '', NOW, PEOPLE)).cases;
    expect(byId(done, 'S2P-6109').status).toBe('Resolved');
    expect(payStageLine(done)).toBe('Next run Fri · 186 invoices, $612,400 · none held');
    expect(homeControls(done).find((r) => r.label.startsWith('bank detail change'))).toMatchObject({
      label: 'bank detail change verified by call-back',
      tone: 'ok',
    });
    // Access spec section 10.3 a: with the Supervisor incident S2P-6103.
    expect(caseFilterCounts(done)).toMatchObject({ needsAPerson: 4, resolved: 60 });
  });
});

describe('supplier activation (section 4.5)', () => {
  it('Confirm the call-back and activate: gated on both fields, then Resolved', () => {
    expect(decide(ACTIVATION, 'confirm-call-back-and-activate', RAFAEL, '', '11:30').ok).toBe(false);
    const r = decide({ ...ACTIVATION, callBack: CALL_BACK }, 'confirm-call-back-and-activate', RAFAEL, '', '11:30');
    expect(r.ok && r.status).toBe('Resolved');
    expect(texts(r)).toEqual([
      'confirmed a call-back with Dana Wu at 11:20.',
      'activated Kestrel Components in the ERP. It can receive purchase orders and payments.',
    ]);
  });
  it('Ask for documents: reason required, Sent back', () => {
    expect(decide(ACTIVATION, 'send-back-for-documents', RAFAEL, '', '11:30').ok).toBe(false);
    expect(decide(ACTIVATION, 'send-back-for-documents', RAFAEL, 'Insurance missing', '11:30')).toMatchObject({ ok: true, status: 'Sent back' });
  });
  it('Reject the supplier: reason required, Returned, Hannah Brooks informed', () => {
    expect(decide(ACTIVATION, 'reject-supplier', RAFAEL, '', '11:30').ok).toBe(false);
    const r = decide(ACTIVATION, 'reject-supplier', RAFAEL, 'Failed reference check', '11:30');
    expect(r.ok && r.status).toBe('Returned');
    expect(texts(r)[1]).toBe('Kestrel Components not set up. Hannah Brooks (Category manager) informed and the award reopened.');
  });
  it('offers the three outcomes of the table', () => {
    expect(caseTypeChoices(SUPPLIER_ACTIVATION, ACTIVATION).map((c) => c.label)).toEqual([
      'Confirm the call-back and activate',
      'Ask for documents',
      'Reject the supplier',
    ]);
  });
});

describe('purchase order above the buyer limit (section 4.6)', () => {
  it('Approve the purchase order: no reason, Resolved, PO-4502 issued', () => {
    const r = decide(PO, 'approve-purchase-order', OWEN, '', '11:30');
    expect(r.ok && r.status).toBe('Resolved');
    expect(texts(r)).toEqual(['approved PO-4502.', 'PO-4502 issued to Corvane Electronics for $31,800.']);
  });
  it('Send back to the buyer: reason required, Sent back', () => {
    expect(decide(PO, 'send-back-to-buyer', OWEN, '', '11:30').ok).toBe(false);
    const r = decide(PO, 'send-back-to-buyer', OWEN, 'Split the delivery', '11:30');
    expect(r.ok && r.status).toBe('Sent back');
    expect(texts(r)).toEqual(['asked Nadia Reyes (Buyer) to change PO-4502: Split the delivery. Nothing is issued.']);
  });
  it('Reject the purchase order: reason required, Returned', () => {
    expect(decide(PO, 'reject-purchase-order', OWEN, '', '11:30').ok).toBe(false);
    expect(decide(PO, 'reject-purchase-order', OWEN, 'No budget left', '11:30')).toMatchObject({ ok: true, status: 'Returned' });
    expect(PURCHASE_ORDER_APPROVAL.sentBackLine).toBe('With Nadia Reyes to change · returns by Tue 24 Nov');
  });
  it('preparer rule: Nadia Reyes raised S2P-3102 and can open it but never decide it', () => {
    const nadia = person('nadia-reyes');
    const c = byId(POST_CYCLE_CASES, 'S2P-3102');
    expect(can(nadia, 'case.view', caseAccessResource(c)).allowed).toBe(true);
    expect(can(nadia, 'case.decide', caseAccessResource(c)).allowed).toBe(false);
    expect(casesToDecideFor(nadia, POST_CYCLE_CASES)).toEqual([]);
    expect(decideCase(POST_CYCLE_CASES, 'S2P-3102', nadia, 'approve-purchase-order', '', NOW, PEOPLE).ok).toBe(false);
  });
});

describe('supplier claim, raised by Accept China origin', () => {
  it('has its own three outcomes; none speaks of holding or reducing a payment', () => {
    const state = base('supplier-claim');
    expect(caseTypeChoices(SUPPLIER_CLAIM, state).map((c) => c.label)).toEqual([
      'Claim $10,500 from Tembusu',
      'Send back to the Trade compliance analyst',
      'Do not claim',
    ]);
    const text = SUPPLIER_CLAIM.outcomes.map((o) => o.sentence(state)).join(' ');
    expect(text).not.toMatch(/\b(hold|held|delay|reduc|withh)/i);
  });
});

describe('the cases no person decides (sections 4.4 and 4.7)', () => {
  it('S2P-6108, S2P-6106 and S2P-6107 show their panel and no outcomes', () => {
    const panel = (id: string) => caseContext(byId(POST_CYCLE_CASES, id)).detail?.panel;
    expect(panel('S2P-6108')).toEqual({
      title: 'Stopped without a person',
      sentence: 'The second invoice was not posted. Marlow Industrial Supply was told that MIS-20817 is already scheduled for 9 Dec.',
    });
    expect(panel('S2P-6106')?.title).toBe('No decision needed yet');
    expect(panel('S2P-6107')?.title).toBe('Cleared within limit');
    for (const id of ['S2P-6108', 'S2P-6106', 'S2P-6107']) {
      expect(caseContext(byId(POST_CYCLE_CASES, id)).routed.decidingRoleId).toBeNull();
    }
  });
  it('S2P-6108 compares the two invoices with the chip between them', () => {
    const pair = caseContext(byId(POST_CYCLE_CASES, 'S2P-6108')).detail?.comparedPair;
    expect(pair?.chip).toBe('Same supplier, number, amount and purchase order');
    expect(pair?.left.lines.join(' · ')).toBe('Marlow Industrial Supply · invoice number MIS-20817 · $8,900 · PO-4455 · received Tue 17 Nov 07:52 by email');
    expect(pair?.right.lines.join(' · ')).toBe('Marlow Industrial Supply · invoice number MIS-20817 · $8,900 · PO-4455 · posted Mon 9 Nov · due 9 Dec');
  });
  it('the evidence rows of 4.3 carry their tones', () => {
    const rows = caseContext(byId(POST_CYCLE_CASES, 'S2P-6109')).detail?.checks?.rows ?? [];
    expect(rows.map((r) => r.tone)).toEqual(['amber', 'ok', 'ok', 'ok', 'amber', 'bad']);
    expect(rows[4].text).toBe("3 invoices for Orrin Plastics, $18,240 in total, are in Friday's payment run.");
  });
});
