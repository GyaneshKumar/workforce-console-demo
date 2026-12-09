import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS, PEOPLE } from './mockData';
import { FIRST_CYCLE } from './firstDayCase';
import {
  firstCycleFigures,
  firstCycleSummary,
  firstDayCaseRecords,
  firstDayCases,
  isSetupTourAction,
  startSetup,
  type SetupState,
} from './setupData';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { welcomePerson } from './setup/welcome';
import { getCaseDetail } from './caseDetails';
import { caseTypeDef, OUTCOME_ON_SCREEN } from '../domain/decide';
import { claim, decideCase } from '../domain/caseLifecycle';
import { casesInView } from '../utils/casesInView';
import { businessDatesShown, caseScreenState, checkRowsAfter, stepLine, decidedOutcome } from '../utils/caseView';
import { queueFor } from '../access/queue';
import { route } from '../access/route';
import { NORVIK_US } from './access/assignments';

// Rohan 14.1 and 14.2: the first cycle after go-live in a new organisation.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;

/** The default set-up tour, up to the first cycle. */
function firstDay(): SetupState {
  let s = startSetup();
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
    if (r.ok) s = r.next;
    if (s.goLive.firstCycleRan) break;
  }
  if (!s.goLive.firstCycleRan) throw new Error('the first cycle did not run');
  return s;
}

const NOW = '2026-06-15T08:30';
const AP_LEAD = 'david-patel';
const CONTROLLER = 'claire-bennett';

describe('every invoice of the first cycle is accounted for (14.1)', () => {
  const s = firstDay();
  it('adds to 41 invoices and $146,810, from one selector', () => {
    const f = firstCycleSummary(s);
    expect(f.read).toBe(41);
    expect(f.matched.count + f.waiting.count + f.raised.count).toBe(41);
    expect(f.matched.amount + f.waiting.amount + f.raised.amount).toBe(146_810);
    expect(f.amount).toBe(146_810);
    expect(f.line).toBe('41 invoices read · 33 matched, waiting for one confirmation · 4 waiting for a receipt · 4 raised one by one');
    expect(f.touchless).toBe('0% · proposes only');
    const figures = Object.fromEntries(firstCycleFigures(s).map((x) => [x.label, x.value]));
    expect(Number(figures['Matched, waiting for one confirmation']) + Number(figures['Waiting for a receipt']) + Number(figures['Raised one by one'])).toBe(figures['Invoices read']);
    // 14.3 point 3: invoices and cases are different counts; 4 + 1 = 5 cases.
    expect(figures['Cases raised for a person']).toBe(5);
    expect(firstCycleFigures(s).find((x) => x.label === 'Cases raised for a person')?.note).toBe('4 single invoices and 1 batch of 33 matched invoices');
  });

  it('stays true once the batch is confirmed (14.3 point 3)', () => {
    const confirmed = firstCycleSummary(s, [{ id: 'S2P-0002', decidedOutcomeId: 'confirm-matched-batch' }]);
    expect(confirmed.line).toBe('41 invoices read · 33 matched and confirmed · 4 waiting for a receipt · 4 raised one by one');
    expect(firstCycleFigures(s, [{ id: 'S2P-0002', decidedOutcomeId: 'confirm-matched-batch' }]).map((x) => x.label)).toContain('Matched and confirmed');
    // Sent back is not a confirmation.
    expect(firstCycleSummary(s, [{ id: 'S2P-0002', decidedOutcomeId: 'send-back-matched-batch' }]).batchConfirmed).toBe(false);
  });

  it('is zero and not run yet before the first cycle', () => {
    const before = { ...s, goLive: { ...s.goLive, firstCycleRan: false } };
    expect(firstCycleFigures(before).every((x) => x.value === 0)).toBe(true);
    expect(firstCycleSummary(before).line).toBe('The first cycle has not run yet: 0 invoices read.');
    expect(firstDayCases(before)).toEqual([]);
  });

  it('raises five cases, S2P-0001 to S2P-0005, routed by route()', () => {
    const records = firstDayCaseRecords(s);
    const by = (id: string) => records.find((r) => r.id === id)!;
    expect(records.map((r) => r.id)).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004', 'S2P-0005']);
    for (const id of ['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004']) expect(by(id).decidingRoleId).toBe('ap-lead');
    expect(by('S2P-0002').title).toBe('Confirm 33 matched invoices, $118,400 together?');
    expect(by('S2P-0003').caseType).toBe('invoice-match-exception');
    expect(by('S2P-0004').caseType).toBe('invoice-match-exception');
    // Nobody holds Budget owner: route() sends it to the role above, never a hard-coded person.
    const noPo = by('S2P-0005');
    expect(noPo.caseType).toBe('invoice-without-po');
    expect(noPo.decidingRoleId).toBe('budget-owner');
    expect(noPo.escalatedToRoleId).toBe('controller');
    expect(noPo.noHolderLine).toBe('No one holds Budget owner. Sent to Controller.');
    // The Inbox row says who raised it: the Exceptions analyst runs under AP lead, not the Controller.
    expect(firstDayCases(s).find((c) => c.id === 'S2P-0005')?.runningUnderRoleId).toBe('ap-lead');
    const routed = route({ caseType: 'invoice-without-po', stage: 'invoice', amount: FIRST_CYCLE.withoutPo.amount, entity: NORVIK_US, raisedAt: '2026-06-15T08:17', raisedBy: { kind: 'digital', id: 'emp-match-assistant', runningUnderRoleId: 'ap-lead' }, heldRoleIds: ['ap-lead', 'controller', 'cfo', 'admin'] });
    expect(routed.escalatedToRoleId).toBe('controller');
    // A Controller stand-in: with no Controller held, it goes on up to the CFO.
    const up = route({ caseType: 'invoice-without-po', stage: 'invoice', amount: FIRST_CYCLE.withoutPo.amount, entity: NORVIK_US, raisedAt: '2026-06-15T08:17', raisedBy: { kind: 'digital', id: 'emp-match-assistant', runningUnderRoleId: 'ap-lead' }, heldRoleIds: ['ap-lead', 'cfo', 'admin'] });
    expect(up.escalatedToRoleId).toBe('cfo');
  });

  it('the AP lead has four in his Inbox, the Controller one', () => {
    const records = firstDayCaseRecords(s);
    const cases = casesInView(records, records.map((c) => c.id));
    expect(queueFor(welcomePerson(s, AP_LEAD), cases, NOW).toDecide.map((c) => c.id).sort()).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004']);
    expect(queueFor(welcomePerson(s, CONTROLLER), cases, NOW).toDecide.map((c) => c.id)).toEqual(['S2P-0005']);
  });

  it('each case has evidence, a question, outcomes with a consequence sentence and steps', () => {
    for (const r of firstDayCaseRecords(s)) {
      const detail = getCaseDetail(r.id);
      expect(detail, r.id).toBeDefined();
      expect(Boolean(detail?.checks || detail?.compared || detail?.comparedPair), r.id).toBe(true);
      expect(detail?.laterSteps, r.id).toHaveLength(2);
      const def = caseTypeDef(r.caseType, { caseId: r.id });
      expect(def?.outcomes.length, r.id).toBeGreaterThan(1);
      for (const o of def?.outcomes ?? []) expect(o.sentence({ status: 'Needs a person', evidenceComplete: true, documentCount: 0, caseId: r.id }).length).toBeGreaterThan(20);
    }
    const batch = caseTypeDef('invoice-match-exception', { caseId: 'S2P-0002' })!;
    expect(batch.outcomes.map((o) => [o.label, o.kind, o.reasonRequired, o.sentence({ status: 'Needs a person', evidenceComplete: true, documentCount: 0 })])).toEqual([
      ['Confirm the 33 invoices', 'carry-out', false, 'They are scheduled for payment on their due dates.'],
      ['Send back', 'send-back', true, 'The Exceptions analyst lists the invoices you question and returns the rest for confirmation.'],
    ]);
    expect(getCaseDetail('S2P-0002')?.activity?.[0].text).toBe('matched 33 invoices. It is in proposes only, so nothing is scheduled without a person.');
    expect(getCaseDetail('S2P-0002')?.checks?.rows[0].text).toBe('33 invoices · 21 suppliers · largest $14,200 · all matched purchase order and receipt within $25 or 1%, whichever is lower');
    // The sample's invoice match exceptions keep no outcomes of their own.
    expect(caseTypeDef('invoice-match-exception', { caseId: 'S2P-6106' })).toBeUndefined();
    expect(caseTypeDef('invoice-without-po')).toBeUndefined();
  });

  for (const id of ['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004', 'S2P-0005']) {
    const s2 = firstDay();
    const records = firstDayCaseRecords(s2);
    const cases = casesInView(records, records.map((c) => c.id));
    const rec = records.find((r) => r.id === id)!;
    const decider = id === 'S2P-0005' ? CONTROLLER : AP_LEAD;
    for (const o of caseTypeDef(rec.caseType, { caseId: id })?.outcomes ?? []) {
      it(`${id} can be decided with "${o.label}" by the ${decider === AP_LEAD ? 'AP lead' : 'Controller'} and reads correctly afterwards`, () => {
        const who = welcomePerson(s2, decider);
        const claimed = claim(cases, id, who, NOW, PEOPLE);
        expect(claimed.ok).toBe(true);
        const r = decideCase(claimed.ok ? claimed.cases : cases, id, who, o.id, o.reasonRequired || id === 'S2P-0005' ? 'Checked with the supplier' : '', NOW, PEOPLE, {});
        if (!r.ok) throw new Error(r.why);
        const after = r.cases.find((c) => c.id === id)!;
        expect(after.status).toBe(o.resultState);
        expect(decidedOutcome(after)?.id).toBe(o.id);
        const screen = caseScreenState(after, { viewerId: decider, people: PEOPLE });
        const words = OUTCOME_ON_SCREEN[o.id];
        if (o.kind === 'send-back') expect(screen.text.startsWith(`Waiting on ${words.waitingOn?.who} for ${words.waitingOn?.what}`)).toBe(true);
        else if (words.next) {
          // QA cycle fix 2: decided, payment still to come: "Being carried out", never "Paid, done".
          expect(screen.state).toBe('Being carried out');
          expect(screen.text).toBe(`Decided: ${words.what} · ${words.next}`);
        } else expect(screen.text).toBe(`Decided: ${words.what} · closed`);
        if (o.id === 'confirm-matched-batch') expect(screen.text).toBe('Decided: 33 matched invoices confirmed · Scheduled · paid on their due dates');
        expect(r.events.some((e) => e.logEvent.includes(id))).toBe(true);
        const steps = stepLine({ status: after.status, decidingRoleId: after.decidingRoleId, laterSteps: getCaseDetail(id)?.laterSteps, decidedOutcomeId: o.id });
        expect(steps).toHaveLength(5);
        // No step reads done that has not happened: a paid step is done only when nothing remains.
        const paid = steps.find((st) => st.label === 'Paid');
        if (paid && words.next) expect(paid.state).toBe('later');
        if (paid && o.kind === 'send-back') expect(paid.state).not.toBe('done');
        if (o.kind === 'send-back') expect(steps[2].state).not.toBe('done');
        else expect(steps[2].state).toBe('done');
        expect(steps.some((st) => st.state === 'current')).toBe(false);
        // Chips and checks rows are true for the outcome.
        const detail = getCaseDetail(id);
        const chips = businessDatesShown(detail, after);
        if (o.id === 'confirm-matched-batch') expect(chips.map((c) => c.text)).toEqual(['Paid on their due dates']);
        const rows = checkRowsAfter(detail?.checks?.rows ?? [], o.id).map((row) => row.text);
        if (o.kind !== 'send-back' && o.kind !== 'return') expect(rows.some((t) => /Nothing is scheduled/.test(t))).toBe(false);
        // Someone else may not decide it.
        const other = welcomePerson(s2, decider === AP_LEAD ? CONTROLLER : AP_LEAD);
        const refused = decideCase(cases, id, other, o.id, 'A reason', NOW, PEOPLE, {});
        if (id !== 'S2P-0005') expect(refused.ok).toBe(false);
      });
    }
  }
});
