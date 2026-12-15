import { afterEach, describe, expect, it } from 'vitest';
import { describeAccess } from '../access/describe';
import { ROLE_ASSIGNMENTS } from './access/assignments';
import { AUTHORITY_ROWS } from './access/authority';
import { ROLES_BY_ID } from './access/roles';
import { ROUTING_ROWS } from './access/routing';
import { S2P_STAGES } from './s2pFlowData';
import { money } from './s2pStory';
import { connectSystems, JUN_CONFLICT, mapAsStory, sendDataReportAsStory } from './setup/setupStory.testkit';
import {
  SETUP_INITIAL,
  agreeOpeningSnapshot,
  approveMapping,
  approvalPolicyRows,
  approvePolicy,
  canOpenSetupStage,
  completeDirectoryStage,
  approveErpAccess,
  completeSystemsStage,
  decideConflict,
  erpTestResultFrom,
  isRoleGap,
  loadPolicy,
  policySendRefusal,
  confirmSuggestedPolicyRows,
  editedPolicyRows,
  policyEditLines,
  policyRowValues,
  setPolicyRow,
  startSuggestedPolicy,
  policyDifferenceCount,
  recordErpTest,
  reviewPolicy,
  roleHolderIds,
  roleMapColumns,
  roleMapColumnShown,
  roleMapGaps,
  roleMapStages,
  routingTableRows,
  runDirectorySync,
  sendConflictToDecider,
  sendMappingForApproval,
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

function afterData(): SetupState {
  let s = ok(completeDirectoryStage(runDirectorySync(startSetup()).next));
  s = mapAsStory(s);
  s = ok(sendConflictToDecider(s, MORGAN, JUN_CONFLICT));
  s = ok(decideConflict(s, ELENA, JUN_CONFLICT, 'keep:ap-lead', ''));
  s = ok(sendMappingForApproval(s, MORGAN));
  s = ok(approveMapping(s, ELENA));
  s = connectSystems(s);
  s = ok(approveErpAccess(s, CLAIRE));
  s = ok(completeSystemsStage(s));
  return ok(agreeOpeningSnapshot(sendDataReportAsStory(s), CLAIRE));
}

describe('Process and policy: unlocking and the approval chain', () => {
  it('opens after Data in step and not before', () => {
    const data = afterData();
    expect(canOpenSetupStage({ stage: 3 }, 'process-and-policy')).toBe(false);
    expect(setupStageStatus(data, 'process-and-policy')).toBe('current');
  });

  it('is loaded by an Admin, reviewed by the Controller, approved by the CFO, and only in that order', () => {
    const data = afterData();
    expect(loadPolicy(data, CLAIRE).ok).toBe(false);
    expect(reviewPolicy(data, CLAIRE).ok).toBe(false);
    expect(approvePolicy(data, ELENA).ok).toBe(false);

    // The Admin starts from the suggested policy, edits a row, confirms the rest, then sends it.
    expect(loadPolicy(data, MORGAN).ok).toBe(false);
    const started = ok(startSuggestedPolicy(data, MORGAN));
    expect(loadPolicy(started, MORGAN).ok).toBe(false);
    expect(setPolicyRow(started, MORGAN, 'supplier-claim', { limit: 0, hoursAllowed: 5 }).ok).toBe(false);
    const edited = ok(setPolicyRow(started, MORGAN, 'supplier-claim', { ...policyRowValues(started, 'supplier-claim'), hoursAllowed: 48 }));
    expect(editedPolicyRows(edited)).toEqual(['supplier-claim']);
    const drafted = ok(confirmSuggestedPolicyRows(edited, MORGAN));
    const loaded = ok(loadPolicy(drafted, MORGAN));
    expect(routingTableRows(loaded).find((r) => r.caseType === 'supplier-claim')?.timeLimit).toBe('48h');
    expect(reviewPolicy(loaded, MORGAN)).toMatchObject({ ok: false });
    expect(approvePolicy(loaded, ELENA)).toMatchObject({ ok: false });

    const reviewed = ok(reviewPolicy(loaded, CLAIRE));
    expect(approvePolicy(reviewed, MORGAN)).toMatchObject({ ok: false });
    expect(approvePolicy(reviewed, CLAIRE)).toMatchObject({ ok: false });
    expect(setupStageStatus(reviewed, 'process-and-policy')).toBe('current');

    const step = approvePolicy(reviewed, ELENA);
    const approved = ok(step);
    expect(setupStageStatus(approved, 'process-and-policy')).toBe('done');
    expect(approved.stage).toBe(5);
    expect(approved.policy).toMatchObject({ loadedById: MORGAN, reviewedById: CLAIRE, approvedById: ELENA });
    expect(policyEditLines(approved)).toEqual(['Supplier claim: any amount, 48h']);
    expect(setupStanding(approved).rulesApproved).toBe('Policy version 1');
    if (step.ok) expect(step.log.event).toContain('Process and policy stage approved');
  });

  it('never lets the person who loaded the policy approve it', () => {
    const data = afterData();
    const loaded = { ...data, policy: { loadedById: ELENA, reviewedById: CLAIRE, approvedById: null } };
    expect(approvePolicy(loaded, ELENA)).toEqual({ ok: false, reason: 'The person who loaded the policy cannot approve it.' });
  });

  it('starts empty again', () => {
    expect(startSetup().policy).toEqual({ loadedById: null, reviewedById: null, approvedById: null });
  });
});

describe('Approval policy and routing table', () => {
  it('has one row per business decision, the same rows in both tables, read from the routing rows', () => {
    const policy = approvalPolicyRows();
    const routing = routingTableRows();
    expect(policy.map((r) => r.caseType)).toEqual(routing.map((r) => r.caseType));
    for (const r of policy) expect(ROUTING_ROWS.some((x) => x.caseType === r.caseType)).toBe(true);
    expect(policy.some((r) => r.caseType === 'go-live' || r.caseType === 'config-change')).toBe(false);
  });

  it('takes who decides and the buyer limit from the authority table', () => {
    const po = approvalPolicyRows().find((r) => r.caseType === 'po-above-buyer-cap')!;
    const raised = AUTHORITY_ROWS.find((r) => r.caseType === 'po-above-buyer-cap' && !r.noCaseRaised)!;
    expect(po.policy).toBe(`Above ${money(raised.min)}`);
    expect(po.whoDecides[0].text).toBe(ROLES_BY_ID['procurement-operations-lead'].name);
    expect(po.ifNoAnswer[0].text).toBe(ROLES_BY_ID[ROLES_BY_ID['procurement-operations-lead'].roleAboveId!].name);

    const duty = approvalPolicyRows().find((r) => r.caseType === 'duty-correction')!;
    // The band a digital employee decides within its limit is not a person's row.
    expect(duty.whoDecides).toHaveLength(AUTHORITY_ROWS.filter((r) => r.caseType === 'duty-correction' && r.decidingRoleId !== 'digital-employee').length);
    expect(duty.whoDecides.map((l) => l.text)).toContain('Controller, then Trade compliance lead as second approver');
  });

  it('gives a reason for every row that differs from the ERP', () => {
    const rows = approvalPolicyRows();
    for (const r of rows.filter((x) => x.differs)) expect(r.reason, r.caseType).toBeTruthy();
    expect(policyDifferenceCount()).toEqual({ differs: rows.filter((r) => r.differs).length, total: rows.length });
  });
});

describe('Role map', () => {
  it('has one row per stage of the flow, with every step', () => {
    const map = roleMapStages();
    expect(map.map((s) => s.name)).toEqual(S2P_STAGES.map((s) => s.name));
    expect(map.flatMap((s) => s.steps.map((t) => t.code))).toEqual(S2P_STAGES.flatMap((s) => s.steps.map((t) => t.code)));
  });

  it('marks Source and onboard as the branch, and Ongoing steps as off the path', () => {
    const map = roleMapStages();
    expect(map.filter((s) => s.branchNote).map((s) => s.name)).toEqual(['Source and onboard']);
    const source = map.find((s) => s.name === 'Source and onboard')!;
    expect(source.steps.filter((s) => s.ongoing).map((s) => s.code)).toEqual(['2.8', '2.9']);
  });

  it('gives every decision step a deciding role, and every digital employee the role it runs under', () => {
    const steps = roleMapStages().flatMap((s) => s.steps);
    for (const step of S2P_STAGES.flatMap((s) => s.steps)) {
      const mapped = steps.find((s) => s.id === step.id)!;
      if (step.authorityLabel === 'Decision made here') expect(mapped.decisions.length, step.code).toBeGreaterThan(0);
      if (step.digitalEmployee) expect(mapped.digitalEmployee?.roleId, step.code).not.toBeNull();
    }
    const invoice = roleMapStages().find((s) => s.name === 'Invoice')!;
    expect(invoice.digitalEmployees.map((d) => [d.name, d.roleId])).toEqual([
      ['Exceptions analyst', 'ap-lead'],
      ['Trade compliance analyst', 'trade-compliance-lead'],
    ]);
    const order = roleMapStages().find((s) => s.name === 'Order')!;
    expect(order.workRoleIds).toEqual(['buyer']);
    expect(order.deciders.map((d) => d.roleId)).toEqual(['procurement-operations-lead']);
    const need = roleMapStages().find((s) => s.name === 'Need')!;
    expect(need.deciders.map((d) => d.roleId)).toEqual(['budget-owner']);
  });

  it('names roles, never people: a person appears only as a holder of a role', () => {
    const names = ROLE_ASSIGNMENTS.map((a) => a.personId);
    for (const stage of roleMapStages()) {
      for (const id of [...stage.roleIds, ...stage.workRoleIds, ...stage.deciders.map((d) => d.roleId)]) {
        expect(ROLES_BY_ID[id], id).toBeDefined();
        expect(names).not.toContain(id);
      }
    }
  });

  // Outside set-up the role map reads the seeded holders.
  it('shows roles with no holder as gaps: three, the AP clerk from the access data (K12)', () => {
    expect(roleMapGaps(SETUP_INITIAL)).toEqual(['requester', 'budget-owner', 'ap-clerk']);
  });

  describe('changing a holder in the data', () => {
    const added = { personId: 'owen-carter', roleId: 'budget-owner' as const, scope: { stages: 'all' as const, categories: 'all' as const, entities: 'all' as const }, source: 'directory' as const };
    afterEach(() => {
      const i = ROLE_ASSIGNMENTS.indexOf(added);
      if (i >= 0) ROLE_ASSIGNMENTS.splice(i, 1);
    });

    it('changes the role map, People and access and the decider of the policy at once', () => {
      expect(isRoleGap(SETUP_INITIAL, 'budget-owner')).toBe(true);
      ROLE_ASSIGNMENTS.push(added);
      expect(isRoleGap(SETUP_INITIAL, 'budget-owner')).toBe(false);
      expect(roleMapGaps(SETUP_INITIAL)).toEqual(['requester', 'ap-clerk']);
      expect(roleHolderIds('budget-owner')).toEqual(['owen-carter']);
      // People and access reads the same assignments through describeAccess.
      expect(describeAccess({ id: 'owen-carter' }).roleIds).toContain('budget-owner');
      // The policy row names the role, so it is unchanged and still names no person.
      const row = approvalPolicyRows().find((r) => r.caseType === 'invoice-without-po')!;
      expect(row.whoDecides[0].text).toBe(ROLES_BY_ID['budget-owner'].name);
    });
  });

  it('fills its columns as the stages complete', () => {
    const at = (stage: number) => Object.fromEntries(roleMapColumns({ stage }).map((c) => [c.id, c.state]));
    expect(at(1)).toEqual({ roles: 'in-progress', process: 'later', people: 'later', 'digital-employees': 'later' });
    expect(at(4)).toEqual({ roles: 'filled', process: 'in-progress', people: 'later', 'digital-employees': 'later' });
    // People has its screen (UI-12), so its column is in progress once Process and policy is approved.
    expect(at(5)).toEqual({ roles: 'filled', process: 'filled', people: 'in-progress', 'digital-employees': 'later' });
    expect(at(6)).toEqual({ roles: 'filled', process: 'filled', people: 'filled', 'digital-employees': 'in-progress' });
    expect(at(7)).toEqual({ roles: 'filled', process: 'filled', people: 'filled', 'digital-employees': 'filled' });
    expect(roleMapColumnShown({ stage: 4 }, 'process')).toBe(true);
    expect(roleMapColumnShown({ stage: 3 }, 'process')).toBe(false);
    expect(roleMapColumnShown({ stage: 5 }, 'people')).toBe(false);
    expect(roleMapColumnShown({ stage: 6 }, 'people')).toBe(true);
    expect(roleMapColumnShown({ stage: 6 }, 'digital-employees')).toBe(false);
    expect(roleMapColumnShown({ stage: 7 }, 'digital-employees')).toBe(true);
  });
});

describe('policy amount limits stay inside their band', () => {
  it('every amount band is finite; "always needs a person" rows have no editable amount', async () => {
    const { policyCaseTypes, policyLimitBounds, policyValuesRefusal, suggestedPolicyValues } = await import('./setupData');
    for (const c of policyCaseTypes()) {
      const b = policyLimitBounds(c);
      const s = suggestedPolicyValues(c);
      if (!b) {
        expect(s.limit).toBeNull();
        expect(policyValuesRefusal(c, { limit: 9_000_100_000, hoursAllowed: s.hoursAllowed })).not.toBeNull();
        continue;
      }
      expect(Number.isFinite(b.max)).toBe(true);
      expect(policyValuesRefusal(c, s)).toBeNull();
      expect(policyValuesRefusal(c, { limit: b.max + 1, hoursAllowed: s.hoursAllowed })).toMatch(/outside the allowed range/);
      expect(policyValuesRefusal(c, { limit: 100.5, hoursAllowed: s.hoursAllowed })).toMatch(/whole dollars/);
      expect(policyValuesRefusal(c, { limit: -1, hoursAllowed: s.hoursAllowed })).not.toBeNull();
    }
    expect(policyLimitBounds('supplier-award')).toBeNull();
  });
});

describe('a saved limit carries into every band of its row', () => {
  it('duty variance at $24,999: who decides and "then" both start their first band at the saved limit', () => {
    const started = ok(startSuggestedPolicy(afterData(), MORGAN));
    const saved = ok(setPolicyRow(started, MORGAN, 'duty-correction', { ...policyRowValues(started, 'duty-correction'), limit: 24_999 }));
    const duty = approvalPolicyRows(saved).find((r) => r.caseType === 'duty-correction')!;
    const bands = [...duty.whoDecides, ...duty.ifNoAnswer].map((l) => l.band).filter((b): b is string => b !== null);
    expect(duty.whoDecides[0].band).toMatch(new RegExp(`^${money(24_999).replace('$', '\\$')}`));
    if (duty.ifNoAnswer.length > 1) expect(duty.ifNoAnswer[0].band).toBe(duty.whoDecides[0].band);
    expect(bands.some((b) => b.startsWith(money(1_000)))).toBe(false);
  });
});

describe('an edited limit carries past approval', () => {
  it('a purchase order limit of $40,000 confirmed in stage 5 shows in the approved policy and the go-live check', async () => {
    const { goLiveChecks, policyLimitFor } = await import('./setupData');
    const started = ok(startSuggestedPolicy(afterData(), MORGAN));
    const edited = ok(setPolicyRow(started, MORGAN, 'po-above-buyer-cap', { ...policyRowValues(started, 'po-above-buyer-cap'), limit: 40_000 }));
    const approved = ok(approvePolicy(ok(reviewPolicy(ok(loadPolicy(ok(confirmSuggestedPolicyRows(edited, MORGAN)), MORGAN)), CLAIRE)), ELENA));
    expect(policyLimitFor(approved, 'po-above-buyer-cap')).toBe(40_000);
    expect(approvalPolicyRows(approved).find((r) => r.caseType === 'po-above-buyer-cap')?.policy).toBe(`Above ${money(40_000)}`);
    const check = goLiveChecks(approved, null).find((c) => c.id === 'policy')!;
    expect(check.proof.join(' ')).toContain(`above ${money(40_000)}`);
  });
});

describe('Process and policy: an unsaved edit blocks sending for review', () => {
  it('names the unsaved row before any other reason, in every state where sending could follow', () => {
    const data = afterData();
    // Before start there is no draft: no unsaved rows to name.
    expect(policySendRefusal(data, MORGAN, ['supplier-claim'])).toBe('Start from the suggested policy first.');

    // After start, rows still suggested: the unsaved row is named first.
    const started = ok(startSuggestedPolicy(data, MORGAN));
    const kind = approvalPolicyRows(started).find((r) => r.caseType === 'supplier-claim')!.kind;
    expect(policySendRefusal(started, MORGAN, ['supplier-claim'])).toContain(`${kind}: a change is not saved`);
    expect(loadPolicy(started, MORGAN, ['supplier-claim'])).toMatchObject({ ok: false });

    // Every row confirmed: ready to send, until one input holds a change that is not saved.
    const ready = ok(confirmSuggestedPolicyRows(started, MORGAN));
    expect(policySendRefusal(ready, MORGAN)).toBeNull();
    const refusal = policySendRefusal(ready, MORGAN, ['supplier-claim']);
    expect(refusal).toContain(`${kind}: a change is not saved`);
    const step = loadPolicy(ready, MORGAN, ['supplier-claim']);
    expect(step).toMatchObject({ ok: false, reason: refusal });

    // Two unsaved rows are both named; once saved (none unsaved), sending goes ahead.
    const both = policySendRefusal(ready, MORGAN, ['supplier-claim', 'po-above-buyer-cap']);
    expect(both).toContain('changes are not saved');
    expect(both).toContain(kind);
    expect(loadPolicy(ready, MORGAN, []).ok).toBe(true);
  });
});
