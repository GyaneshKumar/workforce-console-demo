import { describe, expect, it } from 'vitest';
import { BRIEF_ATTENTION_ITEMS, FLOWS, PEOPLE, POST_CYCLE_CASES } from './mockData';
import {
  caseFilterCounts,
  casesToDecideFor,
  homeDecisionsHeadline,
  S2P_SECTION10_CASES,
  S2P_SEEDED_CASES,
  teamDecisionsFor,
} from './s2pCases';
import { money, S2P_STORY } from './s2pStory';

const person = (id: string) => ({ id });

describe('Brief: Needs human attention', () => {
  // Access spec section 10.3 a: the Supervisor incident S2P-6103 follows the seven cases of section 3.4.
  const waiting = [...S2P_SEEDED_CASES, ...S2P_SECTION10_CASES].filter((c) => c.status === 'Needs a person' && c.decidingRoleId);

  it('lists every seeded case that waits for a person, once, in table order', () => {
    expect(waiting.map((c) => c.id)).toEqual(['S2P-6109', 'S2P-6105', 'S2P-6104', 'S2P-3102', 'S2P-6103']);
    expect(BRIEF_ATTENTION_ITEMS).toHaveLength(waiting.length);
    BRIEF_ATTENTION_ITEMS.forEach((line, i) => {
      expect(line.startsWith(`${waiting[i].id} · ${waiting[i].title}`), line).toBe(true);
      const amount = waiting[i].amount;
      if (amount !== undefined) expect(line).toContain(money(amount));
    });
  });

  it('names the deciders of section 3.4 and carries no stale facts', () => {
    expect(BRIEF_ATTENTION_ITEMS).toEqual([
      'S2P-6109 · Change the bank details for Orrin Plastics? · Rafael Costa (Supplier master lead), then Claire Bennett (Controller) as second approver',
      'S2P-6105 · Claim back $10,500 duty on lot L-2211? · Priya Raman (Trade compliance lead)',
      'S2P-6104 · Activate the new supplier Kestrel Components? · Rafael Costa (Supplier master lead)',
      'S2P-3102 · Approve PO-4502 for $31,800, above the $25,000 buyer limit? · Owen Carter (Procurement operations lead)',
      // Access spec section 10.3 a.
      'S2P-6103 · Resume the Onboarding specialist after it asked Kestrel Components for bank details by email? · Claire Bennett (Controller)',
    ]);
  });

  it('every day of the Brief uses the derived list', () => {
    for (const day of Object.values(FLOWS['source-to-pay'].briefByDay)) {
      expect(day.attentionItems).toEqual(BRIEF_ATTENTION_ITEMS);
      const text = JSON.stringify(day);
      expect(text).not.toMatch(/PO-4471[^"]*buyer limit|\$42,000[^"]*buyer limit|callback for Tembusu|Tembusu[^"]*bank (callback|verif)/i);
    }
  });
});

describe('Home for people other than the CFO', () => {
  const resolved = caseFilterCounts(POST_CYCLE_CASES).resolved;

  // Access spec section 10.3 a: the Supervisor incident S2P-6103 is a fifth open decision.
  it('Priya: her case waits for her, four wait with others', () => {
    const priya = person('priya-raman');
    expect(casesToDecideFor(priya, POST_CYCLE_CASES).map((c) => c.id)).toEqual(['S2P-6105']);
    expect(teamDecisionsFor(priya, POST_CYCLE_CASES).map((c) => c.id).sort()).toEqual(['S2P-3102', 'S2P-6103', 'S2P-6104', 'S2P-6109']);
    expect(homeDecisionsHeadline(priya, POST_CYCLE_CASES, 'others')).toBe(
      'One decision needs you. Four decisions are with others.'
    );
  });

  it('Morgan (Admin): nothing waits for him, all five wait with others', () => {
    const morgan = person('morgan-ellis');
    expect(casesToDecideFor(morgan, POST_CYCLE_CASES)).toHaveLength(0);
    expect(teamDecisionsFor(morgan, POST_CYCLE_CASES)).toHaveLength(5);
    expect(homeDecisionsHeadline(morgan, POST_CYCLE_CASES, 'others')).toBe(
      'Nothing needs you right now. Five decisions are with others.'
    );
  });

  it('for every person, waiting for you plus with others is the five open decisions', () => {
    const open = caseFilterCounts(POST_CYCLE_CASES).needsAPerson;
    expect(open).toBe(5);
    for (const p of PEOPLE) {
      const mine = casesToDecideFor(p, POST_CYCLE_CASES).length;
      const others = teamDecisionsFor(p, POST_CYCLE_CASES).length;
      expect(mine + others, p.id).toBe(open);
    }
  });

  it('weekly figures match section 3.4 and 3.5', () => {
    expect(resolved).toBe(59);
    const tile = S2P_STORY.homeTiles.matched;
    expect(`${tile.value} ${tile.label} · ${tile.period}`).toBe('148 invoices matched without a person · this week, of 208');
  });
});
