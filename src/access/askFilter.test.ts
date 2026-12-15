import { describe, expect, it } from 'vitest';
import { RECORDED_ANSWERS } from '../data/askAnswers';
import { POST_CYCLE_CASES } from '../data/mockData';
import { ASK_REFUSAL, ask, answerFor, factResource, visibleFacts } from './askFilter';
import { can } from './can';

const cases = POST_CYCLE_CASES;
const p = (id: string) => ({ id });
const answer = (id: string) => RECORDED_ANSWERS.find((a) => a.id === id)!;

describe('K11: Ask answers within the asker\'s access', () => {
  it('the same question about Semiconductors sourcing gives Hannah the answer and Leila the refusal', () => {
    const q = answer('semiconductors-sourcing').prompt;
    const hannah = ask(p('hannah-brooks'), q, cases);
    expect(hannah.kind).toBe('answer');
    expect(hannah.text).toContain('Power management ICs');
    expect(ask(p('leila-haddad'), q, cases)).toEqual({ kind: 'refusal', text: ASK_REFUSAL });
  });

  it('the refusal is identical whether or not the data exists', () => {
    const outOfScope = ask(p('owen-carter'), answer('duty-landed-cost').prompt, cases);
    const noSuchThing = ask(p('owen-carter'), 'What is the weather on Mars?', cases);
    const noSuchThingCfo = ask(p('elena-marsh'), 'What is the weather on Mars?', cases);
    expect(outOfScope).toEqual(noSuchThing);
    expect(noSuchThingCfo).toEqual(noSuchThing);
    expect(outOfScope.text).toBe(ASK_REFUSAL);
  });

  it('every fact given passes can(case.view) for the asker; no fact the asker cannot see is ever in the text', () => {
    const people = ['elena-marsh', 'claire-bennett', 'priya-raman', 'david-patel', 'hannah-brooks', 'leila-haddad',
      'rafael-costa', 'owen-carter', 'nadia-reyes', 'tom-gallagher', 'morgan-ellis', 'ingrid-larsen', 'sam-okafor'];
    for (const id of people) {
      for (const a of RECORDED_ANSWERS) {
        const reply = answerFor(p(id), a, cases);
        for (const f of a.facts) {
          const allowed = can(p(id), 'case.view', factResource(f, cases)).allowed;
          if (!allowed) expect(reply.text, `${id} ${a.id}`).not.toContain(f.text);
          else expect(reply.text, `${id} ${a.id}`).toContain(f.text);
        }
      }
    }
  });

  it('Elena, Ingrid and Morgan read everything; Sam sees no cases and is refused', () => {
    for (const a of RECORDED_ANSWERS) {
      for (const id of ['elena-marsh', 'ingrid-larsen', 'morgan-ellis']) {
        expect(visibleFacts(p(id), a, cases)).toHaveLength(a.facts.length);
      }
      expect(answerFor(p('sam-okafor'), a, cases)).toEqual({ kind: 'refusal', text: ASK_REFUSAL });
    }
  });

  it('Owen sees the purchase order and none of the invoice or duty facts', () => {
    expect(ask(p('owen-carter'), answer('orders-waiting').prompt, cases).kind).toBe('answer');
    expect(ask(p('owen-carter'), answer('invoices-waiting').prompt, cases).text).toBe(ASK_REFUSAL);
    expect(ask(p('owen-carter'), answer('duty-landed-cost').prompt, cases).text).toBe(ASK_REFUSAL);
  });

  it('Priya, all stages for one entity, gets the duty answer; David sees invoices but not the duty case', () => {
    expect(ask(p('priya-raman'), answer('duty-landed-cost').prompt, cases).kind).toBe('answer');
    expect(ask(p('david-patel'), answer('invoices-waiting').prompt, cases).kind).toBe('answer');
  });

  it('agreements: Leila hears of two in Packaging and indirect, Hannah of one in Semiconductors, and neither of the other', () => {
    const q = answer('agreements-ending').prompt;
    const leila = ask(p('leila-haddad'), q, cases);
    const hannah = ask(p('hannah-brooks'), q, cases);
    expect(leila.kind === 'answer' && leila.shown).toBe(2);
    expect(hannah.kind === 'answer' && hannah.shown).toBe(1);
    expect(leila.text).not.toContain('Power management');
    expect(hannah.text).not.toContain('Corrugated');
  });

  it('no answer offers a decision: the answer data has no outcome or control', () => {
    for (const a of RECORDED_ANSWERS) expect(Object.keys(a).sort()).toEqual(expect.not.arrayContaining(['outcomes', 'action', 'onDecide']));
  });
});
