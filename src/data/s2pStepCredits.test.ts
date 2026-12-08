import { describe, expect, it } from 'vitest';
import { buildS2PSixMoves } from '../components/CfoHomeView';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import {
  FLOWS,
  LOG_ENTRIES_BASE,
  LOG_ENTRIES_POST_CYCLE,
  PEOPLE,
  SUPERVISOR_RULES,
} from './mockData';
import { ALL_S2P_STEPS, S2P_STAGE_NAMES, s2pNotLiveStepsLabel, s2pRunSummary } from './s2pFlowData';
import { money, S2P_STORY } from './s2pStory';

// Build spec rohan-s2p-process.md, section 2: step credits in seeded copy must match the step table.

const stepByCode = new Map(ALL_S2P_STEPS.map((s) => [s.code, s]));
const stageOf = (code: string) => S2P_STAGE_NAMES[Number(code.split('.')[0]) - 1];
const brief = Object.values(FLOWS['source-to-pay'].briefByDay);

describe('step credits in seeded copy', () => {
  it('every "N.N (Live)" label in the Brief names a live step', () => {
    for (const day of brief) {
      for (const { label } of day.plantOrSegmentNotes) {
        for (const m of label.matchAll(/(\d\.\d) \(Live\)/g)) {
          expect(stepByCode.get(m[1])?.live, `${label}`).toBe(true);
        }
      }
    }
  });

  it('the Brief "not live" row is derived from the status column', () => {
    for (const day of brief) {
      const row = day.plantOrSegmentNotes.find((n) => !n.label.includes('(Live)'));
      expect(row?.label).toBe(s2pNotLiveStepsLabel());
    }
    expect(s2pNotLiveStepsLabel()).toBe('Steps 1.1–2.2, 2.4, 2.6–2.7, 3.1–4.1, 5.3, 6.1–6.4');
  });

  it('a Brief highlight "Stage N.N: <digital employee>" names the employee that performs that step', () => {
    const names = DIGITAL_EMPLOYEES_ROSTER.map((e) => e.name);
    for (const day of brief) {
      for (const line of day.highlights) {
        const m = line.match(/^[A-Za-z ]+ (\d\.\d): (.+)$/);
        if (!m) continue;
        const who = names.find((n) => m[2].startsWith(n));
        if (who) expect(stepByCode.get(m[1])?.digitalEmployee, line).toBe(who);
      }
    }
  });

  it('a log line by a digital employee credits a step that employee performs', () => {
    for (const log of [...LOG_ENTRIES_BASE, ...LOG_ENTRIES_POST_CYCLE]) {
      if (log.actorType !== 'Digital' || log.actor === 'Supervisor') continue;
      for (const m of log.event.matchAll(/(?:Need|Source and onboard|Order|Receive|Invoice|Pay) (\d\.\d)/g)) {
        expect(stepByCode.get(m[1])?.digitalEmployee, log.event).toBe(log.actor);
      }
    }
  });

  it('every "<stage name> N.N" reference uses the stage that holds step N.N', () => {
    const text = JSON.stringify([FLOWS['source-to-pay'], PEOPLE, SUPERVISOR_RULES, LOG_ENTRIES_POST_CYCLE, LOG_ENTRIES_BASE]);
    for (const m of text.matchAll(/\b(Need|Source and onboard|Source(?! to)|Order|Receive|Invoice|(?<!to )Pay) (\d\.\d)\b/g)) {
      expect(stepByCode.has(m[2]), m[0]).toBe(true);
      expect(m[1], m[0]).toBe(stageOf(m[2]));
    }
  });

  it('the Supervisor duty rule uses the Trade compliance lead threshold, not the match tolerance', () => {
    const rule = SUPERVISOR_RULES.find((r) => r.condition.includes('5.4'));
    expect(rule?.condition).toContain(money(1_000));
    expect(rule?.condition).not.toMatch(/> \$25 or > 1%/);
  });

  it('the Exceptions analyst has no amount limit on scheduling a matched invoice (step 5.2)', () => {
    expect(JSON.stringify(DIGITAL_EMPLOYEES_ROSTER)).not.toContain('$15,000');
  });
});

describe('step credits for all 23 steps (rohan-digital-employees section 2)', () => {
  it('names the digital employee of every step, and keeps the person as performer where it is designed', () => {
    const credits = Object.fromEntries(ALL_S2P_STEPS.map((s) => [s.code, s.digitalEmployee ?? null]));
    expect(credits).toEqual({
      '1.1': 'Requisition assistant', '1.2': 'Requisition assistant', '1.3': null,
      '2.1': 'Sourcing analyst', '2.2': null, '2.3': 'Onboarding specialist', '2.4': null,
      '2.5': 'Onboarding specialist', '2.6': 'Sourcing analyst', '2.7': null,
      '2.8': 'Onboarding specialist', '2.9': 'Onboarding specialist',
      '3.1': 'Buying assistant', '3.2': 'Buying assistant',
      '4.1': 'Receiving assistant',
      '5.1': 'Exceptions analyst', '5.2': 'Exceptions analyst', '5.3': null, '5.4': 'Trade compliance analyst',
      '6.1': 'Payments & close analyst', '6.2': null, '6.3': null, '6.4': 'Payments & close analyst',
    });
    const performer = (code: string) => stepByCode.get(code)!;
    for (const [code, jobTitle, line] of [
      ['1.1', 'Requester', 'Requisition assistant · designed'],
      ['1.2', 'Buyer', 'Requisition assistant · designed'],
      ['2.6', 'Category manager and supplier', 'Sourcing analyst drafts the agreement · designed'],
      ['3.2', 'Buyer', 'Buying assistant sends and chases · designed'],
      ['4.1', 'Receiving clerk', 'Receiving assistant · designed'],
      ['6.4', 'Controller', 'Payments & close analyst matches the statement · designed'],
    ]) {
      expect(performer(code).actorKind, code).toBe('person');
      expect(performer(code).jobTitle, code).toBe(jobTitle);
      expect(performer(code).secondaryRole, code).toBe(line);
      expect(performer(code).live, code).toBe(false);
    }
  });
});

describe('Home stage cards', () => {
  it('credit only live steps and are labelled by stage', () => {
    for (const cycleRan of [false, true]) {
      const cards = buildS2PSixMoves(cycleRan, true);
      expect(cards.map((c) => c.name)).toEqual([...S2P_STAGE_NAMES]);
      cards.forEach((card, i) => {
        expect(card.stageNumber).toBe(i + 1);
        const live = card.status.match(/^([\d., ]+) live/);
        for (const code of live ? live[1].split(', ') : []) {
          expect(stepByCode.get(code)?.live, card.status).toBe(true);
        }
        expect(card.status).not.toContain('2.7');
      });
    }
  });
});

describe('Flow page run summary', () => {
  it('reads the figures from the story and never calls the duty a payment hold', () => {
    const line = s2pRunSummary();
    expect(line).toContain(money(S2P_STORY.po4471.entrySummary.duty));
    expect(line).toContain('Trade compliance lead');
    expect(line).toContain(`${S2P_STORY.paymentRun.held} invoices held for ${S2P_STORY.paymentRun.heldReason}`);
    expect(line).not.toMatch(/payment hold/i);
  });
});
