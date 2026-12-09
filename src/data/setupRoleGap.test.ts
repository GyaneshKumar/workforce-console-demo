import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import { isSetupTourAction, setGroupKeep, setupRoleHolderIds, startSetup, topRoleByContractLine, type SetupState } from './setupData';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { openSetupInboxItems, setupCasesFor, setupInboxFor } from '../domain/setupInbox';

// QA (left unchecked in PR 16): during set-up, a role nobody holds raises "<role> has no holder"
// to the Admin, and the Admin's Inbox and Cases count it the same. Repeatable: in stage 2 leave the
// group SG-Finance-CFO out, approve the mapping, then test and send the ERP in stage 3.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
const MORGAN = 'morgan-ellis';

/** The tour's own moves up to and including `until`, with `leaveOut` groups unticked in stage 2. */
function run(leaveOut: string[], until: string): SetupState {
  let s = startSetup();
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    if (s.stage === 1) for (const g of leaveOut) s = setGroupKeep(s, g, false);
    const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
    if (r.ok) s = r.next;
    if (step.action === until) break;
  }
  return s;
}

const gaps = (s: SetupState) => openSetupInboxItems(s).filter((i) => i.kind === 'role-gap');

describe('"<role> has no holder" during set-up', () => {
  it('the default run never raises one', () => {
    expect(gaps(run([], 'setup-load-policy'))).toEqual([]);
  });

  it('leaving SG-Finance-CFO out in stage 2: the sponsor holds the CFO role, as named in the contract, so no CFO gap is raised (Kiran section 13)', () => {
    const before = run(['SG-Finance-CFO'], 'setup-send-mapping');
    expect(topRoleByContractLine(before)).toBe('No group gives anyone the CFO role. Elena Marsh, the sponsor, will hold it, as named in the contract.');
    const s = run(['SG-Finance-CFO'], 'setup-test-erp');
    expect(setupRoleHolderIds(s, 'cfo')).toEqual(['elena-marsh']);
    expect(gaps(s).map((i) => i.id)).not.toContain('REQ-GAP-cfo');
  });

  it('leaving SG-Finance-Controllers out: one request to the Admin, in the Inbox and Cases alike, worded for a first-time administrator', () => {
    const s = run(['SG-Finance-Controllers'], 'setup-test-erp');
    expect(gaps(s).map((i) => i.question)).toEqual(['Nobody holds the Controller role: give it a holder']);
    const inbox = setupInboxFor(s, MORGAN).filter((i) => i.kind === 'role-gap').map((i) => i.id);
    const cases = setupCasesFor(s, MORGAN).map((c) => c.id).filter((id) => inbox.includes(id));
    expect(inbox).toEqual(['REQ-GAP-controller']);
    expect(cases).toEqual(inbox);
    const why = gaps(s)[0].why ?? '';
    expect(why).toMatch(/^Nobody holds the Controller role, because /);
    expect(why).toContain('go to the sponsor, Elena Marsh');
    expect(why).toContain('Go-live cannot be signed until it is filled');
    expect(gaps(s)[0].sentLine).not.toMatch(/Sent by|Raised by/);
  });
});
