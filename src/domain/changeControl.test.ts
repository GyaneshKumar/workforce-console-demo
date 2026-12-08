import { describe, expect, it } from 'vitest';
import { approverFor, canDecideChange, STAGE_DECIDING_ROLE, type ConfigChange } from './changeControl';

const proposal = (over: Partial<ConfigChange>): ConfigChange => ({
  id: 'CHG-201', kind: 'workflow', title: 't', summary: 's', concernsRoleId: 'ap-lead', approverRoleId: 'controller',
  proposedById: 'morgan-ellis', proposedByName: 'Morgan Ellis', proposedAt: 'Today · 09:00', status: 'Waiting for approval',
  ...over,
});

describe('review item M3: an Admin proposes, the owner of the role concerned approves', () => {
  it('routes an Invoice-stage edit to the Controller', () => {
    expect(approverFor(STAGE_DECIDING_ROLE[5], 'morgan-ellis')).toBe('controller');
  });

  it('lets the Controller approve and never the Admin who proposed it', () => {
    const change = proposal({});
    expect(canDecideChange({ id: 'claire-bennett' }, change).allowed).toBe(true);
    expect(canDecideChange({ id: 'morgan-ellis' }, change)).toMatchObject({ allowed: false });
    expect(canDecideChange({ id: 'yusuf-demir' }, change).allowed).toBe(false);
  });

  it('routes an agent activation under the AP lead to its owner, not to an Admin', () => {
    const approver = approverFor('ap-lead', 'yusuf-demir');
    expect(approver).not.toBe('admin');
    expect(canDecideChange({ id: 'yusuf-demir' }, proposal({ kind: 'agent', approverRoleId: approver! })).allowed).toBe(false);
  });

  it('cannot be decided twice', () => {
    expect(canDecideChange({ id: 'claire-bennett' }, proposal({ status: 'Rejected' })).allowed).toBe(false);
  });
});
