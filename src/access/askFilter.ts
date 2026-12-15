import { NORVIK_US } from '../data/access/assignments';
import { RECORDED_ANSWERS, type AskFact, type RecordedAnswer } from '../data/askAnswers';
import { findS2PCase } from '../data/s2pCases';
import type { AccessResource } from '../types/access';
import type { OperationalCase } from '../types/console';
import { can, type AccessPerson } from './can';
import { caseResource } from './caseResource';

// K11 (R9): Ask runs as the signed-in person. Every fact of a recorded answer is filtered with
// can(person, 'case.view', ...) before the answer is composed. When nothing is left, or the
// question matches no recorded answer, the reply is one fixed sentence that says nothing about
// what exists. The answer never names what was left out.

/** The one refusal, identical whether or not the data exists. */
export const ASK_REFUSAL = "I can't help with that from your access.";

export type AskReply =
  | { kind: 'answer'; answerId: string; text: string; shown: number; sourceNote: string; actorName: string }
  | { kind: 'refusal'; text: string };

const REFUSAL: AskReply = { kind: 'refusal', text: ASK_REFUSAL };

/** The access facts of one fact: its case when it names one (routing grants apply), else stage, category and entity. */
export function factResource(fact: AskFact, cases: readonly OperationalCase[]): AccessResource {
  const { caseId, stage, category } = fact.needs;
  const record = caseId ? (cases.find((c) => c.id === caseId) ?? findS2PCase(caseId)) : undefined;
  if (record) return caseResource(record);
  return { stage, entity: NORVIK_US, ...(category ? { category } : {}) };
}

/** The facts of an answer the person may see, in order. */
export function visibleFacts(person: AccessPerson, answer: RecordedAnswer, cases: readonly OperationalCase[]): AskFact[] {
  return answer.facts.filter((f) => can(person, 'case.view', factResource(f, cases)).allowed);
}

/** The recorded answer a question asks for: the prompt word for word, or its keywords. */
export function matchAnswer(question: string): RecordedAnswer | undefined {
  const q = question.trim().toLowerCase();
  if (!q) return undefined;
  return (
    RECORDED_ANSWERS.find((a) => a.prompt.toLowerCase() === q) ??
    RECORDED_ANSWERS.find((a) => a.keywords.some((k) => q.includes(k)))
  );
}

/** The answer composed from what this person may see, or the refusal. */
export function answerFor(person: AccessPerson, answer: RecordedAnswer | undefined, cases: readonly OperationalCase[]): AskReply {
  if (!answer || !can(person, 'ask.use').allowed) return REFUSAL;
  const facts = visibleFacts(person, answer, cases);
  if (facts.length === 0) return REFUSAL;
  const text = [answer.lead?.(facts.length), ...facts.map((f) => f.text)].filter(Boolean).join(' ');
  return { kind: 'answer', answerId: answer.id, text, shown: facts.length, sourceNote: answer.sourceNote, actorName: answer.actorName };
}

/** Ask a question as `person`. */
export function ask(person: AccessPerson, question: string, cases: readonly OperationalCase[]): AskReply {
  return answerFor(person, matchAnswer(question), cases);
}
