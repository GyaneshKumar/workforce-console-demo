import { describe, expect, it } from 'vitest';
import {
  decideAccessRequest,
  accessRequestId,
  runSetupTourAction,
  SETUP_BOOTSTRAP,
  SETUP_TOUR_SEND_BACK,
  startSetup,
  type SetupState,
  type SetupTourAction,
} from '../data/setupData';
import { openSetupInboxItems, setupInboxCount, setupInboxFor, setupWhyLine } from './setupInbox';

const ELENA = SETUP_BOOTSTRAP.sponsorId;
const MORGAN = SETUP_BOOTSTRAP.firstAdminId;
const CLAIRE = 'claire-bennett';

function run(s: SetupState, ...actions: SetupTourAction[]): SetupState {
  let next = s;
  for (const a of actions) {
    const r = runSetupTourAction(next, a);
    if (!r.ok) throw new Error(`${a}: ${r.reason}`);
    next = r.next;
  }
  return next;
}

const toRoles = (s: SetupState) =>
  run(s, 'setup-sync-directory', 'setup-complete-directory', 'setup-choose-groups', 'setup-read-people', 'setup-leave-out-person', 'setup-translate-roles');

describe('IN-01: set-up approvals are Inbox items', () => {
  it('nothing waits on anyone before set-up starts or before anything is sent', () => {
    expect(openSetupInboxItems(startSetup())).toEqual([]);
    expect(setupInboxCount(toRoles(startSetup()), ELENA)).toBe(0);
  });

  it('before roles exist, the conflict and the mapping go to the sponsor, never to the first administrator', () => {
    let s = run(toRoles(startSetup()), 'setup-send-conflict');
    const conflict = setupInboxFor(s, ELENA);
    expect(conflict.map((i) => i.kind)).toEqual(['mapping-conflict']);
    expect(conflict[0].record?.decidingRoleId).toBe('cfo');
    expect(conflict[0].record?.status).toBe('Needs a person');
    expect(setupWhyLine(conflict[0])).toMatch(/sponsor/);
    expect(setupInboxCount(s, MORGAN)).toBe(0);
    s = run(s, 'setup-decide-conflict');
    expect(setupInboxCount(s, ELENA)).toBe(0);
    s = run(s, 'setup-send-mapping');
    expect(setupInboxFor(s, ELENA).map((i) => [i.id, i.question])).toEqual([['MAP-0001', 'Approve the roles, their owners and covers?']]);
    s = run(s, 'setup-approve-mapping');
    expect(setupInboxCount(s, ELENA)).toBe(0);
  });

  it('stages 3 to 5: each approval is in the right person’s Inbox and leaves it when decided', () => {
    let s = run(toRoles(startSetup()), 'setup-send-conflict', 'setup-decide-conflict', 'setup-send-mapping', 'setup-approve-mapping', 'setup-test-erp');
    expect(setupInboxFor(s, CLAIRE).map((i) => i.id)).toEqual(['SYS-0001']);
    expect(setupInboxCount(s, MORGAN)).toBe(0);
    s = run(s, 'setup-complete-systems');
    expect(setupInboxFor(s, CLAIRE).map((i) => i.id)).toEqual(['DAT-0001']);
    s = run(s, 'setup-agree-snapshot', 'setup-load-policy');
    expect(setupInboxFor(s, CLAIRE).map((i) => i.question)).toEqual(['Review approval policy version 1?']);
    expect(setupInboxCount(s, ELENA)).toBe(0);
    s = run(s, 'setup-review-policy');
    expect(setupInboxCount(s, CLAIRE)).toBe(0);
    expect(setupInboxFor(s, ELENA).map((i) => i.question)).toEqual(['Approve approval policy version 1?']);
    s = run(s, 'setup-approve-policy');
    expect(openSetupInboxItems(s)).toEqual([]);
  });

  it('stage 6: one decision per request for its owner; a request sent back is a request for the first administrator', () => {
    let s = run(
      toRoles(startSetup()),
      'setup-send-conflict', 'setup-decide-conflict', 'setup-send-mapping', 'setup-approve-mapping', 'setup-test-erp', 'setup-complete-systems',
      'setup-agree-snapshot', 'setup-load-policy', 'setup-review-policy', 'setup-approve-policy', 'setup-send-requests',
    );
    const claire = setupInboxFor(s, CLAIRE);
    expect(claire.length).toBeGreaterThan(0);
    expect(claire.every((i) => i.kind === 'people' && i.record?.caseType === 'access-request')).toBe(true);
    expect(claire.map((i) => i.question)).toContain('Who holds the AP lead role?');
    const { roleId, reason } = SETUP_TOUR_SEND_BACK;
    const buyer = openSetupInboxItems(s).find((i) => i.roleId === roleId && i.kind === 'people');
    expect(buyer).toBeDefined();
    const owner = buyer?.deciderIds[0] ?? '';
    const before = setupInboxCount(s, owner);
    const back = decideAccessRequest(s, accessRequestId(s, roleId), owner, 'send-back', reason);
    if (!back.ok) throw new Error(back.reason);
    s = back.next;
    expect(setupInboxCount(s, owner)).toBe(before - 1);
    const admin = setupInboxFor(s, MORGAN);
    expect(admin.map((i) => [i.kind, i.inboxKind])).toEqual([['sent-back', 'request']]);
    expect(admin[0].question).toMatch(/sent Buyer back: change and propose again\?$/);
  });
});
