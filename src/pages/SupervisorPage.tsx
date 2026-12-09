import React, { useEffect, useMemo, useState } from 'react';
import { findPerson } from '../data/workspacePeople';
import { Activity, AlertTriangle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import {
  FLOWS,
  SUPERVISOR_INCIDENTS,
  SUPERVISOR_RULES,
} from '../data/mockData';
import { Department, DigitalEmployeeRecord, OperationalCase, ProposalDecision } from '../types/console';
import { ROLES_BY_ID } from '../data/access/roles';
import { holdersOf } from '../access/can';
import { actingRoleOf } from '../access/decision';
import { PEOPLE } from '../data/mockData';
import { caseScreenState } from '../utils/caseView';
import { formatProcessLabel, pluralize } from '../utils/format';

interface SupervisorPageProps {
  cycleRan: boolean;
  emergencyStop: boolean;
  proposalDecisions: ProposalDecision[];
  tourTargetId?: string;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
  /** Access spec section 10.3 a: each incident is an `agent-incident` case, decided on the case page. */
  cases: readonly OperationalCase[];
  onOpenCase: (caseId: string) => void;
}

/** "With Claire Bennett (Controller)": who the incident case waits on now, or its state once decided. */
function incidentCaseLine(c: OperationalCase): string {
  const roleId = c.status === 'Needs a person' ? actingRoleOf(c) : null;
  if (!roleId) return caseScreenState(c, { people: PEOPLE }).text;
  const names = holdersOf(roleId)
    .map((id) => findPerson(id)?.name)
    .filter((n): n is string => Boolean(n));
  return `With ${names.length ? `${names.join(', ')} (${ROLES_BY_ID[roleId].name})` : ROLES_BY_ID[roleId].name}`;
}

export const SupervisorPage: React.FC<SupervisorPageProps> = ({
  cycleRan,
  emergencyStop,
  proposalDecisions,
  tourTargetId,
  onOpenEmployeeProfile,
  cases,
  onOpenCase,
}) => {
  const [departmentFilter, setDepartmentFilter] = useState<DepartmentFilter>('All');

  useEffect(() => {
    if (tourTargetId === 'tour-supervisor-main') {
      setDepartmentFilter('All');
    }
  }, [tourTargetId]);

  const matchesProcess = (p: string) => p === 'source-to-pay';
  const matchesDept = (d: string) => departmentFilter === 'All' || d === departmentFilter;

  // Kiran 12: an incident is an agent-incident case of the open workspace; one without its case there is not shown.
  const activeIncidents = useMemo(() => {
    return SUPERVISOR_INCIDENTS.filter(
      (inc) => matchesProcess(inc.process) && matchesDept(inc.department) && cases.some((c) => c.id === inc.caseId)
    );
  }, [departmentFilter, cases]);

  const s2pEmployees = useMemo(
    () => FLOWS['source-to-pay'].activeEmployees.filter((e) => matchesDept(e.department)),
    [departmentFilter]
  );

  const designedEmployees = useMemo(
    () => FLOWS['source-to-pay'].designedEmployees.filter((d) => matchesDept(d.department)),
    [departmentFilter]
  );

  const filteredProposals = useMemo(
    () =>
      proposalDecisions.filter(
        (item) => matchesProcess(item.process) && matchesDept(item.department)
      ),
    [proposalDecisions, departmentFilter]
  );

  const filteredRules = useMemo(
    () =>
      SUPERVISOR_RULES.filter(
        (rule) => matchesProcess(rule.process) && matchesDept(rule.department)
      ),
    [departmentFilter]
  );

  // A department gets a chip only when a digital employee, rule or incident sits behind it.
  const departmentsWithData = useMemo(() => {
    const flow = FLOWS['source-to-pay'];
    return new Set<Department>([
      ...flow.activeEmployees.map((e) => e.department),
      ...flow.designedEmployees.map((d) => d.department),
      ...SUPERVISOR_RULES.filter((r) => matchesProcess(r.process)).map((r) => r.department),
      ...SUPERVISOR_INCIDENTS.filter((i) => matchesProcess(i.process)).map((i) => i.department),
    ]);
  }, []);

  const getEmployeeStatus = (emp: DigitalEmployeeRecord) => {
    if (emergencyStop) return 'Stopped';
    if (
      emp.id === 'emp-onboarding-assistant' &&
      activeIncidents.some((inc) => inc.id === 'inc-s2p-bank')
    ) {
      return 'Attention';
    }
    return 'Healthy';
  };

  const renderEmployeeCard = (emp: DigitalEmployeeRecord) => {
    const status = getEmployeeStatus(emp);
    const problem = status === 'Attention' || status === 'Stopped';
    const profileTarget = emp.profileId ?? emp.name;

    return (
      <article
        key={emp.id}
        className="p-4 wc-tile-blue flex flex-col justify-between gap-3 min-w-0"
      >
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onOpenEmployeeProfile(profileTarget)}
                className="font-display text-[20px] font-medium wc-wrap-anywhere text-left hover:underline underline-offset-4 cursor-pointer"
              >
                {emp.name}
              </button>
            </div>
            <span className="wc-badge shrink-0">
              <span className={`wc-dot ${problem ? 'wc-dot-brick' : 'wc-dot-sage'}`} />
              <span>{status}</span>
            </span>
          </div>
          <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {emp.department}
            {` · Runs under ${ROLES_BY_ID[emp.runsUnderRoleId].name}`}
          </div>
          <p className="text-[15px] leading-relaxed wc-wrap-anywhere">{emp.healthNote}</p>
        </div>

        <div className="pt-2 flex items-center justify-between gap-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
          <span className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {emp.role}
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
  };

  const totalEmployeesShown = s2pEmployees.length;

  return (
    <div id="supervisor-region" className="space-y-5">
      {/* Secondary Department Filter Chip Row */}
      <section className="wc-card px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <DepartmentFilterRow
          value={departmentFilter}
          onChange={setDepartmentFilter}
          available={departmentsWithData}
        />
        <span className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
          {pluralize(totalEmployeesShown, 'live digital employee')} ·{' '}
          {pluralize(designedEmployees.length, 'designed role')} ·{' '}
          {pluralize(filteredRules.length, 'rule')}
        </span>
      </section>

      {/* Incident Banner (Spotlighted by Tour Stop 9) */}
      <section data-tour="tour-supervisor-main" className="wc-card p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            {activeIncidents.length > 0 ? (
              <AlertTriangle size={18} style={{ color: 'var(--wc-navy)' }} className="mt-1 shrink-0" />
            ) : (
              <CheckCircle2 size={18} className="mt-1 shrink-0" />
            )}
            <div className="min-w-0">
              <h2
                className="font-display text-[20px] font-medium wc-wrap-anywhere"
                style={{ color: 'var(--wc-navy)' }}
              >
                {activeIncidents.length > 0
                  ? `${pluralize(activeIncidents.length, 'supervisor incident')} open`
                  : 'No incidents open'}
              </h2>
              {activeIncidents.length === 0 && (
                <p className="text-[15px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                  Supervisor checks report normal health for the selected scope.
                </p>
              )}
            </div>
          </div>
          <span className="wc-badge shrink-0">
            <span className={`wc-dot ${activeIncidents.length > 0 ? 'wc-dot-brick' : 'wc-dot-sage'}`} />
            <span>{cycleRan ? 'Cycle checked · Monitored by Supervisor' : 'Monitored by Supervisor'}</span>
          </span>
        </div>

        {activeIncidents.length > 0 && (
          <div className="space-y-2 pt-1">
            {activeIncidents.map((inc) => (
              <div
                key={inc.id}
                className="p-3.5 wc-control flex flex-wrap items-start justify-between gap-3"
                style={{
                  backgroundColor: 'var(--wc-surface-subtle)',
                  border: '1px solid var(--wc-border)',
                }}
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {formatProcessLabel(inc.process)} · {inc.department} · Owner: {inc.owner}
                  </div>
                  <div className="text-[15px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy)' }}>
                    {inc.title}
                  </div>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy)' }}>
                    {inc.detail}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="wc-badge">
                    <span className={`wc-dot ${inc.severity === 'High' ? 'wc-dot-brick' : 'wc-dot-tan'}`} />
                    <span>{inc.severity}</span>
                  </span>
                  {(() => {
                    const incidentCase = inc.caseId ? cases.find((c) => c.id === inc.caseId) : undefined;
                    if (!incidentCase) return null;
                    return (
                      <a
                        href={`#/cases/${encodeURIComponent(incidentCase.id)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenCase(incidentCase.id);
                        }}
                        className="wc-chip wc-chip-primary hover:underline underline-offset-4"
                      >
                        {incidentCase.id} · {incidentCaseLine(incidentCase)}
                      </a>
                    );
                  })()}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Health Card per Digital Employee (grouped under process headings when All processes) */}
      <section className="wc-card p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-[20px] font-medium">Health per digital employee</h3>
          <Activity size={18} />
        </div>

        {totalEmployeesShown === 0 ? (
          <div
            className="p-5 text-[15px] wc-control"
            style={{
              backgroundColor: 'transparent',
              border: '1px dashed var(--wc-border-dashed)',
              color: 'var(--wc-navy-muted)',
            }}
          >
            No digital employees match the selected department filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {s2pEmployees.map(renderEmployeeCard)}
          </div>
        )}
      </section>

      {/* Designed Digital Employees Roster */}
      <section className="wc-card p-6 space-y-4">
        <div className="min-w-0">
          <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">
            Designed roster (not onboarded yet)
          </h3>
          <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Scoped Source to Pay digital employees awaiting build and governance approval.
          </p>
        </div>

        {designedEmployees.length === 0 ? (
          <div
            className="p-5 text-[15px] wc-control"
            style={{
              backgroundColor: 'transparent',
              border: '1px dashed var(--wc-border-dashed)',
              color: 'var(--wc-navy-muted)',
            }}
          >
            No designed digital employees match the selected process and department filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {designedEmployees.map((des) => {
              const profileTarget = des.profileId ?? des.name;
              return (
                <article
                  key={des.id}
                  className="p-4 wc-control flex flex-col justify-between gap-3 min-w-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1.5px dashed var(--wc-border-dashed)',
                  }}
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeProfile(profileTarget)}
                        className="font-display text-[20px] font-medium wc-wrap-anywhere text-left hover:underline underline-offset-4 cursor-pointer"
                        style={{ color: 'var(--wc-navy)' }}
                      >
                        {des.name}
                      </button>
                      <span
                        className="wc-badge shrink-0"
                        style={{
                          border: '1px dashed var(--wc-border-dashed)',
                          color: 'var(--wc-navy-muted)',
                          fontWeight: 400,
                        }}
                      >
                        Designed
                      </span>
                    </div>
                    <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      {formatProcessLabel(des.flowId)} · {des.department}
                      {` · Runs under ${ROLES_BY_ID[des.runsUnderRoleId].name}`}
                    </div>
                    <p className="text-[15px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      {des.plannedJob}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
                    <span className="text-[13px] truncate" style={{ color: 'var(--wc-navy-muted)' }} title={des.projectedNote}>
                      {des.role}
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
        )}
      </section>

      {/* Supervisor audit trail: What people decided on its proposals */}
      <section className="wc-card p-6 space-y-4">
        <div className="min-w-0">
          <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">
            Supervisor audit trail · What people decided on its proposals
          </h3>
          <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Tracks whether humans approved, adjusted, or rejected digital employee proposals.
          </p>
        </div>

        {filteredProposals.length === 0 ? (
          <div
            className="p-5 text-[15px] wc-control"
            style={{
              backgroundColor: 'transparent',
              border: '1px dashed var(--wc-border-dashed)',
              color: 'var(--wc-navy-muted)',
            }}
          >
            No proposal decisions match the selected process and department filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredProposals.map((item) => (
              <div
                key={item.id}
                className="wc-tile-cream p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeProfile(item.employeeName)}
                      className="font-medium underline underline-offset-4 cursor-pointer"
                      style={{ color: 'var(--wc-navy)' }}
                    >
                      {item.employeeName}
                    </button>{' '}
                    · {formatProcessLabel(item.process)} ·{' '}
                    {item.department} · {item.time} · Decided by {item.person}
                  </div>
                  <div className="text-[15px] font-medium wc-wrap-anywhere">{item.proposal}</div>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {item.reason}
                  </div>
                </div>
                <span className="wc-badge shrink-0">
                  <span
                    className={`wc-dot ${
                      item.decision === 'Approved'
                        ? 'wc-dot-sage'
                        : item.decision === 'Rejected'
                          ? 'wc-dot-brick'
                          : 'wc-dot-tan'
                    }`}
                  />
                  <span>{item.decision}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rules table */}
      <section className="wc-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-[20px] font-medium">Supervisor rules</h3>
          <DepartmentFilterRow
          value={departmentFilter}
          onChange={setDepartmentFilter}
          available={departmentsWithData}
        />
        </div>
        <div className="wc-table-wrap">
          <table className="wc-table">
            <thead>
              <tr>
                <th className="py-2.5 pr-4 wc-sticky-col min-w-[110px]">Code</th>
                <th className="py-2.5 pr-4 min-w-[130px]">Process</th>
                <th className="py-2.5 pr-4 min-w-[120px]">Department</th>
                <th className="py-2.5 pr-4 min-w-[240px]">Condition</th>
                <th className="py-2.5 pr-4 min-w-[240px]">Action</th>
                <th className="py-2.5 pr-4 min-w-[150px]">Owner</th>
                <th className="py-2.5 min-w-[140px] text-right">State</th>
              </tr>
            </thead>
            <tbody>
              {filteredRules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    No supervisor rules match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredRules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="py-3 pr-4 font-medium tabular-nums wc-sticky-col min-w-[110px] whitespace-nowrap">
                      {rule.code}
                    </td>
                    <td className="py-3 pr-4 min-w-[130px] whitespace-nowrap">{rule.flow}</td>
                    <td className="py-3 pr-4 min-w-[120px] whitespace-nowrap">{rule.department}</td>
                    <td className="py-3 pr-4 min-w-[240px] max-w-[300px]" title={rule.condition}>
                      <div className="line-clamp-2">{rule.condition}</div>
                    </td>
                    <td className="py-3 pr-4 min-w-[240px] max-w-[300px]" title={rule.action}>
                      <div className="line-clamp-2">{rule.action}</div>
                    </td>
                    <td className="py-3 pr-4 min-w-[150px]">{rule.owner}</td>
                    <td className="py-3 min-w-[140px] text-right whitespace-nowrap">
                      <span className="wc-badge">
                        <span className="wc-dot wc-dot-sage" />
                        <span>{rule.state}</span>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
