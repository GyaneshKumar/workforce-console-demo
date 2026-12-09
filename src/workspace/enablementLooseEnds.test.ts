import { describe, expect, it } from 'vitest';
import { queueFor } from '../access/queue';
import { requestsFor } from '../access/requests';
import { NO_STOPS } from '../access/stops';
import { completeRequest } from '../domain/caseRequests';
import { findSetupInboxItem, setupCasesFor, setupInboxFor } from '../domain/setupInbox';
import { isSwitchedOn, SWITCHED_ON_IDS, switchOnMoreDigitalEmployees } from '../domain/switchOn';
import { PEOPLE, POST_CYCLE_CASES, TOUR_TRACKS } from '../data/mockData';
import { createDefaultS2PStageWorkflows, type S2PWorkflowVersion } from '../data/s2pStageWorkflows';
import { isEnabledIn, PAUSED_WAS_DISABLED } from '../data/setup/enablement';
import { decideAssignment, isSetupTourAction, SETUP_INITIAL, startSetup, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import {
  ASK_CLOSED_DECLINED,
  ASK_CLOSED_ENABLED,
  askToEnable,
  askToEnableRefusal,
  declineAskToEnable,
  disableEmployee,
  employeeRunRefusal,
  enableEmployeeInWorkspace,
  enableSwitchView,
  isDisabledForRequests,
  liftResumedStops,
  mayAskToEnable,
  openAskCases,
  pausedAssignments,
  raiseAskToEnable,
  switchOnThroughEnablement,
  TOUR_DISABLE,
  type EnablementState,
} from './enabledEmployees';

// The loose ends of access spec section 14 and Iris FE-06: "Ask to enable", the result of work
// carried out by hand (14.3 points 4 and 5), resume cases raised during set-up, the Demo controls'
// switch-on through enablement, and the tour that shows the switch and the request it sends.

const EXCEPTIONS = 'emp-match-assistant';
const AT = '2026-11-17T10:42';
const LATER = '2026-11-17T11:30';
const person = (id: string) => {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return { id: p.id, name: p.name };
};
const MORGAN = person('morgan-ellis');
const ELENA = person('elena-marsh');
const versions: S2PWorkflowVersion[] = [
  { version: 1, savedBy: 'Morgan Ellis', savedAt: 'Tue 17 Nov · 08:00', stageIndex: 6, summary: 'Baseline', workflows: createDefaultS2PStageWorkflows() },
];
const sample = (): EnablementState => ({ setup: SETUP_INITIAL, cases: POST_CYCLE_CASES, stops: NO_STOPS, versions });

function okResult<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error('why' in r ? String((r as { why?: string }).why) : 'refused');
  return r as Extract<T, { ok: true }>;
}

const disabled = () => okResult(disableEmployee(sample(), MORGAN, EXCEPTIONS, { reason: 'Matching rules under review', confirmation: 'STOP', at: AT }));
const after = (r: { setup: SetupState; cases: EnablementState['cases']; stops: EnablementState['stops'] }): EnablementState => ({ setup: r.setup, cases: r.cases, stops: r.stops, versions });

describe('Ask to enable (Iris FE-06, Kiran 14.4)', () => {
  it('is offered only to a person who may edit the flow and not enable: the Admin enables directly, others cannot edit', () => {
    expect(mayAskToEnable(SETUP_INITIAL, 'morgan-ellis')).toBe(false);
    for (const p of PEOPLE) expect(mayAskToEnable(SETUP_INITIAL, p.id), p.id).toBe(false);
    const off = after(disabled());
    expect(askToEnableRefusal(off, 'morgan-ellis', EXCEPTIONS)).toBe('You can enable it yourself.');
    expect(askToEnableRefusal(off, 'elena-marsh', EXCEPTIONS)).toBe('Only a person who can edit the process flow can ask to enable a digital employee.');
    expect(askToEnable(off, ELENA, EXCEPTIONS, LATER).ok).toBe(false);
    expect(askToEnableRefusal(sample(), 'morgan-ellis', 'emp-sourcing-analyst')).toBe('Designed, not live. It cannot be enabled until it is live.');
  });

  const off = after(disabled());
  const asked = okResult(raiseAskToEnable(off, ELENA, EXCEPTIONS, LATER));
  const ask = openAskCases(asked.cases, EXCEPTIONS)[0];

  it('raises a request in the Admin\'s Inbox, on a case listed in Cases, and logs it', () => {
    expect(ask.title).toBe('Ask to enable the Exceptions analyst for Norvik');
    expect(ask.listed).toBe(true);
    expect(ask.needsDecision).toBe(false);
    const inAdmin = requestsFor({ id: 'morgan-ellis' }, asked.cases, LATER).filter((r) => r.caseId === ask.id);
    expect(inAdmin.map((r) => r.text)).toEqual(['Enable the Exceptions analyst for Norvik']);
    expect(queueFor({ id: 'morgan-ellis' }, asked.cases, LATER).requests.some((r) => r.caseId === ask.id)).toBe(true);
    expect(asked.logs[0].event).toBe(`Elena Marsh (CFO) asked an Admin to enable Exceptions analyst for Norvik (${ask.id}).`);
    expect(raiseAskToEnable(after(asked), ELENA, EXCEPTIONS, LATER)).toEqual({ ok: false, why: `Already asked in ${ask.id}. It closes when an Admin enables it or declines.` });
    // The Admin sees it beside the switch, with Decline.
    const view = enableSwitchView(after(asked), 'morgan-ellis', EXCEPTIONS);
    expect(view.asks.map((a) => a.caseId)).toEqual([ask.id]);
    expect(view.mayDeclineAsks).toBe(true);
    expect(enableSwitchView(after(asked), 'elena-marsh', EXCEPTIONS).mayDeclineAsks).toBe(false);
  });

  it('closes as enabled when the Admin enables it, and leaves the Inbox', () => {
    const on = okResult(enableEmployeeInWorkspace(after(asked), MORGAN, EXCEPTIONS, 'Review done', '2026-11-17T12:00'));
    const closed = on.cases.find((c) => c.id === ask.id)!;
    expect(closed.status).toBe('Resolved');
    expect(closed.closedOutcome).toBe(ASK_CLOSED_ENABLED);
    expect(closed.requests?.[0].done?.personId).toBe('morgan-ellis');
    expect(requestsFor({ id: 'morgan-ellis' }, on.cases, '2026-11-17T12:01').some((r) => r.caseId === ask.id)).toBe(false);
    expect(on.logs[0].event).toMatch(new RegExp(`1 request to enable it closed: ${ask.id}\\.$`));
  });

  it('closes as declined when the Admin declines with a reason; nobody else may, and never without a reason', () => {
    expect(declineAskToEnable(after(asked), ELENA, ask.id, 'No', '2026-11-17T12:00').ok).toBe(false);
    expect(declineAskToEnable(after(asked), MORGAN, ask.id, '  ', '2026-11-17T12:00')).toEqual({ ok: false, why: 'Give a reason to decline.' });
    const d = okResult(declineAskToEnable(after(asked), MORGAN, ask.id, 'Matching rules still under review.', '2026-11-17T12:00'));
    const closed = d.cases.find((c) => c.id === ask.id)!;
    expect(closed.closedOutcome).toBe(ASK_CLOSED_DECLINED);
    expect(closed.requests?.[0].done).toMatchObject({ outcome: 'cannot', reason: 'Matching rules still under review' });
    expect(isEnabledIn(d.setup, EXCEPTIONS)).toBe(false);
    expect(d.logs[0].event).toBe(`Morgan Ellis (Admin) declined to enable Exceptions analyst for Norvik (${ask.id}). Reason: Matching rules still under review.`);
  });
});

describe('Kiran 14.3 points 4 and 5: work carried out by hand, and requests it raised, after a disable', () => {
  const off = disabled();
  const isDisabled = (id: string) => isDisabledForRequests(off.setup, id);
  const c6106 = off.cases.find((c) => c.id === 'S2P-6106')!;
  const carryOut = c6106.requests!.find((r) => r.carryOutFor === EXCEPTIONS)!;
  const dock = c6106.requests!.find((r) => r.toRoleId === 'receiving-clerk')!;
  const people = PEOPLE;

  it('the handover request is marked as carrying out the disabled one\'s work', () => {
    expect(carryOut.toRoleId).toBe('ap-lead');
    expect(carryOut.text).toMatch(/^Carry this out by hand: .*Exceptions analyst was disabled on [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} at \d{2}:\d{2}\.$/);
    expect(isDisabled(EXCEPTIONS)).toBe(true);
  });

  it('a request it raised, completed now, wakes nothing: the result goes to the role it ran under', () => {
    const r = okResult(completeRequest(off.cases, 'S2P-6106', dock.id, { id: 'tom-gallagher' }, 'done', '', LATER, people, { isDisabled }));
    const c = r.cases.find((x) => x.id === 'S2P-6106')!;
    expect(c.status).toBe('In progress');
    expect(c.addedActivity?.[0].text).toBe('sent the result to AP lead: the Exceptions analyst that asked is disabled.');
    expect(c.addedActivity?.some((l) => l.actor?.kind === 'digital')).toBe(false);
    // The AP lead already has the case as a request; no duplicate information item.
    expect(c.forInformationOf).toBeUndefined();
    // Then the AP lead carries the work out by hand: the result goes where the Exceptions analyst's would have.
    const done = okResult(completeRequest(r.cases, 'S2P-6106', carryOut.id, { id: 'david-patel' }, 'done', '', '2026-11-17T11:40', people, { isDisabled }));
    const closed = done.cases.find((x) => x.id === 'S2P-6106')!;
    expect(closed.status).toBe('Resolved');
    expect(closed.addedActivity?.[0].text).toBe('carried out by hand the work the Exceptions analyst was due to do; the result is recorded on the case as its own would have been, and the case is closed.');
    expect(done.events.some((e) => e.logEvent.startsWith('David Patel (AP lead) carried out by hand the work the Exceptions analyst was due to do'))).toBe(true);
  });

  it('carried out by hand first: the case waits for its other open request, then closes', () => {
    const first = okResult(completeRequest(off.cases, 'S2P-6106', carryOut.id, { id: 'david-patel' }, 'done', '', LATER, people, { isDisabled }));
    expect(first.cases.find((x) => x.id === 'S2P-6106')!.status).toBe('In progress');
    const second = okResult(completeRequest(first.cases, 'S2P-6106', dock.id, { id: 'tom-gallagher' }, 'done', '', '2026-11-17T11:40', people, { isDisabled }));
    expect(second.cases.find((x) => x.id === 'S2P-6106')!.status).toBe('Resolved');
  });

  it('a case Sent back to it returns to the role that decides it once the work is carried out by hand', () => {
    const sentBack = { ...c6106, status: 'Sent back' as const, decidingRoleId: 'ap-lead' as const, requests: [carryOut] };
    const r = okResult(completeRequest([sentBack], 'S2P-6106', carryOut.id, { id: 'david-patel' }, 'done', '', LATER, people, { isDisabled }));
    expect(r.cases[0].status).toBe('Needs a person');
    expect(r.cases[0].addedActivity?.[0].text).toMatch(/the case returns to AP lead to decide\.$/);
  });

  it('while it is enabled, completing its request still wakes it, as before', () => {
    const r = okResult(completeRequest(POST_CYCLE_CASES, 'S2P-6106', dock.id, { id: 'tom-gallagher' }, 'done', '', LATER, people, { isDisabled: (id) => isDisabledForRequests(SETUP_INITIAL, id) }));
    const c = r.cases.find((x) => x.id === 'S2P-6106')!;
    expect(c.status).toBe('Resolved');
    expect(c.addedActivity?.some((l) => l.actor?.kind === 'digital')).toBe(true);
  });
});

/** The new organisation, run by its tour until a digital employee is approved for a role, before go-live. */
function newOrgWithApprovedAssignment(): SetupState {
  const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
  let s = startSetup();
  for (const step of track.steps) {
    const a = step.action;
    if (s.digital.assignments.some((x) => x.status === 'approved')) return s;
    if (!a || !(isSetupTourAction(a) || isSetupTourMove(a))) continue;
    const r = runTourStepAction(s, a, step.personaId ?? track.personaId!);
    if (r.ok) s = r.next;
  }
  if (s.digital.assignments.some((x) => x.status === 'approved') && !s.goLive.carriedOutById) return s;
  throw new Error('The tour approves no assignment before go-live');
}

describe('Item 3: a resume raised during set-up is in the set-up Inbox and Cases', () => {
  const s0 = newOrgWithApprovedAssignment();
  const asg = s0.digital.assignments.find((a) => a.status === 'approved')!;
  const off = okResult(disableEmployee({ setup: s0, cases: [], stops: NO_STOPS, versions }, MORGAN, asg.employeeId, { reason: 'Review', confirmation: 'STOP', at: AT }));
  const on = okResult(enableEmployeeInWorkspace(after(off), MORGAN, asg.employeeId, 'Review done', LATER));

  it('raises no daily case: the assignment goes back to its owner as a set-up proposal to resume', () => {
    expect(on.cases.filter((c) => c.enablement?.kind === 'resume')).toHaveLength(0);
    const a = on.setup.digital.assignments.find((x) => x.id === asg.id)!;
    expect(a.status).toBe('waiting');
    expect(a.moveUp).toBeNull();
    expect(pausedAssignments(on.setup, asg.employeeId).map((p) => p.resumeCaseId)).toEqual([asg.id]);
    expect(employeeRunRefusal(on.setup, asg.employeeId)).toMatch(new RegExp(`^${PAUSED_WAS_DISABLED}\\.`));
  });

  const item = findSetupInboxItem(on.setup, asg.id)!;
  const owner = item?.deciderIds[0];

  it('the owner has it in the set-up Inbox and in Cases, worded as a resume', () => {
    expect(item.question).toMatch(/^Resume the .+ under .+ in "proposes only"\?$/);
    expect(item.record?.stageLine).toBe(`Set-up stage 7 · Digital employees · ${PAUSED_WAS_DISABLED}`);
    expect(setupInboxFor(on.setup, owner).map((i) => i.id)).toContain(asg.id);
    expect(setupCasesFor(on.setup, owner).map((c) => c.id)).toContain(asg.id);
    expect(item.deciderIds).not.toContain('morgan-ellis');
  });

  it('approving it resumes it in "proposes only" and lifts the disable\'s stop', () => {
    const approved = okResult(decideAssignment(on.setup, owner, asg.id, 'approve', ''));
    expect(pausedAssignments(approved.next, asg.employeeId)).toHaveLength(0);
    expect(employeeRunRefusal(approved.next, asg.employeeId)).toBeNull();
    expect(on.stops.employees).toContain(asg.employeeId);
    expect(liftResumedStops(approved.next, on.stops).employees).not.toContain(asg.employeeId);
    expect(liftResumedStops(on.setup, on.stops)).toBe(on.stops);
  });
});

describe('Item 4: the Demo controls\' switch-on goes through enablement', () => {
  const switched = okResult(switchOnMoreDigitalEmployees({ cases: POST_CYCLE_CASES, now: AT }));

  it('refuses anyone but an Admin, with the reason, and changes nothing', () => {
    const r = switchOnThroughEnablement({ ...sample(), cases: switched.cases }, ELENA, SWITCHED_ON_IDS, AT);
    expect(r).toEqual({ ok: false, why: 'Switching them on enables them for Norvik, and only an Admin does that. Switch person to an Admin, such as Morgan Ellis.' });
  });

  it('as the Admin, each is enabled with a reason and logged; designed ones are still refused without the switch-on', () => {
    const r = switchOnThroughEnablement({ ...sample(), cases: switched.cases }, MORGAN, SWITCHED_ON_IDS, AT);
    if (!r.ok) throw new Error(r.why);
    for (const id of SWITCHED_ON_IDS) expect(isEnabledIn(r.result.setup, id), id).toBe(true);
    expect(r.result.logs).toHaveLength(3);
    for (const l of r.result.logs) expect(l.event).toMatch(/^Morgan Ellis \(Admin\) enabled the .+ for Norvik\. Reason: Live in the catalogue from today/);
    expect(isSwitchedOn(r.result.cases)).toBe(true);
    expect(enableEmployeeInWorkspace(sample(), MORGAN, SWITCHED_ON_IDS[0], 'x', AT).ok).toBe(false);
    // Switched on, they are live: the switch shows on, and disabling needs the typed word.
    const view = enableSwitchView({ ...sample(), setup: r.result.setup, cases: r.result.cases }, 'morgan-ellis', SWITCHED_ON_IDS[0]);
    expect(view.designed).toBe(false);
    expect(view.on).toBe(true);
    expect(view.confirmationWord).toBe('STOP');
  });
});

describe('Item 6: "Three more digital employees" shows the switch and the request a disable sends', () => {
  const t = TOUR_TRACKS.find((x) => x.id === 'more-digital-employees')!;

  it('the tour disables the Exceptions analyst as the Admin and then shows the AP lead\'s request', () => {
    const disableStep = t.steps.find((s) => s.action === 'disable-tour-employee')!;
    expect(disableStep.personaId).toBe('morgan-ellis');
    const r = okResult(disableEmployee(sample(), MORGAN, TOUR_DISABLE.employeeId, { reason: TOUR_DISABLE.reason, confirmation: TOUR_DISABLE.confirmation, at: AT }));
    const next = t.steps[t.steps.indexOf(disableStep) + 1];
    const queue = queueFor({ id: next.personaId! }, r.cases, AT);
    expect(queue.requests.map((q) => q.caseId)).toContain(next.inboxRowId);
    expect(queue.requests.find((q) => q.caseId === next.inboxRowId)?.text).toMatch(/^Carry this out by hand:/);
  });
});

describe('Ask to enable: one Inbox item for the Admin', () => {
  it('the request only, never a "for your information" copy beside it', () => {
    const off = after(disabled());
    const asked = okResult(raiseAskToEnable(off, ELENA, EXCEPTIONS, LATER));
    const id = openAskCases(asked.cases, EXCEPTIONS)[0].id;
    const q = queueFor({ id: 'morgan-ellis' }, asked.cases, LATER);
    expect(q.requests.filter((r) => r.caseId === id)).toHaveLength(1);
    expect(q.information.filter((c) => c.id === id)).toHaveLength(0);
  });
});

describe('Ask to enable: the case says how it closed', () => {
  it('the Admin\'s decline, with the reason, is on the case activity', () => {
    const asked = okResult(raiseAskToEnable(after(disabled()), ELENA, EXCEPTIONS, LATER));
    const id = openAskCases(asked.cases, EXCEPTIONS)[0].id;
    const d = okResult(declineAskToEnable(after(asked), MORGAN, id, 'Still under review', '2026-11-17T12:00'));
    expect(d.cases.find((c) => c.id === id)?.addedActivity?.[0]).toMatchObject({ actor: { kind: 'person', personId: 'morgan-ellis' }, text: 'declined to enable it: Still under review.' });
  });
});
