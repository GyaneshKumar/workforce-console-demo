import { describe, expect, it } from 'vitest';
import { S2P_PERSONA_IDS } from '../data/access/assignments';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { homeDecisionsHeadline } from '../data/s2pCases';
import type { PersonProfile, RouteId } from '../types/console';
import { getDecisionsForUser } from '../utils/inboxDecisions';
import { personLineFor } from '../utils/personLine';
import { can } from './can';
import { caseResource } from './caseResource';
import { PERSON_LINE_MAX_CHARS, shortPersonLine } from './describe';
import { canOpenRoute, canUseControl, type ScreenControl } from './screens';

// K2b: what each of the 13 seeded people gets on screen, read from the access library.

function person(id: string): PersonProfile {
  const found = PEOPLE.find((p) => p.id === id);
  if (!found) throw new Error(`No seeded person ${id}`);
  return found;
}

const MENU: RouteId[] = [
  'home', 'inbox', 'ask', 's2p-flow', 's2p-cases', 's2p-employees', 's2p-brief',
  'supervisor', 'directory', 'governance', 'integrations', 'logs',
];

interface Expected {
  integrations: boolean;
  editFlow: boolean;
  manageIntegrations: boolean;
  stopEverything: boolean;
  /** Seeded case ids the person must decide in the Inbox. */
  decides: string[];
  line: string;
}

const EXPECTED: Record<(typeof S2P_PERSONA_IDS)[number], Expected> = {
  'elena-marsh': { integrations: true, editFlow: false, manageIntegrations: false, stopEverything: true, decides: [], line: 'CFO · all of Source to Pay' },
  // Access spec section 10.3 a: the Supervisor incident S2P-6103 goes to the owner of Supplier master lead.
  'claire-bennett': { integrations: true, editFlow: false, manageIntegrations: false, stopEverything: true, decides: ['S2P-6103'], line: 'Controller · Source to Pay' },
  'priya-raman': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: ['S2P-6105'], line: 'Trade compliance lead · Source to Pay' },
  'david-patel': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: [], line: 'AP lead · Source to Pay · Invoice and Pay' },
  'hannah-brooks': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: [], line: 'Category manager · Source to Pay' },
  'leila-haddad': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: [], line: 'Category manager · Source to Pay' },
  'rafael-costa': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: ['S2P-6109', 'S2P-6104'], line: 'Supplier master lead · Source to Pay' },
  'owen-carter': { integrations: true, editFlow: false, manageIntegrations: false, stopEverything: false, decides: ['S2P-3102'], line: 'Procurement operations lead · Source to Pay' },
  'nadia-reyes': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: [], line: 'Buyer · Source to Pay · Order' },
  'tom-gallagher': { integrations: false, editFlow: false, manageIntegrations: false, stopEverything: false, decides: [], line: 'Receiving clerk · Source to Pay · Receive' },
  'morgan-ellis': { integrations: true, editFlow: true, manageIntegrations: true, stopEverything: true, decides: [], line: 'Admin · configuration only' },
  'ingrid-larsen': { integrations: true, editFlow: false, manageIntegrations: false, stopEverything: false, decides: [], line: 'Auditor · all of Source to Pay, read only' },
  'sam-okafor': { integrations: true, editFlow: false, manageIntegrations: true, stopEverything: false, decides: [], line: 'Platform engineer · configuration only' },
};

const CONTROLS: ScreenControl[] = ['editFlow', 'manageIntegrations', 'stopEverything'];

describe('menu entries and controls per seeded person', () => {
  it('covers all 13 seeded people', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...S2P_PERSONA_IDS].sort());
    expect(S2P_PERSONA_IDS).toHaveLength(13);
  });

  for (const id of S2P_PERSONA_IDS) {
    const p = person(id);
    const want = EXPECTED[id];

    it(`${p.name}: menu entries`, () => {
      const visible = MENU.filter((r) => canOpenRoute(p, r).allowed);
      const expected = MENU.filter((r) => r !== 'integrations' || want.integrations);
      expect(visible).toEqual(expected);
      if (!want.integrations) expect(canOpenRoute(p, 'integrations').reason).not.toBe('');
    });

    it(`${p.name}: controls`, () => {
      for (const control of CONTROLS) {
        const decision = canUseControl(p, control);
        expect({ control, allowed: decision.allowed }).toEqual({ control, allowed: want[control] });
        // A refused control always carries the reason shown beside it.
        expect(decision.reason === '').toBe(decision.allowed);
      }
    });

    it(`${p.name}: Inbox decisions`, () => {
      const ids = getDecisionsForUser({ currentUser: p, cycleRan: true, cases: POST_CYCLE_CASES }).map((c) => c.id);
      expect(ids).toEqual(want.decides);
    });

    it(`${p.name}: short person line`, () => {
      expect(shortPersonLine(p)).toBe(want.line);
      expect(personLineFor(p)).toBe(want.line);
      expect(want.line.length).toBeLessThanOrEqual(PERSON_LINE_MAX_CHARS);
      const [role] = want.line.split(' · ');
      expect(want.line.indexOf(role, role.length)).toBe(-1);
    });
  }
});

describe('Integrations (access spec section 8, K3)', () => {
  it('is seen by Admin, Platform engineer, Auditor, CFO, Controller and Procurement operations lead', () => {
    const seeing = S2P_PERSONA_IDS.filter((id) => canOpenRoute(person(id), 'integrations').allowed);
    expect(seeing.sort()).toEqual(
      ['morgan-ellis', 'sam-okafor', 'ingrid-larsen', 'elena-marsh', 'claire-bennett', 'owen-carter'].sort(),
    );
  });

  it('is managed by Admin and Platform engineer only', () => {
    const managing = S2P_PERSONA_IDS.filter((id) => canUseControl(person(id), 'manageIntegrations').allowed);
    expect(managing.sort()).toEqual(['morgan-ellis', 'sam-okafor']);
  });

  it('is not shown to Priya Raman', () => {
    expect(canOpenRoute(person('priya-raman'), 'integrations').allowed).toBe(false);
  });
});

describe('Inbox decisions come from can()', () => {
  it('gives an Admin no business decisions', () => {
    for (const id of ['morgan-ellis']) {
      expect(getDecisionsForUser({ currentUser: person(id), cycleRan: true, cases: POST_CYCLE_CASES })).toEqual([]);
    }
  });

  // Access spec section 10.3 a: the Supervisor incident S2P-6103 is a fifth open decision.
  it('gives the CFO no decisions of her own and five with her team on Home', () => {
    expect(homeDecisionsHeadline(person('elena-marsh'), POST_CYCLE_CASES)).toBe(
      'Nothing needs you right now. Five decisions are with your team.',
    );
  });

  it('never lists a case for a person who cannot decide it', () => {
    for (const id of S2P_PERSONA_IDS) {
      const p = person(id);
      for (const c of getDecisionsForUser({ currentUser: p, cycleRan: true, cases: POST_CYCLE_CASES })) {
        expect(can(p, 'case.decide', caseResource(c)).allowed).toBe(true);
      }
    }
  });

  it('routes the duty correction to the Trade compliance lead', () => {
    const duty = POST_CYCLE_CASES.find((c) => c.id === 'S2P-6105');
    expect(duty && caseResource(duty)).toMatchObject({ caseType: 'duty-correction', stage: 'invoice', decidingRoleId: 'trade-compliance-lead' });
  });

  it('lists no resolved or in-progress case', () => {
    const open = new Set(POST_CYCLE_CASES.filter((c) => c.status === 'Needs a person').map((c) => c.id));
    for (const id of S2P_PERSONA_IDS) {
      for (const c of getDecisionsForUser({ currentUser: person(id), cycleRan: true, cases: POST_CYCLE_CASES })) {
        expect(open.has(c.id)).toBe(true);
      }
    }
  });
});
