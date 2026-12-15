import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFLICT_PAIRS } from '../data/access/conflicts';
import { ROLES_BY_ID } from '../data/access/roles';
import { NORVIK_US } from '../data/access/assignments';
import { DIGITAL_EMPLOYEES_ROSTER, getRosterActiveEmployeesForFlow, getRosterDesignedEmployeesForFlow } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import { S2P_HISTORY_CASES, S2P_LISTED_CASES } from '../data/s2pCases';
import { ALL_CASE_TYPES, type AccessResource, type RoleId } from '../types/access';
import {
  agentCan,
  agentCanRaiseCase,
  agentPermissions,
  describeAgentLimits,
  NEVER_FOR_DIGITAL_EMPLOYEES,
  SECOND_APPROVER_CONDITION,
} from './agentAccess';
import { AUTHORITY_ROWS } from '../data/access/authority';
import type { AuthorityRow } from '../types/access';

const byRow = (x: AuthorityRow, y: AuthorityRow) => AUTHORITY_ROWS.indexOf(x) - AUTHORITY_ROWS.indexOf(y);
import { holdersOf } from './can';

const byId = (id: string) => DIGITAL_EMPLOYEES_ROSTER.find((e) => e.id === id)!;
const DUTY: AccessResource = {
  caseId: 'S2P-6105', caseType: 'duty-correction', stage: 'invoice', category: 'Semiconductors', entity: NORVIK_US,
  decidingRoleId: 'trade-compliance-lead', informedRoleIds: ['ap-lead'],
};

describe('K3: digital employees run under a role', () => {
  it('the three live employees run under the roles in the role map; the designed ones under theirs', () => {
    const runsUnder = Object.fromEntries(DIGITAL_EMPLOYEES_ROSTER.map((e) => [e.name, [e.runsUnderRoleId, e.state]]));
    expect(runsUnder).toEqual({
      'Exceptions analyst': ['ap-lead', 'Live'],
      'Trade compliance analyst': ['trade-compliance-lead', 'Live'],
      'Onboarding specialist': ['supplier-master-lead', 'Live'],
      'Sourcing analyst': ['category-manager', 'Designed'],
      'Buying assistant': ['buyer', 'Designed'],
      'Payments & close analyst': ['controller', 'Designed'],
      'Requisition assistant': ['buyer', 'Designed'],
      'Receiving assistant': ['receiving-clerk', 'Designed'],
      // [decide] Not in the role map; it reported to the Admin before.
      Supervisor: ['admin', 'Live'],
    });
  });

  it('agentCan is false for every deciding permission for every employee', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      for (const p of NEVER_FOR_DIGITAL_EMPLOYEES) {
        expect(agentCan(e, p, DUTY).allowed, `${e.id} ${p}`).toBe(false);
        expect(agentCan(e, p).allowed, `${e.id} ${p} at all`).toBe(false);
      }
      for (const p of agentPermissions(e)) expect(NEVER_FOR_DIGITAL_EMPLOYEES, `${e.id} ${p}`).not.toContain(p);
    }
  });

  it('even for the case its own role decides, the Trade compliance analyst sees it but cannot decide it', () => {
    const tca = byId('emp-trade-compliance-analyst');
    expect(agentCan(tca, 'case.view', DUTY).allowed).toBe(true);
    expect(agentCan(tca, 'case.decide', DUTY).allowed).toBe(false);
    // It sees what its role sees: not a Source case outside the role's routing.
    expect(agentCan(tca, 'case.view', { ...DUTY, caseType: 'supplier-activation', stage: 'source', decidingRoleId: 'supplier-master-lead', informedRoleIds: [] }).allowed).toBe(true);
    const ex = byId('emp-match-assistant');
    expect(agentCan(ex, 'case.view', { ...DUTY, caseType: 'supplier-activation', stage: 'source', decidingRoleId: 'supplier-master-lead', informedRoleIds: [] }).allowed).toBe(false);
  });

  it('designed employees show "Designed, not live", do nothing and cannot raise a case', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER.filter((x) => x.state === 'Designed')) {
      expect(agentCan(e, 'case.view', DUTY)).toEqual({ allowed: false, reason: 'Designed, not live: it does nothing until it goes live.' });
      for (const t of ALL_CASE_TYPES) {
        expect(agentCanRaiseCase(e, t), `${e.id} ${t}`).toEqual({ allowed: false, reason: 'Designed, not live: it cannot raise a case.' });
      }
    }
  });

  it('every seeded case a digital employee raised was raised by a live one under its own role', () => {
    for (const c of [...S2P_LISTED_CASES, ...S2P_HISTORY_CASES].filter((x) => x.raisedBy?.kind === 'digital')) {
      const e = byId(c.raisedBy!.id);
      expect(agentCanRaiseCase(e, c.caseType!).allowed, c.id).toBe(true);
      expect(c.raisedBy!.runningUnderRoleId, c.id).toBe(e.runsUnderRoleId);
    }
  });

  it('no employee runs under two roles in a conflict pair', () => {
    const rolesOfEmployee = new Map<string, Set<RoleId>>();
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      rolesOfEmployee.set(e.id, (rolesOfEmployee.get(e.id) ?? new Set()).add(e.runsUnderRoleId));
    }
    for (const [id, roles] of rolesOfEmployee) {
      for (const pair of CONFLICT_PAIRS) {
        const a = pair.a === 'any-deciding-role'
          ? [...roles].some((r) => r !== pair.b && ROLES_BY_ID[r].decidesCases)
          : pair.a === 'any-other-role'
            ? [...roles].some((r) => r !== pair.b)
            : roles.has(pair.a);
        expect(a && roles.has(pair.b), `${id} ${pair.a}/${pair.b}`).toBe(false);
      }
    }
  });

  it('no person name is typed into the access fields of employeeRoster.ts', () => {
    const src = readFileSync(new URL('../data/employeeRoster.ts', import.meta.url), 'utf8');
    for (const line of src.split('\n').filter((l) => /runsUnderRoleId|raisesCaseTypes|mode:|reportsTo|whoWorkGoesTo/.test(l))) {
      for (const p of PEOPLE) expect(line, p.name).not.toContain(p.name);
    }
  });

  it('every role an employee runs under has a holder and an owner', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      expect(holdersOf(e.runsUnderRoleId).length, e.id).toBeGreaterThan(0);
      expect(ROLES_BY_ID[ROLES_BY_ID[e.runsUnderRoleId].ownerRoleId], e.id).toBeDefined();
    }
  });

  const whatWho = (lines: { what: string; who: string }[]) => lines.map(({ what, who }) => ({ what, who }));

  it('limits come from the authority table', () => {
    const tca = describeAgentLimits(byId('emp-trade-compliance-analyst'));
    expect(whatWho(tca.own)).toEqual([{ what: 'Duty corrections up to $1,000', who: 'Decides itself' }]);
    expect(whatWho(tca.proposes)).toEqual([
      { what: 'Duty corrections above $1,000 up to $25,000', who: 'Trade compliance lead' },
      { what: 'Duty corrections above $25,000 up to $100,000', who: 'Controller, then Trade compliance lead, second approver' },
      { what: 'Duty corrections above $100,000', who: 'CFO' },
    ]);
    expect(whatWho(describeAgentLimits(byId('emp-buying-assistant')).proposes)).toEqual([
      { what: 'Purchase orders above $25,000', who: 'Procurement operations lead' },
      // D2: the Buying assistant raises draft-po-confirmation for the Buyer, the role it runs under.
      { what: 'Draft purchase orders up to $25,000', who: 'Buyer' },
    ]);
  });

  it('QA: second approvers and their conditions are on the profiles', () => {
    const onboarding = whatWho(describeAgentLimits(byId('emp-onboarding-assistant')).proposes);
    expect(onboarding.find((l) => l.what.startsWith('Supplier bank'))?.who).toBe('Supplier master lead, then Controller, second approver');
    const payments = whatWho(describeAgentLimits(byId('emp-payment-assistant')).proposes);
    expect(payments).toHaveLength(2);
    expect(payments[0].what).not.toBe(payments[1].what);
    expect(payments[0].who).toBe('Controller, then CFO, second approver if the run holds a first payment to a changed bank account');
    expect(payments[1].who).toBe('Controller, then CFO, second approver');
  });

  it('every limits row on every profile equals its authority row, second approver and condition included', () => {
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      const { own, proposes } = describeAgentLimits(e);
      const shown = [...own, ...proposes];
      // Every row of the table for the case types it raises is on the profile, once.
      const expected = AUTHORITY_ROWS.filter((r) => e.raisesCaseTypes.includes(r.caseType) && !r.noCaseRaised);
      expect(shown.map((l) => l.row).sort(byRow), e.id).toEqual([...expected].sort(byRow));
      expect(new Set(shown.map((l) => l.what)).size, `${e.id} rows read the same`).toBe(shown.length);
      for (const line of shown) {
        const r = line.row;
        if (line.who === 'Decides itself') {
          expect(r.decidingRoleId, e.id).toBe('digital-employee');
          continue;
        }
        if (r.decidingRoleId !== 'digital-employee' && r.decidingRoleId !== 'owner-of-role-concerned') {
          expect(line.who.startsWith(ROLES_BY_ID[r.decidingRoleId].name), `${e.id} ${line.what}`).toBe(true);
        }
        if (r.secondApproverRoleId) {
          expect(line.who, `${e.id} ${line.what}`).toContain(`then ${ROLES_BY_ID[r.secondApproverRoleId].name}, second approver`);
          expect(line.who.endsWith(SECOND_APPROVER_CONDITION[r.secondApproverWhen ?? 'always']), `${e.id} ${line.what}`).toBe(true);
        } else {
          expect(line.who, `${e.id} ${line.what}`).not.toContain('second approver');
        }
      }
    }
  });

  it('roster records carry the role, mode and catalogue facts; run counts are unchanged', () => {
    const active = getRosterActiveEmployeesForFlow('source-to-pay');
    expect(active.map((e) => [e.name, e.runsUnderRoleId, e.catalogueStatus, e.runsTodayBase, e.runsTodayAfterCycle])).toEqual([
      ['Trade compliance analyst', 'trade-compliance-lead', 'live', 3, 3],
      ['Onboarding specialist', 'supplier-master-lead', 'live', 4, 4],
      ['Exceptions analyst', 'ap-lead', 'live', 9, 9],
    ]);
    for (const e of active) {
      expect(e.coversSteps.length, e.id).toBeGreaterThan(0);
      expect(e.needsSystems.length, e.id).toBeGreaterThan(0);
      expect(e.neverDoes.length, e.id).toBeGreaterThan(0);
    }
    expect(getRosterDesignedEmployeesForFlow('source-to-pay').map((e) => [e.name, e.runsUnderRoleId, e.catalogueStatus])).toEqual([
      ['Sourcing analyst', 'category-manager', 'designed'],
      ['Buying assistant', 'buyer', 'designed'],
      ['Payments & close analyst', 'controller', 'designed'],
      ['Requisition assistant', 'buyer', 'designed'],
      ['Receiving assistant', 'receiving-clerk', 'designed'],
    ]);
  });
});
