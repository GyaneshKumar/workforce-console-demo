/** Live mode: digital employees working on real records in the Odoo sandbox. */

export type AgentId =
  | 'sourcing-analyst'
  | 'onboarding-specialist'
  | 'buying-assistant'
  | 'receiving-clerk'
  | 'exceptions-analyst'
  | 'payments-analyst';

export type CaseKind =
  | 'sourcing-award'
  | 'onboarding'
  | 'purchase-request'
  | 'receipt'
  | 'invoice-capture'
  | 'match'
  | 'bank-change'
  | 'payment-run';

/** The three decision tiers, word for word on screen. */
export type Tier = 'Acts within policy' | 'Recommends, person approves' | 'People decide';

export type CaseStatus = 'Done by agent' | 'Waiting on supplier' | 'To decide' | 'Approved' | 'Rejected' | 'Failed';

export interface OdooRef {
  model: string;
  id: number;
  label: string;
}

export interface Check {
  label: string;
  result: 'pass' | 'fail' | 'warn';
  detail: string;
}

export interface CaseOption {
  id: string;
  label: string;
  /** What the option writes, in one line, shown before the person decides. */
  effect: string;
}

export interface Person {
  personId: string;
  name: string;
  roleId: string;
  roleName: string;
}

export interface LiveCase {
  id: string;
  agentId: AgentId;
  kind: CaseKind;
  /** De-duplicates work: one case per bill, order, submission or run. */
  subjectKey: string;
  title: string;
  stageLine: string;
  status: CaseStatus;
  tier: Tier;
  summary: string;
  recommendation: string;
  checks: Check[];
  facts: { label: string; value: string }[];
  amount?: number;
  records: OdooRef[];
  decidingRoleId?: string;
  decidingRoleName?: string;
  options?: CaseOption[];
  recommendedOptionId?: string;
  /** Person who raised the underlying request; they may not decide it. */
  requestedBy?: { personId: string; name: string };
  createdAt: string;
  decidedAt?: string;
  decidedBy?: Person;
  decision?: string;
  decisionNote?: string;
  /** What was written to the systems, in plain words. */
  outcome?: string;
  /** Illustrative: minutes of a person's work this case returned. */
  minutesReturned: number;
  /** Internal: what the executor needs. Never shown. */
  payload: Record<string, unknown>;
}

export interface AuditEntry {
  seq: number;
  at: string;
  actor: { kind: 'agent' | 'person' | 'system'; id: string; name: string };
  action: string;
  caseId?: string;
  detail: string;
  system?: 'Odoo' | 'Supplier portal' | 'AP mailbox' | 'Dock scanner' | 'Screening';
  records?: OdooRef[];
}

export interface AgentRun {
  agentId: AgentId;
  at: string;
  looked: number;
  doneByAgent: number;
  raised: number;
  skipped: number;
  note: string;
}

export interface LiveState {
  version: 1;
  nextCaseNo: number;
  nextSeq: number;
  paused: boolean;
  cases: LiveCase[];
  audit: AuditEntry[];
  runs: AgentRun[];
  /** Bills on hold by a person's decision; the payment run leaves them out. */
  heldBillIds: number[];
  /** Fixture items already picked up (portal submissions, dock scans, mailbox invoices, bank requests). */
  consumed: string[];
}
