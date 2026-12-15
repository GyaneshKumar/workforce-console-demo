import { describe, expect, it } from 'vitest';
import { CORE_PROCESS_IDS, processesInGroup, SUPPLY_CHAIN_GROUPS, SUPPLY_CHAIN_PROCESSES } from './catalog';
import { findSupplyChainRole, SUPPLY_CHAIN_ROLES } from './people';
import { defaultInputs, processStatus, SCENARIOS } from './registry';

describe('supply chain catalog', () => {
  it('has five groups and twenty processes numbered 1 to 20', () => {
    expect(SUPPLY_CHAIN_GROUPS.map((g) => g.id)).toEqual(['plan', 'buy', 'hold', 'comply', 'sell']);
    expect(SUPPLY_CHAIN_PROCESSES.map((p) => p.number)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(new Set(SUPPLY_CHAIN_PROCESSES.map((p) => p.id)).size).toBe(20);
  });

  it('puts 2, 6, 4, 4 and 4 processes in Plan, Buy, Hold, Comply and Sell', () => {
    expect(SUPPLY_CHAIN_GROUPS.map((g) => processesInGroup(g.id).length)).toEqual([2, 6, 4, 4, 4]);
  });

  it('marks the core six', () => {
    expect(CORE_PROCESS_IDS).toEqual([
      'mrp-shortage-to-po',
      'inventory-optimization',
      'export-classification-licensing',
      'restricted-party-screening',
      'import-duty-landed-cost',
      'order-management',
    ]);
  });

  it('has a Finance role for landed cost and reserves', () => {
    expect(SUPPLY_CHAIN_ROLES.filter((r) => r.finance).map((r) => r.id)).toEqual(['cost-accountant', 'controller', 'cfo']);
  });

  it('shows Planned for a process with no scenario', () => {
    const unregistered = SUPPLY_CHAIN_PROCESSES.filter((p) => !SCENARIOS.some((s) => s.processId === p.id));
    for (const p of unregistered) expect(processStatus(p.id)).toBe('Planned');
  });
});

// Every registered scenario must pass these checks; a process branch gets them for free.
describe.each(SCENARIOS.map((s) => [s.processId, s] as const))('scenario %s', (processId, def) => {
  const scenario = def.build(defaultInputs(def));

  it('belongs to a catalogued process and shows as Working', () => {
    expect(SUPPLY_CHAIN_PROCESSES.some((p) => p.id === processId)).toBe(true);
    expect(scenario.processId).toBe(processId);
    expect(processStatus(processId)).toBe('Working');
  });

  it('is decided by a person on the roster, with the recommended option among the options', () => {
    expect(findSupplyChainRole(scenario.decision.deciderRoleId)).toBeDefined();
    expect(scenario.decision.options.length).toBeGreaterThanOrEqual(2);
    expect(scenario.decision.options.some((o) => o.id === scenario.decision.recommendedOptionId)).toBe(true);
  });

  it('names a roster person and a real option for any follow-up decision', () => {
    if (!scenario.followUp) return;
    const f = scenario.followUp;
    expect(findSupplyChainRole(f.decision.deciderRoleId)).toBeDefined();
    expect(f.decision.options.some((o) => o.id === f.decision.recommendedOptionId)).toBe(true);
    for (const id of f.afterOptionIds) expect(scenario.decision.options.some((o) => o.id === id)).toBe(true);
  });

  it('runs trigger, analyse and recommend before the decision', () => {
    const kinds = scenario.beats.map((b) => b.kind);
    expect(kinds[0]).toBe('trigger');
    expect(kinds).toContain('analyze');
    expect(kinds).toContain('recommend');
  });

  it('builds at every input minimum and maximum', () => {
    for (const edge of ['min', 'max'] as const) {
      const values = Object.fromEntries(def.inputs.map((i) => [i.id, i[edge]]));
      const s = def.build({ ...defaultInputs(def), ...values });
      expect(s.decision.options.length).toBeGreaterThanOrEqual(2);
    }
  });
});
