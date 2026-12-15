import { describe, expect, it } from 'vitest';
import { findDecidingRow } from './access/authority';
import { ROLE_ASSIGNMENTS } from './access/assignments';
import { ROLES_BY_ID } from './access/roles';
import { PEOPLE, POST_CYCLE_CASES, INBOX_DECISIONS_INITIAL } from './mockData';
import {
  caseFilterCounts,
  caseStateLine,
  casesToDecideFor,
  homeDecisionsHeadline,
  moreResolvedLine,
  resolvedMatchExceptions,
  S2P_HISTORY_CASES,
  S2P_LISTED_CASES,
  S2P_SEEDED_CASES,
  teamDecisionsFor,
  timeLeftLabel,
} from './s2pCases';
import { money, S2P_STORY } from './s2pStory';
import type { OperationalCase } from '../types/console';

const byId = (id: string) => {
  const c = POST_CYCLE_CASES.find((x) => x.id === id) ?? S2P_HISTORY_CASES.find((x) => x.id === id);
  if (!c) throw new Error(`no case ${id}`);
  return c;
};

const person = (id: string) => ({ id });

/** The table of section 3.4, column for column. */
const SECTION_3_4 = [
  ['S2P-6109', 'Change the bank details for Orrin Plastics?', 'Source and onboard 2.9', 'Onboarding specialist', '07:30', 'Supplier master lead, then Controller as second approver', undefined, '20h', "Before Friday's run", 'Needs a person · Unclaimed'],
  ['S2P-6105', 'Claim back $10,500 duty on lot L-2211?', 'Invoice 5.4 · PO-4471', 'Trade compliance analyst', '08:22', 'Trade compliance lead', 10_500, '21h', 'Duty paid Friday', 'Needs a person · Claimed by Priya Raman 08:24'],
  ['S2P-6104', 'Activate the new supplier Kestrel Components?', 'Source and onboard 2.7', 'Onboarding specialist', '09:30', 'Supplier master lead', undefined, '22h', 'First order waiting', 'Needs a person · Unclaimed'],
  ['S2P-3102', 'Approve PO-4502 for $31,800, above the $25,000 buyer limit?', 'Order 3.1', 'Nadia Reyes (Buyer)', '10:30', 'Procurement operations lead', 31_800, '23h', null, 'Needs a person · Claimed by Owen Carter'],
  ['S2P-6106', 'PO-4478 is waiting for the Plant South dock receipt', 'Invoice 5.2', 'Exceptions analyst', '08:05', 'None yet', 3_420, null, null, 'In progress'],
  ['S2P-6107', 'Tembusu invoice for PO-4471 and 6 routine invoices matched within tolerance', 'Invoice 5.2', 'Exceptions analyst', '08:20', 'Cleared within limit', 66_610, null, null, 'Resolved'],
  ['S2P-6108', 'Duplicate invoice for PO-4455 stopped before payment', 'Invoice 5.1', 'Exceptions analyst', '07:52', 'Stopped without a person', 8_900, null, null, 'Resolved'],
] as const;

describe('the seven cases of section 3.4', () => {
  it('match the table character for character, in order', () => {
    expect(S2P_SEEDED_CASES.map((c) => c.id)).toEqual(SECTION_3_4.map((r) => r[0]));
    for (const [id, title, stageLine, raisedBy, raisedAt, decides, amount, timeLeft, deadline, state] of SECTION_3_4) {
      const c = byId(id);
      expect(c.title, id).toBe(title);
      expect(c.stageLine, id).toBe(stageLine);
      expect(c.raisedByLabel, id).toBe(raisedBy);
      expect(c.raisedAt, id).toBe(`2026-11-17T${raisedAt}`);
      expect(c.decidesText, id).toBe(decides);
      expect(c.amount, id).toBe(amount);
      expect(timeLeftLabel(c), id).toBe(timeLeft);
      expect(c.businessDeadline, id).toBe(deadline);
      expect(caseStateLine(c, PEOPLE), id).toBe(state);
    }
  });

  it('carry the severities of section 3.4', () => {
    expect(S2P_SEEDED_CASES.map((c) => [c.id, c.severity])).toEqual([
      ['S2P-6109', 'High'],
      ['S2P-6105', 'High'],
      ['S2P-6104', 'Medium'],
      ['S2P-3102', 'Medium'],
      ['S2P-6106', 'Low'],
      ['S2P-6107', 'Low'],
      ['S2P-6108', 'Low'],
    ]);
  });

  it('take their figures from the story', () => {
    expect(byId('S2P-6105').amount).toBe(S2P_STORY.po4471.entrySummary.duty);
    expect(byId('S2P-6107').amount).toBe(S2P_STORY.matchedInBatch0820Amount);
    expect(byId('S2P-6109').summary).toContain(`The ${S2P_STORY.paymentRun.held} invoices are held`);
    expect(byId('S2P-3102').title).toContain(money(S2P_STORY.buyerLimit));
  });

  it('never name the duty decision after the broker (it is a refund claim)', () => {
    for (const c of [...POST_CYCLE_CASES, ...S2P_HISTORY_CASES]) {
      expect(`${c.title} ${c.summary} ${c.proposedAction}`, c.id).not.toMatch(/broker\s+correction/i);
    }
  });
});

describe('deciders come from the authority table', () => {
  it('every case that needs a person is routed by findDecidingRow, never to a role the table rejects', () => {
    const deciding = [...S2P_LISTED_CASES, ...S2P_HISTORY_CASES].filter((c) => c.needsDecision);
    expect(deciding.length).toBeGreaterThan(0);
    for (const c of deciding) {
      expect(c.caseType, c.id).toBeDefined();
      const row = findDecidingRow(c.caseType!, c.amount ?? 0);
      // Access spec section 10.3 a: an owner-decided row (the Supervisor incident) names the owner of the role concerned.
      const expected = row.decidingRoleId === 'owner-of-role-concerned' ? ROLES_BY_ID[c.concernsRoleId!].ownerRoleId : row.decidingRoleId;
      expect(c.decidingRoleId, c.id).toBe(expected);
      // A role someone holds, so the case reaches a person.
      expect(ROLE_ASSIGNMENTS.some((a) => a.roleId === c.decidingRoleId), c.id).toBe(true);
    }
  });

  it('pins the deciders of the four open cases', () => {
    expect(byId('S2P-6109').decidingRoleId).toBe('supplier-master-lead');
    expect(byId('S2P-6109').secondApproval?.roleId).toBe('controller');
    expect(byId('S2P-6105').decidingRoleId).toBe('trade-compliance-lead');
    expect(byId('S2P-6104').decidingRoleId).toBe('supplier-master-lead');
    expect(byId('S2P-3102').decidingRoleId).toBe('procurement-operations-lead');
  });

  it('cases with no decision have no deciding role', () => {
    for (const id of ['S2P-6106', 'S2P-6107', 'S2P-6108']) {
      expect(byId(id).needsDecision, id).toBe(false);
      expect(byId(id).decidingRoleId, id).toBeNull();
      expect(byId(id).timeLimitAt, id).toBeNull();
    }
  });
});

describe('counts (section 3.4)', () => {
  // Access spec section 10.3 a: the Supervisor incident S2P-6103 adds one case that needs a person.
  it('the listed cases have the counts 5, 1, 0, 0, 59, 65', () => {
    expect(caseFilterCounts(POST_CYCLE_CASES)).toEqual({
      needsAPerson: 5,
      inProgress: 1,
      sentBack: 0,
      returned: 0,
      resolved: 59,
      all: 65,
    });
  });

  it('the history cases are not listed and change no count', () => {
    expect(S2P_HISTORY_CASES.map((c) => [c.id, c.title, c.listed])).toEqual([
      ['S2P-5980', 'Supplier activation', false],
      ['S2P-3077', 'PO-4471 approval', false],
    ]);
    expect(caseFilterCounts([...POST_CYCLE_CASES, ...S2P_HISTORY_CASES])).toEqual(caseFilterCounts(POST_CYCLE_CASES));
    for (const c of S2P_HISTORY_CASES) expect(POST_CYCLE_CASES.some((x) => x.id === c.id)).toBe(false);
  });

  it('no two cases that need a person share a purchase order number', () => {
    const open = POST_CYCLE_CASES.filter((c) => c.status === 'Needs a person');
    const pos = open.flatMap((c) => `${c.title} ${c.stageLine ?? ''} ${c.summary}`.match(/PO-\d+/g) ?? []);
    const perCase = open.map((c) => [...new Set(`${c.title} ${c.stageLine ?? ''} ${c.summary}`.match(/PO-\d+/g) ?? [])]);
    const all = perCase.flat();
    expect(pos.length).toBeGreaterThan(0);
    expect(new Set(all).size).toBe(all.length);
  });

  it('every case title is unique', () => {
    const titles = [...POST_CYCLE_CASES, ...S2P_HISTORY_CASES].map((c) => c.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('every case id is unique', () => {
    const ids = [...POST_CYCLE_CASES, ...S2P_HISTORY_CASES].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('invoices this week: the 57 resolved match exceptions are the story figure', () => {
    expect(resolvedMatchExceptions()).toHaveLength(S2P_STORY.weeklyInvoices.resolvedByPerson);
    expect(moreResolvedLine(POST_CYCLE_CASES)).toBe('57 more resolved this week');
  });
});

describe('the 57 resolved match exceptions', () => {
  const rows = resolvedMatchExceptions();

  it('are S2P-6040 to S2P-6096 at Invoice 5.3, decided by the AP lead, and the same on every call', () => {
    expect(rows[0].id).toBe('S2P-6040');
    expect(rows[rows.length - 1].id).toBe('S2P-6096');
    expect(resolvedMatchExceptions()).toEqual(rows);
    for (const c of rows) {
      expect(c.stageLine).toBe('Invoice 5.3');
      expect(c.status).toBe('Resolved');
      expect(c.decidesText).toBe('AP lead · David Patel');
      expect(c.decidingRoleId).toBe('ap-lead');
      expect(c.assignedTo === 'AP lead · David Patel' || byId(c.id).assignedTo === 'David Patel').toBe(true);
    }
  });

  it('cycle through the three titles and stay between $180 and $9,600', () => {
    const patterns = [
      /^Price difference on PO-\d+ accepted$/,
      /^Short receipt on PO-\d+ settled with a credit note$/,
      /^Receipt for PO-\d+ recorded late, invoice released$/,
    ];
    rows.forEach((c, i) => {
      expect(c.title, c.id).toMatch(patterns[i % 3]);
      expect(c.amount!, c.id).toBeGreaterThanOrEqual(180);
      expect(c.amount!, c.id).toBeLessThanOrEqual(9_600);
    });
    const amounts = rows.map((c) => c.amount!);
    expect(Math.min(...amounts)).toBe(180);
    expect(Math.max(...amounts)).toBe(9_600);
  });

  it('were all raised this week and before 11:30 today', () => {
    for (const c of rows) {
      expect(c.raisedAt! >= '2026-11-11T00:00' && c.raisedAt! <= S2P_STORY.now, c.id).toBe(true);
    }
  });
});

describe('Inbox badges and the Home headline (section 3.4)', () => {
  const badge = (id: string, cases: readonly OperationalCase[] = POST_CYCLE_CASES) =>
    casesToDecideFor(person(id), cases).length;

  // Access spec section 10.3 a: Claire Bennett, owner of Supplier master lead, decides the Supervisor incident.
  it('Priya 1, Rafael 2, Owen 1, Claire 1, Elena 0, David 0, Nadia 0, Morgan 0', () => {
    expect({
      priya: badge('priya-raman'),
      rafael: badge('rafael-costa'),
      owen: badge('owen-carter'),
      claire: badge('claire-bennett'),
      elena: badge('elena-marsh'),
      david: badge('david-patel'),
      nadia: badge('nadia-reyes'),
      morgan: badge('morgan-ellis'),
    }).toEqual({ priya: 1, rafael: 2, owen: 1, claire: 1, elena: 0, david: 0, nadia: 0, morgan: 0 });
  });

  it('nobody outside the list above has a case to decide', () => {
    for (const p of PEOPLE) {
      if (['priya-raman', 'rafael-costa', 'owen-carter', 'claire-bennett'].includes(p.id)) continue;
      expect(badge(p.id), p.id).toBe(0);
    }
  });

  // Access spec section 10.3 a: five, with the Supervisor incident S2P-6103.
  it('Home for Elena: nothing needs her, five decisions with her team in time-left order', () => {
    expect(homeDecisionsHeadline(person('elena-marsh'), POST_CYCLE_CASES)).toBe(
      'Nothing needs you right now. Five decisions are with your team.'
    );
    expect(teamDecisionsFor(person('elena-marsh'), POST_CYCLE_CASES).map((c) => c.id)).toEqual([
      'S2P-6109',
      'S2P-6105',
      'S2P-6104',
      'S2P-6103',
      'S2P-3102',
    ]);
  });

  it('the headline follows the cases: one decision fewer reads "Four decisions"', () => {
    const decided = POST_CYCLE_CASES.map((c) => (c.id === 'S2P-6105' ? { ...c, status: 'Resolved' as const } : c));
    expect(homeDecisionsHeadline(person('elena-marsh'), decided)).toBe(
      'Nothing needs you right now. Four decisions are with your team.'
    );
    expect(badge('priya-raman', decided)).toBe(0);
  });
});

describe('story figures read by the cases and Home', () => {
  it('controls held this week: duplicates stopped 1, bank change waiting for call-back (amber)', () => {
    expect(S2P_STORY.controlsHeld.map((c) => `${c.label} ${c.count}`)).toEqual([
      'segregation-of-duties breaks 0',
      'duplicate invoices stopped 1',
      'bank detail change waiting for call-back 1',
      'supervisor incident open 1',
    ]);
    expect(S2P_STORY.controlsHeld[2].tone).toBe('amber');
    expect(S2P_STORY.controlsHeld[1].count).toBe(S2P_STORY.weeklyInvoices.duplicatesStopped);
  });

  it('the payment run holds 3 invoices, $18,240, inside the 186', () => {
    expect(S2P_STORY.paymentRun.heldAmount).toBe(18_240);
    expect(S2P_STORY.paymentRun.amount - S2P_STORY.paymentRun.heldAmount).toBe(594_160);
    expect(S2P_STORY.stageStrip.find((r) => r.stage === 'Pay')?.line).toBe(
      'Next run Fri · 186 invoices, $612,400 · 3 held ($18,240) for a bank change'
    );
  });

  it('the 08:20 batch is 7 invoices and is the S2P-6107 title figure', () => {
    expect(S2P_STORY.matchedInBatch0820).toBe(7);
    expect(byId('S2P-6107').title).toContain(`and ${S2P_STORY.matchedInBatch0820 - 1} routine invoices`);
  });

  it("decided today lists only decisions made before 11:30 today, and the history cases as earlier", () => {
    const earlier = INBOX_DECISIONS_INITIAL.filter((d) => d.period === 'Earlier');
    expect(earlier.map((d) => [d.caseTitle, d.decidedBy, d.timestamp])).toEqual([
      ['Supplier activation', 'Rafael Costa', 'Fri 6 Nov'],
      ['PO-4471 approval', 'Owen Carter', 'Tue 10 Nov'],
    ]);
    for (const d of INBOX_DECISIONS_INITIAL.filter((x) => x.period === 'Today')) {
      expect(d.decidedBy).toBe('David Patel');
      expect(d.timestamp < 'Today · 11:30').toBe(true);
    }
  });
});
