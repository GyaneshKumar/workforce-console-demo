import { describe, expect, it } from 'vitest';
import { PEOPLE } from './mockData';
import {
  approveSetupStage,
  canOpenSetupStage,
  DIRECTORY_CONNECTION,
  runDirectorySync,
  SETUP_INITIAL,
  SETUP_SPONSOR,
  SETUP_STAGES,
  SetupStageId,
  setupStageStatus,
  startSetup,
  testDirectoryConnection,
} from './setupData';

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
    expect(log.event).toBe(
      'Directory synced from Microsoft Entra ID: 14 people and 8 groups found, 0 people given access'
    );
  });

  it('finds no changes on a repeat sync', () => {
    const once = runDirectorySync(startSetup()).next;
    const twice = runDirectorySync(once);
    expect(twice.next.directory.syncCount).toBe(2);
    expect(twice.log.event).toContain('no changes since 10:12');
  });

  it('keeps the chosen source across a sync', () => {
    const iam = { ...startSetup(), directory: { ...startSetup().directory, source: 'iam-roles' as const } };
    expect(runDirectorySync(iam).next.directory.source).toBe('iam-roles');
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
