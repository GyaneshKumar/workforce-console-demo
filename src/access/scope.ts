import type { AccessResource, Scope } from '../types/access';
import { categoriesPhrase, joinAnd, stagesPhrase } from './wording';

// Scope (R2): stage, purchasing category and legal entity decide what a person sees.

export type ScopeDimension = 'stages' | 'categories' | 'entities';

export const ALL_SCOPE_DIMENSIONS: readonly ScopeDimension[] = ['stages', 'categories', 'entities'];

/** The facts of a resource that scope is checked against. */
export type ScopedFacts = Pick<AccessResource, 'stage' | 'category' | 'entity'>;

function valueFor(resource: ScopedFacts, dimension: ScopeDimension): string | undefined {
  if (dimension === 'stages') return resource.stage;
  if (dimension === 'categories') return resource.category;
  return resource.entity;
}

/**
 * The first dimension on which `scope` does not cover `resource`, or null when it covers it.
 * - A dimension set to 'all' covers any value, and also a resource that names no value.
 * - A dimension limited to a list covers a value in the list. A resource that names no value
 *   for that dimension is not covered: it cannot be shown to be inside the list.
 * `dimensions` limits the check (A7: process-scoped case types check stages and entities only).
 */
export function scopeMismatch(
  scope: Scope,
  resource: ScopedFacts,
  dimensions: readonly ScopeDimension[] = ALL_SCOPE_DIMENSIONS,
): ScopeDimension | null {
  for (const dimension of dimensions) {
    const allowed = scope[dimension];
    if (allowed === 'all') continue;
    const list: readonly string[] = allowed;
    const value = valueFor(resource, dimension);
    if (value === undefined || !list.includes(value)) return dimension;
  }
  return null;
}

/** True when `scope` covers `resource` on every checked dimension (see `scopeMismatch`). */
export function scopeCovers(
  scope: Scope,
  resource: ScopedFacts,
  dimensions: readonly ScopeDimension[] = ALL_SCOPE_DIMENSIONS,
): boolean {
  return scopeMismatch(scope, resource, dimensions) === null;
}

/**
 * What a resource names on one dimension, for a reason: "the Source stage",
 * "the Semiconductors category", "Norvik Technologies Inc. (US)". Null if it names nothing.
 */
export function resourcePhrase(resource: ScopedFacts, dimension: ScopeDimension): string | null {
  if (dimension === 'stages') return resource.stage === undefined ? null : stagesPhrase([resource.stage]);
  if (dimension === 'categories') return resource.category === undefined ? null : categoriesPhrase([resource.category]);
  return resource.entity ?? null;
}

/** One dimension of a scope in words: "every stage", "the Invoice and Pay stages". */
export function scopeDimensionPhrase(scope: Scope, dimension: ScopeDimension): string {
  if (dimension === 'stages') return scope.stages === 'all' ? 'every stage' : stagesPhrase(scope.stages);
  if (dimension === 'categories') return scope.categories === 'all' ? 'every category' : categoriesPhrase(scope.categories);
  return scope.entities === 'all' ? 'every legal entity' : joinAnd(scope.entities);
}
