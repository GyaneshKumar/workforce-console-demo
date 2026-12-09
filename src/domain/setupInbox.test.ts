import { describe, expect, it } from 'vitest';
import {
  decideAccessRequest,
  accessRequestId,
  approveScreening,
  sendScreeningRequest,
  firstReviewRefusal,
  keepAfterFirstReview,
  proposeMoveUp,
  setupHolds,
  setupRoleHolderIds,
  runSetupTourAction,
  SETUP_BOOTSTRAP,
  SETUP_TOUR_SEND_BACK,
  startSetup,
  type SetupState,
  type SetupTourAction,
} from '../data/setupData';
import { openSetupInboxItems, setupInboxCount, setupInboxFor, setupInformationFor, setupWhyLine } from './setupInbox';

/** The Admin chooses to connect sanctions screening (SYS-0002 exists only once sent). */
const sentScreening = (st: SetupState): SetupState => {
  const r = sendScreeningRequest(st, 'morgan-ellis');
  return r.ok ? r.next : st;
};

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
    // SC-34: nothing is in the Controller's Inbox until the Admin sends the data report.
    expect(setupInboxFor(s, CLAIRE).map((i) => i.id)).toEqual([]);
    s = run(s, 'setup-send-data-report');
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
      'setup-send-data-report', 'setup-agree-snapshot', 'setup-load-policy', 'setup-review-policy', 'setup-approve-policy', 'setup-send-requests',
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
    expect(admin[0].question).toMatch(/asked for a change to Buyer: change it and propose again\?$/);
  });

  it('stages 7 and 8, and after go-live: screening, assignment, dry run, stop test, signatures, carrying out, observing, first review and move-up', () => {
    const ok = (r: ReturnType<typeof approveScreening>) => {
      if (!r.ok) throw new Error(r.reason);
      return r.next;
    };
    let s = run(
      toRoles(startSetup()),
      'setup-send-conflict', 'setup-decide-conflict', 'setup-send-mapping', 'setup-approve-mapping', 'setup-test-erp', 'setup-complete-systems',
      'setup-send-data-report', 'setup-agree-snapshot', 'setup-load-policy', 'setup-review-policy', 'setup-approve-policy', 'setup-send-requests',
      'setup-confirm-tour-request', 'setup-confirm-other-requests',
    );
    // Sanctions screening: nothing until the Admin sends it, then the Controller's decision.
    expect(openSetupInboxItems(s).some((i) => i.kind === 'screening')).toBe(false);
    s = sentScreening(s);
    const screening = openSetupInboxItems(s).find((i) => i.kind === 'screening');
    expect(screening?.question).toMatch(/^Approve read access to /);
    const controller = screening?.deciderIds[0] ?? '';
    expect(setupHolds(s, controller, 'controller')).toBe(true);
    expect(setupInboxCount(s, MORGAN)).toBe(0);
    const before = setupInboxCount(s, controller);
    s = ok(approveScreening(s, controller));
    expect(setupInboxCount(s, controller)).toBe(before - 1);

    // A digital employee proposed: a decision for the owner of the role.
    s = run(s, 'setup-propose-tour-employee');
    const asg = openSetupInboxItems(s).find((i) => i.kind === 'agent-assignment');
    expect(asg?.question).toMatch(/^Let the .+ work under .+\?$/);
    expect(asg?.record?.caseType).toBe('agent-assignment');
    expect(asg?.deciderIds).not.toContain(MORGAN);
    const owner = asg?.deciderIds[0] ?? '';
    const proposed = openSetupInboxItems(s).filter((i) => i.kind === 'agent-assignment').length;
    expect(setupInboxCount(s, owner)).toBeGreaterThanOrEqual(1);
    expect(proposed).toBe(s.digital.assignments.filter((a) => a.status === 'waiting').length);
    s = run(s, 'setup-approve-tour-assignment');
    expect(openSetupInboxItems(s).some((i) => i.kind === 'agent-assignment')).toBe(false);
    s = run(s, 'setup-complete-digital');

    // Stage 8: the dry run is a request for the first administrator; its result informs the holders without counting.
    expect(setupInboxFor(s, MORGAN).map((i) => i.kind)).toContain('dry-run');
    const adminBefore = setupInboxCount(s, MORGAN);
    s = run(s, 'setup-dry-run');
    expect(setupInboxCount(s, MORGAN)).toBe(adminBefore - 1);
    const informed = openSetupInboxItems(s).find((i) => i.kind === 'dry-run-result');
    expect(informed?.inboxKind).toBe('information');
    const holder = informed?.deciderIds[0] ?? '';
    expect(setupInformationFor(s, holder).map((i) => i.id)).toEqual(['DRY-0002']);
    expect(setupInboxFor(s, holder).some((i) => i.kind === 'dry-run-result')).toBe(false);

    // The stop test: a request for each signer, then the resume for the other one.
    const stop = setupInboxFor(s, CLAIRE).find((i) => i.kind === 'stop-test');
    expect(stop?.question).toBe('Stop all digital employees, as a rehearsal?');
    s = run(s, 'setup-stop-and-accept-gaps');
    const resume = openSetupInboxItems(s).find((i) => i.kind === 'stop-test');
    expect(resume?.question).toMatch(/^Resume/);
    expect(resume?.deciderIds).not.toContain(s.goLive.stopTest.stoppedById);
    s = run(s, 'setup-resume-and-sign', 'setup-sign-cfo');
    expect(openSetupInboxItems(s).some((i) => i.kind === 'go-live' || i.kind === 'stop-test')).toBe(false);
    expect(setupInboxFor(s, MORGAN).map((i) => i.kind)).toEqual(['carry-out']);
    s = run(s, 'setup-carry-out');
    // After go-live: the Auditor's observation, in the same Inbox.
    const auditor = setupRoleHolderIds(s, 'auditor')[0];
    expect(setupInboxFor(s, auditor).map((i) => i.kind)).toEqual(['observe']);

    // First review after one month-end: the owner keeps it or proposes a move up; the move-up is the role above's decision.
    s = run(s, 'setup-take-first-case', 'setup-pass-month-end');
    const review = setupInboxFor(s, owner).find((i) => i.kind === 'first-review');
    expect(review?.question).toMatch(/proposes only.*move up\?$/);
    const assignmentId = review?.assignmentId ?? '';
    const kept = ok(keepAfterFirstReview(s, owner, assignmentId, ''));
    expect(setupInboxFor(kept, owner).some((i) => i.id === review?.id)).toBe(false);
    expect(firstReviewRefusal(kept, owner, assignmentId)).toBe('The review is recorded.');
    s = ok(proposeMoveUp(s, owner, assignmentId));
    expect(setupInboxFor(s, owner).some((i) => i.id === review?.id)).toBe(false);
    const mup = openSetupInboxItems(s).find((i) => i.kind === 'move-up');
    expect(mup?.deciderIds).toEqual([ELENA]);
    s = run(s, 'setup-approve-move-up');
    expect(openSetupInboxItems(s).some((i) => i.kind === 'move-up')).toBe(false);
  });
});

describe('QA: nothing waits in anyone\'s Inbox for a stage before the user acts on it', () => {
  // Each stage as it opens: the actions that close the stage before it, and nothing of its own.
  const STAGE_ENTRIES: { stageId: string; actions: SetupTourAction[] }[] = [
    { stageId: 'roles-and-scope', actions: ['setup-sync-directory', 'setup-complete-directory'] },
    { stageId: 'systems', actions: ['setup-choose-groups', 'setup-read-people', 'setup-leave-out-person', 'setup-translate-roles', 'setup-send-conflict', 'setup-decide-conflict', 'setup-send-mapping', 'setup-approve-mapping'] },
    { stageId: 'data-in-step', actions: ['setup-test-erp', 'setup-complete-systems'] },
    { stageId: 'process-and-policy', actions: ['setup-send-data-report', 'setup-agree-snapshot'] },
    { stageId: 'people', actions: ['setup-load-policy', 'setup-review-policy', 'setup-approve-policy'] },
    { stageId: 'digital-employees', actions: ['setup-send-requests', 'setup-confirm-tour-request', 'setup-confirm-other-requests'] },
  ];
  it('at every stage, setupInboxFor is empty for everyone for that stage until the Admin acts', () => {
    let s = startSetup();
    const everyone = () => [...new Set([MORGAN, ELENA, CLAIRE, ...s.accounts.map((a) => a.personId)])];
    for (const entry of STAGE_ENTRIES) {
      s = run(s, ...entry.actions);
      for (const p of everyone()) {
        const mine = setupInboxFor(s, p).filter((i) => i.stageId === entry.stageId);
        expect(mine.map((i) => i.id), `${entry.stageId}: ${p}`).toEqual([]);
      }
    }
  });
});
