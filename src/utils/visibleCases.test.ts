import { describe, expect, it } from 'vitest';
import { can } from '../access/can';
import { caseFilterCounts, moreResolvedLine, S2P_MORE_RESOLVED_IDS } from '../data/s2pCases';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { countNeedsAPerson } from './caseCounts';
import { caseContext } from './caseView';
import { casesVisibleTo } from './visibleCases';

const listedFor = (personId: string) => {
  const person = PEOPLE.find((p) => p.id === personId);
  if (!person) throw new Error(`no person ${personId}`);
  return casesVisibleTo(person, POST_CYCLE_CASES, 'source-to-pay').filter((c) => c.listed !== false);
};

// [person, Needs a person, In progress, Sent back, Returned, Resolved, All, badge, listed ids when few]
// Access spec section 10: the Supervisor incident S2P-6103 (Source and onboard) is one more case
// that needs a person, and the Receiving clerk sees S2P-6106 because a request on it is addressed to that role.
const EXPECTED: [string, number, number, number, number, number, number, number, string[] | null][] = [
  ['elena-marsh', 5, 1, 0, 0, 59, 65, 5, null],
  ['morgan-ellis', 5, 1, 0, 0, 59, 65, 5, null],
  ['claire-bennett', 5, 1, 0, 0, 59, 65, 5, null],
  ['priya-raman', 5, 1, 0, 0, 59, 65, 5, null],
  ['ingrid-larsen', 5, 1, 0, 0, 59, 65, 5, null],
  ['david-patel', 2, 1, 0, 0, 59, 62, 2, null],
  ['hannah-brooks', 4, 0, 0, 0, 0, 4, 4, ['S2P-6109', 'S2P-6104', 'S2P-3102', 'S2P-6103']],
  // Interim ruling Q2 (K4): S2P-3102 names Semiconductors, so only Hannah Brooks is the informed Category manager.
  ['leila-haddad', 3, 0, 0, 0, 0, 3, 3, ['S2P-6109', 'S2P-6104', 'S2P-6103']],
  ['rafael-costa', 3, 0, 0, 0, 0, 3, 3, ['S2P-6109', 'S2P-6104', 'S2P-6103']],
  ['owen-carter', 1, 0, 0, 0, 0, 1, 1, ['S2P-3102']],
  ['nadia-reyes', 1, 0, 0, 0, 0, 1, 1, ['S2P-3102']],
  ['sam-okafor', 0, 0, 0, 0, 0, 0, 0, []],
  ['tom-gallagher', 0, 1, 0, 0, 0, 1, 0, ['S2P-6106']],
];

describe('casesVisibleTo: the Cases list, counts and badge per person', () => {
  it('covers every seeded person', () => {
    expect(EXPECTED.map(([id]) => id).sort()).toEqual(PEOPLE.map((p) => p.id).sort());
  });

  for (const [id, needs, inProgress, sentBack, returned, resolved, all, badge, ids] of EXPECTED) {
    it(`${id}: ${needs}/${inProgress}/${sentBack}/${returned}/${resolved}/${all}, badge ${badge}`, () => {
      const person = PEOPLE.find((p) => p.id === id)!;
      const visible = listedFor(id);
      expect(caseFilterCounts(visible)).toEqual({ needsAPerson: needs, inProgress, sentBack, returned, resolved, all });
      expect(countNeedsAPerson(casesVisibleTo(person, POST_CYCLE_CASES, 'source-to-pay'), 'source-to-pay')).toBe(badge);
      if (ids) expect(visible.map((c) => c.id).sort()).toEqual([...ids].sort());
      // Every listed case opens on the case page (same gate as CasePage).
      for (const c of visible) expect(can(person, 'case.view', caseContext(c).resource).allowed).toBe(true);
    });
  }

  it('the "more resolved" footer counts only visible cases', () => {
    const folded = (id: string) => listedFor(id).filter((c) => S2P_MORE_RESOLVED_IDS.has(c.id));
    expect(moreResolvedLine(folded('elena-marsh'))).toBe('57 more resolved this week');
    expect(moreResolvedLine(folded('owen-carter'))).toBe('0 more resolved this week');
  });
});
