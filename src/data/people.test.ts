import { describe, expect, it } from 'vitest';
import {
  ACCESS_MATRIX_INITIAL,
  ARCHITECTURE_LAYERS,
  CHANGE_REQUESTS_INITIAL,
  CONNECTORS_INITIAL,
  LOG_ENTRIES_BASE,
  LOG_ENTRIES_POST_CYCLE,
  MCP_SERVERS_INITIAL,
  PEOPLE,
  SUPERVISOR_INCIDENTS,
  TOOL_CALLS_INITIAL,
} from './mockData';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { holdersOf } from '../access/can';
import { NATIVE_CONNECTORS, ODOO_LIVE_CONNECTOR } from './nativeConnectors';

const keptNames = new Set(PEOPLE.map((p) => p.name));
const employeeNames = new Set(DIGITAL_EMPLOYEES_ROSTER.map((e) => e.name));
const employeeIds = new Set(DIGITAL_EMPLOYEES_ROSTER.map((e) => e.id));

/** Splits "A, B, and C" into names. */
function listedNames(text: string): string[] {
  return text
    .replace(/\.$/, '')
    .split(/,\s*(?:and\s+)?|\s+and\s+/)
    .map((n) => n.trim())
    .filter(Boolean);
}

describe('people (build spec 3.2)', () => {
  // The second Admin, Yusuf Demir, is withdrawn (Kiran 9.2, Iris "Read this first"): one Admin, Morgan Ellis.
  it('lists the 13 Source to Pay people, Sam Okafor included and no second Admin', () => {
    expect(PEOPLE).toHaveLength(13);
    expect(keptNames.has('Sam Okafor')).toBe(true);
    expect(PEOPLE.find((p) => p.id === 'yusuf-demir')).toBeUndefined();
    expect(PEOPLE.filter((p) => p.role === 'Admin').map((p) => p.id)).toEqual(['morgan-ellis']);
  });

  it('carries the scope texts of section 3.2', () => {
    const scope = (id: string) => PEOPLE.find((p) => p.id === id)?.scope;
    expect(scope('nadia-reyes')).toBe('Source to Pay · Order');
    expect(scope('leila-haddad')).toBe('Source to Pay · Source and onboard · Packaging and indirect');
    expect(scope('hannah-brooks')).toBe('Source to Pay · Source and onboard · Semiconductors');
    expect(scope('priya-raman')).toBe('Source to Pay · Trade compliance');
    expect(scope('tom-gallagher')).toBe('Source to Pay · Receive · Plant North dock');
    expect(scope('david-patel')).toBe('Source to Pay · Invoice');
    expect(scope('rafael-costa')).toBe('Source to Pay · Source and onboard');
    expect(scope('owen-carter')).toBe('Source to Pay · Order');
    expect(scope('claire-bennett')).toBe('Source to Pay · Pay');
    expect(scope('elena-marsh')).toBe('CFO · all of Source to Pay');
  });
});

describe('digital employees (build spec section 2)', () => {
  it('keeps 3 live and 5 designed digital employees plus the Supervisor', () => {
    const workers = DIGITAL_EMPLOYEES_ROSTER.filter((e) => e.name !== 'Supervisor');
    expect(workers.filter((e) => e.state === 'Live').map((e) => e.name).sort()).toEqual([
      'Exceptions analyst',
      'Onboarding specialist',
      'Trade compliance analyst',
    ]);
    expect(workers.filter((e) => e.state === 'Designed').map((e) => e.name).sort()).toEqual([
      'Buying assistant',
      'Payments & close analyst',
      'Receiving assistant',
      'Requisition assistant',
      'Sourcing analyst',
    ]);
    expect(DIGITAL_EMPLOYEES_ROSTER).toHaveLength(9);
    expect(employeeNames.has('Supervisor')).toBe(true);
  });

  it('runs every digital employee under a role that a listed person holds (K3)', () => {
    const keptIds = new Set(PEOPLE.map((p) => p.id));
    for (const e of DIGITAL_EMPLOYEES_ROSTER) {
      const holders = holdersOf(e.runsUnderRoleId);
      expect(holders.length, `${e.id} runs under ${e.runsUnderRoleId}`).toBeGreaterThan(0);
      for (const id of holders) expect(keptIds.has(id), `${e.id}: ${id}`).toBe(true);
    }
  });
});

describe('Supervisor (build spec section 6)', () => {
  it('has exactly one open incident, about the Kestrel Components bank details email', () => {
    expect(SUPERVISOR_INCIDENTS).toHaveLength(1);
    const [incident] = SUPERVISOR_INCIDENTS;
    expect(`${incident.title}. ${incident.detail}`).toBe(
      'Onboarding specialist asked for bank details by email for Kestrel Components. Rule: bank details are collected only through the supplier form. Stopped before sending.'
    );
  });
});

describe('people and digital employees named in seeded rows', () => {
  it('names only kept people as connector owners', () => {
    for (const connector of CONNECTORS_INITIAL) {
      expect(keptNames, `${connector.id} owner ${connector.owner}`).toContain(connector.owner);
    }
  });

  it('names only kept people or digital employees as actors of seeded log and change-history rows', () => {
    for (const entry of [...LOG_ENTRIES_BASE, ...LOG_ENTRIES_POST_CYCLE]) {
      const names = entry.actorType === 'Person' ? keptNames : employeeNames;
      expect(names, `${entry.id} actor ${entry.actor}`).toContain(entry.actor);
    }
  });

  it('names only kept people in connector approval history and change requests', () => {
    for (const server of MCP_SERVERS_INITIAL) {
      for (const row of server.approvalHistory) {
        expect(keptNames, `${row.id} actor ${row.actor}`).toContain(row.actor);
      }
    }
    for (const request of CHANGE_REQUESTS_INITIAL) {
      expect(keptNames, `${request.id} requested by ${request.requestedBy}`).toContain(
        request.requestedBy
      );
    }
  });

  it('keys access-matrix rows by existing digital employees and existing connector servers', () => {
    const serverIds = new Set(MCP_SERVERS_INITIAL.map((s) => s.id));
    for (const [employeeId, row] of Object.entries(ACCESS_MATRIX_INITIAL)) {
      expect(employeeIds, `access row ${employeeId}`).toContain(employeeId);
      for (const serverId of Object.keys(row)) {
        expect(serverIds, `access row ${employeeId} column ${serverId}`).toContain(serverId);
      }
    }
  });

  it('names only existing digital employees in tool calls and native connectors', () => {
    for (const call of TOOL_CALLS_INITIAL) {
      expect(employeeNames, `${call.id} employee ${call.employee}`).toContain(call.employee);
    }
    for (const connector of [...NATIVE_CONNECTORS, ODOO_LIVE_CONNECTOR]) {
      for (const name of connector.digitalEmployees) {
        expect(employeeNames, `${connector.id} digital employee ${name}`).toContain(name);
      }
    }
  });

  it('names only kept people and existing digital employees on the Architecture page', () => {
    const box = (name: string) =>
      ARCHITECTURE_LAYERS.flatMap((l) => l.boxes).find((b) => b.name === name)?.does ?? '';
    const deciders = listedNames(box('Human decision makers').replace(' review escalated cases', ''));
    expect(deciders.length).toBeGreaterThan(0);
    for (const name of deciders) expect(keptNames, name).toContain(name);
    const designed = listedNames(box('Designed roster'));
    expect(designed.length).toBe(3);
    for (const name of designed) expect(employeeNames, name).toContain(name);
  });
});
