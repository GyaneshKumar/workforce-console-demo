import { describe, expect, it } from 'vitest';
import type { OperationalCase } from '../types/console';
import { applyCaseTypeDecision, withEvidenceReceived } from '../utils/caseView';
import { getDecisionsForUser } from '../utils/inboxDecisions';
import { casesVisibleTo } from '../utils/visibleCases';
import { countNeedsAPerson } from '../utils/caseCounts';
import {
  BANK_CHANGE_VERIFIED_LABEL,
  HOME_FIGURES,
  homeControls,
  homeCountsFor,
  homeDecisionRows,
  homeDigitalEmployees,
  homeStages,
  payStageLine,
  suggestedNextStep,
} from './cfoData';
import { PEOPLE, POST_CYCLE_CASES } from './mockData';
import { partStageRows } from './s2pPartTimeline';
import { ALL_S2P_STEPS, s2pLiveStepCodes } from './s2pFlowData';
import { S2P_HISTORY_CASES } from './s2pCases';
import { S2P_STORY } from './s2pStory';

const ELENA = PEOPLE.find((p) => p.id === 'elena-marsh')!;
const DUTY_ID = 'S2P-6105';
const PRIYA = { personId: 'priya-raman', roleId: 'trade-compliance-lead' as const };

const withStatus = (cases: readonly OperationalCase[], id: string, status: OperationalCase['status']) =>
  cases.map((c) => (c.id === id ? { ...c, status } : c));

/** The duty case through the tour: wait for evidence, evidence arrives, file the claim. */
function dutyStates(): { name: string; cases: OperationalCase[] }[] {
  const waited = applyCaseTypeDecision(POST_CYCLE_CASES, DUTY_ID, 'wait-for-evidence', PRIYA, 'Origin evidence requested from Tembusu this morning.', '2026-11-17T11:40', PEOPLE);
  if (!waited.ok) throw new Error(waited.why);
  const evidence = withEvidenceReceived(waited.cases, DUTY_ID, '2026-11-17T14:10');
  const filed = applyCaseTypeDecision(evidence, DUTY_ID, 'file-refund-claim', PRIYA, '', '2026-11-17T14:20', PEOPLE);
  if (!filed.ok) throw new Error(filed.why);
  const returned = applyCaseTypeDecision(POST_CYCLE_CASES, DUTY_ID, 'accept-declared-origin', PRIYA, 'Supplier confirmed China origin.', '2026-11-17T11:40', PEOPLE);
  if (!returned.ok) throw new Error(returned.why);
  return [
    { name: 'seed', cases: [...POST_CYCLE_CASES] },
    { name: 'waiting for evidence', cases: waited.cases },
    { name: 'evidence received', cases: evidence },
    { name: 'claim filed', cases: filed.cases },
    { name: 'declared origin accepted', cases: returned.cases },
    { name: 'bank change approved', cases: withStatus(POST_CYCLE_CASES, 'S2P-6109', 'Resolved') },
    { name: 'PO-4502 approved', cases: withStatus(POST_CYCLE_CASES, 'S2P-3102', 'Resolved') },
  ];
}

describe('Home for the CFO (UI-06)', () => {
  // Access spec section 10.3 a: the Supervisor incident S2P-6103 is a fifth decision, with the Controller.
  it('headline count equals the decision rows and the Cases "Needs a person" count', () => {
    const counts = homeCountsFor(ELENA, POST_CYCLE_CASES, 'your team');
    expect(counts.headline).toBe('Nothing needs you right now. Five decisions are with your team.');
    expect(counts.forYou).toHaveLength(0);
    expect(counts.withOthers.map((c) => c.id)).toEqual(['S2P-6109', 'S2P-6105', 'S2P-6104', 'S2P-6103', 'S2P-3102']);
    expect(counts.needsAPerson).toBe(countNeedsAPerson(casesVisibleTo(ELENA, POST_CYCLE_CASES, 'source-to-pay'), 'source-to-pay'));
    expect(counts.withOthers).toHaveLength(counts.needsAPerson);
  });

  it('rows read as section 3.4: stage, role, holder, business note, time left, amount', () => {
    const rows = homeDecisionRows(homeCountsFor(ELENA, POST_CYCLE_CASES, 'your team').withOthers, PEOPLE);
    expect(rows.map((r) => [r.line, r.timeLeft, r.amount])).toEqual([
      ["Source and onboard · with Supplier master lead · unclaimed · then Controller as second approver · before Friday's run", '20h left', null],
      ['Invoice · with Trade compliance lead · Priya Raman · duty paid Friday', '21h left', '$10,500'],
      ['Source and onboard · with Supplier master lead · unclaimed · first order waiting', '22h left', null],
      // Access spec section 10.3 a: the Supervisor incident, decided by the owner of Supplier master lead.
      ['Source and onboard · with Controller · unclaimed', '22h left', null],
      ['Order · with Procurement operations lead · Owen Carter', '23h left', '$31,800'],
    ]);
  });

  it('the stage strip reads section 3.5 and its waiting lines add up to the decisions list', () => {
    const rows = homeCountsFor(ELENA, POST_CYCLE_CASES, 'your team').withOthers;
    const stages = homeStages(POST_CYCLE_CASES, rows, PEOPLE);
    expect(stages.map((s) => s.line)).toEqual(S2P_STORY.stageStrip.map((r) => r.line));
    // Access spec section 10.3 a: the Supervisor incident adds one waiting on the Controller at Source and onboard.
    expect(stages.map((s) => s.waiting.map((w) => w.text).join('; ') || null)).toEqual(
      S2P_STORY.stageStrip.map((r) => (r.waiting === '2 waiting on Supplier master lead' ? `${r.waiting}; 1 waiting on Controller` : r.waiting)),
    );
    expect(stages.flatMap((s) => s.waiting).reduce((n, w) => n + w.count, 0)).toBe(rows.length);
  });

  it('stage chips and the digital employees card match the live steps', () => {
    const stages = homeStages(POST_CYCLE_CASES, [], PEOPLE);
    stages.forEach((s) => expect(s.live, s.name).toBe(s2pLiveStepCodes(s.number).length > 0));
    const live = new Set(ALL_S2P_STEPS.filter((s) => s.live).map((s) => s.digitalEmployee));
    const employees = homeDigitalEmployees(false);
    expect(employees.map((e) => e.name)).toEqual(['Onboarding specialist', 'Exceptions analyst', 'Trade compliance analyst']);
    employees.forEach((e) => expect(live.has(e.name)).toBe(true));
    expect(employees.map((e) => e.runsUnder)).toEqual(['Supplier master lead', 'AP lead', 'Trade compliance lead']);
    expect(employees.map((e) => e.health)).toEqual(['Attention', 'Healthy', 'Healthy']);
    expect(homeDigitalEmployees(true).every((e) => e.health === 'Stopped')).toBe(true);
  });

  it('every figure carries its period', () => {
    expect(HOME_FIGURES).toHaveLength(4);
    for (const f of HOME_FIGURES) expect(f.detail).toMatch(/^(this week|current run rate)/);
  });

  it('the suggested next step opens S2P-6105 with the copy of section 3.5', () => {
    const next = suggestedNextStep(POST_CYCLE_CASES, PEOPLE);
    expect(next).toEqual({
      caseId: DUTY_ID,
      title: 'See how a $10,500 duty difference was caught the morning the invoice matched',
      body: 'The Trade compliance analyst found a China origin on lot L-2211 that the landed cost did not include. Priya Raman decides whether Norvik claims it back.',
    });
  });

  it('controls held this week follow S2P-6109, and the Pay line releases the held invoices', () => {
    expect(homeControls(POST_CYCLE_CASES).map((c) => `${c.label} ${c.count} ${c.tone}`)).toEqual([
      'segregation-of-duties breaks 0 ok',
      'duplicate invoices stopped 1 ok',
      'bank detail change waiting for call-back 1 amber',
      'supervisor incident open 1 amber',
    ]);
    const approved = withStatus(POST_CYCLE_CASES, 'S2P-6109', 'Resolved');
    expect(homeControls(approved)[2]).toEqual({ label: BANK_CHANGE_VERIFIED_LABEL, count: 1, tone: 'ok' });
    expect(payStageLine(POST_CYCLE_CASES)).toBe('Next run Fri · 186 invoices, $612,400 · 3 held ($18,240) for a bank change');
    expect(payStageLine(approved)).toBe('Next run Fri · 186 invoices, $612,400 · none held');
  });
});

describe('Every Home line about a case follows its current status', () => {
  it('the duty case never reads "Correction approved", and each state is worded from the case', () => {
    const bodies = dutyStates().map(({ name, cases }) => {
      const next = suggestedNextStep(cases, PEOPLE)!;
      const text = JSON.stringify({ next, timeline: partStageRows(ELENA, cases, S2P_HISTORY_CASES) });
      expect(text, name).not.toMatch(/Correction approved/);
      return [name, next.body.split('. ').slice(1).join('. ')];
    });
    expect(Object.fromEntries(bodies)).toMatchObject({
      seed: 'Priya Raman decides whether Norvik claims it back.',
      'waiting for evidence': expect.stringMatching(/waits for Tembusu's origin evidence/),
      'evidence received': expect.stringMatching(/decides whether Norvik claims it back/),
      'claim filed': 'The refund claim is filed. The case waits for the refund and needs nobody.',
      'declared origin accepted': 'The declared origin was accepted, so Norvik does not claim the duty back.',
    });
  });

  it('the part timeline shows the duty case with its current status, once', () => {
    for (const { name, cases } of dutyStates()) {
      const duty = cases.find((c) => c.id === DUTY_ID)!;
      // R10's part timeline on Flow (partStageRows) replaced the Home one: one row links the duty case.
      const linked = partStageRows(ELENA, cases, S2P_HISTORY_CASES).filter((r) => r.caseId === DUTY_ID);
      expect(linked, name).toHaveLength(1);
      expect(linked[0].caseLabel, name).toBe(duty.id);
    }
  });

  // Access spec section 10.3 a: four, with the Supervisor incident S2P-6103.
  it('after the claim is filed: four decisions, nothing waiting at Invoice', () => {
    const filed = dutyStates().find((s) => s.name === 'claim filed')!.cases;
    const counts = homeCountsFor(ELENA, filed, 'your team');
    expect(counts.headline).toBe('Nothing needs you right now. Four decisions are with your team.');
    const invoice = homeStages(filed, counts.withOthers, PEOPLE).find((s) => s.name === 'Invoice')!;
    expect(invoice.waiting).toEqual([]);
  });

  it('the Order line follows PO-4502', () => {
    const approved = withStatus(POST_CYCLE_CASES, 'S2P-3102', 'Resolved');
    const order = homeStages(approved, [], PEOPLE).find((s) => s.name === 'Order')!;
    expect(order.line).toBe('PO-4502 approved today');
  });
});

describe('Home for everyone agrees with Inbox and Cases', () => {
  it('has 13 people (the second Admin is withdrawn)', () => {
    expect(PEOPLE).toHaveLength(13);
  });

  for (const { name, cases } of dutyStates()) {
    it(`for all people, ${name}`, () => {
      for (const p of PEOPLE) {
        const counts = homeCountsFor(p, cases, 'others');
        const inbox = getDecisionsForUser({ currentUser: p, cycleRan: true, cases });
        const visible = casesVisibleTo(p, cases, 'source-to-pay');
        expect(counts.forYou.map((c) => c.id).sort(), p.id).toEqual(inbox.map((c) => c.id).sort());
        expect(counts.forYou.length + counts.withOthers.length, p.id).toBe(countNeedsAPerson(visible, 'source-to-pay'));
        expect(counts.needsAPerson, p.id).toBe(countNeedsAPerson(visible, 'source-to-pay'));
        const ids = new Set(visible.map((c) => c.id));
        counts.withOthers.forEach((c) => expect(ids.has(c.id), `${p.id} ${c.id}`).toBe(true));
      }
    });
  }
});
