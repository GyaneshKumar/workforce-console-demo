import { describe, expect, it } from 'vitest';
import { PEOPLE } from './mockData';
import {
  approveSetupStage,
  canOpenSetupStage,
  DIRECTORY_CONNECTION,
  runDirectorySync,
  SETUP_INITIAL,
  SETUP_ROLES_NEEDING_OWNER,
  SETUP_SPONSOR,
  SETUP_STAGES,
  SETUP_STANDING_START,
  setupStageActionLabel,
  SetupStageId,
  setupStageStatus,
  startSetup,
  testDirectoryConnection,
  directorySyncTime,
  setupAdminIds,
  setupAdminNote,
  SETUP_ADMIN_NOTE,
  SETUP_ADMIN_NOTE_TWO,
} from './setupData';
import { ROLE_ASSIGNMENTS } from './access/assignments';

const ALL_BUILT: SetupStageId[] = SETUP_STAGES.map((s) => s.id);

describe('set-up stages', () => {
  it('lists the eight stages in order', () => {
    expect(SETUP_STAGES.map((s) => s.name)).toEqual([
      'Directory',
      'Roles and scope',
      'Systems',
      'Data in step',
      'Process and policy',
      'People',
      'Digital employees',
      'Go-live',
    ]);
    expect(SETUP_STAGES.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('starts with Directory current and every other stage locked', () => {
    const state = startSetup();
    expect(setupStageStatus(state, 'directory')).toBe('current');
    for (const stage of SETUP_STAGES.slice(1)) {
      expect(setupStageStatus(state, stage.id), stage.id).toBe('locked');
      expect(canOpenSetupStage(state, stage.id)).toBe(false);
    }
  });

  it('opens a stage only when every stage before it is approved', () => {
    let state = startSetup();
    expect(approveSetupStage(state, 'systems', ALL_BUILT)).toEqual({
      ok: false,
      reason: 'Roles and scope must be approved first.',
    });
    for (const stage of SETUP_STAGES) {
      expect(setupStageStatus(state, stage.id, ALL_BUILT)).toBe('current');
      const result = approveSetupStage(state, stage.id, ALL_BUILT);
      if (!result.ok) throw new Error(result.reason);
      state = result.next;
      expect(setupStageStatus(state, stage.id, ALL_BUILT)).toBe('done');
      expect(approveSetupStage(state, stage.id, ALL_BUILT).ok).toBe(false);
    }
    expect(state.stage).toBe(8);
  });

  it('keeps a stage locked while its screen is not built, even when the one before is approved', () => {
    const afterDirectory = { stage: 1 };
    expect(setupStageStatus(afterDirectory, 'directory', ['directory'])).toBe('done');
    expect(setupStageStatus(afterDirectory, 'roles-and-scope', ['directory'])).toBe('locked');
    expect(setupStageStatus(afterDirectory, 'roles-and-scope', ALL_BUILT)).toBe('current');
  });

  it('keeps Roles and scope and every later stage locked while Directory is not approved, even with every screen built', () => {
    const state = startSetup();
    expect(state.stage).toBe(0);
    expect(setupStageStatus(state, 'directory', ALL_BUILT)).toBe('current');
    expect(setupStageStatus(state, 'roles-and-scope', ALL_BUILT)).toBe('locked');
    expect(canOpenSetupStage(state, 'roles-and-scope', ALL_BUILT)).toBe(false);
    expect(approveSetupStage(state, 'roles-and-scope', ALL_BUILT)).toEqual({
      ok: false,
      reason: 'Directory must be approved first.',
    });
    for (const stage of SETUP_STAGES.slice(1)) {
      expect(setupStageStatus(state, stage.id, ALL_BUILT), stage.id).toBe('locked');
    }
  });

  it('is not running before "Start as a new organisation"', () => {
    expect(SETUP_INITIAL.running).toBe(false);
    expect(startSetup().running).toBe(true);
  });
});

describe('directory sync (simulated)', () => {
  it('passes the seeded connection test', () => {
    expect(testDirectoryConnection(startSetup()).directory.connectionTest).toBe('passed');
  });

  it('returns the seeded first-sync result, gives nobody access and writes one log line', () => {
    const { next, result, log } = runDirectorySync(startSetup());
    expect(result).toEqual({
      finishedAt: '10:12',
      peopleFound: 14,
      groupsFound: 8,
      peopleWithAccess: 0,
      passwordsStored: 0,
    });
    expect(next.directory.syncCount).toBe(1);
    expect(next.directory.connectionTest).toBe('passed');
    expect(next.stage).toBe(0);
    expect(log).toEqual({
      event:
        'Directory synced from Microsoft Entra ID: 14 people and 8 groups found, 0 people given access',
      timestamp: 'Mon 1 Jun · 10:12',
    });
  });

  it('stamps a repeat sync later than the sync before it, with no changes since that one', () => {
    const once = runDirectorySync(startSetup()).next;
    const twice = runDirectorySync(once);
    expect(twice.next.directory.syncCount).toBe(2);
    expect(twice.log).toEqual({
      event: 'Directory synced again from Microsoft Entra ID: no changes since 10:12',
      timestamp: 'Mon 1 Jun · 10:15',
    });
    const thrice = runDirectorySync(twice.next);
    expect(thrice.log).toEqual({
      event: 'Directory synced again from Microsoft Entra ID: no changes since 10:15',
      timestamp: 'Mon 1 Jun · 10:18',
    });
  });

  it('keeps adding 3 minutes from the fifth sync on, so the time never sticks', () => {
    let state = startSetup();
    const stamps: string[] = [];
    for (let i = 0; i < 7; i++) {
      const step = runDirectorySync(state);
      stamps.push(step.log.timestamp.split(' · ')[1]);
      state = step.next;
    }
    expect(stamps).toEqual(['10:12', '10:15', '10:18', '10:21', '10:24', '10:27', '10:30']);
    expect(directorySyncTime(20)).toBe('11:09');
  });

  it('offers "Open Directory" on the Start screen once Directory has synced', () => {
    const directory = SETUP_STAGES[0];
    const state = startSetup();
    expect(setupStageActionLabel(state, directory)).toBe('Connect the directory');
    expect(setupStageActionLabel(testDirectoryConnection(state), directory)).toBe(
      'Connect the directory'
    );
    expect(setupStageActionLabel(runDirectorySync(state).next, directory)).toBe('Open Directory');
  });

  it('keeps the chosen source across a sync', () => {
    const iam = { ...startSetup(), directory: { ...startSetup().directory, source: 'iam-roles' as const } };
    expect(runDirectorySync(iam).next.directory.source).toBe('iam-roles');
  });
});

describe('where Norvik stands', () => {
  it('counts the roles that need an owner from the role list: every role but the three gaps', () => {
    // 14 roles in the Roles table plus Platform engineer (architect's answer K2), less the three gaps.
    expect(SETUP_STANDING_START.rolesTotal).toBe(12);
    for (const gap of ['requester', 'budget-owner', 'ap-clerk']) {
      expect(SETUP_ROLES_NEEDING_OWNER.some((r) => r.id === gap), gap).toBe(false);
    }
  });
});

describe('people named on set-up screens', () => {
  it('resolves every named person in PEOPLE', () => {
    const ids = [SETUP_SPONSOR.sponsorId, ...SETUP_SPONSOR.adminIds, DIRECTORY_CONNECTION.connectedById];
    for (const id of ids) {
      expect(PEOPLE.some((p) => p.id === id), id).toBe(true);
    }
  });
});

describe('Admins named by the sponsor', () => {
  it('reads the Admins from the role assignments, first the Admin who runs set-up', () => {
    const fromAssignments = ROLE_ASSIGNMENTS.filter((a) => a.roleId === 'admin').map((a) => a.personId);
    expect(setupAdminIds()).toEqual(fromAssignments.filter((id) => PEOPLE.some((p) => p.id === id)));
    expect(SETUP_SPONSOR.adminIds[0]).toBe('morgan-ellis');
  });

  it('says "Two Admins" only when two Admins are found', () => {
    expect(setupAdminNote(1)).toBe(SETUP_ADMIN_NOTE);
    expect(setupAdminNote(2)).toBe(`${SETUP_ADMIN_NOTE_TWO} ${SETUP_ADMIN_NOTE}`);
    expect(setupAdminNote(SETUP_SPONSOR.adminIds.length).includes(SETUP_ADMIN_NOTE_TWO)).toBe(
      SETUP_SPONSOR.adminIds.length > 1
    );
  });
});
