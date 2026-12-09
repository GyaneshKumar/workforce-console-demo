import { describe, expect, it } from 'vitest';
import { CASE_TYPE_DEFS, FIRST_REVIEW, type OutcomeDef } from './decide';
import { decisionLogEvent } from './caseLifecycle';
import { outcomeDid } from './decisionWording';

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
    const sentence = decisionLogEvent({
      caseId: 'S2P-0000',
      who: 'Priya Raman (Trade compliance lead)',
      did,
      outside: null,
      state: outcome.resultState,
      reason: outcome.reasonRequired ? 'A reason' : '',
    });
    // Who, role, what they did, the case and the outcome.
    expect(sentence.startsWith(`Priya Raman (Trade compliance lead) ${did} on S2P-0000.`)).toBe(true);
    expect(sentence.endsWith(`Outcome: ${outcome.resultState}.`)).toBe(true);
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
    expect(outcomeDid(accept)).toMatch(/^accepted \S+ origin$/);
  });
});
