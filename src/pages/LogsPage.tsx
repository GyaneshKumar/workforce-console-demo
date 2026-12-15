import React, { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { describeAccess } from '../access/describe';
import { canVerifyLog, logRowsVisibleTo } from '../access/logView';
import { ROUTE_TITLES } from '../data/mockData';
import type { ChainedLogEntry, LogEntry, OperationalCase, PersonProfile } from '../types/console';
import { clockTime } from '../utils/caseView';
import { demoNow } from '../utils/demoClock';
import { ACTIVITY_KIND_LABELS, activityKindOf, type ActivityKind, type LogRowView } from '../utils/logRows';
import { handleTabListKeyDown } from '../utils/tabListKeys';

/** What "Verify chain" reports after recomputing every entry. */
export interface LogChainResult {
  ok: boolean;
  /** "Chain intact, 52 entries" or the first broken entry (K7). */
  report: string;
  recomputed: number;
  /** "Tue 17 Nov": the date of the first entry the recompute started from. */
  firstEntryOn: string;
  /** What that first written entry says: "Demo reset". */
  firstEntryEvent?: string;
  /** The date of the earliest dated entry, when it is before the first written one ("Mon 1 Jun"). */
  earliestEntryOn?: string;
  /** The first entry that does not match, when the chain is broken. */
  brokenAt?: string;
}

interface LogsPageProps {
  /** K7: the signed-in person; rows are filtered by can(person, 'log.view', entry) and named on the verify result line. */
  viewer: PersonProfile;
  /** K7: the chained log (useLedger), oldest first. */
  entries: readonly ChainedLogEntry[];
  /** K7: the cases, so an entry about a case shows exactly when the case may be viewed. */
  cases: readonly OperationalCase[];
  tourTargetId?: string;
  /**
   * Recomputes the log chain as stored (K7 `verifyChain`). Left out, "Verify chain" shows as
   * unavailable with the reason, and no result line is shown (Iris UI-13: never faked).
   */
  onVerifyChain?: () => Promise<LogChainResult>;
  /** K19: the "Rehearsal" filter, offered in the new organisation after go-live only. */
  rehearsalFilter?: boolean;
}

type TabId = LogEntry['tab'];
type TypeFilter = 'all' | ActivityKind;
type WhoFilter = 'all' | LogEntry['actorType'];

/** K7: two records, two tabs. Activity is the work; Change history is configuration, access and set-up. */
const TABS: { id: TabId; label: string }[] = [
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
 * Logs (Iris UI-13, o9b; answer I9): Export and Verify chain, the Activity and Change history
 * tabs (K7), and one table per tab, "When", "Who, as which role", "What happened", newest first
 * with a date on every row. Inside Activity the Type filter sits beside the actor filter (Iris,
 * 8 December, tours and Logs); Change history has the actor filter.
 */
export const LogsPage: React.FC<LogsPageProps> = ({ rehearsalFilter = false, viewer, entries, cases, tourTargetId, onVerifyChain }) => {
  const [tab, setTab] = useState<TabId>('Activity');
  const [type, setType] = useState<TypeFilter>('all');
  const [who, setWho] = useState<WhoFilter>('all');
  const [rehearsalOn, setRehearsalOn] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState<{ result: LogChainResult; at: string; by: string } | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // K7: the rows this person may see, newest first, each with its date (I9).
  const rows: LogRowView[] = useMemo(
    () => logRowsVisibleTo(viewer, entries, cases).filter((r) => r.entry.process === 'source-to-pay'),
    [viewer, entries, cases],
  );
  const verifyAccess = canVerifyLog(viewer);
  const verifyOpen = Boolean(onVerifyChain) && verifyAccess.allowed;
  const verifyReason = !onVerifyChain ? 'Verify chain opens once every entry carries its checksum chain.' : verifyAccess.allowed ? null : verifyAccess.reason;
  const inTab = rows.filter((r) => r.entry.tab === tab);
  const activityRows = rows.filter((r) => r.entry.tab === 'Activity');
  // Only the types the Activity rows hold, in a fixed order.
  const typeOptions: { id: TypeFilter; label: string }[] = [
    { id: 'all', label: 'All types' },
    ...(Object.keys(ACTIVITY_KIND_LABELS) as ActivityKind[])
      .filter((k) => k === type || activityRows.some((r) => activityKindOf(r) === k))
      .map((k) => ({ id: k, label: ACTIVITY_KIND_LABELS[k] })),
  ];
  const shown = inTab.filter(
    (r) =>
      (tab !== 'Activity' || type === 'all' || activityKindOf(r) === type) &&
      (who === 'all' || r.entry.actorType === who) &&
      (!rehearsalOn || r.entry.rehearsal === true),
  );
  const tabCount = (id: TabId) => rows.filter((r) => r.entry.tab === id).length;

  const handleExport = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        tab,
        filters: tab === 'Activity' ? { type, who } : { who },
        logIntact: verified ? verified.result.ok : null,
        entries: shown.map((r) => ({ when: r.when, who: r.who, asRole: r.asRole, what: r.what, outcome: r.entry.outcome, checksum: r.checksum })),
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workforce-console-${tab.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVerify = async () => {
    if (!onVerifyChain || !verifyAccess.allowed) return;
    setVerifying(true);
    try {
      const result = await onVerifyChain();
      setVerified({
        result,
        at: clockTime(demoNow()),
        by: `${viewer.name} (${describeAccess({ id: viewer.id }).roleNames})`,
      });
      window.setTimeout(() => resultRef.current?.focus(), 0);
    } finally {
      setVerifying(false);
    }
  };

  const highlightStyle = tourTargetId === 'logs-region' ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' } : undefined;

  return (
    <div id="logs-region" className="max-w-[1240px]">
      {/* The page brings its own h1 (I7), with the filter pills and actions on the same line. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[34px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          {ROUTE_TITLES.logs}
        </h1>
        <div className="flex flex-wrap items-center gap-2.5">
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
            disabled={!verifyOpen || verifying}
            aria-describedby={verifyReason ? 'verify-unavailable' : undefined}
            className={`px-4 py-2 text-[13.5px] font-semibold ${verifyOpen && !verifying ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
          >
            {verifying ? 'Verifying' : 'Verify chain'}
          </button>
        </div>
      </div>
      {verifyReason && (
        <p id="verify-unavailable" className="mt-2 text-[13px] text-right" style={muted}>
          {verifyReason}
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
              {verified.result.ok ? `${verified.result.report}.` : `Chain broken, checked at ${verified.at}.`}
            </b>{' '}
            {verified.result.recomputed} entries recomputed in the order they were written, from the first
            {verified.result.firstEntryEvent ? ` ("${verified.result.firstEntryEvent}", ${verified.result.firstEntryOn})` : ` on ${verified.result.firstEntryOn}`}
            {verified.result.ok ? `, checked at ${verified.at}.` : '.'}{' '}
            {verified.result.earliestEntryOn ? `The earliest dated entry is on ${verified.result.earliestEntryOn}. ` : ''}
            {verified.result.ok ? 'None changed, none missing.' : `First entry that does not match: ${verified.result.brokenAt ?? 'unknown'}.`}
          </span>
          <span className="text-[13px]">Checked by {verified.by}</span>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3" style={{ borderBottom: '1px solid var(--wc-line)' }}>
        <div role="tablist" onKeyDown={handleTabListKeyDown} aria-label="Log" className="flex gap-6">
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`logs-tab-${t.id === 'Activity' ? 'activity' : 'changes'}`}
                aria-selected={on}
                aria-controls="logs-panel"
                onClick={() => setTab(t.id)}
                className="pb-2.5 text-[15px] font-medium cursor-pointer tabular-nums"
                style={{ color: on ? 'var(--wc-primary)' : 'var(--wc-muted)', borderBottom: on ? '2px solid var(--wc-primary)' : '2px solid transparent', marginBottom: -1 }}
              >
                {t.label} · {tabCount(t.id)}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pb-2">
          {tab === 'Activity' && <FilterPill label="Type" value={type} options={typeOptions} onChange={setType} />}
          <FilterPill label="Who" value={who} options={WHO_OPTIONS} onChange={setWho} />
          {rehearsalFilter && (
            <button
              type="button"
              aria-pressed={rehearsalOn}
              onClick={() => setRehearsalOn((v) => !v)}
              data-testid="logs-rehearsal-filter"
              className="px-3.5 py-1.5 text-[13.5px] font-semibold rounded-full cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: rehearsalOn ? 'var(--wc-primary)' : 'var(--wc-card)',
                color: rehearsalOn ? 'var(--wc-card)' : 'var(--wc-ink)',
                border: `1px solid ${rehearsalOn ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`,
              }}
            >
              Rehearsal
            </button>
          )}
        </div>
      </div>

      <section
        id="logs-panel"
        role="tabpanel"
        aria-labelledby={`logs-tab-${tab === 'Activity' ? 'activity' : 'changes'}`}
        className="wc-card mt-4 overflow-hidden"
      >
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
                shown.map((r, i) => (
                  // CFO tour step 10 points at the newest line, not the whole page, so its card sits
                  // beside the log instead of over it (UI-15).
                  <tr
                    key={r.id}
                    data-tour={i === 0 ? 'logs-region' : undefined}
                    style={{ borderTop: '1px solid var(--wc-line)', ...(i === 0 ? highlightStyle : undefined) }}
                  >
                    <td className="px-6 py-3.5 align-top whitespace-nowrap tabular-nums" style={muted}>
                      {r.when}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span className="block font-semibold">{r.who}</span>
                      <span className="block text-[13px]" style={muted}>
                        {r.asRole}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span className="block">{r.what}</span>
                      <span className="block text-[12px] tabular-nums" style={muted}>
                        <span className="sr-only">Checksum </span>
                        {r.checksum}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="px-6 py-3.5 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
          Showing {shown.length} of {inTab.length} in {tab}. Nobody can edit or remove an entry.
        </p>
      </section>
    </div>
  );
};
