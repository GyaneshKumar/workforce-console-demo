import React, { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { describeAccess } from '../access/describe';
import { LOG_ENTRIES_BASE, LOG_ENTRIES_POST_CYCLE } from '../data/mockData';
import { LogEntry, PersonProfile } from '../types/console';
import { clockTime } from '../utils/caseView';
import { demoNow } from '../utils/demoClock';
import { LogRowType, LogRowView, toLogRows } from '../utils/logRows';

/** What "Verify chain" reports after recomputing every entry. */
export interface LogChainResult {
  ok: boolean;
  recomputed: number;
  /** "1 June": the date of the first entry the recompute started from. */
  firstEntryOn: string;
  /** The first entry that does not match, when the chain is broken. */
  brokenAt?: string;
}

interface LogsPageProps {
  cycleRan: boolean;
  extraLogs?: LogEntry[];
  tourTargetId?: string;
  /** The signed-in person: named on the verify result line ("Checked by Ingrid Larsen (Auditor)"). */
  viewer?: PersonProfile;
  /**
   * Recomputes the log chain. Left out while the log chain is not in place: "Verify chain" then
   * shows as unavailable with the reason, and no result line is shown (Iris UI-13: never faked).
   */
  onVerifyChain?: () => Promise<LogChainResult>;
}

type TypeFilter = 'all' | LogRowType;
type WhoFilter = 'all' | LogEntry['actorType'];

const TYPE_OPTIONS: { id: TypeFilter; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'onboarding', label: 'Onboarding' },
  { id: 'Activity', label: 'Activity' },
  { id: 'Change history', label: 'Change history' },
];

const WHO_OPTIONS: { id: WhoFilter; label: string }[] = [
  { id: 'all', label: 'Everyone' },
  { id: 'Person', label: 'People' },
  { id: 'Digital', label: 'Digital employees' },
  { id: 'System', label: 'Scheduled jobs' },
];

const muted = { color: 'var(--wc-muted)' } as const;

/** A filter pill: a native select styled as a pill, "Type: onboarding". */
const FilterPill = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (value: T) => void;
}) => {
  const id = useId();
  const current = options.find((o) => o.id === value) ?? options[0];
  return (
    <span className="relative inline-flex">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(options.find((o) => o.id === e.target.value)?.id ?? options[0].id)}
        className="appearance-none rounded-full pl-4 pr-8 py-2 text-[13.5px] font-medium cursor-pointer"
        style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' }}
        aria-label={`${label}: ${current.label}`}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {label}: {o.label.toLowerCase() === o.label ? o.label : o.label.charAt(0).toLowerCase() + o.label.slice(1)}
          </option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" style={muted} />
    </span>
  );
};

/**
 * Logs (Iris UI-13, o9b; answer I9): filter pills, Export, Verify chain and one table, "When",
 * "Who, as which role", "What happened", newest first with a date on every row.
 */
export const LogsPage: React.FC<LogsPageProps> = ({ cycleRan, extraLogs, tourTargetId, viewer, onVerifyChain }) => {
  const [type, setType] = useState<TypeFilter>('all');
  const [who, setWho] = useState<WhoFilter>('all');
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<{ result: LogChainResult; at: string; by: string | null } | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const rows: LogRowView[] = useMemo(
    () => toLogRows([...(extraLogs ?? []), ...(cycleRan ? LOG_ENTRIES_POST_CYCLE : LOG_ENTRIES_BASE)].filter((e) => e.process === 'source-to-pay')),
    [extraLogs, cycleRan],
  );
  const shown = rows.filter((r) => (type === 'all' || r.type === type) && (who === 'all' || r.entry.actorType === who));

  const handleExport = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        filters: { type, who },
        entries: shown.map((r) => ({ when: r.when, who: r.who, asRole: r.asRole, what: r.what, checksum: r.entry.checksum })),
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'workforce-console-log.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVerify = async () => {
    if (!onVerifyChain) return;
    setVerifying(true);
    try {
      const result = await onVerifyChain();
      setVerified({
        result,
        at: clockTime(demoNow()),
        by: viewer ? `${viewer.name} (${describeAccess({ id: viewer.id }).roleNames})` : null,
      });
      window.setTimeout(() => resultRef.current?.focus(), 0);
    } finally {
      setVerifying(false);
    }
  };

  const highlightStyle = tourTargetId === 'logs-region' ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' } : undefined;

  return (
    <div id="logs-region" style={highlightStyle} className="max-w-[1240px]">
      {/* The page title "Logs" is the Shell's h1 (I7); the Shell is not this page's file. */}
      <div className="flex flex-wrap items-center justify-end gap-3 -mt-[58px] max-[1100px]:mt-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <FilterPill label="Type" value={type} options={TYPE_OPTIONS} onChange={setType} />
          <FilterPill label="Who" value={who} options={WHO_OPTIONS} onChange={setWho} />
          <button
            type="button"
            onClick={handleExport}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold cursor-pointer"
          >
            <Download size={15} aria-hidden="true" />
            Export
          </button>
          <button
            type="button"
            onClick={handleVerify}
            disabled={!onVerifyChain || verifying}
            aria-describedby={onVerifyChain ? undefined : 'verify-unavailable'}
            className={`px-4 py-2 text-[13.5px] font-semibold ${onVerifyChain && !verifying ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
          >
            {verifying ? 'Verifying' : 'Verify chain'}
          </button>
        </div>
      </div>
      {!onVerifyChain && (
        <p id="verify-unavailable" className="mt-2 text-[13px] text-right" style={muted}>
          Verify chain opens once every entry carries its checksum chain.
        </p>
      )}

      {verified && (
        <div
          ref={resultRef}
          tabIndex={-1}
          role="status"
          className="mt-4 px-5 py-3.5 rounded-[12px] flex flex-wrap items-center justify-between gap-3 text-[14px] focus:outline-none"
          style={
            verified.result.ok
              ? { backgroundColor: 'var(--wc-ok-soft)', color: 'var(--wc-ok)' }
              : { backgroundColor: 'var(--wc-bad-soft)', color: 'var(--wc-bad)' }
          }
        >
          <span>
            <b className="font-semibold">
              {verified.result.ok ? `Chain verified at ${verified.at}.` : `Chain broken, checked at ${verified.at}.`}
            </b>{' '}
            {verified.result.recomputed} entries recomputed from the first entry on {verified.result.firstEntryOn}.{' '}
            {verified.result.ok ? 'None changed, none missing.' : `First entry that does not match: ${verified.result.brokenAt ?? 'unknown'}.`}
          </span>
          {verified.by && <span className="text-[13px]">Checked by {verified.by}</span>}
        </div>
      )}

      <section className="wc-card mt-4 overflow-hidden" aria-label="Log entries">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[14px]">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--wc-line)' }}>
                <th scope="col" className="wc-label px-6 py-3.5 w-[170px]">When</th>
                <th scope="col" className="wc-label px-4 py-3.5 w-[30%]">Who, as which role</th>
                <th scope="col" className="wc-label px-4 py-3.5">What happened</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-6 py-6 text-center" style={muted}>
                    No entries match these filters.
                  </td>
                </tr>
              ) : (
                shown.map((r) => (
                  <tr key={r.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                    <td className="px-6 py-3.5 align-top whitespace-nowrap tabular-nums" style={muted}>
                      {r.when}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span className="block font-semibold">{r.who}</span>
                      <span className="block text-[13px]" style={muted}>
                        {r.asRole}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top">{r.what}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="px-6 py-3.5 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
          Showing {shown.length} of {rows.length}. Nobody can edit or remove an entry.
        </p>
      </section>
    </div>
  );
};
