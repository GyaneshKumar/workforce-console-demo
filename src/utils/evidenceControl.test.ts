import { afterEach, describe, expect, it } from 'vitest';
import { PEOPLE, POST_CYCLE_CASES, TOUR_TRACKS } from '../data/mockData';
import { caseFilterCounts, casesToDecideFor, homeDecisionsHeadline, timeLeftLabel } from '../data/s2pCases';
import { S2P_STORY } from '../data/s2pStory';
import { applyCaseTypeDecision, caseDocuments, withEvidenceReceived } from './caseView';
import { demoNow, resetDemoClock, setDemoNow, subscribeDemoClock } from './demoClock';
import { evidenceControl } from './evidenceControl';

// Prompt R7: "Tembusu evidence received" in Demo controls, the demo clock, and the new tour.

const PRIYA = { personId: 'priya-raman', roleId: 'trade-compliance-lead' } as const;
const person = (id: string) => PEOPLE.find((p) => p.id === id)!;
const duty = (cases: typeof POST_CYCLE_CASES) => cases.find((c) => c.id === 'S2P-6105')!;
const AT = '2026-11-17T14:10';

function waited() {
  const r = applyCaseTypeDecision(
    POST_CYCLE_CASES, 'S2P-6105', 'wait-for-evidence', PRIYA, 'Origin evidence requested from Tembusu this morning.', S2P_STORY.now, PEOPLE,
  );
  if (!r.ok) throw new Error(r.why);
  return r.cases;
}

afterEach(() => resetDemoClock());

describe('Tembusu evidence received (section 4.2)', () => {
  it('fresh load: disabled, with its explanation', () => {
    const c = evidenceControl(POST_CYCLE_CASES, PEOPLE);
    expect(c).toMatchObject({
      caseId: 'S2P-6105',
      at: AT,
      label: 'Tembusu evidence received',
      help: "Makes the supplier's origin evidence arrive on case S2P-6105.",
      enabled: false,
      why: 'Available after Priya Raman chooses Wait for evidence.',
    });
  });

  it('enabled once Priya Raman waits for evidence; her Inbox badge is 0', () => {
    const cases = waited();
    expect(evidenceControl(cases, PEOPLE)).toMatchObject({
      enabled: true,
      why: null,
      toast: "Tembusu's origin evidence arrived. S2P-6105 is back with Priya Raman.",
    });
    expect(casesToDecideFor(person('priya-raman'), cases)).toHaveLength(0);
  });

  it('pressing it returns the case to Priya with 24h left at 14:10 and 5 documents', () => {
    const cases = withEvidenceReceived(waited(), 'S2P-6105', AT);
    setDemoNow(AT);
    const c = duty(cases);
    expect(c.status).toBe('Needs a person');
    expect(c.claimedBy?.personId).toBe('priya-raman');
    expect(timeLeftLabel(c)).toBe('24h');
    expect(caseDocuments(c).filter((d) => !d.outstanding)).toHaveLength(5);
    expect(caseDocuments(c).at(-1)?.status).toBe("certificate of origin and manufacturer's statement · received 14:10");
    expect(c.addedActivity?.[0]).toMatchObject({ at: '14:10' });
    expect(casesToDecideFor(person('priya-raman'), cases).map((x) => x.id)).toEqual(['S2P-6105']);
    expect(evidenceControl(cases, PEOPLE)).toMatchObject({ enabled: false, why: "Tembusu's origin evidence is already on case S2P-6105." });
  });

  // Access spec section 10.3 a: with the Supervisor incident S2P-6103.
  it('filing ends in Waiting for refund: Needs a person 4, In progress 2, and four decisions with the CFO team', () => {
    const back = withEvidenceReceived(waited(), 'S2P-6105', AT);
    const r = applyCaseTypeDecision(back, 'S2P-6105', 'file-refund-claim', PRIYA, '', AT, PEOPLE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(duty(r.cases).status).toBe('Waiting for refund');
    const counts = caseFilterCounts(r.cases);
    expect([counts.needsAPerson, counts.inProgress]).toEqual([4, 2]);
    expect(homeDecisionsHeadline(person('elena-marsh'), r.cases)).toBe(
      'Nothing needs you right now. Four decisions are with your team.',
    );
  });
});

describe('demo clock', () => {
  it('starts at 11:30, moves forward to 14:10, and Reset demo returns it to 11:30', () => {
    expect(demoNow()).toBe(S2P_STORY.now);
    expect(timeLeftLabel(duty(POST_CYCLE_CASES))).toBe('21h');
    setDemoNow(AT);
    expect(demoNow()).toBe(AT);
    setDemoNow(S2P_STORY.now);
    expect(demoNow()).toBe(AT);
    resetDemoClock();
    expect(demoNow()).toBe('2026-11-17T11:30');
  });

  it('is one store: subscribers hear every move and the reset, so every screen reads the same time', () => {
    let heard = 0;
    const stop = subscribeDemoClock(() => {
      heard += 1;
    });
    setDemoNow(AT);
    setDemoNow('2026-11-18T14:10');
    expect(timeLeftLabel(duty(POST_CYCLE_CASES))).toBe('-6h');
    resetDemoClock();
    stop();
    setDemoNow(AT);
    expect(heard).toBe(3);
  });
});

describe('CFO tour (section 5)', () => {
  const track = TOUR_TRACKS.find((t) => t.id === 'source-to-pay')!;

  it('has the name, the fourteen titles and the completion text', () => {
    expect([track.name, track.description, track.duration]).toEqual([
      'One part, from purchase order to refund claim',
      'Follow NVK-IC-2207 to a duty refund claim',
      'about 5 min',
    ]);
    expect(track.steps.map((s) => s.title)).toEqual([
      'Where the work is today',
      // Access spec section 10.3 a: five open decisions with the Supervisor incident S2P-6103.
      'Five decisions, none of them yours',
      'The CFO can see the case and cannot decide it',
      // rohan-digital-employees.md section 6, 3a: the switch to Priya happens on her Inbox.
      'It is in her Inbox',
      'The duty is paid either way',
      'She waits for the evidence',
      'Her Inbox is empty',
      'The evidence arrives',
      'Back in her Inbox',
      'Now she can file the claim',
      'Open until the money is back',
      // Mridul's rule: after a decision the tour returns to the Inbox.
      'Her Inbox is empty again',
      'Back to the CFO',
      'Who did what, under which role',
    ]);
    expect(track.steps.map((s) => s.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(track.completionTitle).toBe('From purchase order to refund claim');
    expect(track.completionBody).toBe(
      'You followed NVK-IC-2207 from its purchase order to a duty refund claim, with a person deciding at each control point.',
    );
  });

  it('switches to Priya at step 4 and back to Elena at step 13, and ends on Logs', () => {
    const who = track.steps.map((s) => s.personaId ?? track.personaId);
    expect(who.slice(0, 3)).toEqual(['elena-marsh', 'elena-marsh', 'elena-marsh']);
    expect(who.slice(3, 12)).toEqual(Array(9).fill('priya-raman'));
    expect(who.slice(12)).toEqual(['elena-marsh', 'elena-marsh']);
    expect(track.steps.at(-1)?.route).toBe('logs');
  });

  it('pre-fills the reason at step 6, opens Demo controls at step 8, and Next does each action', () => {
    expect(track.steps[5].prefill).toEqual({
      choiceId: 'wait-for-evidence',
      reason: 'Origin evidence requested from Tembusu this morning.',
    });
    expect(track.steps.map((s) => s.demoControlsOpen ?? false).indexOf(true)).toBe(7);
    expect(track.steps.map((s) => s.action ?? null)).toEqual([
      null, null, null, null, null, 'wait-for-evidence', null, 'evidence-received', null, 'file-refund-claim', null, null, null, null,
    ]);
  });

  it('points its Home steps at the CFO Home: stage strip, decisions, suggested next step', () => {
    expect(track.steps.filter((s) => s.route === 'home').map((s) => [s.stepNumber, s.targetId])).toEqual([
      [1, 'tour-home-stages'],
      [2, 'tour-home-decisions'],
      [13, 'tour-home-next-step'],
    ]);
  });

  it('keeps the admin workflow tour', () => {
    const admin = TOUR_TRACKS.find((t) => t.id === 'admin-workflow')!;
    // QA polish: five cards rewritten for the flow editor and two added (drag an object in, Auto arrange).
    expect(admin.steps).toHaveLength(7);
    expect(admin.steps[0].title).toBe('Only admins can edit');
  });
});
