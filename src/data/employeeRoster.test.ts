import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIGITAL_EMPLOYEES_ROSTER, getDigitalEmployeeProfile, getDigitalEmployeeProfileByTitle, getRosterDesignedEmployeesForFlow, sendsToPeopleLine } from './employeeRoster';
import { employeeListsFor } from '../domain/switchOn';
import { POST_CYCLE_CASES } from './mockData';
import { ROLES_BY_ID } from './access/roles';
import { ALL_S2P_STEPS } from './s2pFlowData';

// Build spec rohan-digital-employees.md, prompt D1 and section 8.

const byName = (name: string) => DIGITAL_EMPLOYEES_ROSTER.find((e) => e.name === name)!;
const workers = DIGITAL_EMPLOYEES_ROSTER.filter((e) => e.department !== 'Oversight');

describe('job cards for eight digital employees (D1)', () => {
  it('lists 3 live and 5 designed, all in proposes only when designed', () => {
    expect(workers.filter((e) => e.state === 'Live')).toHaveLength(3);
    const designed = workers.filter((e) => e.state === 'Designed');
    expect(designed.map((e) => e.name)).toEqual([
      'Sourcing analyst',
      'Buying assistant',
      'Payments & close analyst',
      'Requisition assistant',
      'Receiving assistant',
    ]);
    for (const e of designed) expect(e.mode, e.name).toBe('proposes-only');
    expect(getRosterDesignedEmployeesForFlow('source-to-pay')).toHaveLength(5);
  });

  it('runs the Buying assistant and the Requisition assistant under Buyer (Kiran 10.1)', () => {
    expect(byName('Buying assistant').runsUnderRoleId).toBe('buyer');
    expect(byName('Requisition assistant').runsUnderRoleId).toBe('buyer');
    expect(byName('Receiving assistant').runsUnderRoleId).toBe('receiving-clerk');
    expect(byName('Sourcing analyst').runsUnderRoleId).toBe('category-manager');
    expect(byName('Payments & close analyst').runsUnderRoleId).toBe('controller');
  });

  it('gives every worker a complete card, with steps from the 23 steps', () => {
    const codes = new Set(ALL_S2P_STEPS.map((s) => s.code));
    for (const e of workers) {
      expect(e.brief, e.name).not.toBe('');
      expect(e.responsibilities.length, e.name).toBeGreaterThan(0);
      expect(e.decisionTiers.actsWithinPolicy.length, e.name).toBeGreaterThan(0);
      expect(e.decisionTiers.recommendsPersonApproves.length, e.name).toBeGreaterThan(0);
      expect(e.decisionTiers.peopleDecide.length, e.name).toBeGreaterThan(0);
      expect(e.systems.reads.length, e.name).toBeGreaterThan(0);
      expect(e.systems.writes.length, e.name).toBeGreaterThan(0);
      expect(e.neverDoes.length, e.name).toBeGreaterThan(0);
      expect(e.measures.length, e.name).toBeGreaterThan(0);
      expect(e.inboxItems.length, e.name).toBeGreaterThan(0);
      for (const chip of e.steps) expect(codes.has(chip.replace(/^Source to Pay\s+/, '')), `${e.name} ${chip}`).toBe(true);
    }
  });

  it('the designed health notes read as the spec', () => {
    for (const name of ['Sourcing analyst', 'Buying assistant', 'Payments & close analyst']) {
      expect(byName(name).healthNote, name).toBe('Designed. Switch it on in Demo controls.');
    }
    expect(byName('Requisition assistant').healthNote).toBe('Designed. Needs a Budget owner in the console before it can go live.');
    expect(byName('Requisition assistant').raisesCaseTypes).toEqual([]);
    expect(byName('Receiving assistant').raisesCaseTypes).toEqual([]);
  });
});

describe('What it sends to people (section 3)', () => {
  it('every case type a digital employee raises has an item', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      const sent = e.inboxItems.map((i) => i.caseType);
      for (const t of e.raisesCaseTypes) expect(sent, `${e.name} ${t}`).toContain(t);
    }
  });

  it('every live item has a case type and every item names a real role', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      for (const item of e.inboxItems) {
        expect(ROLES_BY_ID[item.goesToRoleId], `${e.name} ${item.question}`).toBeDefined();
        if (e.state === 'Live') expect(item.caseType, `${e.name} ${item.question}`).toBeDefined();
        expect(item.when, `${e.name} ${item.question}`).not.toBe('');
      }
    }
  });

  it('the live three keep their item questions from the section 3 table', () => {
    expect(byName('Exceptions analyst').inboxItems.map((i) => i.question)).toEqual([
      'Accept a ${amount} price difference on {PO}?',
      'Is invoice {number} a duplicate of {number}?',
    ]);
    expect(byName('Trade compliance analyst').inboxItems.map((i) => i.goesToNote)).toEqual([
      ' up to $25,000, then Controller, then CFO',
      undefined,
    ]);
    expect(byName('Onboarding specialist').inboxItems.map((i) => i.question)).toEqual([
      'Activate the new supplier {supplier}?',
      'Change the bank details for {supplier}?',
    ]);
  });
});

describe('actions that stay with people (section 8, Kiran 10.2)', () => {
  it('Payments & close analyst and Onboarding specialist show the people-only actions', () => {
    expect(byName('Payments & close analyst').staysWithPeople).toEqual(['payment run release']);
    expect(byName('Onboarding specialist').staysWithPeople).toEqual(['supplier activation', 'supplier bank change']);
    for (const e of DIGITAL_EMPLOYEES_ROSTER.filter((x) => !['Payments & close analyst', 'Onboarding specialist'].includes(x.name))) {
      expect(e.staysWithPeople, e.name).toBeUndefined();
    }
  });
});

describe('stale wording is gone from the roster (D1 step 7)', () => {
  it('mentions no shortages, Plant North, landed cost models, $4,000 or "Est. illustrative"', () => {
    const src = readFileSync(new URL('./employeeRoster.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/shortage|plant north|est\. illustrative|landed cost model|\$4,000/i);
  });
});

describe('profile text never shows a template placeholder', () => {
  /** Every string a profile shows: the roster entry, less the question patterns (kept as data, never rendered). */
  const shown = (v: unknown, key = ''): string[] => {
    if (key === 'question') return [];
    if (typeof v === 'string') return [v];
    if (Array.isArray(v)) return v.flatMap((x) => shown(x));
    if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => shown(x, k));
    return [];
  };
  it('has an example for every item, and no rendered text contains "{" or "${"', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      for (const item of e.inboxItems) expect(item.example, `${e.name} ${item.question}`).toMatch(/\S/);
      for (const text of shown(e)) {
        expect(text, e.name).not.toContain('{');
        expect(text, e.name).not.toContain('${');
      }
    }
  });

  it('the profile and the cards show the example, never the question pattern', () => {
    for (const file of ['../pages/EmployeeProfilePage.tsx', '../pages/DigitalEmployeesPage.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).not.toMatch(/\.question\b/);
    }
  });

  it('every card on Digital employees says what it sends to people, from the profile data', () => {
    const lists = employeeListsFor(POST_CYCLE_CASES);
    for (const e of [...lists.live, ...lists.designed]) {
      const target = e.profileId ?? e.name;
      const line = sendsToPeopleLine(getDigitalEmployeeProfile(target) ?? getDigitalEmployeeProfileByTitle(target));
      expect(line, e.name).toMatch(/^Sends to people \(examples\): /);
      expect(line, e.name).not.toContain('{');
    }
  });
});
