import React, { createContext, useContext } from 'react';
import { modeView } from '../data/digitalEmployeeSteps';
import type { DigitalEmployeeMode } from '../types/console';
import { workspaceMode, type EnablementSetup } from '../workspace/enabledEmployees';

/**
 * QA item 3: the open workspace's enablement records, so every mode on screen follows a resume
 * ("proposes only") from `workspaceMode`. The App provides it around every page.
 */
export const EnablementModeContext = createContext<EnablementSetup | undefined>(undefined);

/**
 * Iris, 9 Dec, point 6: one mode chip per digital employee, then a separate line for what always
 * goes to a person. Every screen that shows a mode renders it through this, from `modeView`.
 */
export const EmployeeMode: React.FC<{
  employeeId: string;
  mode: DigitalEmployeeMode;
  /** The workspace assignment's own record of what it acts on alone. */
  actsWithinLimitsFor?: readonly string[];
  /** Overrides the chip, e.g. "Stopped" while an emergency stop holds. */
  chipText?: string;
  /** Designed, not live: "Would start in: Proposes only", then "Would always go to a person: ...". */
  designed?: boolean;
  className?: string;
}> = ({ employeeId, mode, actsWithinLimitsFor, chipText, designed, className }) => {
  const setup = useContext(EnablementModeContext);
  const m = designed ? { mode, actsWithinLimitsFor } : workspaceMode(setup, employeeId, { mode, actsWithinLimitsFor });
  const v = modeView(employeeId, m.mode, m.actsWithinLimitsFor, { designed });
  return (
    <span className={`inline-flex flex-col items-start gap-1 min-w-0 ${className ?? ''}`} data-testid="employee-mode">
      <span className={`wc-chip ${chipText ? 'wc-chip-bad' : v.chip === 'Acts within limits' ? 'wc-chip-primary' : 'wc-chip-neutral'}`}>{chipText ?? v.chipText}</span>
      <span className="text-[12.5px] leading-snug font-normal wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
        {v.line}
      </span>
    </span>
  );
};
