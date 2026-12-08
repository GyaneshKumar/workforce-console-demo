import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import { FLOWS, PEOPLE } from '../data/mockData';
import { formatProcessLabel } from '../utils/format';
import type { AccessPerson } from '../access/can';
import type { Stops, StopTarget } from '../access/stops';
import { StopControl } from '../components/governance/StopControl';
import { describeAccess } from '../access/describe';

interface GovernancePageProps {
  currentUser: AccessPerson;
  /** K8: what is stopped, at each level. */
  stops: Stops;
  /** K8: stop or resume; returns why it was refused, or null. */
  onStopControl: (target: StopTarget, on: boolean, reason: string, confirmation: string) => string | null;
  canAccessIntegrations?: boolean;
  onOpenIntegrationsAccess?: () => void;
  tourTargetId?: string;
}

export const GovernancePage: React.FC<GovernancePageProps> = ({
  currentUser,
  stops,
  onStopControl,
  canAccessIntegrations = false,
  onOpenIntegrationsAccess,
  tourTargetId,
}) => {
  const [departmentFilter, setDepartmentFilter] = useState<DepartmentFilter>('All');

  const allActiveEmployees = FLOWS['source-to-pay'].activeEmployees;

  const filteredEmployees = useMemo(() => {
    return allActiveEmployees.filter(
      (emp) => departmentFilter === 'All' || emp.department === departmentFilter
    );
  }, [allActiveEmployees, departmentFilter]);

  const highlightStyle =
    tourTargetId === 'governance-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="governance-region" style={highlightStyle} className="space-y-5">
      {/* K8: stop control at three levels (R12) */}
      <StopControl
        person={currentUser}
        stops={stops}
        processId="source-to-pay"
        employees={allActiveEmployees}
        onRequest={onStopControl}
      />

      {/* Limits table (filters by process + department) */}
      <section className="wc-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">Limits</h3>
            <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Bounded authority per digital employee enforced by Supervisor before any write.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <DepartmentFilterRow value={departmentFilter} onChange={setDepartmentFilter} />
            <ShieldCheck size={18} className="shrink-0" />
          </div>
        </div>

        <div className="wc-table-wrap">
          <table className="wc-table">
            <thead>
              <tr>
                <th className="py-2.5 pr-4 wc-sticky-col min-w-[180px]">Digital employee</th>
                <th className="py-2.5 pr-4 min-w-[130px]">Process</th>
                <th className="py-2.5 pr-4 min-w-[120px]">Department</th>
                <th className="py-2.5 pr-4 min-w-[170px]">Autonomy</th>
                <th className="py-2.5 pr-4 min-w-[240px]">Operating limit</th>
                <th className="py-2.5 min-w-[240px]">Escalation threshold</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    No digital employee limits match the selected process and department.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="py-3 pr-4 font-medium wc-sticky-col min-w-[180px] whitespace-nowrap">
                      {emp.name}
                    </td>
                    <td className="py-3 pr-4 min-w-[130px] whitespace-nowrap">
                      {formatProcessLabel(emp.process)}
                    </td>
                    <td className="py-3 pr-4 min-w-[120px] whitespace-nowrap">{emp.department}</td>
                    <td className="py-3 pr-4 min-w-[170px] whitespace-nowrap">
                      {emp.autonomy === 'Acts within its limits' ? (
                        <span className="wc-badge">
                          <span className="wc-dot wc-dot-sage" />
                          <span>{emp.autonomy}</span>
                        </span>
                      ) : (
                        <span className="wc-badge-data">{emp.autonomy}</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 min-w-[240px] max-w-[300px]" title={emp.dailyLimit}>
                      <div className="line-clamp-2">{emp.dailyLimit}</div>
                    </td>
                    <td className="py-3 min-w-[240px] max-w-[300px]" title={emp.escalationThreshold}>
                      <div className="line-clamp-2">{emp.escalationThreshold}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          Tool access for each digital employee is managed in{' '}
          {canAccessIntegrations && onOpenIntegrationsAccess ? (
            <button
              type="button"
              onClick={onOpenIntegrationsAccess}
              className="underline font-medium cursor-pointer"
              style={{ color: 'var(--wc-navy)' }}
            >
              Integrations &gt; Access
            </button>
          ) : (
            <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>
              Integrations &gt; Access
            </span>
          )}
          .
        </p>
      </section>

      {/* People and access table (stays global) */}
      <section className="wc-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">People and access</h3>
            <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Named people accountable for sign-off, administration, engineering delivery, and audit.
            </p>
          </div>
          <span
            className="px-2.5 py-0.5 text-[13px] font-medium wc-control shrink-0 max-w-full wc-wrap-anywhere"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid var(--wc-border)',
              color: 'var(--wc-navy-muted)',
            }}
          >
            Applies to all of Source to Pay
          </span>
        </div>

        <div className="wc-table-wrap">
          <table className="wc-table">
            <thead>
              <tr>
                <th className="py-2.5 pr-4 wc-sticky-col min-w-[180px]">Person</th>
                <th className="py-2.5 pr-4 min-w-[160px]">Role</th>
                <th className="py-2.5 pr-4 min-w-[240px]">Scope</th>
                <th className="py-2.5 pr-4 min-w-[240px]">Permissions</th>
                <th className="py-2.5 min-w-[120px] text-right">Last active</th>
              </tr>
            </thead>
            <tbody>
              {PEOPLE.map((person) => {
                const access = describeAccess(person);
                return (
                <tr key={person.id}>
                  <td className="py-3 pr-4 font-medium wc-sticky-col min-w-[180px] whitespace-nowrap">
                    {person.name}
                  </td>
                  <td className="py-3 pr-4 min-w-[160px]">{access.roleNames}</td>
                  <td className="py-3 pr-4 min-w-[240px] max-w-[300px]" title={access.sentences.sees}>
                    <div className="line-clamp-2">{access.sentences.sees}</div>
                  </td>
                  <td className="py-3 pr-4 min-w-[240px] max-w-[300px]" title={access.sentences.permissions}>
                    <div className="line-clamp-2">{access.sentences.permissions}</div>
                  </td>
                  <td className="py-3 min-w-[120px] text-right tabular-nums whitespace-nowrap" style={{ color: 'var(--wc-navy-muted)' }}>
                    {person.lastActive}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
