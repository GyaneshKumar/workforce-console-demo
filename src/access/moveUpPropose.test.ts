import { describe, expect, it } from 'vitest';
import { can, moveUpDecidingRoleId, moveUpProposerRoleIds } from './can';
import { approveMoveUp, proposeMoveUp, proposeMoveUpRefusal, setupHeldRoleIds } from '../data/setupData';
import { replaySetUpOnly } from '../workspace/replay';

// Access spec section 12 (amends K8): who proposes a move-up, and who decides it.

describe('agent.moveup.propose in can()', () => {
  const apLeadEmployee = { runsUnderRoleId: 'ap-lead' as const };

  it('a holder of the role the digital employee runs under may propose; the owner decides', () => {
    expect(can({ id: 'david-patel' }, 'agent.moveup.propose', apLeadEmployee)).toEqual({ allowed: true, reason: '' });
    expect(moveUpDecidingRoleId('ap-lead', ['ap-lead'])).toBe('controller');
  });

  it('a holder of that role\'s owner role may propose; the owner\'s role above decides', () => {
    expect(can({ id: 'claire-bennett' }, 'agent.moveup.propose', apLeadEmployee).allowed).toBe(true);
    expect(moveUpDecidingRoleId('ap-lead', ['controller'])).toBe('cfo');
  });

  it('the Admin and the Platform engineer cannot propose', () => {
    for (const id of ['morgan-ellis', 'sam-okafor']) {
      const d = can({ id }, 'agent.moveup.propose', apLeadEmployee);
      expect(d.allowed, id).toBe(false);
      expect(d.reason, id).toBe('Only a holder of the AP lead or the Controller role can propose moving this digital employee up.');
    }
    expect(moveUpProposerRoleIds('ap-lead')).toEqual(['ap-lead', 'controller']);
  });

  it('a holder of another role cannot propose', () => {
    expect(can({ id: 'priya-raman' }, 'agent.moveup.propose', apLeadEmployee).allowed).toBe(false);
    expect(can({ id: 'priya-raman' }, 'agent.moveup.propose', { runsUnderRoleId: 'trade-compliance-lead' }).allowed).toBe(true);
  });

  it('a digital employee that names no role cannot be proposed', () => {
    expect(can({ id: 'claire-bennett' }, 'agent.moveup.propose', {}).allowed).toBe(false);
  });
});

describe('the app proposes a move-up through the same rule (set-up and the sample replay)', () => {
  // Set-up replayed with Next: the Trade compliance analyst is approved under Trade compliance lead and not moved up.
  const state = replaySetUpOnly().state;
  const trade = state.digital.assignments.find((a) => a.employeeId === 'emp-trade-compliance-analyst' && a.status === 'approved')!;

  it('the Trade compliance lead proposes: it goes to the Controller', () => {
    expect(setupHeldRoleIds(state, 'priya-raman')).toContain('trade-compliance-lead');
    const r = proposeMoveUp(state, 'priya-raman', trade.id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const mu = r.next.digital.assignments.find((a) => a.id === trade.id)!.moveUp!;
    expect(mu.decidingRoleId).toBe('controller');
    expect(r.log.event).toMatch(/Priya Raman \(Trade compliance lead\) proposed .* Goes to Claire Bennett \(Controller\) to decide$/);
    // The proposer never decides; the Controller does, and the decision line names her.
    expect(approveMoveUp(r.next, 'priya-raman', mu.id).ok).toBe(false);
    const approved = approveMoveUp(r.next, 'claire-bennett', mu.id);
    expect(approved.ok && approved.log.event).toMatch(/Claire Bennett \(Controller\) approved moving the Trade compliance analyst up, raised by Priya Raman/);
  });

  it('the Controller, owner of the role, proposes: it goes to the CFO', () => {
    const r = proposeMoveUp(state, 'claire-bennett', trade.id);
    expect(r.ok && r.next.digital.assignments.find((a) => a.id === trade.id)!.moveUp!.decidingRoleId).toBe('cfo');
    expect(r.ok && r.log.event).toMatch(/Goes to Elena Marsh \(CFO\) to decide$/);
  });

  it('the Admin, the Platform engineer and another lead are refused', () => {
    for (const id of ['morgan-ellis', 'sam-okafor', 'david-patel']) {
      expect(proposeMoveUpRefusal(state, id, trade.id), id).toMatch(/^Only a holder of the Trade compliance lead or the Controller role/);
    }
  });
});
