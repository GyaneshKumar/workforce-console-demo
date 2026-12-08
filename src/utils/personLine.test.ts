import { describe, expect, it } from 'vitest';
import { PEOPLE } from '../data/mockData';
import { personLine } from './personLine';

describe('personLine', () => {
  it('shows the scope alone when it already starts with the role and a separator', () => {
    expect(personLine('CFO', 'CFO · all of Source to Pay')).toBe('CFO · all of Source to Pay');
    expect(personLine('Admin', 'Admin: configuration only')).toBe('Admin: configuration only');
    expect(personLine('cfo', 'CFO · all of Source to Pay')).toBe('CFO · all of Source to Pay');
  });

  it('puts the role before the scope otherwise', () => {
    expect(personLine('Buyer', 'Source to Pay · Order')).toBe('Buyer · Source to Pay · Order');
  });

  it('does not treat a longer word that starts with the role as the role', () => {
    expect(personLine('AP', 'APAC · Pay')).toBe('AP · APAC · Pay');
    expect(personLine('Admin', 'Administration · Source to Pay')).toBe('Admin · Administration · Source to Pay');
  });

  it('leaves out an empty part', () => {
    expect(personLine('Auditor', '')).toBe('Auditor');
    expect(personLine('', 'Source to Pay')).toBe('Source to Pay');
  });

  it('never prints the role twice at the start for any seeded person', () => {
    for (const p of PEOPLE) {
      const line = personLine(p.role, p.scope);
      expect(line.startsWith(p.role)).toBe(true);
      expect(line.startsWith(`${p.role} · ${p.role}`)).toBe(false);
    }
  });
});
