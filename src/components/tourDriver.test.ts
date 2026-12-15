import { describe, expect, it } from 'vitest';
import { createTourWork } from './tourDriver';

describe('tour work: a Next while a step is carried out', () => {
  it('is refused visibly while the step runs, and Next is available the moment it is done', () => {
    const shown: (string | null)[] = [];
    const work = createTourWork((line) => shown.push(line));
    const token = work.start('Deciding each case in Elena Marsh\'s Inbox.');
    expect(token).not.toBeNull();
    // The card shows the working line: Next is disabled and says what it is doing.
    expect(work.line).toBe("Deciding each case in Elena Marsh's Inbox.");
    // A second press during the step starts nothing and the working line stays: refused, not lost silently.
    expect(work.start('again')).toBeNull();
    expect(work.line).toBe("Deciding each case in Elena Marsh's Inbox.");
    expect(work.isCurrent(token as number)).toBe(true);
    work.finish(token as number);
    expect(work.line).toBeNull();
    expect(shown).toEqual(["Deciding each case in Elena Marsh's Inbox.", null]);
    // The next press is taken at once.
    expect(work.start('next step')).not.toBeNull();
  });

  it('a new card or leaving the tour stops the old presses, and their late finish changes nothing', () => {
    const work = createTourWork(() => undefined);
    const old = work.start('old') as number;
    work.cancel();
    expect(work.isCurrent(old)).toBe(false);
    const now = work.start('new') as number;
    work.finish(old);
    expect(work.line).toBe('new');
    work.finish(now);
    expect(work.line).toBeNull();
  });
});
