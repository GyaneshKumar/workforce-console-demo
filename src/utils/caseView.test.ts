import { describe, expect, it } from 'vitest';
import { can } from '../access/can';
import { POST_CYCLE_CASES } from '../data/mockData';
import type { OperationalCase } from '../types/console';
import { PURCHASE_ORDER_APPROVAL } from '../domain/decide';
import {
  NO_CHOICE_LABEL,
  addHours,
  canSubmitDecision,
  caseContext,
  caseFacts,
  caseListOrder,
  decisionButtonLabel,
  caseTypeChoices,
  evidenceSummary,
  hoursLeft,
  neighbours,
  reasonHint,
  routeCase,
  stepLine,
  stepStates,
  timeLeftText,
} from './caseView';

const duty = POST_CYCLE_CASES.find((c) => c.id === 'S2P-6105');
if (!duty) throw new Error('S2P-6105 missing from the seed');

const priya = { id: 'priya-raman' };
const elena = { id: 'elena-marsh' };
const owen = { id: 'owen-carter' };

describe('caseFacts', () => {
  it('lets fields on the case record win over the page seed', () => {
    const facts = caseFacts({ id: 'X', stage: 'pay' }, { facts: { stage: 'invoice', entity: 'E' } });
    expect(facts).toEqual({ stage: 'pay', entity: 'E' });
  });
  it('works with no seed', () => {
    expect(caseFacts({ id: 'X' })).toEqual({});
  });
});

describe('routeCase', () => {
  it('routes the $10,500 duty case to the Trade compliance lead, informs the AP lead, 24h limit', () => {
    const { routed } = caseContext(duty);
    expect(routed.decidingRoleId).toBe('trade-compliance-lead');
    expect(routed.informedRoleIds).toEqual(['ap-lead']);
    expect(routed.timeLimitAt).toBe('2026-11-18T08:22');
  });
  it('gives no decider and no time limit when no decision is needed', () => {
    expect(routeCase({ caseType: 'invoice-match-exception', needsDecision: false, raisedAt: '2026-11-17T08:00' })).toEqual({
      decidingRoleId: null,
      informedRoleIds: [],
      timeLimitAt: null,
    });
  });
  it('leaves the decider unknown for a case with no case type', () => {
    expect(routeCase({}).decidingRoleId).toBeUndefined();
  });
  it('keeps a deciding role set on the case', () => {
    expect(routeCase({ caseType: 'duty-correction', amount: 10_500, decidingRoleId: 'controller' }).decidingRoleId).toBe('controller');
  });
  it('hands a duty correction within the digital employee limit to no person', () => {
    const facts = {
      caseType: 'duty-correction' as const,
      stage: 'invoice' as const,
      entity: duty.entity,
      raisedAt: '2026-11-17T08:00',
      raisedBy: { kind: 'digital' as const, id: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' as const },
    };
    expect(routeCase({ ...facts, amount: 500 }).decidingRoleId).toBeNull();
  });
  it('routes through route() only: complete facts are routed, partial facts are never guessed (K4)', () => {
    const facts = {
      caseType: 'duty-correction' as const,
      stage: 'invoice' as const,
      entity: duty.entity,
      raisedAt: '2026-11-17T08:00',
      raisedBy: { kind: 'digital' as const, id: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' as const },
    };
    expect(routeCase({ ...facts, amount: 50_000 })).toEqual({
      decidingRoleId: 'controller',
      informedRoleIds: ['ap-lead'],
      secondApproverRoleId: 'trade-compliance-lead',
      timeLimitAt: '2026-11-18T08:00',
    });
    // Without stage, entity, raisedAt and raisedBy, the old fallback read the authority table; now nothing is guessed.
    expect(routeCase({ caseType: 'duty-correction', amount: 10_500 }).decidingRoleId).toBeUndefined();
  });
});

describe('access for the case page', () => {
  const resource = caseContext(duty).resource;
  it('lets Priya Raman decide the duty case', () => {
    expect(can(priya, 'case.decide', resource).allowed).toBe(true);
  });
  it('lets Elena Marsh see it read-only, with a reason', () => {
    expect(can(elena, 'case.view', resource).allowed).toBe(true);
    const decide = can(elena, 'case.decide', resource);
    expect(decide.allowed).toBe(false);
    expect(decide.reason).toMatch(/read-only/);
  });
  it('keeps the duty case outside the scope of Owen Carter', () => {
    expect(can(owen, 'case.view', resource).allowed).toBe(false);
  });
});

describe('time left', () => {
  it('adds hours across midnight', () => {
    expect(addHours('2026-11-17T08:22', 24)).toBe('2026-11-18T08:22');
  });
  it('rounds to whole hours: 21h at 11:30 for a case raised 08:22', () => {
    expect(hoursLeft('2026-11-18T08:22', '2026-11-17T11:30')).toBe(21);
  });
  it('names the role above', () => {
    expect(timeLeftText(21, 'controller')).toBe('21h left, then Controller');
    expect(timeLeftText(0, null)).toBe('Time limit passed');
  });
});

describe('order and neighbours', () => {
  const mk = (id: string, severity: OperationalCase['severity']) => ({ id, severity, flowId: 'source-to-pay' as const });
  it('sorts worst first and keeps seed order within a severity', () => {
    const order = caseListOrder([mk('a', 'Low'), mk('b', 'High'), mk('c', 'Medium'), mk('d', 'High')], 'source-to-pay');
    expect(order.map((c) => c.id)).toEqual(['b', 'd', 'c', 'a']);
  });
  it('gives previous and next, null at the ends and for an unknown id', () => {
    expect(neighbours(['a', 'b', 'c'], 'b')).toEqual({ previous: 'a', next: 'c' });
    expect(neighbours(['a', 'b', 'c'], 'a')).toEqual({ previous: null, next: 'b' });
    expect(neighbours(['a', 'b', 'c'], 'c')).toEqual({ previous: 'b', next: null });
    expect(neighbours(['a'], 'z')).toEqual({ previous: null, next: null });
  });
});

describe('decision choices', () => {
  const choices = caseTypeChoices(PURCHASE_ORDER_APPROVAL, { caseType: 'po-above-buyer-cap', status: 'Needs a person', evidenceComplete: false, documentCount: 0 });
  it('offers the case type\'s own outcomes, with a reason required to send back or reject', () => {
    expect(choices.map((c) => [c.label, c.reasonRequired, c.kind])).toEqual([
      ['Approve the purchase order', false, 'carry-out'],
      ['Send back to the buyer', true, 'send-back'],
      ['Reject the purchase order', true, 'return'],
    ]);
    expect(reasonHint(choices)).toBe('required to send back to the buyer or reject the purchase order');
  });
  it('reads "Choose an outcome to continue" until a choice is made, then names the action', () => {
    expect(decisionButtonLabel(null)).toBe(NO_CHOICE_LABEL);
    expect(NO_CHOICE_LABEL).toBe('Choose an outcome to continue');
    expect(decisionButtonLabel(choices[1])).toBe('Send back to the buyer');
  });
  it('needs a reason for Send back and Reject only', () => {
    expect(canSubmitDecision(null, 'x')).toBe(false);
    expect(canSubmitDecision(choices[0], '')).toBe(true);
    expect(canSubmitDecision(choices[1], '  ')).toBe(false);
    expect(canSubmitDecision(choices[2], 'No budget')).toBe(true);
  });
  it('offers no plain Approve or Reject', () => {
    expect(choices.map((c) => c.label)).not.toContain('Approve');
    expect(choices.map((c) => c.label)).not.toContain('Reject');
  });
});

describe('step line', () => {
  it('counts documents on the case and outstanding', () => {
    expect(evidenceSummary([{ title: 'a', status: '' }, { title: 'b', status: '', outstanding: true }])).toBe(
      '1 document · 1 outstanding'
    );
    expect(evidenceSummary([{ title: 'a', status: '' }, { title: 'b', status: '' }])).toBe('2 documents · complete');
    expect(evidenceSummary(undefined)).toBeUndefined();
  });
  it('names step 3 by the panel on a case no person decides (S2P-6106), never "Your decision"', () => {
    const steps = stepLine({ status: 'In progress', decidingRoleId: null, noDecisionLabel: 'No decision needed yet' });
    expect(steps.map((s) => s.label)).toEqual(['Raised', 'Evidence gathered', 'No decision needed yet']);
  });
  it('names who decides in step 3 for a watcher, never "Your decision"', () => {
    const steps = stepLine({ status: 'Needs a person', decidingRoleId: 'ap-lead', viewerDecides: false });
    expect(steps[2]).toMatchObject({ label: 'Decision', detail: 'AP lead decides', state: 'current' });
    expect(stepLine({ status: 'Needs a person', decidingRoleId: 'ap-lead', viewerDecides: true })[2].label).toBe('Your decision');
  });
  it('makes "Your decision" current while a person is needed', () => {
    expect(stepStates('Needs a person', 5)).toEqual(['done', 'done', 'current', 'later', 'later']);
    expect(stepStates('Returned', 3)).toEqual(['done', 'done', 'done']);
  });
  it('builds the duty case line as in case.png', () => {
    const { detail, facts, routed } = caseContext(duty);
    const steps = stepLine({
      status: 'Needs a person',
      raisedDetail: 'Trade compliance analyst · 08:22',
      evidenceDetail: evidenceSummary(detail?.documents),
      decidingRoleId: routed.decidingRoleId,
      laterSteps: detail?.laterSteps,
    });
    expect(facts.caseType).toBe('duty-correction');
    expect(steps.map((s) => [s.label, s.detail])).toEqual([
      ['Raised', 'Trade compliance analyst · 08:22'],
      ['Evidence gathered', '4 documents · 1 outstanding'],
      ['Your decision', 'Trade compliance lead'],
      ['Claim filed', 'With the customs broker'],
      ['Refund received', 'Landed cost back to $4.20 a unit'],
    ]);
  });
});
