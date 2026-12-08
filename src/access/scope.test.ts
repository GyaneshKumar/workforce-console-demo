import { describe, expect, it } from 'vitest';
import type { Scope } from '../types/access';
import { resourcePhrase, scopeCovers, scopeDimensionPhrase, scopeMismatch } from './scope';

const US = 'Norvik Technologies Inc. (US)';
const DE = 'Norvik Technologies GmbH (DE)';
const ALL: Scope = { stages: 'all', categories: 'all', entities: 'all' };
const AP: Scope = { stages: ['invoice', 'pay'], categories: 'all', entities: [US] };
const SEMIS: Scope = { stages: ['source'], categories: ['Semiconductors'], entities: [US] };

describe('scopeCovers', () => {
  it("'all' covers any value and a resource that names nothing", () => {
    expect(scopeCovers(ALL, { stage: 'need', category: 'Anything', entity: DE })).toBe(true);
    expect(scopeCovers(ALL, {})).toBe(true);
  });

  it('a list covers only values in it', () => {
    expect(scopeCovers(AP, { stage: 'invoice', entity: US })).toBe(true);
    expect(scopeCovers(AP, { stage: 'pay', category: 'Semiconductors', entity: US })).toBe(true);
    expect(scopeMismatch(AP, { stage: 'source', entity: US })).toBe('stages');
    expect(scopeMismatch(AP, { stage: 'pay', entity: DE })).toBe('entities');
    expect(scopeMismatch(SEMIS, { stage: 'source', category: 'Packaging and indirect', entity: US })).toBe('categories');
  });

  it('a list does not cover a resource that names no value for that dimension', () => {
    expect(scopeMismatch(AP, { stage: 'pay' })).toBe('entities');
    expect(scopeMismatch(SEMIS, { stage: 'source', entity: US })).toBe('categories');
  });

  it('checks only the dimensions asked for', () => {
    expect(scopeCovers(SEMIS, { stage: 'source', category: 'Packaging and indirect', entity: US }, ['stages', 'entities'])).toBe(true);
    expect(scopeCovers(SEMIS, { stage: 'source', entity: US }, ['stages', 'entities'])).toBe(true);
    expect(scopeCovers(SEMIS, { stage: 'order', entity: US }, ['stages', 'entities'])).toBe(false);
  });
});

describe('scope wording', () => {
  it('names what a resource is in and what a scope covers', () => {
    expect(resourcePhrase({ stage: 'source' }, 'stages')).toBe('the Source and onboard stage');
    expect(resourcePhrase({ category: 'Semiconductors' }, 'categories')).toBe('the Semiconductors category');
    expect(resourcePhrase({ entity: US }, 'entities')).toBe(US);
    expect(resourcePhrase({}, 'stages')).toBeNull();
    expect(scopeDimensionPhrase(AP, 'stages')).toBe('the Invoice and Pay stages');
    expect(scopeDimensionPhrase(ALL, 'entities')).toBe('every legal entity');
  });
});
