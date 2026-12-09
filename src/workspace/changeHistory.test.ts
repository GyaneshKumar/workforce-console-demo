import { describe, expect, it } from 'vitest';
import { setupLogTab } from './changeHistory';

describe('set-up approvals belong in Change history', () => {
  it('approvals go to Change history, the work of set-up to Activity', () => {
    expect(setupLogTab('Approval policy version 1 approved, in force from go-live. Process and policy stage approved')).toBe('Change history');
    expect(setupLogTab('ACC-0101: Elena Marsh (CFO) approved Priya Raman as AP lead, as proposed. They can sign in now')).toBe('Change history');
    expect(setupLogTab('Opening snapshot agreed: 7 suppliers. Data in step stage approved')).toBe('Change history');
    expect(setupLogTab('Sent for approval: Odoo ERP')).toBe('Activity');
    expect(setupLogTab('Odoo ERP test passed, read only')).toBe('Activity');
    expect(setupLogTab('ACC-0101: Morgan Ellis (Admin) sent 2 people for AP lead to Elena Marsh. Nobody has access until the owner approves')).toBe('Activity');
  });
});
