import { afterEach, describe, expect, it } from 'vitest';
import { FIRST_DAY_CLOCK } from '../data/firstDayCase';
import { S2P_STORY } from '../data/s2pStory';
import { activityTime, logTimestamp } from '../domain/caseLifecycle';
import { demoDayChip, demoNow, demoTodayLabel, resetDemoClock, setDemoNow, setFirstDayClock } from './demoClock';

describe('R9: the first day after go-live reads the set-up date', () => {
  afterEach(() => resetDemoClock());

  it('the daily story reads Tue 17 November', () => {
    expect(demoNow()).toBe(S2P_STORY.now);
    expect(demoTodayLabel()).toBe('TUESDAY 17 NOVEMBER · SOURCE TO PAY');
    expect(demoDayChip(1)).toBe('Day 1 - Tue 17 Nov');
  });

  it('on the first day the clock, the Home header and the day chip read Mon 15 June', () => {
    setFirstDayClock(true);
    expect(demoNow()).toBe(FIRST_DAY_CLOCK);
    expect(demoTodayLabel()).toBe('MONDAY 15 JUNE · SOURCE TO PAY');
    expect(demoDayChip(2)).toBe('Day 1 - Mon 15 Jun');
  });

  it('decision times on Activity and Logs carry the first day, not the November clock', () => {
    setFirstDayClock(true);
    expect(activityTime(demoNow())).toBe('Mon 15 Jun 08:30');
    expect(logTimestamp(demoNow())).toBe('Mon 15 Jun 08:30');
  });

  it('moving time on the first day stays before the daily story; leaving returns to it', () => {
    setFirstDayClock(true);
    setDemoNow('2026-06-15T10:30');
    expect(demoNow()).toBe('2026-06-15T10:30');
    setDemoNow('2026-11-17T14:10');
    expect(demoNow()).toBe('2026-06-15T10:30');
    setFirstDayClock(false);
    expect(demoNow()).toBe(S2P_STORY.now);
  });

  it('Reset demo leaves the first day', () => {
    setFirstDayClock(true);
    resetDemoClock();
    expect(demoNow()).toBe(S2P_STORY.now);
  });
});
