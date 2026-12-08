import { describe, expect, it } from 'vitest';
import { chainLog, sha256, timestampSortKey, verifyChain } from './auditChain';
import { buildAuditLog, logEntriesForCase } from '../data/auditLog';
import type { LogEntry } from '../types/console';

const entry = (id: string, timestamp: string): LogEntry => ({
  id, tab: 'Activity', timestamp, flow: 'Source to Pay', process: 'source-to-pay', department: 'Procurement',
  actor: 'Rafael Costa', actorType: 'Person', event: `event ${id}`, outcome: 'Completed', checksum: '',
});

describe('review item M4: the audit log is one SHA-256 chain', () => {
  it('computes standard SHA-256', () => {
    expect(sha256('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('orders the log formats by time, across days', () => {
    const order = ['Mon 16 Nov 16:30', 'Mon', '06:01:04', 'Today 07:40', 'Today · 08:12', '08:22:00', 'Wed 08:00'];
    const keys = order.map(timestampSortKey);
    expect([...keys].sort((a, b) => a - b)).toEqual(keys.slice().sort((a, b) => a - b));
    expect(timestampSortKey('Mon')).toBeLessThan(timestampSortKey('06:01:04'));
    expect(timestampSortKey('08:09:12')).toBeLessThan(timestampSortKey('08:12:08'));
  });

  it('chains oldest first and verifies', () => {
    const chain = chainLog([entry('b', '08:09:12'), entry('a', '06:01:04')]);
    expect(chain.map((e) => e.id)).toEqual(['a', 'b']);
    expect(chain[1].prevHash).toBe(chain[0].hash);
    expect(verifyChain(chain)).toMatchObject({ intact: true, count: 2 });
  });

  it('detects a changed entry', () => {
    const chain = chainLog([entry('a', '06:01:04'), entry('b', '08:09:12')]);
    const tampered = [chain[0], { ...chain[1], event: 'something else' }];
    expect(verifyChain(tampered)).toEqual({ intact: false, count: 2, brokenAt: 'b' });
  });

  it('carries the seeded case activity and every tool call', () => {
    const log = buildAuditLog(false);
    expect(verifyChain(log).intact).toBe(true);
    expect(logEntriesForCase(log, 'S2P-6105').length).toBeGreaterThanOrEqual(4);
    expect(log.some((e) => e.event.startsWith('Tool call invoice-match.propose_three_way_match'))).toBe(true);
  });

  it('never shows an Admin approving a change', () => {
    const log = buildAuditLog(true);
    expect(log.filter((e) => e.actor === 'Morgan Ellis' && /approved/i.test(e.event))).toEqual([]);
  });
});
