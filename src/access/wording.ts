import { ROLES_BY_ID } from '../data/access/roles';
import { S2P_STORY, type S2PStageName } from '../data/s2pStory';
import { ALL_S2P_STAGES, type RoleId, type S2PStage } from '../types/access';

// Small wording helpers shared by can() reasons and describeAccess() sentences.
// Sentence case, third person, no em-dashes (dev brief, rule 5).

/**
 * Rohan's stage names (rohan-s2p-process.md section 2), not retyped: read from the story's
 * stage strip, which lists the six stages in order. `ALL_S2P_STAGES` is in the same order; a test pins both.
 */
function stageLabels(): Record<S2PStage, S2PStageName> {
  const names = S2P_STORY.stageStrip.map((row) => row.stage);
  if (names.length !== ALL_S2P_STAGES.length) {
    throw new Error(`Expected ${ALL_S2P_STAGES.length} stages in the story's stage strip, found ${names.length}`);
  }
  const [need, source, order, receive, invoice, pay] = names;
  return { need, source, order, receive, invoice, pay };
}

const STAGE_LABELS = stageLabels();

/** "Need", "Source and onboard", ... */
export function stageLabel(stage: S2PStage): S2PStageName {
  return STAGE_LABELS[stage];
}

/** "a", "b and c" */
export function joinAnd(items: readonly string[]): string {
  return joinWith(items, 'and');
}

/** "a", "b or c" */
export function joinOr(items: readonly string[]): string {
  return joinWith(items, 'or');
}

function joinWith(items: readonly string[], word: string): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;
}

/**
 * A role name with its article, for running text: "the CFO", "the Controller" (one per
 * company), otherwise "a" or "an" by the first letter: "an AP lead", "a Category manager".
 */
export function roleWithArticle(roleId: RoleId): string {
  const name = ROLES_BY_ID[roleId].name;
  if (roleId === 'cfo' || roleId === 'controller') return `the ${name}`;
  return /^[AEIOU]/.test(name) ? `an ${name}` : `a ${name}`;
}

/** The same, capitalised for the start of a sentence. */
export function roleWithArticleAtStart(roleId: RoleId): string {
  const text = roleWithArticle(roleId);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "the Source stage", "the Invoice and Pay stages" */
export function stagesPhrase(stages: readonly S2PStage[]): string {
  const labels = stages.map(stageLabel);
  return `the ${joinAnd(labels)} ${labels.length === 1 ? 'stage' : 'stages'}`;
}

/** "the Semiconductors category", "the Semiconductors and Packaging and indirect categories" */
export function categoriesPhrase(categories: readonly string[]): string {
  return `the ${joinAnd(categories)} ${categories.length === 1 ? 'category' : 'categories'}`;
}

/** "Claire Bennett decides", "Claire Bennett and Grace Lindqvist decide": the verb agrees with a rendered list of people. */
export function withVerb(subject: string, singular: string, plural: string): string {
  return `${subject} ${/ and |\d+ others$/.test(subject) ? plural : singular}`;
}
