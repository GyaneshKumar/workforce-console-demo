import { describe, expect, it } from 'vitest';
import { startSetup } from '../data/setupData';
import { sampleSetupReplay } from './replay';
import { connectedSystemIds } from '../data/setupData';
import { emptyConnectors, setupAccessMatrix, setupAssignedEmployeeIds, setupConnectorId, withSetupConnectors } from './connectors';

describe('QA items 1 and 3: Integrations reads the workspace\'s own digital employees and connectors', () => {
  it('a new organisation at day zero has no digital employee assigned and no tool access', () => {
    const s = startSetup();
    expect(setupAssignedEmployeeIds(s)).toEqual([]);
    expect(setupAccessMatrix(s)).toEqual({});
  });

  it('after set-up, each assigned digital employee reaches only the connected systems it needs, at the access chosen', () => {
    const { state } = sampleSetupReplay();
    const assigned = setupAssignedEmployeeIds(state);
    expect(assigned.length).toBeGreaterThan(0);
    const matrix = setupAccessMatrix(state);
    expect(Object.keys(matrix).sort()).toEqual([...assigned].sort());
    const held = new Set(withSetupConnectors(emptyConnectors(), state).systems.map((c) => c.id));
    const connected = new Set(connectedSystemIds(state).map(setupConnectorId));
    for (const row of Object.values(matrix)) {
      for (const [connId, level] of Object.entries(row)) {
        expect(held.has(connId)).toBe(true);
        expect(connected.has(connId)).toBe(true);
        expect(['Read', 'Propose']).toContain(level);
      }
    }
  });
});
