import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, ShieldCheck } from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import { buildAuditLog } from '../data/auditLog';
import { verifyChain, type ChainCheck } from '../utils/auditChain';
import { LogEntry } from '../types/console';
import { pluralize } from '../utils/format';

interface LogsPageProps {
  cycleRan: boolean;
  extraLogs?: LogEntry[];
  tourTargetId?: string;
}

export const LogsPage: React.FC<LogsPageProps> = ({
  cycleRan,
  extraLogs,
  tourTargetId,
}) => {
  const [tab, setTab] = useState<'Activity' | 'Change history'>('Activity');
  const [departmentFilter, setDepartmentFilter] = useState<DepartmentFilter>('All');
  const [actorFilter, setActorFilter] = useState<string>('All actors');
  const [search, setSearch] = useState<string>('');
  // The whole log as one SHA-256 chain, oldest first; shown newest first.
  const chain = useMemo(() => buildAuditLog(cycleRan, extraLogs ?? []), [cycleRan, extraLogs]);
  const [check, setCheck] = useState<{ result: ChainCheck; when: string }>(() => ({
    result: verifyChain(chain),
    when: 'at page load',
  }));
  const liveCheck = check.result.count === chain.length ? check.result : verifyChain(chain);
  const sourceEntries = useMemo(() => [...chain].reverse(), [chain]);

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
        logIntact: liveCheck.intact,
        chainMethod: 'SHA-256 over the previous entry hash followed by the entry fields, oldest first; the first entry follows 64 zeros',
        chainHead: liveCheck.intact ? liveCheck.head : null,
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
          <div className="wc-badge px-3.5 py-2 gap-2" role="status">
            <span className={`wc-dot ${liveCheck.intact ? 'wc-dot-sage' : 'wc-dot-brick'}`} aria-hidden="true" />
            <CheckCircle2 size={16} className="shrink-0" />
            <span>
              {liveCheck.intact
                ? `Log intact · ${pluralize(liveCheck.count, 'entry', 'entries')} chained · verified ${check.when}`
                : `Chain broken at ${liveCheck.brokenAt}`}
            </span>
          </div>
          {liveCheck.intact && (
            <span className="text-[12.5px] tabular-nums" style={{ color: 'var(--wc-navy-muted)' }} title={liveCheck.head}>
              Chain head {liveCheck.head.slice(0, 16)}…
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              setCheck({
                result: verifyChain(chain),
                when: `at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <ShieldCheck size={18} />
            <span>Verify chain</span>
          </button>
        </div>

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
                <th className="py-2.5 min-w-[130px] text-right">Hash (SHA-256)</th>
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
                      {entry.timestamp}
                    </td>
                    <td className="py-3 pr-4 min-w-[130px] whitespace-nowrap">{entry.flow}</td>
                    <td className="py-3 pr-4 min-w-[120px] whitespace-nowrap">{entry.department}</td>
                    <td className="py-3 pr-4 font-medium min-w-[180px] whitespace-nowrap">
                      {entry.actor} ({entry.actorRole ?? entry.actorType})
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
                            entry.outcome === 'Blocked' ? 'wc-dot-brick' : entry.outcome === 'Escalated' || entry.outcome === 'Sent back' || entry.outcome === 'Returned' ? 'wc-dot-tan' : 'wc-dot-sage'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{entry.outcome}</span>
                      </span>
                    </td>
                    <td className="py-3 min-w-[130px] text-right tabular-nums whitespace-nowrap font-mono text-[12px]" style={{ color: 'var(--wc-navy-muted)' }} title={`${entry.hash}\nprevious ${entry.prevHash}`}>
                      {entry.hash.slice(0, 12)}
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
