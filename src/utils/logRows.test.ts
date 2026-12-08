import { describe, expect, it } from 'vitest';
import type { LogEntry } from '../types/console';
import { formatLogWhen, toLogRows } from './logRows';

const entry = (id: string, timestamp: string, extra: Partial<LogEntry> = {}): LogEntry => ({
  id,
  tab: 'Activity',
  timestamp,
  flow: 'Source to Pay',
  process: 'source-to-pay',
  department: 'Oversight',
  actor: 'Claire Bennett',
  actorType: 'Person',
  event: id,
  outcome: 'Completed',
  checksum: 'chk-0000',
  ...extra,
});

describe('Log dates (answer I9)', () => {
  it('gives every timestamp the form "Tue 17 Nov · 08:18"', () => {
    expect(formatLogWhen('08:18:00').label).toBe('Tue 17 Nov · 08:18');
    expect(formatLogWhen('Today · 08:12').label).toBe('Tue 17 Nov · 08:12');
    expect(formatLogWhen('Today 07:40').label).toBe('Tue 17 Nov · 07:40');
    expect(formatLogWhen('Mon 16 Nov 16:30').label).toBe('Mon 16 Nov · 16:30');
    expect(formatLogWhen('Wed 18 Nov 08:22').label).toBe('Wed 18 Nov · 08:22');
    expect(formatLogWhen('Mon 1 Jun · 10:12').label).toBe('Mon 1 Jun · 10:12');
    expect(formatLogWhen('Day 2 · 10:22').label).toBe('Wed 18 Nov · 10:22');
  });

  it('sorts newest first, November above June, and keeps given order within a minute', () => {
    const rows = toLogRows([
      entry('june-late', 'Thu 11 Jun · 09:35'),
      entry('nov', '07:30:15'),
      entry('june-early', 'Mon 1 Jun · 10:12'),
      entry('same-a', 'Mon 1 Jun · 10:12'),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['nov', 'june-late', 'june-early', 'same-a']);
    expect(rows[1].type).toBe('onboarding');
    expect(rows[0].type).toBe('Activity');
  });

  it('names the role each actor acted as', () => {
    const [person, digital, job] = toLogRows([
      entry('p', '09:00'),
      entry('d', '08:59', { actor: 'Exceptions analyst', actorType: 'Digital' }),
      entry('s', '08:58', { actor: 'First cycle', actorType: 'System', actorRole: 'scheduled' }),
    ]);
    expect(person.asRole).toBe('Controller');
    expect(digital.asRole).toBe('running under AP lead');
    expect(job.asRole).toBe('scheduled');
  });
});
