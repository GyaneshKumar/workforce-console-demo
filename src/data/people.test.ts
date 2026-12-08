import { describe, expect, it } from 'vitest';
import {
  CHANGE_REQUESTS_INITIAL,
  CONNECTORS_INITIAL,
  LOG_ENTRIES_BASE,
  LOG_ENTRIES_POST_CYCLE,
  MCP_SERVERS_INITIAL,
  SOURCE_TO_PAY_PEOPLE,
} from './mockData';

const keptNames = new Set(SOURCE_TO_PAY_PEOPLE.map((p) => p.name));

describe('people named in seeded rows', () => {
  it('lists Sam Okafor among the kept people', () => {
    expect(keptNames.has('Sam Okafor')).toBe(true);
  });

  it('names only kept people as connector owners', () => {
    for (const connector of CONNECTORS_INITIAL) {
      expect(keptNames, `${connector.id} owner ${connector.owner}`).toContain(connector.owner);
    }
  });

  it('names only kept people as actors of seeded log and change-history rows', () => {
    for (const entry of [...LOG_ENTRIES_BASE, ...LOG_ENTRIES_POST_CYCLE]) {
      if (entry.actorType !== 'Person') continue;
      expect(keptNames, `${entry.id} actor ${entry.actor}`).toContain(entry.actor);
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
});
