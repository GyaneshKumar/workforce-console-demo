import { describe, expect, it } from 'vitest';
import { holdsRole } from '../access/can';
import { ROLES_BY_ID } from './access/roles';
import {
  agreeOpeningSnapshot,
  approveMapping,
  canOpenSetupStage,
  completeDirectoryStage,
  approveErpAccess,
  completeSystemsStage,
  conflictDeciderId,
  conflictOutcomes,
  decideConflict,
  directoryConflictRule,
  directorySyncResult,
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
  setupMapping,
  setupMatchedGroups,
  setupRolesWithoutGroup,
  translateGroup,
  SETUP_OPENING_SNAPSHOT,
  SETUP_ROLES_NEEDING_OWNER,
  SETUP_SYSTEMS,
  setupStageStatus,
  setupStanding,
  SetupState,
  SetupStep,
  startSetup,
} from './setupData';
import { connectSystems, ELENA, JUN_CONFLICT, mapAsStory, MORGAN, ok, sendDataReportAsStory, settleJun } from './setup/setupStory.testkit';

const CLAIRE = 'claire-bennett';

function afterDirectory(): SetupState {
  return ok(completeDirectoryStage(runDirectorySync(startSetup()).next));
}

// K15: stage 2 is made by choices (keep groups, read people, translate), then the conflict is settled.
function afterRoles(): SetupState {
  let s = settleJun(mapAsStory(afterDirectory()));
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
    const tested = connectSystems(roles);
    // IN-01: the owner of the system's role approves read access from their Inbox first; the Admin cannot.
    expect(completeSystemsStage(tested)).toEqual({ ok: false, reason: 'Read access waits for Claire Bennett to approve it.' });
    expect(approveErpAccess(tested, MORGAN).ok).toBe(false);
    const systems = ok(completeSystemsStage(ok(approveErpAccess(tested, CLAIRE))));
    expect(setupStageStatus(systems, 'data-in-step')).toBe('current');
    // SC-34: nothing is agreed before the Admin sends the report.
    expect(agreeOpeningSnapshot(systems, CLAIRE)).toEqual({ ok: false, reason: 'The Admin has not sent the data report yet.' });
    const data = ok(agreeOpeningSnapshot(sendDataReportAsStory(systems), CLAIRE));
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
    const tested = connectSystems(roles);
    expect(setupStanding(ok(completeSystemsStage(ok(approveErpAccess(tested, CLAIRE))))).systemsConnected).toBe(3);
    // SC-34: a system left not connected is not counted.
    const two = connectSystems(roles, ['customs-broker-feed']);
    expect(setupStanding(ok(completeSystemsStage(ok(approveErpAccess(two, CLAIRE))))).systemsConnected).toBe(2);
  });
});

describe('Roles and scope: mapping (K15)', () => {
  it('finds every group of the directory, reads no member, and keeps nothing by itself', () => {
    const s = afterDirectory();
    expect(directorySyncResult(s)).toMatchObject({ groupsFound: 240, membersRead: 0, peopleWithAccess: 0 });
    expect(setupMatchedGroups(s)).toEqual([]);
    expect(setupMapping(s).people).toEqual([]);
    expect(SETUP_ROLES_NEEDING_OWNER).toHaveLength(12);
    expect(setupRolesWithoutGroup(s)).toHaveLength(12);
  });

  it('gives the story mapping: 14 groups kept, the mail list as people only, every role needing an owner with a group', () => {
    const s = settleJun(mapAsStory(afterDirectory()));
    expect(setupMatchedGroups(s).map((g) => g.roleId)).toEqual([
      'cfo', 'controller', 'ap-lead', 'trade-compliance-lead', 'category-manager', 'buyer', 'buyer',
      'supplier-master-lead', 'procurement-operations-lead', 'auditor', 'admin', 'platform-engineer', 'receiving-clerk',
    ]);
    expect(setupRolesWithoutGroup(s)).toEqual([]);
    expect(roleScopeSource(s, 'category-manager')).toBe('Source and onboard stage · category from extensionAttribute3, entity from companyName');
    expect(roleScopeSource(s, 'cfo')).toBe('All of Source to Pay');
    expect(roleScopeSource(s, 'ap-clerk')).toBe('No group');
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

  it('reads owner and cover from the access data, and the daily story scope from the seeded holders', () => {
    expect(ownerAndCoverText('ap-lead')).toBe('Controller · cover CFO');
    expect(ownerAndCoverText('controller')).toBe('CFO · cover Board sponsor');
    expect(ownerAndCoverText('buyer')).toBe('Procurement operations lead · cover Controller');
    const daily = { ...startSetup(), running: false };
    expect(roleScopeSource(daily, 'cfo')).toBe('All of Source to Pay');
    expect(roleScopeSource(daily, 'ap-lead')).toBe('Invoice and Pay stages');
    expect(roleScopeSource(daily, 'category-manager')).toBe('Source and onboard stage · one category, from the category attribute');
    expect(roleScopeSource(daily, 'auditor')).toBe('All of Source to Pay · read only');
  });
});

describe('Roles and scope: the conflict and the approval', () => {
  it('finds the AP lead and Supplier master lead pair once the groups are mapped, decided by the sponsor (K13)', () => {
    expect(directoryConflictRule().number).toBe(1);
    expect(conflictDeciderId()).toBe('elena-marsh');
    const conflicts = setupMapping(mapAsStory(afterDirectory())).conflicts;
    expect(conflicts.map((c) => [c.name, c.key, c.rule])).toEqual([['Jun Ishikawa', JUN_CONFLICT, 1]]);
    expect(conflictOutcomes(conflicts[0]).map((o) => o.label)).toEqual([
      'Keep AP lead only',
      'Keep Supplier master lead only',
      'Record a 30-day exception',
    ]);
  });

  it('does not let the first administrator choose the outcome; it goes to the sponsor', () => {
    const s = mapAsStory(afterDirectory());
    const refused = decideConflict(ok(sendConflictToDecider(s, MORGAN, JUN_CONFLICT)), MORGAN, JUN_CONFLICT, 'keep:ap-lead', '');
    expect(refused.ok).toBe(false);
    expect(sendConflictToDecider(s, ELENA, JUN_CONFLICT).ok).toBe(false);
    expect(decideConflict(s, ELENA, JUN_CONFLICT, 'keep:ap-lead', '')).toEqual({
      ok: false,
      reason: 'The first administrator has not sent this choice yet.',
    });
    const sent = ok(sendConflictToDecider(s, MORGAN, JUN_CONFLICT));
    expect(decideConflict(sent, CLAIRE, JUN_CONFLICT, 'keep:ap-lead', '').ok).toBe(false);
    const decided = ok(decideConflict(sent, ELENA, JUN_CONFLICT, 'keep:supplier-master-lead', ''));
    expect(decided.roles.conflicts[JUN_CONFLICT]).toMatchObject({ outcome: 'keep:supplier-master-lead', decidedById: ELENA });
    // Keeping Supplier master lead drops Jun from AP lead in every later stage.
    expect(setupMapping(decided).proposals.filter((h) => h.personKey === 'jun-ishikawa' && !h.dropped).map((h) => h.roleId)).toEqual([
      'supplier-master-lead',
    ]);
  });

  it('needs a reason for the 30-day exception', () => {
    const sent = ok(sendConflictToDecider(mapAsStory(afterDirectory()), MORGAN, JUN_CONFLICT));
    expect(decideConflict(sent, ELENA, JUN_CONFLICT, 'exception', '  ').ok).toBe(false);
    const step = decideConflict(sent, ELENA, JUN_CONFLICT, 'exception', 'Cover until 30 June');
    expect(ok(step).roles.conflicts[JUN_CONFLICT].reason).toBe('Cover until 30 June');
    expect(setupMapping(ok(step)).exceptions).toHaveLength(1);
  });

  it('keeps "Send for approval" unavailable until the conflict is settled, then sends a case to the sponsor', () => {
    const mapped = mapAsStory(afterDirectory());
    expect(sendMappingForApproval(mapped, MORGAN)).toEqual({
      ok: false,
      reason: 'Cannot be sent yet. One conflict must be settled first.',
    });
    const settled = settleJun(mapped);
    expect(sendMappingForApproval(settled, CLAIRE).ok).toBe(false);
    const step = sendMappingForApproval(settled, MORGAN);
    expect(step.ok && step.log.event).toContain('Elena Marsh · sponsor');
    const sent = ok(step);
    expect(sent.roles.mapping).toBe('sent');
    expect(approveMapping(sent, MORGAN).ok).toBe(false);
    expect(approveMapping(sent, CLAIRE).ok).toBe(false);
    const approved = ok(approveMapping(sent, ELENA));
    expect(approved.roles).toMatchObject({ mapping: 'approved', mappingApprovedById: ELENA });
  });

  it('settles the conflict by a mapping change instead: SG-SupplierMaster-Leads as people only', () => {
    const mapped = mapAsStory(afterDirectory());
    const changed = translateGroup(mapped, 'SG-SupplierMaster-Leads', 'people-only');
    expect(setupMapping(changed).conflicts).toEqual([]);
    expect(setupRolesWithoutGroup(changed)).toContain('supplier-master-lead');
    expect(sendMappingForApproval(changed, MORGAN).ok).toBe(true);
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
  it('has seven ERP rows and one per other connected system, and agreeing the snapshot changes no number', () => {
    expect(SETUP_DATA_CHECKS.filter((r) => !r.systemId)).toHaveLength(7);
    expect(SETUP_DATA_CHECKS).toHaveLength(9);
    const before = JSON.stringify({ SETUP_DATA_CHECKS, SETUP_OPENING_SNAPSHOT });
    const tested = connectSystems(afterRoles());
    const systems = sendDataReportAsStory(ok(completeSystemsStage(ok(approveErpAccess(tested, CLAIRE)))));
    expect(agreeOpeningSnapshot(systems, MORGAN).ok).toBe(false);
    ok(agreeOpeningSnapshot(systems, CLAIRE));
    expect(JSON.stringify({ SETUP_DATA_CHECKS, SETUP_OPENING_SNAPSHOT })).toBe(before);
  });
});
