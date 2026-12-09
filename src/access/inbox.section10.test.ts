import { describe, expect, it } from 'vitest';
import { NoCaseRaisedError } from '../data/access/authority';
import { ROLES } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import { PEOPLE, POST_CYCLE_CASES, SUPERVISOR_INCIDENTS } from '../data/mockData';
import {
  DOCK_RECEIPT_REQUEST_ID,
  SUPERVISOR_INCIDENT_CASE_ID,
  caseAccessResource,
  casesToDecideFor,
  seedCase,
} from '../data/s2pCases';
import { S2P_STORY } from '../data/s2pStory';
import { FIRST_DAY_CLOCK } from '../data/firstDayCase';
import { claim, decideCase, type LifecycleResult } from '../domain/caseLifecycle';
import { completeRequest } from '../domain/caseRequests';
import { setupApprovalCase } from '../domain/setupApproval';
import type { OperationalCase } from '../types/console';
import { inboxBadgeFor, inboxHeadline, requestsForUser } from '../utils/inboxDecisions';
import { can } from './can';
import { PEOPLE_ONLY_REASON, PeopleOnlyMoveUpError, maxModeOf, moveUpRefusal } from './peopleOnly';
import { modePhrase, movableStepIds, stepsOf } from '../data/digitalEmployeeSteps';
import { badgeCount, queueFor } from './queue';
import { requestResource, roleGapRequests } from './requests';
import { addHoursIso, route } from './route';

// Access spec section 10 (R14, 10.1 to 10.3): one Inbox, three kinds of item, built by route().

const NOW = S2P_STORY.now;
const person = (id: string) => PEOPLE.find((p) => p.id === id) ?? { id };
const byId = (cases: readonly OperationalCase[], id: string) => {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`${id} missing`);
  return c;
};
function ok(r: LifecycleResult): Extract<LifecycleResult, { ok: true }> {
  if (!r.ok) throw new Error(r.why);
  return r;
}
const US = 'Norvik Technologies Inc. (US)';

describe('R14: three kinds of Inbox item, badge = decisions + requests', () => {
  it('opening Inbox per person: decisions, requests, information', () => {
    const shape = (id: string) => {
      const q = queueFor(person(id), POST_CYCLE_CASES, NOW);
      return [q.toDecide.length, q.requests.length, q.information.length, badgeCount(q)];
    };
    expect({
      elena: shape('elena-marsh'),
      claire: shape('claire-bennett'),
      priya: shape('priya-raman'),
      david: shape('david-patel'),
      rafael: shape('rafael-costa'),
      owen: shape('owen-carter'),
      tom: shape('tom-gallagher'),
      morgan: shape('morgan-ellis'),
    }).toEqual({
      elena: [0, 0, 0, 0],
      claire: [1, 0, 0, 1],
      priya: [1, 0, 0, 1],
      // Informed on the bank change, the duty claim and S2P-6106 (the Exceptions analyst runs under AP lead).
      david: [0, 0, 3, 0],
      // Informed on the Supervisor incident about the digital employee that runs under Supplier master lead.
      rafael: [2, 0, 1, 2],
      owen: [1, 0, 0, 1],
      tom: [0, 1, 0, 1],
      morgan: [0, 1, 1, 1],
    });
  });

  it('information never counts in the badge', () => {
    for (const p of PEOPLE) {
      const q = queueFor(p, POST_CYCLE_CASES, NOW);
      expect(inboxBadgeFor(p, POST_CYCLE_CASES, NOW), p.id).toBe(q.toDecide.length + q.requests.length);
    }
  });

  it('headline names requests too', () => {
    expect(inboxHeadline([], requestsForUser(person('tom-gallagher'), POST_CYCLE_CASES, NOW))).toBe(
      'One request is waiting for a Receiving clerk.',
    );
  });

  it('request.complete is held by every role except Admin, Auditor and Platform engineer', () => {
    const without = ROLES.filter((r) => !r.permissions.includes('request.complete')).map((r) => r.id);
    expect(without.sort()).toEqual(['admin', 'auditor', 'platform-engineer']);
  });
});

describe('10.3 b: the dock receipt for PO-4478 is a request to the Receiving clerk', () => {
  const s6106 = byId(POST_CYCLE_CASES, 'S2P-6106');

  it('Tom Gallagher sees it under Requests and may complete it; the K5 grant lets him open the case', () => {
    const [r] = requestsForUser(person('tom-gallagher'), POST_CYCLE_CASES, NOW);
    expect(r).toMatchObject({
      id: DOCK_RECEIPT_REQUEST_ID,
      caseId: 'S2P-6106',
      toRoleId: 'receiving-clerk',
      text: 'Record the receipt for PO-4478 at Plant South dock',
      actionLabel: 'Record the receipt',
      raisedBy: { kind: 'digital', id: 'emp-match-assistant', runningUnderRoleId: 'ap-lead' },
      mayComplete: true,
    });
    expect(can(person('tom-gallagher'), 'case.view', caseAccessResource(s6106)).allowed).toBe(true);
    expect(can(person('nadia-reyes'), 'request.complete', requestResource(s6106, 'receiving-clerk')).allowed).toBe(false);
    expect(can(person('morgan-ellis'), 'request.complete', requestResource(s6106, 'receiving-clerk')).allowed).toBe(false);
  });

  it('"Record the receipt" marks it done, logs it, and the Exceptions analyst matches the invoices', () => {
    const r = completeRequest(POST_CYCLE_CASES, 'S2P-6106', DOCK_RECEIPT_REQUEST_ID, person('tom-gallagher'), 'done', '', NOW, PEOPLE);
    if (!r.ok) throw new Error(r.why);
    const after = byId(r.cases, 'S2P-6106');
    expect(after.status).toBe('Resolved');
    expect(after.requests?.[0].done).toMatchObject({ personId: 'tom-gallagher', outcome: 'done' });
    expect(r.events.map((e) => e.logEvent)).toEqual([
      'Tom Gallagher (Receiving clerk) completed a request on S2P-6106: Record the receipt for PO-4478 at Plant South dock.',
      'Exceptions analyst (running under AP lead) matched the 2 invoices for PO-4478, $3,420 together, against the receipt and scheduled them for payment on their due dates. Case S2P-6106.',
    ]);
    expect(inboxBadgeFor(person('tom-gallagher'), r.cases, NOW)).toBe(0);
    // Once done, the grant ends.
    expect(can(person('tom-gallagher'), 'case.view', caseAccessResource(after)).allowed).toBe(false);
  });

  it('"Cannot do" needs a reason and keeps the case open', () => {
    const tom = person('tom-gallagher');
    expect(completeRequest(POST_CYCLE_CASES, 'S2P-6106', DOCK_RECEIPT_REQUEST_ID, tom, 'cannot', ' ', NOW, PEOPLE).ok).toBe(false);
    const r = completeRequest(POST_CYCLE_CASES, 'S2P-6106', DOCK_RECEIPT_REQUEST_ID, tom, 'cannot', 'Delivery not arrived.', NOW, PEOPLE);
    if (!r.ok) throw new Error(r.why);
    expect(byId(r.cases, 'S2P-6106').status).toBe('In progress');
    expect(byId(r.cases, 'S2P-6106').requests?.[0].done).toMatchObject({ outcome: 'cannot', reason: 'Delivery not arrived' });
  });

  it('only a holder of the addressed role completes it', () => {
    expect(completeRequest(POST_CYCLE_CASES, 'S2P-6106', DOCK_RECEIPT_REQUEST_ID, person('nadia-reyes'), 'done', '', NOW, PEOPLE).ok).toBe(false);
  });

  it('after 24 hours an open request also appears for the role above', () => {
    const later = addHoursIso(s6106.requests![0].dueAt, 1);
    expect(requestsForUser(person('owen-carter'), POST_CYCLE_CASES, NOW)).toEqual([]);
    const [r] = requestsForUser(person('owen-carter'), POST_CYCLE_CASES, later);
    expect(r).toMatchObject({ id: DOCK_RECEIPT_REQUEST_ID, viaRoleId: 'procurement-operations-lead', pastDue: true });
    expect(requestsForUser(person('tom-gallagher'), POST_CYCLE_CASES, later)).toHaveLength(1);
  });
});

describe('10.1: draft purchase orders, decided by the Buyer up to $25,000', () => {
  const draft = (amount: number) =>
    route({
      caseType: 'draft-po-confirmation',
      stage: 'order',
      amount,
      entity: US,
      raisedAt: NOW,
      raisedBy: { kind: 'digital', id: 'emp-buying-assistant', runningUnderRoleId: 'buyer' },
    });

  it('route() gives the Buyer at $21,460, informs the Procurement operations lead, 24 hours, no second approver', () => {
    expect(draft(21_460)).toMatchObject({
      decidingRoleId: 'buyer',
      informedRoleIds: ['procurement-operations-lead'],
      timeLimitAt: addHoursIso(NOW, 24),
    });
    expect(draft(21_460).secondApprover).toBeUndefined();
    expect(ROUTING_ROWS.find((r) => r.caseType === 'draft-po-confirmation')?.outcomes).toEqual(['approve', 'reject', 'send-back']);
  });

  it('refuses a draft above $25,000: that is a purchase order approval for the Procurement operations lead', () => {
    expect(() => draft(27_300)).toThrow(NoCaseRaisedError);
    expect(route({ ...draftFacts(), caseType: 'po-above-buyer-cap', amount: 27_300 }).decidingRoleId).toBe('procurement-operations-lead');
  });

  it('Nadia Reyes decides a draft confirmation and nothing else', () => {
    const c = seedCase({
      id: 'TEST-DRAFT', title: 'Confirm 4 draft purchase orders?', caseType: 'draft-po-confirmation', stage: 'order',
      stageLine: 'Order 3.1', department: 'Procurement',
      raisedBy: { kind: 'digital', id: 'emp-buying-assistant', runningUnderRoleId: 'buyer' }, raisedByLabel: 'Buying assistant',
      raisedAt: NOW, amount: 21_460, status: 'Needs a person', severity: 'Medium', needsDecision: true,
      businessDeadline: null, summary: '', proposedAction: '',
    });
    expect(casesToDecideFor(person('nadia-reyes'), [c]).map((x) => x.id)).toEqual(['TEST-DRAFT']);
    expect(casesToDecideFor(person('nadia-reyes'), POST_CYCLE_CASES)).toEqual([]);
    expect(can(person('nadia-reyes'), 'case.decide', caseAccessResource(byId(POST_CYCLE_CASES, 'S2P-3102'))).allowed).toBe(false);
  });
});

function draftFacts() {
  return {
    caseType: 'draft-po-confirmation' as const,
    stage: 'order' as const,
    entity: US,
    raisedAt: NOW,
    raisedBy: { kind: 'digital' as const, id: 'emp-buying-assistant', runningUnderRoleId: 'buyer' as const },
  };
}

describe('10.2 corrected by section 12: people-only actions apply per step', () => {
  const moveUp = (id: string, coversSteps?: string[]) =>
    route({
      caseType: 'agent-move-up', stage: 'source', entity: US, raisedAt: NOW,
      raisedBy: { kind: 'person', id: 'claire-bennett' }, concernsRoleId: 'supplier-master-lead', employeeId: id,
      ...(coversSteps ? { coversSteps } : {}),
    });

  it('the Payments and close analyst is refused for every step', () => {
    expect(maxModeOf({ id: 'emp-payment-assistant' })).toBe('proposes-only');
    for (const step of stepsOf('emp-payment-assistant')) {
      expect(moveUpRefusal('emp-payment-assistant', [step.id]), step.id).toBe(PEOPLE_ONLY_REASON);
      expect(() => moveUp('emp-payment-assistant', [step.id]), step.id).toThrow(PeopleOnlyMoveUpError);
    }
    expect(moveUpRefusal('emp-payment-assistant')).toBe(PEOPLE_ONLY_REASON);
  });

  it('the Onboarding specialist: its checks are allowed', () => {
    expect(maxModeOf({ id: 'emp-onboarding-assistant' })).toBe('acts-within-limits');
    const checks = ['supplier-documents', 'tax-id-check', 'sanctions-screening', 'weekly-rescreening'];
    expect(movableStepIds('emp-onboarding-assistant')).toEqual(checks);
    for (const step of checks) expect(moveUpRefusal('emp-onboarding-assistant', [step]), step).toBeNull();
    expect(moveUpRefusal('emp-onboarding-assistant', checks)).toBeNull();
    expect(moveUpRefusal('emp-onboarding-assistant')).toBeNull();
    expect(() => moveUp('emp-onboarding-assistant', checks)).not.toThrow();
  });

  it('the Onboarding specialist: activation and bank detail changes are refused, alone or with its checks', () => {
    for (const step of ['supplier-activation', 'bank-detail-change']) {
      expect(moveUpRefusal('emp-onboarding-assistant', [step]), step).toMatch(/^Releasing payments, activating suppliers and changing bank details always stay with people\. A move-up cannot cover /);
      expect(moveUpRefusal('emp-onboarding-assistant', ['tax-id-check', step]), step).not.toBeNull();
      expect(() => moveUp('emp-onboarding-assistant', ['sanctions-screening', step]), step).toThrow(PeopleOnlyMoveUpError);
    }
    expect(PEOPLE_ONLY_REASON).toBe('Releasing payments, activating suppliers and changing bank details always stay with people.');
  });

  it('screens read the mode per step', () => {
    expect(modePhrase('emp-onboarding-assistant', 'acts-within-limits')).toBe(
      'Acts within limits. Runs its checks itself. Always goes to a person: supplier activation and bank detail changes.',
    );
    expect(modePhrase('emp-match-assistant', 'acts-within-limits')).toBe('Acts within limits. Runs its steps itself. Always goes to a person: invoice match exceptions and possible duplicate invoices.');
    expect(modePhrase('emp-payment-assistant', 'proposes-only')).toBe(
      'Proposes only. It prepares and proposes; a person decides every case it raises. Always goes to a person: payment run release.',
    );
  });

  it('a digital employee whose steps end elsewhere may be moved up; a stricter maxMode on the record wins', () => {
    expect(maxModeOf({ id: 'emp-match-assistant' })).toBe('acts-within-limits');
    expect(moveUpRefusal('emp-match-assistant')).toBeNull();
    expect(maxModeOf({ id: 'emp-match-assistant', maxMode: 'proposes-only' })).toBe('proposes-only');
    expect(moveUpRefusal('emp-match-assistant', ['no-such-step'])).toMatch(/does not have/);
  });
});

describe('10.3 a: a Supervisor incident is a case for the owner of the role concerned', () => {
  const incident = byId(POST_CYCLE_CASES, SUPERVISOR_INCIDENT_CASE_ID);
  const claire = person('claire-bennett');

  it('decided by the Controller (owner of Supplier master lead); informed Supplier master lead and Admin', () => {
    expect(incident).toMatchObject({
      caseType: 'agent-incident',
      concernsRoleId: 'supplier-master-lead',
      decidingRoleId: 'controller',
      informedRoleIds: ['supplier-master-lead', 'admin'],
      raisedBy: { kind: 'digital', id: 'emp-supervisor', runningUnderRoleId: 'admin' },
    });
    expect(SUPERVISOR_INCIDENTS.map((i) => i.caseId)).toEqual([SUPERVISOR_INCIDENT_CASE_ID]);
    expect(casesToDecideFor(claire, POST_CYCLE_CASES).map((c) => c.id)).toEqual([SUPERVISOR_INCIDENT_CASE_ID]);
  });

  it('Resume resolves it on the case page', () => {
    const claimed = ok(claim(POST_CYCLE_CASES, incident.id, claire, NOW, PEOPLE)).cases;
    const done = ok(decideCase(claimed, incident.id, claire, 'resume-digital-employee', '', NOW, PEOPLE)).cases;
    expect(byId(done, incident.id).status).toBe('Resolved');
    expect(inboxBadgeFor(claire, done, NOW)).toBe(0);
  });

  it('Keep paused needs a reason', () => {
    const claimed = ok(claim(POST_CYCLE_CASES, incident.id, claire, NOW, PEOPLE)).cases;
    expect(decideCase(claimed, incident.id, claire, 'keep-paused', '', NOW, PEOPLE).ok).toBe(false);
    expect(byId(ok(decideCase(claimed, incident.id, claire, 'keep-paused', 'Template wrong.', NOW, PEOPLE)).cases, incident.id).status).toBe('Returned');
  });

  it('Ask for a fix sends it back and raises a request to the Platform engineer', () => {
    const claimed = ok(claim(POST_CYCLE_CASES, incident.id, claire, NOW, PEOPLE)).cases;
    const r = ok(decideCase(claimed, incident.id, claire, 'ask-for-a-fix', 'Use the supplier form link.', NOW, PEOPLE));
    const after = byId(r.cases, incident.id);
    expect(after.status).toBe('Sent back');
    expect(after.requests).toEqual([
      expect.objectContaining({ toRoleId: 'platform-engineer', raisedBy: { kind: 'person', id: 'claire-bennett' } }),
    ]);
    const sam = requestsForUser(person('sam-okafor'), r.cases, NOW);
    expect(sam.map((x) => [x.caseId, x.mayComplete])).toEqual([[incident.id, false]]);
    expect(inboxBadgeFor(person('sam-okafor'), r.cases, NOW)).toBe(1);
    expect(r.events.map((e) => e.logEvent)).toContain(
      'Claire Bennett (Controller) sent a request to the Platform engineer on S2P-6103: Fix the digital employee named in this Supervisor incident: Use the supplier form link.',
    );
  });
});

describe('10.3 c: a decision for a role with no holder goes at once to the role above', () => {
  const noPo = seedCase({
    id: 'TEST-NOPO', title: 'Approve an invoice without a purchase order?', caseType: 'invoice-without-po', stage: 'invoice',
    stageLine: 'Invoice 5.1', department: 'Accounts payable', raisedBy: { kind: 'person', id: 'david-patel' },
    raisedByLabel: 'David Patel (AP lead)', raisedAt: NOW, amount: 4_200, status: 'Needs a person', severity: 'Low',
    needsDecision: true, businessDeadline: null, summary: '', proposedAction: '',
  });

  it('the case carries "No one holds Budget owner. Sent to Controller." and is in the Controller\'s Inbox', () => {
    expect(noPo).toMatchObject({
      decidingRoleId: 'budget-owner',
      escalatedToRoleId: 'controller',
      escalatedBecause: 'no-holder',
      noHolderLine: 'No one holds Budget owner. Sent to Controller.',
    });
    expect(casesToDecideFor(person('claire-bennett'), [noPo]).map((c) => c.id)).toEqual(['TEST-NOPO']);
    expect(can(person('claire-bennett'), 'case.decide', caseAccessResource(noPo)).allowed).toBe(true);
  });

  it('one request to the Admin per deciding role with no holder', () => {
    expect(roleGapRequests().map((r) => [r.toRoleId, r.text])).toEqual([['admin', 'Budget owner has no holder']]);
    const [r] = requestsForUser(person('morgan-ellis'), POST_CYCLE_CASES, NOW);
    expect(r).toMatchObject({ caseId: null, gapRoleId: 'budget-owner', mayComplete: false });
  });

  it('the role-gap request stays with the Admin on the set-up first day and in the daily story (10.3 c)', () => {
    const gapIds = (id: string, now: string) => requestsForUser(person(id), POST_CYCLE_CASES, now).filter((r) => r.gapRoleId).map((r) => r.id);
    for (const now of [FIRST_DAY_CLOCK, NOW, addHoursIso(NOW, 24 * 30)]) {
      expect(gapIds('morgan-ellis', now), now).toEqual(['REQ-GAP-budget-owner']);
      expect(gapIds('elena-marsh', now), now).toEqual([]);
      expect(gapIds('claire-bennett', now), now).toEqual([]);
    }
  });
});

describe('set-up approvals are Inbox decisions (setupApprovalCase)', () => {
  const base = {
    raisedBy: { kind: 'person' as const, id: 'morgan-ellis' },
    raisedByLabel: 'Morgan Ellis (Admin)',
    raiserRoleIds: ['admin' as const],
    raisedAt: NOW,
  };

  it('before roles exist, the mapping goes to the sponsor', () => {
    const c = setupApprovalCase({
      ...base, id: 'TEST-MAP', kind: 'role-mapping', question: 'Approve the roles, their owners and covers?',
      beforeRolesExist: true, stageLine: 'Set-up stage 2 · Roles',
    });
    expect(c).toMatchObject({ caseType: 'access-request', decidingRoleId: 'cfo', status: 'Needs a person' });
    const q = queueFor(person('elena-marsh'), [c], NOW);
    expect(q.toDecide.map((x) => x.id)).toEqual(['TEST-MAP']);
    expect(badgeCount(q)).toBe(1);
  });

  it('people for a role go to its owner, and are decided on the case page', () => {
    const c = setupApprovalCase({
      ...base, id: 'TEST-PEOPLE', kind: 'people', question: 'Who holds the AP lead role?', concernsRoleId: 'ap-lead',
      stageLine: 'Set-up stage 6 · People',
    });
    expect(c.decidingRoleId).toBe('controller');
    const claire = person('claire-bennett');
    expect(casesToDecideFor(claire, [c]).map((x) => x.id)).toEqual(['TEST-PEOPLE']);
    const claimed = ok(claim([c], c.id, claire, NOW, PEOPLE)).cases;
    const done = ok(decideCase(claimed, c.id, claire, 'approve-access-request', '', NOW, PEOPLE)).cases;
    expect(byId(done, c.id).status).toBe('Resolved');
  });

  it('a digital employee assignment and go-live route through route() too', () => {
    const assign = setupApprovalCase({
      ...base, id: 'TEST-AGENT', kind: 'agent-assignment', question: 'Let the Exceptions analyst work under AP lead?',
      concernsRoleId: 'ap-lead', stageLine: 'Set-up stage 7 · Digital employees',
    });
    expect(assign).toMatchObject({ caseType: 'agent-assignment', decidingRoleId: 'controller' });
    const goLive = setupApprovalCase({
      ...base, id: 'TEST-GO', kind: 'go-live', question: 'Accept these gaps and go live?', beforeRolesExist: true,
      stageLine: 'Set-up stage 8 · Go live',
    });
    expect(goLive).toMatchObject({ caseType: 'go-live', decidingRoleId: 'cfo' });
    expect(goLive.secondApproval).toBeUndefined();
  });

  it('an owner-decided approval must name its role', () => {
    expect(() =>
      setupApprovalCase({ ...base, id: 'X', kind: 'people', question: 'Who holds it?', stageLine: 'Set-up stage 6' }),
    ).toThrow();
  });
});
