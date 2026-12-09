import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import { isSetupTourAction, setGroupKeep, startSetup, type SetupState } from './setupData';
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

  it('leaving SG-Finance-CFO out in stage 2: "CFO has no holder" once stage 3 sends the ERP, in the Admin\'s Inbox and Cases alike', () => {
    expect(gaps(run(['SG-Finance-CFO'], 'setup-approve-mapping'))).toEqual([]);
    const s = run(['SG-Finance-CFO'], 'setup-test-erp');
    expect(gaps(s).map((i) => i.question)).toEqual(['CFO has no holder']);
    const inbox = setupInboxFor(s, MORGAN).filter((i) => i.kind === 'role-gap').map((i) => i.id);
    const cases = setupCasesFor(s, MORGAN).map((c) => c.id).filter((id) => inbox.includes(id));
    expect(inbox).toEqual(['REQ-GAP-cfo']);
    expect(cases).toEqual(inbox);
  });
});
