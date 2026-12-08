import React, { useMemo, useState } from 'react';
import { OctagonAlert, ShieldCheck } from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import { FLOWS, PEOPLE } from '../data/mockData';
import { formatProcessLabel } from '../utils/format';
import type { AccessDecision } from '../access/can';
import { describeAccess } from '../access/describe';

interface GovernancePageProps {
  emergencyStop: boolean;
  onToggleEmergencyStop: () => void;
  /** From can(person, 'stop.all'): the switch is disabled with this reason when not allowed. */
  stopAccess: AccessDecision;
  canAccessIntegrations?: boolean;
  onOpenIntegrationsAccess?: () => void;
  tourTargetId?: string;
}

export const GovernancePage: React.FC<GovernancePageProps> = ({
  emergencyStop,
  onToggleEmergencyStop,
  stopAccess,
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
      {/* Stop every digital employee switch (stays global) */}
      <section
        className={`p-6 flex flex-wrap items-center justify-between gap-4 ${
          emergencyStop ? 'wc-banner-brick' : 'wc-card'
        }`}
      >
        <div className="flex items-start gap-3 max-w-2xl min-w-0 flex-1">
          <div
            className="w-10 h-10 wc-control flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'transparent',
              border: emergencyStop ? '1px solid var(--wc-primary)' : '1px solid var(--wc-border)',
              color: 'var(--wc-navy)',
            }}
          >
            <OctagonAlert size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">Stop every digital employee</h2>
              <span
                className="px-2.5 py-0.5 text-[13px] font-medium wc-control max-w-full wc-wrap-anywhere"
                style={{
                  backgroundColor: 'transparent',
                  border: '1px solid var(--wc-border)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                Applies to all of Source to Pay
              </span>
            </div>
            <p className="text-[15px] mt-1 leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Immediately halts automated runs and auto-releases across Source to Pay. People retain full manual read and approval access.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={emergencyStop}
          onClick={onToggleEmergencyStop}
          disabled={!stopAccess.allowed}
          title={stopAccess.allowed ? undefined : stopAccess.reason}
          aria-describedby={stopAccess.allowed ? undefined : 'governance-stop-reason'}
          className="inline-flex items-center gap-3 px-4 py-2.5 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0 disabled:opacity-55 disabled:cursor-not-allowed"
          style={{
            borderColor: emergencyStop ? 'var(--wc-primary)' : 'var(--wc-border-strong)',
            color: 'var(--wc-navy)',
          }}
        >
          {emergencyStop && <span className="wc-dot wc-dot-brick" aria-hidden="true" />}
          <span>{emergencyStop ? 'Stopped — Resume workforce' : 'Stop every digital employee'}</span>
          <span
            className="w-10 h-5 rounded-full p-0.5 flex items-center transition-colors"
            style={{
              backgroundColor: emergencyStop ? 'var(--wc-primary)' : 'var(--wc-border-strong)',
              justifyContent: emergencyStop ? 'flex-end' : 'flex-start',
            }}
          >
            <span
              className="w-4 h-4 rounded-full"
              style={{ backgroundColor: 'var(--wc-card)' }}
            />
          </span>
        </button>
        {!stopAccess.allowed && (
          <p id="governance-stop-reason" className="w-full text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {stopAccess.reason}
          </p>
        )}
      </section>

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
