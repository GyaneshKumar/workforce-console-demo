import React from 'react';
import { EmployeeMode } from '../components/EmployeeMode';
import { ArrowUpRight, Bot, ShieldAlert } from 'lucide-react';
import { FLOWS } from '../data/mockData';
import { ROLES_BY_ID } from '../data/access/roles';
import { DESIGNED_NOT_LIVE } from '../access/agentAccess';
import { employeeListsFor } from '../domain/switchOn';
import { getDigitalEmployeeProfile, getDigitalEmployeeProfileByTitle, sendsToPeopleLine } from '../data/employeeRoster';
import { S2P_STORY } from '../data/s2pStory';
import { FlowId, OperationalCase } from '../types/console';
import { EnableSwitch, type EnablementControl } from '../components/governance/EnableSwitch';
import { TOUR_DISABLE, TOUR_ENABLE_SWITCH_TARGET } from '../workspace/enabledEmployees';
import { isEnabledIn, notEnabledForLabel, PAUSED_WAS_DISABLED } from '../data/setup/enablement';
import { pausedAssignments } from '../workspace/enabledEmployees';

interface DigitalEmployeesPageProps {
  flowId: FlowId;
  cycleRan: boolean;
  emergencyStop: boolean;
  /** K8: digital employees stopped one by one on Governance. */
  stoppedEmployeeIds?: string[];
  tourTargetId?: string;
  /** D3: the three switched on in Demo controls are listed as live while their cases are in this list. */
  cases: readonly OperationalCase[];
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
  /** Access spec section 14: the "Enabled for Norvik" switch on each card. */
  enablement?: EnablementControl;
}

export const DigitalEmployeesPage: React.FC<DigitalEmployeesPageProps> = ({
  flowId,
  cycleRan,
  emergencyStop,
  stoppedEmployeeIds = [],
  tourTargetId,
  cases,
  onOpenEmployeeProfile,
  enablement,
}) => {
  const lists = employeeListsFor(cases);
  const flow = { ...FLOWS[flowId], activeEmployees: lists.live, designedEmployees: lists.designed };

  // Access spec section 14.3: disabled for the organisation, or paused since, it does not work today.
  const offFor = (id: string): string | null => {
    if (!enablement) return null;
    if (!isEnabledIn(enablement.state.setup, id)) return notEnabledForLabel();
    return pausedAssignments(enablement.state.setup, id).length ? PAUSED_WAS_DISABLED : null;
  };
  const isStopped = (id: string) => emergencyStop || stoppedEmployeeIds.includes(id) || offFor(id) !== null;
  const workingTodayCount = flow.activeEmployees.filter((e) => !isStopped(e.id)).length;
  // QA: derived from the story's week, as Home shows it, not a per-row sum beside "proposes only".
  const releasedCount = S2P_STORY.weeklyInvoices.touchless;
  const sendsLine = (target: string) => sendsToPeopleLine(getDigitalEmployeeProfile(target) ?? getDigitalEmployeeProfileByTitle(target));
  const sentToPeopleCount = flow.activeEmployees.reduce(
    (sum, e) => sum + e.sentToPeopleAfterCycle,
    0
  );
  const failedRunsCount = 0;

  const highlightStyle =
    tourTargetId === 'employees-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="employees-region" data-tour="employees-region" style={highlightStyle} className="space-y-5">
      {/* Four KPI Tiles — neutral white with hairline borders */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="wc-card p-6 space-y-1.5 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Working today
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {workingTodayCount}
          </div>
          <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {flow.supervisorName === 'Supervisor'
              ? 'Overseen by the Supervisor'
              : `Overseen by ${flow.supervisorName}`}
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Released without a person
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {releasedCount}
          </div>
          <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Invoices matched this week, within tolerance
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Sent to people
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {sentToPeopleCount}
          </div>
          <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Escalated for review
          </div>
        </div>

        <div className="p-6 space-y-1.5 wc-card min-w-0">
          <div className="text-[13px] font-medium flex items-center gap-1.5" style={{ color: 'var(--wc-navy-muted)' }}>
            {failedRunsCount > 0 && <span className="wc-dot wc-dot-brick" />}
            <span>Failed runs</span>
          </div>
          <div
            className="font-display text-4xl font-medium tabular-nums"
            style={{ color: 'var(--wc-navy)' }}
          >
            {failedRunsCount}
          </div>
          <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Monitored by {flow.supervisorName}
          </div>
        </div>
      </section>

      {/* Working today rows */}
      <section className="wc-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">Working today</h2>
            <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Active digital employees on {flow.name}, overseen by{' '}
              {flow.supervisorName === 'Supervisor' ? 'the Supervisor' : flow.supervisorName}.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {flow.activeEmployees.map((emp) => {
            const runs = cycleRan ? emp.runsTodayAfterCycle : emp.runsTodayBase;
            const isFault = false;
            const rowStatus = offFor(emp.id) ?? (isStopped(emp.id) ? 'Stopped' : isFault ? 'Failed run' : emp.status);
            const profileTarget = emp.profileId ?? emp.name;
            return (
              <article
                key={emp.id}
                className="p-4 sm:p-5 wc-tile-blue grid grid-cols-1 lg:grid-cols-12 gap-4 items-center min-w-0"
              >
                <div className="lg:col-span-4 space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {isFault ? (
                      <ShieldAlert size={18} style={{ color: 'var(--wc-navy)' }} className="shrink-0" />
                    ) : (
                      <Bot size={18} className="shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeProfile(profileTarget)}
                      className="font-display text-[20px] font-medium wc-wrap-anywhere text-left hover:underline underline-offset-4 cursor-pointer"
                    >
                      {emp.name}
                    </button>
                    <span className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      · {emp.role}
                    </span>
                  </div>
                  <p className="text-[15px] leading-relaxed wc-wrap-anywhere">{emp.oneLineJob}</p>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    Runs under {ROLES_BY_ID[emp.runsUnderRoleId].name}
                  </div>
                  {sendsLine(profileTarget) && (
                    <p className="text-[13px] wc-wrap-anywhere" data-sends-to-people>
                      {sendsLine(profileTarget)}
                    </p>
                  )}
                </div>

                <div className="lg:col-span-2 min-w-0">
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Runs today
                  </div>
                  <div className="text-[15px] font-medium tabular-nums">{runs}</div>
                </div>

                <div className="lg:col-span-3 min-w-0">
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Work goes to
                  </div>
                  <div className="text-[15px] font-medium wc-wrap-anywhere">{emp.whoWorkGoesTo}</div>
                </div>

                <div className="lg:col-span-3 flex flex-wrap lg:flex-col items-start lg:items-end gap-2 min-w-0">
                  <span className="wc-badge shrink-0">
                    <span
                      className={`wc-dot ${rowStatus === 'Active' ? 'wc-dot-sage' : 'wc-dot-brick'}`}
                    />
                    <span>
                      {rowStatus}
                    </span>
                  </span>
                  <EmployeeMode employeeId={emp.id} mode={emp.mode} />
                </div>

                {/* The owner's "enable/disable button": its own strip across the card, never squeezed in a column. */}
                <div
                  className="lg:col-span-12 pt-3 flex flex-wrap items-start justify-between gap-3 min-w-0"
                  style={{ borderTop: '1px solid var(--wc-border)' }}
                >
                  {enablement ? (
                    <div className="flex-1 min-w-0" data-tour={emp.id === TOUR_DISABLE.employeeId ? TOUR_ENABLE_SWITCH_TARGET : undefined}>
                      <EnableSwitch control={enablement} employeeId={emp.id} layout="bar" />
                    </div>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenEmployeeProfile(profileTarget)}
                    className="inline-flex items-center gap-1 text-[13px] font-medium underline underline-offset-4 cursor-pointer shrink-0"
                    style={{ color: 'var(--wc-navy)' }}
                  >
                    <span>View profile</span>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Designed, not live */}
      <section className="wc-card p-5 sm:p-6 space-y-4">
        <div className="min-w-0">
          <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">{DESIGNED_NOT_LIVE}</h3>
          <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Scoped roles awaiting engineering build, governance approval, and supervisor sign-off.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {flow.designedEmployees.map((des) => {
            const profileTarget = des.profileId ?? des.name;
            return (
              <article
                key={des.id}
                className="p-5 wc-control flex flex-col justify-between gap-3 min-w-0"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1.5px dashed var(--wc-border-dashed)',
                }}
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeProfile(profileTarget)}
                      className="font-display text-[20px] font-medium wc-wrap-anywhere text-left hover:underline underline-offset-4 cursor-pointer"
                      style={{ color: 'var(--wc-navy)' }}
                    >
                      {des.name}
                    </button>
                    <span
                      className="px-2.5 py-0.5 text-[12px] font-medium rounded-full shrink-0"
                      style={{
                        backgroundColor: 'var(--wc-card)',
                        border: '1px dashed var(--wc-border-dashed)',
                        color: 'var(--wc-navy-muted)',
                      }}
                    >
                      {DESIGNED_NOT_LIVE}
                    </span>
                  </div>
                  <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {des.role} · {des.stageName}
                  </div>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    Runs under {ROLES_BY_ID[des.runsUnderRoleId].name}
                  </div>
                  <EmployeeMode employeeId={des.id} mode={des.mode} designed />
                  <p className="text-[15px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {des.plannedJob}
                  </p>
                  {sendsLine(profileTarget) && (
                    <p className="text-[13px] wc-wrap-anywhere" data-sends-to-people>
                      {sendsLine(profileTarget)}
                    </p>
                  )}
                  {enablement && <EnableSwitch control={enablement} employeeId={des.id} />}
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
                  <span className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {des.projectedNote}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenEmployeeProfile(profileTarget)}
                    className="inline-flex items-center gap-1 text-[13px] font-medium underline underline-offset-4 cursor-pointer shrink-0"
                    style={{ color: 'var(--wc-navy)' }}
                  >
                    <span>View profile</span>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
