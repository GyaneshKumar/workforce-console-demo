import { describe, expect, it } from 'vitest';
import { chainEntries } from '../audit/ledger';
import type { LogDraft } from '../types/console';
import { activityKindOf, toLogRows } from './logRows';

const draft = (id: string, at: string, extra: Partial<LogDraft> = {}): LogDraft => ({
  id,
  tab: 'Activity',
  at,
  flow: 'Source to Pay',
  process: 'source-to-pay',
  department: 'Oversight',
  actor: 'Claire Bennett',
  actorType: 'Person',
  event: id,
  outcome: 'Completed',
  ...extra,
});

const rowsOf = async (drafts: LogDraft[]) => toLogRows(await chainEntries([], drafts, '2026-11-17T11:30'));

describe('Log dates (answer I9)', () => {
  it('gives every row the form "Tue 17 Nov · 08:18"', async () => {
    const rows = await rowsOf([
      draft('a', '2026-11-17T08:18'),
      draft('b', '2026-11-16T16:30'),
      draft('c', '2026-11-18T08:22'),
      draft('d', '2026-06-01T10:12'),
    ]);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.when]))).toEqual({
      a: 'Tue 17 Nov · 08:18',
      b: 'Mon 16 Nov · 16:30',
      c: 'Wed 18 Nov · 08:22',
      d: 'Mon 1 Jun · 10:12',
    });
  });

  it('sorts newest first, November above June, and the later entry first within a minute', async () => {
    const rows = await rowsOf([
      draft('june-early', '2026-06-01T10:12'),
      draft('same-a', '2026-06-01T10:12'),
      draft('june-late', '2026-06-11T09:35'),
      draft('nov', '2026-11-17T07:30'),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['nov', 'june-late', 'same-a', 'june-early']);
    expect(rows[1].type).toBe('onboarding');
    expect(rows[0].type).toBe('Activity');
  });

  it('names the role each actor acted as, and carries the chain checksum', async () => {
    const [person, digital, job] = await rowsOf([
      draft('s', '2026-11-17T08:58', { actor: 'First cycle', actorType: 'System', actorRole: 'scheduled' }),
      draft('d', '2026-11-17T08:59', { actor: 'Exceptions analyst', actorType: 'Digital' }),
      draft('p', '2026-11-17T09:00', { actorPersonId: 'claire-bennett' }),
    ]);
    expect(person.asRole).toBe('Controller');
    expect(person.actorLabel).toBe('Claire Bennett (Controller)');
    expect(digital.asRole).toBe('running under AP lead');
    expect(job.asRole).toBe('scheduled');
    expect(person.checksum).toBe(person.entry.hash.slice(0, 12));
  });
});

describe('Type filter inside Activity (Iris, 8 December, tours and Logs)', () => {
  it('reads what an entry is about from its own facts', async () => {
    const rows = await rowsOf([
      draft('case', '2026-11-17T09:00', { caseId: 'S2P-6105' }),
      draft('stop', '2026-11-17T09:01', { stop: { action: 'stop', level: 'all', target: 'Source to Pay', reason: 'Test' } }),
      draft('setup', '2026-06-01T10:12'),
      draft('other', '2026-11-17T09:02'),
    ]);
    const kinds = Object.fromEntries(rows.map((r) => [r.id, activityKindOf(r)]));
    expect(kinds).toEqual({ case: 'cases', stop: 'stop-control', setup: 'onboarding', other: 'other' });
  });
});
