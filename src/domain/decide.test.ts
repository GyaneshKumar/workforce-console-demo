import { describe, expect, it } from 'vitest';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { caseFilterCounts, casesToDecideFor } from '../data/s2pCases';
import {
  activityLogEntries,
  applyCaseTypeDecision,
  caseDocuments,
  caseTypeChoices,
  caseTypeState,
  isEvidenceReceived,
  withEvidenceReceived,
} from '../utils/caseView';
import { DUTY_REFUND_CLAIM, decide, receiveEvidence, type CaseState } from './decide';

const PRIYA = { personId: 'priya-raman', roleId: 'trade-compliance-lead' } as const;
const BEFORE: CaseState = { caseType: 'duty-correction', status: 'Needs a person', evidenceComplete: false, documentCount: 4 };
const AFTER: CaseState = { ...BEFORE, evidenceComplete: true, documentCount: 5 };
const person = (id: string) => PEOPLE.find((p) => p.id === id)!;

describe('decide: duty refund claim (section 4.1)', () => {
  it('refuses filing while the evidence is not on the case', () => {
    expect(decide(BEFORE, 'file-refund-claim', PRIYA, '', '11:30')).toEqual({
      ok: false,
      why: "Opens when Tembusu's origin evidence is on the case.",
    });
  });

  it('refuses Wait for evidence without a reason', () => {
    const r = decide(BEFORE, 'wait-for-evidence', PRIYA, '   ', '11:30');
    expect(r.ok).toBe(false);
  });

  it('Wait for evidence with a reason gives Sent back and one Activity line', () => {
    const r = decide(BEFORE, 'wait-for-evidence', PRIYA, 'Tembusu promised the certificate today.', '11:30');
    expect(r.ok && r.status).toBe('Sent back');
    expect(r.ok && r.activity.map((l) => l.text)).toEqual([
      'chose to wait for evidence: Tembusu promised the certificate today.',
    ]);
    expect(DUTY_REFUND_CLAIM.sentBackLine).toBe("Waiting for Tembusu's origin evidence · returns by Tue 24 Nov");
  });

  it('Accept China origin with a reason gives Returned and one follow-on case', () => {
    const r = decide(BEFORE, 'accept-declared-origin', PRIYA, 'Shipping documents show China.', '11:30');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.status).toBe('Returned');
    expect(r.followOn?.title).toBe('Claim $10,500 from Tembusu for the duty on lot L-2211?');
    expect(r.followOn?.stageLine).toBe('Invoice 5.3');
    expect(r.activity.map((l) => l.text).reverse()).toEqual([
      'accepted China origin: Shipping documents show China.',
      "Landed cost for NVK-IC-2207 updated to $5.25 a unit. Tembusu's origin corrected to China. Hannah Brooks (Category manager), Claire Bennett (Controller) and David Patel (AP lead) informed.",
    ]);
  });

  it('filing with the evidence gives Waiting for refund and two Activity lines', () => {
    const r = decide(AFTER, 'file-refund-claim', PRIYA, '', '14:20');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.status).toBe('Waiting for refund');
    expect(r.activity.map((l) => l.text).reverse()).toEqual([
      'approved filing the refund claim.',
      'sent the post summary correction to the customs broker with 5 documents. Refund due $10,500.',
    ]);
    expect(r.followOn).toBeUndefined();
  });

  it('offers Wait for evidence only before the evidence, and nothing once decided', () => {
    expect(decide(AFTER, 'wait-for-evidence', PRIYA, 'x', '14:20').ok).toBe(false);
    expect(caseTypeChoices(DUTY_REFUND_CLAIM, AFTER).map((c) => c.label)).toEqual(['File the refund claim', 'Accept China origin']);
    expect(decide({ ...BEFORE, status: 'Sent back' }, 'accept-declared-origin', PRIYA, 'x', '11:30').ok).toBe(false);
  });

  it('nothing in the outcomes says the duty is held, delayed or reduced', () => {
    const text = [DUTY_REFUND_CLAIM.intro, ...DUTY_REFUND_CLAIM.outcomes.flatMap((o) => [o.sentence(BEFORE), o.sentence(AFTER)])].join(' ');
    expect(text).not.toMatch(/\b(hold|held|delay|reduc)/i);
    expect(text.match(/post summary correction/g)?.length).toBe(2); // one per state, one shown at a time
  });
});

describe('the duty case on the seeded cases', () => {
  const duty = POST_CYCLE_CASES.find((c) => c.id === 'S2P-6105')!;

  it('starts with the evidence outstanding and filing unavailable', () => {
    expect(isEvidenceReceived(duty)).toBe(false);
    expect(caseTypeState(duty)).toEqual(BEFORE);
    const choices = caseTypeChoices(DUTY_REFUND_CLAIM, caseTypeState(duty));
    expect(choices.map((c) => c.label)).toEqual(['File the refund claim', 'Wait for evidence', 'Accept China origin']);
    expect(choices[0].unavailable).toEqual({ tag: 'Not available yet', why: "Opens when Tembusu's origin evidence is on the case." });
    expect(choices[0].buttonLabel).toBe('File the refund claim · $10,500');
  });

  // Access spec section 10.3 a: the Supervisor incident S2P-6103 is one more case that needs a person.
  it('Wait for evidence: Needs a person 4, Sent back 1, Priya has nothing to decide', () => {
    const r = applyCaseTypeDecision(POST_CYCLE_CASES, 'S2P-6105', 'wait-for-evidence', PRIYA, 'Chasing.', '2026-11-17T11:30', PEOPLE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const counts = caseFilterCounts(r.cases);
    expect(counts.needsAPerson).toBe(4);
    expect(counts.sentBack).toBe(1);
    expect(casesToDecideFor(person('priya-raman'), r.cases)).toHaveLength(0);
  });

  it('Accept China origin: Returned 1 and S2P-6110 in David Patel\'s Inbox', () => {
    const r = applyCaseTypeDecision(POST_CYCLE_CASES, 'S2P-6105', 'accept-declared-origin', PRIYA, 'China.', '2026-11-17T11:30', PEOPLE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.followOnId).toBe('S2P-6110');
    expect(caseFilterCounts(r.cases).returned).toBe(1);
    expect(casesToDecideFor(person('david-patel'), r.cases).map((c) => c.id)).toEqual(['S2P-6110']);
    const followOn = r.cases.find((c) => c.id === 'S2P-6110')!;
    expect(followOn).toMatchObject({ status: 'Needs a person', decidingRoleId: 'ap-lead', raisedByLabel: 'Trade compliance analyst' });
    // QA: a display name, never the slug; an Activity line saying where it came from; Related both ways.
    expect(followOn.type).toBe('Supplier claim');
    expect(followOn.addedActivity?.map((l) => l.text)).toEqual(['Raised from S2P-6105 by Priya Raman (Trade compliance lead).']);
    expect(followOn.raisedFromId).toBe('S2P-6105');
    expect(r.cases.find((c) => c.id === 'S2P-6105')?.relatedIds).toContain('S2P-6110');
  });

  it('evidence received, then filing: Waiting for refund, counted under In progress', () => {
    const back = withEvidenceReceived(POST_CYCLE_CASES, 'S2P-6105', '2026-11-17T14:10');
    const duty2 = back.find((c) => c.id === 'S2P-6105')!;
    expect(isEvidenceReceived(duty2)).toBe(true);
    expect(caseDocuments(duty2).filter((d) => !d.outstanding)).toHaveLength(5);
    // Pressing twice writes one line.
    expect(withEvidenceReceived(back, 'S2P-6105', '2026-11-17T14:10').find((c) => c.id === 'S2P-6105')!.addedActivity).toHaveLength(1);
    const r = applyCaseTypeDecision(back, 'S2P-6105', 'file-refund-claim', PRIYA, '', '2026-11-17T14:20', PEOPLE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const counts = caseFilterCounts(r.cases);
    // Access spec section 10.3 a: with the Supervisor incident S2P-6103.
    expect(counts.needsAPerson).toBe(4);
    expect(counts.inProgress).toBe(2);
    const logs = activityLogEntries(duty2, r.result.activity, '14:20:00', PEOPLE, 'Approved');
    expect(logs.map((l) => `${l.actor} (${l.actorRole})`)).toEqual([
      'Trade compliance analyst (running under Trade compliance lead)',
      'Priya Raman (Trade compliance lead)',
    ]);
  });
});

describe('receiveEvidence (for R7)', () => {
  it('returns the case with a new 24-hour limit and one Activity line', () => {
    const r = receiveEvidence({ ...BEFORE, status: 'Sent back' }, '2026-11-17T14:10');
    expect(r).toEqual({
      status: 'Needs a person',
      evidenceComplete: true,
      timeLimitAt: '2026-11-18T14:10',
      activity: [
        {
          at: '14:10',
          actor: { kind: 'digital', employeeId: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' },
          text: "received Tembusu's origin evidence and put it on the case, which needs a decision again. The evidence supports Malaysia origin.",
        },
      ],
    });
    expect(receiveEvidence(AFTER, '2026-11-17T14:10')).toBeNull();
  });
});
