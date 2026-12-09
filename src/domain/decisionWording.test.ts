import { describe, expect, it } from 'vitest';
import { CASE_TYPE_DEFS, FIRST_REVIEW, type OutcomeDef } from './decide';
import { decisionLogEvent } from './caseLifecycle';
import { outcomeConsequence, outcomeDid, outcomeLine } from './decisionWording';
import type { CaseState } from './decide';
import type { CaseStatusName } from '../types/access';

const STATE: CaseState = { status: 'Needs a person', evidenceComplete: true, documentCount: 4 };
const STATUS_WORDS: readonly CaseStatusName[] = ['Needs a person', 'In progress', 'Sent back', 'Returned', 'Waiting for refund', 'Resolved'];

const ALL: { caseType: string; outcome: OutcomeDef }[] = [...CASE_TYPE_DEFS, FIRST_REVIEW].flatMap((d) =>
  d.outcomes.map((outcome) => ({ caseType: d.id, outcome })),
);

/** The label names an approval itself ("Approve the change", "Confirm the call-back and approve"). */
const labelApproves = (label: string) => /\bapprove\b/i.test(label);

describe('every decision says what the person chose (QA, R9 step 3)', () => {
  it('covers every outcome of every case type', () => {
    expect(ALL.length).toBeGreaterThan(30);
    expect(new Set(ALL.map((a) => a.outcome.id)).size).toBe(ALL.length);
  });

  it.each(ALL.map((a) => [a.caseType, a.outcome.id, a.outcome] as const))('%s / %s', (_type, _id, outcome) => {
    const did = outcomeDid(outcome);
    const consequence = outcomeConsequence(outcome, STATE);
    const sentence = decisionLogEvent({
      caseId: 'S2P-0000',
      who: 'Priya Raman (Trade compliance lead)',
      did,
      outside: null,
      outcome: outcomeLine(consequence),
      reason: outcome.reasonRequired ? 'A reason' : '',
    });
    // Who, role, what they did, the case and what it leads to.
    expect(sentence.startsWith(`Priya Raman (Trade compliance lead) ${did} on S2P-0000.`)).toBe(true);
    expect(sentence.endsWith(`Outcome: ${consequence}`)).toBe(true);
    // QA: the Outcome says what happens next in plain words, never a bare case status.
    const bare = consequence.replace(/[.\s]+$/, '').toLowerCase();
    for (const status of STATUS_WORDS) expect(bare).not.toBe(status.toLowerCase());
    expect(consequence.split(/\s+/).length).toBeGreaterThan(4);
    // Never speaks to the reader ("returns to you", "your reason"): a log line is read by others.
    expect(consequence).not.toMatch(/\b(you|your)\b/i);
    expect(consequence).not.toMatch(/^Approving\b|written to the log/i);
    // Never contradicts the choice.
    if (/^(accepted|approved|confirmed)\b/.test(did)) expect(consequence).not.toMatch(/\b(returned|rejected)\b/i);
    if (/^rejected\b/.test(did)) expect(consequence).not.toMatch(/\bapproved\b/i);
    // Never the generic verb where the outcome has its own name.
    expect(did).not.toMatch(/^returned\b/);
    if (!labelApproves(outcome.label)) expect(did).not.toMatch(/\bapproved\b/);
    expect(did).not.toMatch(/^chose "/);
    expect(did).not.toContain('(');
  });

  it('the two lines QA saw now name the choice', () => {
    const find = (id: string) => ALL.find((a) => a.outcome.id === id)?.outcome;
    const resume = find('resume-digital-employee');
    const accept = find('accept-declared-origin');
    if (!resume || !accept) throw new Error('outcome missing');
    expect(outcomeDid(resume)).toBe('resumed the digital employee');
    expect(outcomeDid(resume, { employeeName: 'Onboarding specialist' })).toBe('resumed the Onboarding specialist');
    expect(outcomeConsequence(resume, STATE, { employeeName: 'Onboarding specialist' })).toBe(
      "The Supervisor releases the Onboarding specialist's held work and it carries on under the same rules.",
    );
    expect(outcomeDid(accept)).toMatch(/^accepted \S+ origin$/);
  });
});
