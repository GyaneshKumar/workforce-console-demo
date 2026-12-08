import { describe, expect, it } from 'vitest';
import { holdsRole } from '../access/can';
import { ROLES_BY_ID } from './access/roles';
import {
  agreeOpeningSnapshot,
  approveMapping,
  canOpenSetupStage,
  completeDirectoryStage,
  completeSystemsStage,
  conflictDeciderId,
  conflictOutcomes,
  decideConflict,
  directoryConflictRule,
  DIRECTORY_SYNC_RESULT,
  erpTestResultFrom,
  ownerAndCoverText,
  recordErpTest,
  roleHolderIds,
  roleOwnerAndCover,
  roleScopeSource,
  runDirectorySync,
  sendConflictToDecider,
  sendMappingForApproval,
  SETUP_DATA_CHECKS,
  SETUP_ERP_SEEDED_COUNTS,
  SETUP_ERP_GATEWAY_DOWN,
  SETUP_MATCHED_GROUPS,
  SETUP_OPENING_SNAPSHOT,
  SETUP_ROLES_NEEDING_OWNER,
  SETUP_ROLES_WITHOUT_GROUP,
  SETUP_SYSTEMS,
  setupStageStatus,
  setupStanding,
  SetupState,
  SetupStep,
  startSetup,
} from './setupData';

const MORGAN = 'morgan-ellis';
const CLAIRE = 'claire-bennett';
const ELENA = 'elena-marsh';

function ok(step: SetupStep): SetupState {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
}

function afterDirectory(): SetupState {
  return ok(completeDirectoryStage(runDirectorySync(startSetup()).next));
}

function afterRoles(): SetupState {
  let s = afterDirectory();
  s = ok(sendConflictToDecider(s, MORGAN));
  s = ok(decideConflict(s, ELENA, 'keep-ap-lead', ''));
  s = ok(sendMappingForApproval(s, MORGAN));
  return ok(approveMapping(s, ELENA));
}

describe('stage locking from Directory to Data in step', () => {
  it('approves Directory only after the first sync, and then opens Roles and scope', () => {
    const fresh = startSetup();
    expect(completeDirectoryStage(fresh)).toEqual({ ok: false, reason: 'Run the first sync to continue.' });
    expect(canOpenSetupStage(fresh, 'roles-and-scope')).toBe(false);
    const step = completeDirectoryStage(runDirectorySync(fresh).next);
    const next = ok(step);
    expect(setupStageStatus(next, 'directory')).toBe('done');
    expect(setupStageStatus(next, 'roles-and-scope')).toBe('current');
    expect(setupStageStatus(next, 'systems')).toBe('locked');
    if (step.ok) expect(step.log.timestamp).toBe('Mon 1 Jun · 10:15');
  });

  it('opens Systems only when the CFO approves the mapping, and Data in step only after the ERP test', () => {
    const roles = afterRoles();
    expect(setupStageStatus(roles, 'roles-and-scope')).toBe('done');
    expect(setupStageStatus(roles, 'systems')).toBe('current');
    expect(setupStageStatus(roles, 'data-in-step')).toBe('locked');
    expect(completeSystemsStage(roles)).toEqual({ ok: false, reason: 'Test the ERP connection to continue.' });
    const tested = ok(recordErpTest(roles, erpTestResultFrom({ ok: false, reason: 'No gateway.' })));
    const systems = ok(completeSystemsStage(tested));
    expect(setupStageStatus(systems, 'data-in-step')).toBe('current');
    const data = ok(agreeOpeningSnapshot(systems, CLAIRE));
    expect(setupStageStatus(data, 'data-in-step')).toBe('done');
    // Process and policy has its screen (UI-11), so it opens after Data in step; People has none yet.
    expect(setupStageStatus(data, 'process-and-policy')).toBe('current');
    expect(setupStageStatus(data, 'people')).toBe('locked');
    expect(data.stage).toBe(4);
  });

  it('counts roles with an owner and systems connected once their stages are approved', () => {
    expect(setupStanding(startSetup())).toMatchObject({ rolesWithOwner: 0, systemsConnected: 0 });
    const roles = afterRoles();
    expect(setupStanding(roles).rolesWithOwner).toBe(SETUP_ROLES_NEEDING_OWNER.length);
    expect(setupStanding(roles).systemsConnected).toBe(0);
    const tested = ok(recordErpTest(roles, erpTestResultFrom({ ok: false, reason: 'x' })));
    expect(setupStanding(ok(completeSystemsStage(tested))).systemsConnected).toBe(1);
  });
});

describe('Roles and scope: mapping', () => {
  it('matches as many groups as the first sync found, and lists the other roles as having no group', () => {
    expect(SETUP_MATCHED_GROUPS).toHaveLength(DIRECTORY_SYNC_RESULT.groupsFound);
    expect(SETUP_MATCHED_GROUPS.length + SETUP_ROLES_WITHOUT_GROUP.length).toBe(SETUP_ROLES_NEEDING_OWNER.length);
    expect(SETUP_ROLES_NEEDING_OWNER).toHaveLength(12);
    expect(SETUP_ROLES_WITHOUT_GROUP.map((r) => r.id)).toEqual([
      'procurement-operations-lead',
      'receiving-clerk',
      'admin',
      'platform-engineer',
    ]);
    for (const g of SETUP_MATCHED_GROUPS) expect(ROLES_BY_ID[g.roleId].directoryGroup, g.roleId).not.toBeNull();
  });

  it('never names the same role or the same person as owner and cover', () => {
    for (const role of SETUP_ROLES_NEEDING_OWNER) {
      const { ownerRoleId, coverRoleId } = roleOwnerAndCover(role.id);
      expect(ownerRoleId).toBe(role.ownerRoleId);
      if (coverRoleId === null) continue;
      expect(coverRoleId, role.id).not.toBe(ownerRoleId);
      expect(coverRoleId, role.id).not.toBe(role.id);
      const owners = roleHolderIds(ownerRoleId);
      const covers = roleHolderIds(coverRoleId);
      expect(owners.length, role.id).toBeGreaterThan(0);
      expect(covers.length, role.id).toBeGreaterThan(0);
      for (const person of owners) expect(covers, role.id).not.toContain(person);
    }
  });

  it('reads owner, cover and scope from the access data', () => {
    expect(ownerAndCoverText('ap-lead')).toBe('Controller · cover CFO');
    expect(ownerAndCoverText('controller')).toBe('CFO · cover Board sponsor');
    expect(ownerAndCoverText('buyer')).toBe('Procurement operations lead · cover Controller');
    expect(roleScopeSource('cfo')).toBe('All of Source to Pay');
    expect(roleScopeSource('ap-lead')).toBe('Invoice and Pay stages');
    expect(roleScopeSource('category-manager')).toBe(
      'Source and onboard stage · one category, from the category attribute'
    );
    expect(roleScopeSource('auditor')).toBe('All of Source to Pay · read only');
  });
});

describe('Roles and scope: the conflict and the approval', () => {
  it('finds the AP lead and Supplier master lead pair, decided by the sponsor (K13: nobody holds a role yet)', () => {
    expect(directoryConflictRule().number).toBe(1);
    expect(conflictDeciderId()).toBe('elena-marsh');
    expect(holdsRole({ id: CLAIRE }, 'controller')).toBe(true);
    expect(conflictOutcomes().map((o) => o.label)).toEqual([
      'Keep AP lead only',
      'Keep Supplier master lead only',
      'Record a 30-day exception',
    ]);
  });

  // K13: nobody holds a role in stage 2, so the sponsor (Elena Marsh) decides the conflict and
  // approves the mapping; the Controller does not exist in the console yet.
  it('does not let the first administrator choose the outcome; it goes to the sponsor', () => {
    const s = afterDirectory();
    const refused = decideConflict(ok(sendConflictToDecider(s, MORGAN)), MORGAN, 'keep-ap-lead', '');
    expect(refused.ok).toBe(false);
    expect(sendConflictToDecider(s, ELENA).ok).toBe(false);
    // The sponsor cannot choose before the first administrator sends it.
    expect(decideConflict(s, ELENA, 'keep-ap-lead', '')).toEqual({
      ok: false,
      reason: 'The first administrator has not sent this choice yet.',
    });
    const sent = ok(sendConflictToDecider(s, MORGAN));
    expect(decideConflict(sent, CLAIRE, 'keep-ap-lead', '').ok).toBe(false);
    const decided = ok(decideConflict(sent, ELENA, 'keep-supplier-master-lead', ''));
    expect(decided.roles.conflict).toMatchObject({ outcome: 'keep-supplier-master-lead', decidedById: ELENA });
  });

  it('needs a reason for the 30-day exception', () => {
    const sent = ok(sendConflictToDecider(afterDirectory(), MORGAN));
    expect(decideConflict(sent, ELENA, 'exception', '  ').ok).toBe(false);
    const step = decideConflict(sent, ELENA, 'exception', 'Cover until 30 June');
    expect(ok(step).roles.conflict.reason).toBe('Cover until 30 June');
  });

  it('keeps "Send mapping for approval" unavailable until the conflict is settled, then sends a case to the sponsor', () => {
    const sent = ok(sendConflictToDecider(afterDirectory(), MORGAN));
    expect(sendMappingForApproval(sent, MORGAN)).toEqual({
      ok: false,
      reason: 'Settle the conflict to send the mapping.',
    });
    const settled = ok(decideConflict(sent, ELENA, 'keep-ap-lead', ''));
    expect(sendMappingForApproval(settled, CLAIRE).ok).toBe(false);
    const step = sendMappingForApproval(settled, MORGAN);
    expect(step.ok && step.log.event).toContain('Elena Marsh · sponsor');
    const mapped = ok(step);
    expect(mapped.roles.mapping).toBe('sent');
    expect(approveMapping(mapped, MORGAN).ok).toBe(false);
    expect(approveMapping(mapped, CLAIRE).ok).toBe(false);
    const approved = ok(approveMapping(mapped, ELENA));
    expect(approved.roles).toMatchObject({ mapping: 'approved', mappingApprovedById: ELENA });
  });
});

describe('Systems', () => {
  it('lists the ERP first and the bank last, with no write access anywhere', () => {
    expect(SETUP_SYSTEMS[0].name).toBe('Odoo ERP');
    expect(SETUP_SYSTEMS[SETUP_SYSTEMS.length - 1]).toMatchObject({ name: 'Bank', access: 'Status only' });
    for (const s of SETUP_SYSTEMS) expect(s.access).not.toMatch(/write/i);
  });

  it('uses live counts when the gateway answers with ERP records, seeded counts marked simulated when not', () => {
    const records = { suppliers: 7, purchaseOrders: 4, receipts: 3, bills: 3 };
    expect(
      erpTestResultFrom({ ok: true, connectors: [{ id: 'odoo', state: 'connected', records }] })
    ).toEqual({ source: 'live', counts: records, note: null });
    const down = erpTestResultFrom({ ok: false, reason: 'The integration gateway is not running.' });
    expect(down).toEqual({
      source: 'simulated',
      counts: SETUP_ERP_SEEDED_COUNTS,
      note: SETUP_ERP_GATEWAY_DOWN,
    });
    const notSetUp = erpTestResultFrom({ ok: true, connectors: [{ id: 'odoo', state: 'not_configured', records: null }] });
    expect(notSetUp.source).toBe('simulated');
  });

  it('logs the test as read only', () => {
    const step = recordErpTest(afterRoles(), erpTestResultFrom({ ok: false, reason: 'x' }));
    expect(step.ok && step.log.event).toBe(
      'Odoo ERP test passed, read only (simulated): 86 suppliers, 214 purchase orders, 190 receipts, 208 bills'
    );
  });
});

describe('Data in step', () => {
  it('has seven rows, and agreeing the snapshot changes no number', () => {
    expect(SETUP_DATA_CHECKS).toHaveLength(7);
    const before = JSON.stringify({ SETUP_DATA_CHECKS, SETUP_OPENING_SNAPSHOT });
    const tested = ok(recordErpTest(afterRoles(), erpTestResultFrom({ ok: false, reason: 'x' })));
    const systems = ok(completeSystemsStage(tested));
    expect(agreeOpeningSnapshot(systems, MORGAN).ok).toBe(false);
    ok(agreeOpeningSnapshot(systems, CLAIRE));
    expect(JSON.stringify({ SETUP_DATA_CHECKS, SETUP_OPENING_SNAPSHOT })).toBe(before);
  });
});
