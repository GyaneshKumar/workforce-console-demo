// SC-34: stages 3 and 4 start empty, and what the Admin connects drives what follows.
import { describe, expect, it } from 'vitest';
import {
  acceptDataGap,
  agreeOpeningSnapshot,
  approveErpAccess,
  approveMapping,
  completeDirectoryStage,
  completeSystemsStage,
  CONNECTABLE_SYSTEMS,
  connectedSystemIds,
  dataChecksFor,
  dataGapCount,
  goLiveChecks,
  openDataGaps,
  recommendSystems,
  requestDataFix,
  runDataCheck,
  runDirectorySync,
  sendDataReport,
  sendMappingForApproval,
  sendSystemsForApproval,
  setupRecommendations,
  SETUP_SYSTEMS,
  startSetup,
  systemApprovalText,
  testSystemConnection,
  type SetupState,
} from './setupData';
import { openSetupInboxItems } from '../domain/setupInbox';
import { connectSystems, ELENA, mapAsStory, MORGAN, ok, sendDataReportAsStory, settleJun } from './setup/setupStory.testkit';

const CLAIRE = 'claire-bennett';

function afterRoles(): SetupState {
  let s = settleJun(mapAsStory(ok(completeDirectoryStage(runDirectorySync(startSetup()).next))));
  s = ok(sendMappingForApproval(s, MORGAN));
  return ok(approveMapping(s, ELENA));
}

const afterSystems = (leaveOut: Parameters<typeof connectSystems>[1] = []) =>
  ok(completeSystemsStage(ok(approveErpAccess(connectSystems(afterRoles(), leaveOut), CLAIRE))));

describe('Connect the systems (stage 3)', () => {
  it('starts with every system not connected, with no proposer, approver or date', () => {
    const s = afterRoles();
    expect(connectedSystemIds(s)).toEqual([]);
    expect(s.systems.sentIds).toBeNull();
    expect(s.systems.erpTest).toBeNull();
    for (const sys of SETUP_SYSTEMS) expect(systemApprovalText(sys)).not.toMatch(/approved|Jun/);
    expect(openSetupInboxItems(s).filter((i) => i.id.startsWith('SYS'))).toEqual([]);
  });

  it('fails the test with a plain reason on wrong input, never keeps a key, and passes on the example values', () => {
    const s = afterRoles();
    const erp = CONNECTABLE_SYSTEMS[0];
    const wrong = ok(testSystemConnection(s, MORGAN, 'erp', { ...erp.example, address: 'https://wrong.example' }));
    expect(wrong.systems.connections?.erp?.test).toMatchObject({ ok: false, reason: expect.stringContaining('Nothing answered at wrong.example') });
    expect(wrong.systems.erpTest).toBeNull();
    expect(testSystemConnection(s, MORGAN, 'erp', { ...erp.example, keyRef: 's3cr3t-key' })).toEqual({
      ok: false,
      reason: 'Enter a vault reference (vault://...), never the key itself. Nothing was kept.',
    });
    const right = ok(testSystemConnection(wrong, MORGAN, 'erp', erp.example));
    expect(right.systems.connections?.erp?.test?.ok).toBe(true);
    // Nothing is sent until the access is chosen and the Admin presses send.
    expect(sendSystemsForApproval(right, MORGAN).ok).toBe(false);
  });

  it('sends only the connected systems for approval', () => {
    const s = connectSystems(afterRoles(), ['invoice-intake']);
    const sys = openSetupInboxItems(s).find((i) => i.id === 'SYS-0001');
    expect(sys?.question).toBe('Approve read access to Odoo ERP and Customs broker feed?');
    expect(s.systems.sentIds).toEqual(['erp', 'customs-broker-feed']);
  });
});

describe('Data in step (stage 4)', () => {
  it('starts with no check and nothing sent', () => {
    const s = afterSystems();
    expect(s.data.check).toBeNull();
    expect(s.data.reportSentAt).toBeNull();
    expect(openSetupInboxItems(s).filter((i) => i.id === 'DAT-0001')).toEqual([]);
    expect(sendDataReport(s, MORGAN)).toEqual({ ok: false, reason: 'Run the data check first.' });
  });

  it('fixes a gap in the ERP on the next run, accepts the rest with a reason, then raises DAT-0001', () => {
    let s = ok(runDataCheck(afterSystems(), MORGAN));
    const first = dataChecksFor(s)[0];
    s = ok(requestDataFix(s, MORGAN, first.id));
    expect(dataGapCount(s, first)).toBe(first.count);
    expect(sendDataReport(s, MORGAN)).toEqual({ ok: false, reason: 'Run the check again to see the fixes.' });
    s = ok(runDataCheck(s, MORGAN));
    expect(dataGapCount(s, first)).toBe(0);
    expect(acceptDataGap(s, MORGAN, openDataGaps(s)[0].id, ' ').ok).toBe(false);
    for (const row of openDataGaps(s)) s = ok(acceptDataGap(s, MORGAN, row.id, 'Owner fixes it before month-end.'));
    s = ok(sendDataReport(s, MORGAN));
    expect(openSetupInboxItems(s).map((i) => i.id)).toContain('DAT-0001');
    const data = ok(agreeOpeningSnapshot(s, CLAIRE));
    const check = goLiveChecks(data, null).find((c) => c.id === 'data');
    expect(check?.status).toBe('gap-accepted');
    expect(check?.detail).toContain('accepted for now. Reason: Owner fixes it before month-end.');
    expect(check?.detail).not.toContain(first.label);
  });
});

describe('Leaving a system not connected changes what follows', () => {
  it('changes the data check, the recommendations and the go-live checks', () => {
    const all = afterSystems();
    const noCustoms = afterSystems(['customs-broker-feed']);
    // Stage 4 compares only the connected systems.
    expect(dataChecksFor(all).map((r) => r.id)).toContain('customs-no-po');
    expect(dataChecksFor(noCustoms).map((r) => r.id)).not.toContain('customs-no-po');
    // The recommendations read the connected systems.
    expect(recommendSystems(all).find((x) => x.id === 'customs-broker-feed')?.connected).toBe(true);
    expect(recommendSystems(noCustoms).find((x) => x.id === 'customs-broker-feed')?.connected).toBe(false);
    const groups = (s: SetupState) => setupRecommendations(s).map((r) => `${r.employeeId}:${r.group}`);
    expect(groups(noCustoms)).not.toEqual(groups(all));
    // The go-live checks list what was actually connected, and what was left out with its reason.
    const sys = (s: SetupState) => goLiveChecks(sendDataReportAsStory(s), null).find((c) => c.id === 'systems');
    expect(sys(all)?.detail).toContain('Customs broker feed, read only');
    expect(sys(noCustoms)?.detail).toContain('Customs broker feed not connected. Reason: Not used in the first process flow.');
  });
});
