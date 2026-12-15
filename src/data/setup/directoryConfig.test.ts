import { describe, expect, it } from 'vitest';
import { runDirectorySync, startSetup } from '../setupData';
import {
  choosePath,
  completeIamDirectoryStage,
  connectForTour,
  connectionPassed,
  createScimToken,
  DIRECTORY_CONNECTION_STORAGE_KEY,
  editDraft,
  ENTRA_EXAMPLE,
  fillExampleValues,
  hasUnsavedChanges,
  iamCompleteRefusal,
  initialDirectoryConnection,
  loadDirectoryConnection,
  publishRoles,
  receiveAssignments,
  receivedAssignments,
  saveConnection,
  storeDirectoryConnection,
  syncRefusal,
  testSavedConnection,
  togglePublishTick,
  type DirectoryConnectionState,
} from './directoryConfig';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

function step<T extends { next: DirectoryConnectionState } | { refused: string }>(r: T): DirectoryConnectionState {
  if ('refused' in r) throw new Error(r.refused);
  return r.next;
}

/** The IAM path from empty: example values, token, test, publish, receive. */
function iamReady(): DirectoryConnectionState {
  let s = step(choosePath(initialDirectoryConnection(), 'iam'));
  s = fillExampleValues(s, 'iam');
  s = step(createScimToken(s));
  s = step(testSavedConnection(s, 'iam'));
  s = step(publishRoles(s));
  return step(receiveAssignments(s));
}

describe('Entra path (K14, SU-03)', () => {
  it('starts empty: nothing is filled in, saved or tested', () => {
    const s = initialDirectoryConnection();
    expect(s.saved.entra.tenantId).toBe('');
    expect(connectionPassed(s)).toBe(false);
    expect(syncRefusal(s)).toMatch(/Test the connection first/);
  });

  it('fails the test on a wrong value and logs the fields, then passes when corrected', () => {
    let s = fillExampleValues(initialDirectoryConnection(), 'entra');
    s = editDraft(s, 'entra', { clientId: '41b7', consent: false });
    const failed = testSavedConnection(s, 'entra');
    expect(failed.logs.map((l) => l.event)).toEqual([
      expect.stringMatching(/^Directory connection saved for Microsoft Entra ID: tenant 8f2c1e7a-…/),
      'Directory connection test failed for Microsoft Entra ID: to fix application (client) ID and admin consent',
    ]);
    expect(failed.logs[1].outcome).toBe('Blocked');
    expect(syncRefusal(failed.next)).toMatch(/Test the connection first/);

    s = editDraft(failed.next, 'entra', { clientId: ENTRA_EXAMPLE.clientId, consent: true });
    expect(syncRefusal(s)).toBe('Save and test your changes first.');
    const passed = testSavedConnection(s, 'entra');
    expect(passed.next.test.entra?.ok).toBe(true);
    expect(passed.logs[1].event).toBe('Directory connection test passed for Microsoft Entra ID');
    expect(syncRefusal(passed.next)).toBeNull();
  });

  it('needs a new test after a saved change', () => {
    let s = step(testSavedConnection(fillExampleValues(initialDirectoryConnection(), 'entra'), 'entra'));
    expect(connectionPassed(s)).toBe(true);
    s = step(saveConnection(editDraft(s, 'entra', { schedule: 'manual' }), 'entra'));
    expect(connectionPassed(s)).toBe(false);
  });

  it('stamps actions a minute apart on the set-up day, before the first sync at 10:12', () => {
    const s = testSavedConnection(fillExampleValues(initialDirectoryConnection(), 'entra'), 'entra');
    expect(s.logs.map((l) => l.timestamp)).toEqual(['Mon 1 Jun · 10:01', 'Mon 1 Jun · 10:02']);
  });

  it('the tour fills, saves and tests the example values on the Directory groups path', () => {
    const r = connectForTour(step(choosePath(initialDirectoryConnection(), 'iam')));
    expect(r.next.path).toBe('entra');
    expect(connectionPassed(r.next, 'entra')).toBe(true);
    expect(r.logs.map((l) => l.event)).toEqual([
      'Directory source changed to Directory groups (Microsoft Entra ID)',
      expect.stringMatching(/^Directory connection saved/),
      expect.stringMatching(/^Directory connection test passed/),
    ]);
    // Once passed, the tour does nothing more.
    expect(connectForTour(r.next).logs).toEqual([]);
  });
});

describe('IAM path (K14, SU-05)', () => {
  it('cannot publish or receive before the test passes, and the test fails without a token', () => {
    let s = fillExampleValues(step(choosePath(initialDirectoryConnection(), 'iam')), 'iam');
    expect(publishRoles(s)).toEqual({ refused: expect.stringMatching(/Test the connection first/) });
    const failed = testSavedConnection(s, 'iam');
    expect(failed.next.test.iam?.headline).toBe('SailPoint could not reach the console: no SCIM token has been created yet.');
    s = step(createScimToken(failed.next));
    expect(s.saved.iam.scimTokenRef).toBe('vault://norvik/scim-token');
    expect(step(testSavedConnection(s, 'iam')).test.iam?.ok).toBe(true);
  });

  it('receives only published roles and refuses the person in a blocking conflict pair', () => {
    const all = iamReady();
    const rows = receivedAssignments(all.published?.roleIds ?? []);
    const refused = rows.filter((r) => r.refused);
    expect(refused).toHaveLength(1);
    expect(refused[0].personName).toBe('Jun Ishikawa');
    expect(refused[0].roleIds).toEqual(['ap-lead', 'supplier-master-lead']);
    expect(all.acceptedRowIds).not.toContain(refused[0].id);

    // Leaving AP lead out of the published list: nobody arrives with it, and nothing is refused.
    const withoutApLead = receivedAssignments(
      (all.published?.roleIds ?? []).filter((id) => id !== 'ap-lead'),
    );
    expect(withoutApLead.some((r) => r.roleIds.includes('ap-lead'))).toBe(false);
    expect(withoutApLead.filter((r) => r.refused)).toHaveLength(0);
    expect(togglePublishTick(all, 'ap-lead').publishTicks).not.toContain('ap-lead');
  });

  it('logs the refusal and completes stage 1, giving nobody access', () => {
    const r = receiveAssignments(iamReady());
    if ('refused' in r) throw new Error(r.refused);
    expect(r.logs.some((l) => l.outcome === 'Blocked' && /Jun Ishikawa.*Conflict rule 1/.test(l.event))).toBe(true);
    expect(iamCompleteRefusal(r.next)).toBeNull();
    const done = completeIamDirectoryStage(startSetup(), r.next);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.next.stage).toBe(1);
    expect(done.next.directory.source).toBe('iam-roles');
    expect(done.log.event).toMatch(/roles come from SailPoint over SCIM\. \d+ people accepted, 1 refused, nobody given access/);
  });

  it('refuses to complete before anything is received', () => {
    const s = step(choosePath(initialDirectoryConnection(), 'iam'));
    expect(completeIamDirectoryStage(startSetup(), s)).toEqual({ ok: false, reason: 'Test the connection first.' });
  });
});

describe('Kept across a refresh, never a secret (K14)', () => {
  it('stores the saved configuration and the test, and opens the form on them', () => {
    const storage = memoryStorage();
    let s = fillExampleValues(initialDirectoryConnection(), 'entra');
    s = step(testSavedConnection(s, 'entra'));
    s = editDraft(s, 'entra', { tenantId: 'not saved' });
    storeDirectoryConnection(storage, s);
    const loaded = loadDirectoryConnection(storage);
    expect(loaded.saved.entra).toEqual(ENTRA_EXAMPLE);
    expect(loaded.draft.entra).toEqual(ENTRA_EXAMPLE);
    expect(hasUnsavedChanges(loaded)).toBe(false);
    expect(connectionPassed(loaded)).toBe(true);
    expect(storage.data.get(DIRECTORY_CONNECTION_STORAGE_KEY)).not.toContain('not saved');
  });

  it('holds only vault references: no token or secret value is stored', () => {
    const storage = memoryStorage();
    storeDirectoryConnection(storage, iamReady());
    const raw = storage.data.get(DIRECTORY_CONNECTION_STORAGE_KEY) ?? '';
    expect(raw).toContain('vault://norvik/scim-token');
    expect(raw).not.toMatch(/scim_[A-Za-z0-9]/);
  });

  it('falls back to empty on anything it cannot read', () => {
    const storage = memoryStorage();
    storage.setItem(DIRECTORY_CONNECTION_STORAGE_KEY, '{"path":"other"}');
    expect(loadDirectoryConnection(storage)).toEqual(initialDirectoryConnection());
    storage.setItem(DIRECTORY_CONNECTION_STORAGE_KEY, 'not json');
    expect(loadDirectoryConnection(storage)).toEqual(initialDirectoryConnection());
  });

  it('leaves the seeded sync of setupData unchanged for the later stages', () => {
    expect(runDirectorySync(startSetup()).next.directory.syncCount).toBe(1);
  });
});
