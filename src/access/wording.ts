import { ROLES_BY_ID } from '../data/access/roles';
import type { RoleId, S2PStage } from '../types/access';

// Small wording helpers shared by can() reasons and describeAccess() sentences.
// Sentence case, third person, no em-dashes (dev brief, rule 5).

const STAGE_LABELS: Record<S2PStage, string> = {
  need: 'Need',
  source: 'Source',
  order: 'Order',
  receive: 'Receive',
  invoice: 'Invoice',
  pay: 'Pay',
};

export function stageLabel(stage: S2PStage): string {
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
