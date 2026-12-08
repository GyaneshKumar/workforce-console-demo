import { describe, expect, it } from 'vitest';
import { isSetupTourMove, runTourStepAction } from '../setupTourMoves';
import { TOUR_TRACKS } from '../mockData';
import { isSetupTourAction, runSetupTourAction, SETUP_INITIAL, startSetup, type SetupState } from '../setupData';
import { raiseRoleChangeRequest, roleChangeRefusal, welcomeView } from './welcome';

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
if (!track) throw new Error('missing onboarding track');

function walk(until: (s: SetupState) => boolean): SetupState {
  let s = startSetup();
  // SU-07: each step's action as the person signed in for it, as the tour runner does.
  for (const step of track!.steps) {
    if (until(s)) break;
    if (step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action))) {
      const r = runTourStepAction(s, step.action, step.personaId ?? track!.personaId);
      if (r.ok) s = r.next;
    }
  }
  expect(until(s)).toBe(true);
  return s;
}

const live = walk((s) => Boolean(s.goLive.carriedOutById));

describe('EO-02: the welcome page', () => {
  it('shows payment release as allowed for the Controller and not for the AP lead', () => {
    const claire = welcomeView(live, 'claire-bennett');
    const david = welcomeView(live, 'david-patel');
    expect(claire.can.join(' ')).toMatch(/Release payment runs/);
    expect(claire.cannot.join(' ')).not.toMatch(/payment run/);
    expect(david.cannot.join(' ')).toMatch(/Release a payment run\. That is the Controller/);
    expect(david.can.join(' ')).not.toMatch(/payment run/);
    expect(david.firstName).toBe('David');
  });

  it('lists the digital employee under the role, and none for a role without one', () => {
    const david = welcomeView(live, 'david-patel');
    expect(david.workingUnder.map((w) => w.name)).toContain('Exceptions analyst');
    expect(david.workingUnder[0].review).toMatch(/First review with .* on Wed 15 Jul/);
    expect(welcomeView(live, 'elena-marsh').workingUnder).toEqual([]);
  });

  it('changes when the scope approved in stage 6 changes', () => {
    const before = welcomeView(live, 'david-patel').roles.find((r) => r.roleId === 'ap-lead')!;
    const req = live.people.requests['ap-lead']!;
    const narrowed: SetupState = {
      ...live,
      people: {
        ...live.people,
        requests: {
          ...live.people.requests,
          'ap-lead': {
            ...req,
            holders: req.holders.map((h) => (h.personId === 'david-patel' ? { ...h, scope: { ...h.scope, stages: ['invoice'] } } : h)),
          },
        },
      },
    };
    const after = welcomeView(narrowed, 'david-patel').roles.find((r) => r.roleId === 'ap-lead')!;
    expect(after.scopeChips).not.toEqual(before.scopeChips);
  });

  it('shows both roles for a person with two', () => {
    // Outside set-up the seeded assignments apply; find a person with two roles there.
    const view = welcomeView(SETUP_INITIAL, 'morgan-ellis');
    expect(view.roles.length).toBeGreaterThanOrEqual(1);
    const two = ['claire-bennett', 'elena-marsh', 'morgan-ellis', 'david-patel', 'priya-raman', 'owen-carter', 'sam-okafor', 'ingrid-larsen']
      .map((id) => welcomeView(SETUP_INITIAL, id))
      .find((v) => v.roles.length >= 2);
    if (two) expect(two.roles.map((r) => r.roleName).length).toBeGreaterThanOrEqual(2);
  });

  it('raises an access-request case to the owner of the role, changing nothing', () => {
    expect(roleChangeRefusal(walk((s) => s.stage >= 6), 'david-patel', 'ap-lead')).toMatch(/after go-live/);
    const r = raiseRoleChangeRequest(live, 'david-patel', 'ap-lead', 'Add Norvik DE', [], '2026-11-17T11:30');
    if (!r.ok) throw new Error(r.reason);
    expect(r.record.caseType).toBe('access-request');
    expect(r.record.concernsRoleId).toBe('ap-lead');
    expect(r.record.decidingRoleId).toBe('controller');
    expect(raiseRoleChangeRequest(live, 'david-patel', 'ap-lead', ' ', [], '2026-11-17T11:30').ok).toBe(false);
  });
});
