import { digitalRaiser, seedCase } from '../data/s2pCases';
import { catalogueEntry, workingAssignments, type SetupState } from '../data/setupData';
import type { OperationalCase } from '../types/console';

/**
 * K19 (Kiran 11.2): the new organisation's own rehearsal data. The stage 8 dry run runs the
 * working digital employees, proposes only, on last month's invoices from the opening snapshot
 * agreed in stage 4. Each proposal is a case with `rehearsal: true`: it never reaches an Inbox,
 * a badge or a figure, and go-live closes it (`closeRehearsal`).
 *
 * [decide] The specs name no count for the dry run's proposals; Kiran's example line says 23.
 * The dry run proposes on 23 May invoices, shared in turn among the digital employees that ran.
 */
export const DRY_RUN_INVOICE_COUNT = 23;

const DRY_RUN_DATE = '2026-06-10';

/** The rehearsal cases the dry run makes; none when no digital employee ran (all paused). */
export function dryRunRehearsalCases(state: SetupState): OperationalCase[] {
  const working = workingAssignments(state);
  if (working.length === 0) return [];
  return Array.from({ length: DRY_RUN_INVOICE_COUNT }, (_, i) => {
    const assignment = working[i % working.length];
    const name = catalogueEntry(assignment.employeeId)?.name ?? assignment.employeeId;
    const n = String(i + 1).padStart(2, '0');
    const record = seedCase({
      id: `RHS-00${n}`,
      title: `Dry run proposal on May invoice ${n}`,
      caseType: 'invoice-match-exception',
      stage: 'invoice',
      stageLine: 'Invoice · dry run on May invoices',
      department: 'Accounts payable',
      raisedBy: digitalRaiser(assignment.employeeId),
      raisedByLabel: name,
      raisedAt: `${DRY_RUN_DATE}T10:${n}`,
      status: 'In progress',
      severity: 'Low',
      needsDecision: false,
      decidesText: 'No one: proposes only, compared with what people did',
      businessDeadline: null,
      summary: `${name} proposed on a May invoice from the opening snapshot. Nothing was written to the ERP.`,
      proposedAction: 'Proposal only, compared with what people did.',
      listed: false,
    });
    return { ...record, rehearsal: true };
  });
}
