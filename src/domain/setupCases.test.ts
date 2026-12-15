import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from '../data/mockData';
import { isSetupTourAction, SETUP_POLICY_REQUEST, startSetup, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import { openSetupInboxItems, setupCasesFor, setupInboxCount, setupInboxFor, setupInformationFor } from './setupInbox';

// Bug: the CFO had set-up cases in her Inbox while Cases showed none. Every set-up case in a
// person's Inbox is in their Cases list, with the same id, title and owner, and the open counts agree.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
if (!track) throw new Error('missing onboarding track');

/** Every state of the default set-up run, as Next walks the tour. */
function walk(): SetupState[] {
  let s = startSetup();
  const states: SetupState[] = [s];
  track!.steps.forEach((step) => {
    if (step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action))) {
      const r = runTourStepAction(s, step.action, step.personaId ?? track!.personaId);
      if (!r.ok) throw new Error(`step ${step.stepNumber}: ${r.reason}`);
      s = r.next;
      states.push(s);
    }
  });
  return states;
}

const states = walk();
const at = (label: string, pred: (s: SetupState) => boolean): [string, SetupState] => {
  const s = states.find(pred);
  if (!s) throw new Error(`no state: ${label}`);
  return [label, s];
};
const POINTS: [string, SetupState][] = [
  at('stage 5 sent for review', (s) => s.stage === 4 && Boolean(s.policy.loadedById) && !s.policy.reviewedById),
  at('stage 5 sent for approval', (s) => s.stage === 4 && Boolean(s.policy.reviewedById) && !s.policy.approvedById),
  at('stage 6 requests', (s) => Object.values(s.people.requests).some((r) => r?.status === 'waiting')),
  at('go-live signatures', (s) => s.stage === 7 && Boolean(s.goLive.controllerSignedById) && !s.goLive.cfoSignedById),
  at('first day', (s) => Boolean(s.goLive.carriedOutById)),
];

function checkAgrees(s: SetupState, label: string) {
  for (const personId of s.accounts.map((a) => a.personId)) {
    const inbox = setupInboxFor(s, personId);
    const cases = setupCasesFor(s, personId);
    const where = `${label} · ${personId}`;
    for (const item of inbox) {
      const c = cases.find((x) => x.id === item.id);
      expect(c, `${where}: ${item.id} missing from Cases`).toBeDefined();
      expect(c?.title, where).toBe(item.question);
      expect(c?.status, where).toBe('Needs a person');
    }
    const openCases = cases.filter((c) => c.status !== 'Resolved');
    expect(openCases.length, `${where}: open counts`).toBe(setupInboxCount(s, personId));
    expect(cases.filter((c) => c.status === 'Needs a person').length, where).toBe(inbox.length);
    // Information-only items are not cases.
    for (const info of setupInformationFor(s, personId)) expect(cases.some((c) => c.id === info.id), where).toBe(false);
    // No case is listed twice.
    expect(new Set(cases.map((c) => c.id)).size, where).toBe(cases.length);
  }
}

describe('set-up cases: the Inbox and Cases agree', () => {
  it.each(POINTS)('at "%s" every confirmed person sees their Inbox cases in Cases', (label, s) => {
    expect(s.accounts.length).toBeGreaterThan(0);
    checkAgrees(s, label);
  });

  it('agrees at every step of the default set-up run', () => {
    states.forEach((s, i) => checkAgrees(s, `step ${i}`));
  }, 60_000);

  it('the CFO sees the policy case in Cases while it waits on her, and as resolved once she decides it', () => {
    const [, waiting] = POINTS[1];
    const cfo = setupInboxFor(waiting, 'claire-bennett').length > 0 ? 'claire-bennett' : openSetupInboxItems(waiting).find((i) => i.id === SETUP_POLICY_REQUEST.id)?.deciderIds[0];
    expect(cfo).toBeDefined();
    const open = setupCasesFor(waiting, cfo!).find((c) => c.id === SETUP_POLICY_REQUEST.id);
    expect(open?.status).toBe('Needs a person');
    const after = states.find((s) => s.policy.approvedById === cfo);
    expect(after).toBeDefined();
    const resolved = setupCasesFor(after!, cfo!).find((c) => c.id === SETUP_POLICY_REQUEST.id);
    expect(resolved?.status).toBe('Resolved');
    expect(setupInboxFor(after!, cfo!).some((i) => i.id === SETUP_POLICY_REQUEST.id)).toBe(false);
  });

  it('nothing is a set-up case once set-up is not running', () => {
    const s = { ...states[states.length - 1], running: false };
    expect(setupCasesFor(s, 'claire-bennett')).toEqual([]);
  });
});
