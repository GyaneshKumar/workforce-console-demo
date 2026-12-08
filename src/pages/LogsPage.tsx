import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, ShieldCheck } from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import type { ChainedLogEntry, OperationalCase } from '../types/console';
import type { AccessPerson } from '../access/can';
import { canVerifyLog, logRowsVisibleTo } from '../access/logView';
import { verifyStoredLedger, type LedgerVerification } from '../audit/ledgerStore';
import { pluralize } from '../utils/format';

interface LogsPageProps {
  /** K7: the signed-in person; rows are filtered by can(person, 'log.view', entry). */
  currentUser: AccessPerson;
  /** K7: the chained log (useLedger), oldest first. */
  entries: readonly ChainedLogEntry[];
  /** K7: the cases, so an entry about a case shows exactly when the case may be viewed. */
  cases: readonly OperationalCase[];
  tourTargetId?: string;
}

export const LogsPage: React.FC<LogsPageProps> = ({
  currentUser,
  entries,
  cases,
  tourTargetId,
}) => {
  const [tab, setTab] = useState<'Activity' | 'Change history'>('Activity');
  const [departmentFilter, setDepartmentFilter] = useState<DepartmentFilter>('All');
  const [actorFilter, setActorFilter] = useState<string>('All actors');
  const [search, setSearch] = useState<string>('');
  const [verification, setVerification] = useState<LedgerVerification | null>(null);
  const verifyAccess = canVerifyLog(currentUser);

  // K7: the rows this person may see, newest first, each with its date (I9).
  const sourceEntries = useMemo(() => logRowsVisibleTo(currentUser, entries, cases), [currentUser, entries, cases]);

  const filteredEntries = useMemo(() => {
    return sourceEntries
      .filter((e) => e.tab === tab)
      .filter((e) => e.process === 'source-to-pay')
      .filter((e) => (departmentFilter === 'All' ? true : e.department === departmentFilter))
      .filter((e) => (actorFilter === 'All actors' ? true : e.actorType === actorFilter))
      .filter((e) =>
        search.trim()
          ? `${e.actor} ${e.event} ${e.outcome} ${e.flow}`.toLowerCase().includes(search.toLowerCase())
          : true
      );
  }, [sourceEntries, tab, departmentFilter, actorFilter, search]);

  const handleExport = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        departmentFilter,
        tab,
        logIntact: verification ? verification.ok : null,
        entries: filteredEntries,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workforce-console-${tab.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const highlightStyle =
    tourTargetId === 'logs-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="logs-region" style={highlightStyle} className="space-y-5">
      {/* Header + Log intact check + Export */}
      <section className="wc-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {verification && (
            <div className="wc-badge px-3.5 py-2 gap-2" role="status">
              <span className={`wc-dot ${verification.ok ? 'wc-dot-sage' : 'wc-dot-brick'}`} aria-hidden="true" />
              <CheckCircle2 size={16} className="shrink-0" />
              <span className="whitespace-normal">{verification.report}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              void verifyStoredLedger().then(setVerification);
            }}
            disabled={!verifyAccess.allowed}
            title={verifyAccess.allowed ? undefined : verifyAccess.reason}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <ShieldCheck size={18} />
            <span>Verify chain</span>
          </button>
        </div>

        {!verifyAccess.allowed && (
          <p className="w-full text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {verifyAccess.reason}
          </p>
        )}
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer"
        >
          <Download size={18} />
          <span>Export JSON</span>
        </button>
      </section>

      {/* Tabs, Secondary Department Filter, Actor/Search Controls, Table */}
      <section className="wc-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex p-1 wc-control gap-1"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
          >
            {(['Activity', 'Change history'] as const).map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className="px-4 py-1.5 text-[13px] font-medium wc-control cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {t}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter by actor type"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="px-3 py-2 text-[13px] font-medium wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            >
              <option value="All actors">All actors</option>
              <option value="Digital">Digital</option>
              <option value="Person">Person</option>
              <option value="System">System</option>
            </select>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search logs..."
              className="w-full sm:w-56 min-w-0 px-3 py-2 text-[13px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </div>
        </div>

        {/* Secondary Department filter chip row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <DepartmentFilterRow value={departmentFilter} onChange={setDepartmentFilter} />
          <span className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
            {pluralize(filteredEntries.length, 'entry', 'entries')}
          </span>
        </div>

        <div className="wc-table-wrap">
          <table className="wc-table">
            <thead>
              <tr>
                <th className="py-2.5 pr-4 wc-sticky-col min-w-[110px]">Timestamp</th>
                <th className="py-2.5 pr-4 min-w-[130px]">Process</th>
                <th className="py-2.5 pr-4 min-w-[120px]">Department</th>
                <th className="py-2.5 pr-4 min-w-[180px]">Actor</th>
                <th className="py-2.5 pr-4 min-w-[240px]">Event</th>
                <th className="py-2.5 pr-4 min-w-[140px]">Outcome</th>
                <th className="py-2.5 min-w-[110px] text-right">Checksum</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    No log entries match the selected process, department, and search filters.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-3 pr-4 tabular-nums wc-sticky-col min-w-[110px] whitespace-nowrap">
                      {entry.dateLabel}
                    </td>
                    <td className="py-3 pr-4 min-w-[130px] whitespace-nowrap">{entry.flow}</td>
                    <td className="py-3 pr-4 min-w-[120px] whitespace-nowrap">{entry.department}</td>
                    <td className="py-3 pr-4 font-medium min-w-[180px] whitespace-nowrap">
                      {entry.actorLabel}
                    </td>
                    <td className="py-3 pr-4 min-w-[240px] max-w-[360px]">
                      <div className="line-clamp-2" title={entry.event}>
                        {entry.event}
                      </div>
                    </td>
                    <td className="py-3 pr-4 min-w-[140px] whitespace-nowrap">
                      <span className="wc-badge">
                        <span
                          className={`wc-dot ${
                            entry.outcome === 'Escalated' || entry.outcome === 'Sent back' || entry.outcome === 'Returned' ? 'wc-dot-tan' : 'wc-dot-sage'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{entry.outcome}</span>
                      </span>
                    </td>
                    <td className="py-3 min-w-[110px] text-right tabular-nums whitespace-nowrap" style={{ color: 'var(--wc-navy-muted)' }}>
                      {entry.checksum}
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
