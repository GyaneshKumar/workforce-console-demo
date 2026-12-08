import React, { useEffect, useMemo, useState } from 'react';
import { FolderKanban } from 'lucide-react';
import { IN_PROGRESS_FILTER_STATUSES, TO_DECIDE_STATUS } from '../data/access/caseNames';
import { PEOPLE } from '../data/mockData';
import {
  caseFilterCounts,
  caseStateLine,
  moreResolvedLine,
  S2P_MORE_RESOLVED_IDS,
  timeLeftHours,
  timeLeftLabel,
  type CaseFilterCounts,
} from '../data/s2pCases';
import { money } from '../data/s2pStory';
import type { CaseStatusName } from '../types/access';
import { FlowId, OperationalCase, PersonProfile } from '../types/console';
import { casesVisibleTo } from '../utils/visibleCases';

// The Cases list (iris-ui-ux.md UI-05; rohan-s2p-process.md section 3.4 and R5 step 6).
// Counts come from `caseFilterCounts`; the 57 resolved match exceptions sit behind the
// "57 more resolved this week · Show all" footer.

interface CasesPageProps {
  flowId: FlowId;
  /** The signed-in person: the list holds only cases they may open. */
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
  tourTargetId?: string;
  onOpenCase: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

type StatusFilter = 'Needs a person' | 'In progress' | 'Sent back' | 'Returned' | 'Resolved' | 'All';

const STATUS_FILTERS: { id: StatusFilter; count: keyof CaseFilterCounts }[] = [
  { id: 'Needs a person', count: 'needsAPerson' },
  { id: 'In progress', count: 'inProgress' },
  { id: 'Sent back', count: 'sentBack' },
  { id: 'Returned', count: 'returned' },
  { id: 'Resolved', count: 'resolved' },
  { id: 'All', count: 'all' },
];

const ALL_STAGES = 'All stages';
const ALL_TYPES = 'All types';

function matchesStatus(status: CaseStatusName, filter: StatusFilter): boolean {
  if (filter === 'All') return true;
  if (filter === 'In progress') return IN_PROGRESS_FILTER_STATUSES.includes(status);
  return status === filter;
}

const unique = (values: (string | undefined)[]) =>
  [...new Set(values.filter((v): v is string => Boolean(v)))];

const SELECT_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--wc-card)',
  border: '1px solid var(--wc-line-strong)',
  color: 'var(--wc-ink)',
};

export const CasesPage: React.FC<CasesPageProps> = ({
  flowId,
  currentUser,
  cases,
  tourTargetId,
  onOpenCase,
  onOpenEmployeeProfile,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [stageFilter, setStageFilter] = useState<string>(ALL_STAGES);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_TYPES);
  const [showAllResolved, setShowAllResolved] = useState(false);

  const listed = useMemo(
    () => casesVisibleTo(currentUser, cases, flowId).filter((c) => c.listed !== false),
    [cases, flowId, currentUser]
  );
  const counts = useMemo(() => caseFilterCounts(listed), [listed]);
  const stages = useMemo(() => unique(listed.map((c) => c.stageLine ?? c.scope)), [listed]);
  const types = useMemo(() => unique(listed.map((c) => c.type)), [listed]);

  // A tour step that points at a case row clears the filters so the row is on screen.
  useEffect(() => {
    if (!tourTargetId?.startsWith('tour-case-')) return;
    setStatusFilter('All');
    setStageFilter(ALL_STAGES);
    setTypeFilter(ALL_TYPES);
  }, [tourTargetId]);

  // Cases matching the filters, before the 57 more resolved are folded behind the footer.
  const matching = useMemo(
    () =>
      listed
        .filter((c) => matchesStatus(c.status, statusFilter))
        .filter((c) => stageFilter === ALL_STAGES || (c.stageLine ?? c.scope) === stageFilter)
        .filter((c) => typeFilter === ALL_TYPES || c.type === typeFilter),
    [listed, statusFilter, stageFilter, typeFilter]
  );
  const folded = matching.filter((c) => S2P_MORE_RESOLVED_IDS.has(c.id));
  const shown = showAllResolved ? matching : matching.filter((c) => !S2P_MORE_RESOLVED_IDS.has(c.id));

  // Waiting on a person first, by time left ascending; then everything else in seed order.
  const waiting = shown
    .filter((c) => c.status === TO_DECIDE_STATUS)
    .sort((a, b) => (timeLeftHours(a) ?? Infinity) - (timeLeftHours(b) ?? Infinity));
  const notWaiting = shown.filter((c) => c.status !== TO_DECIDE_STATUS);

  const highlightStyle =
    tourTargetId === 'cases-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  const renderRow = (c: OperationalCase) => {
    const needsPerson = c.status === TO_DECIDE_STATUS;
    const timeLeft = needsPerson ? timeLeftLabel(c) : null;
    const edge = needsPerson ? (c.severity === 'High' ? 'var(--wc-bad)' : 'var(--wc-accent)') : 'transparent';
    return (
      <tr
        key={c.id}
        data-tour={`tour-case-${c.id}`}
        onClick={() => onOpenCase(c.id)}
        className="cursor-pointer align-top hover:bg-[var(--wc-hover)]"
        style={{ borderTop: '1px solid var(--wc-line)' }}
      >
        <td className="py-3 pl-3 pr-3 tabular-nums whitespace-nowrap" style={{ boxShadow: `inset 3px 0 0 ${edge}` }}>
          {c.id}
        </td>
        <td className="py-3 pr-4 min-w-[200px]">
          <a
            href={`#/cases/${encodeURIComponent(c.id)}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenCase(c.id);
            }}
            className="font-semibold hover:underline underline-offset-4"
            style={{ color: 'var(--wc-ink)' }}
          >
            {c.title}
          </a>
          <div className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
            {c.stageLine ?? c.scope} · Raised by{' '}
            {c.digitalEmployee ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenEmployeeProfile(c.digitalEmployee);
                }}
                className="underline underline-offset-4 cursor-pointer"
                style={{ color: 'var(--wc-ink)' }}
              >
                {c.digitalEmployee}
              </button>
            ) : (
              <span style={{ color: 'var(--wc-ink)' }}>{c.raisedByLabel}</span>
            )}
            {c.raisedAt ? ` · ${c.raisedAt.slice(11, 16)}` : ''}
          </div>
        </td>
        <td className="py-3 pr-3 min-w-[120px]">{c.decidesText ?? c.assignedTo}</td>
        <td className="py-3 pr-4 text-right tabular-nums whitespace-nowrap">
          {c.amount === undefined ? '' : money(c.amount)}
        </td>
        <td className="py-3 pr-4 whitespace-nowrap">
          {timeLeft && (
            <span className="wc-chip wc-chip-amber">
              <span className="wc-dot wc-dot-amber" aria-hidden="true" />
              {timeLeft}
            </span>
          )}
          {needsPerson && c.businessDeadline && (
            <div className="text-[12.5px] mt-1" style={{ color: 'var(--wc-muted)' }}>
              {c.businessDeadline}
            </div>
          )}
        </td>
        <td className="py-3 pr-3 min-w-[110px] text-[13px]">{caseStateLine(c, PEOPLE)}</td>
      </tr>
    );
  };

  const head = (
    <thead>
      <tr className="text-left wc-label">
        <th scope="col" className="pb-2 pl-3 pr-3 font-semibold">Case</th>
        <th scope="col" className="pb-2 pr-4 font-semibold">Question</th>
        <th scope="col" className="pb-2 pr-4 font-semibold">Decides</th>
        <th scope="col" className="pb-2 pr-4 font-semibold text-right">Amount</th>
        <th scope="col" className="pb-2 pr-4 font-semibold">Time left</th>
        <th scope="col" className="pb-2 pr-3 font-semibold">State</th>
      </tr>
    </thead>
  );

  return (
    <div id="cases-region" style={highlightStyle} className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter by state" className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(f.id)}
                className="px-3 py-1.5 text-[13px] font-medium rounded-full cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--wc-primary)' : 'var(--wc-card)',
                  color: active ? 'var(--wc-card)' : 'var(--wc-ink)',
                  border: `1px solid ${active ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`,
                }}
              >
                {f.id} · <span className="tabular-nums">{counts[f.count]}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-[13px] flex items-center gap-1.5">
            <span className="font-medium" style={{ color: 'var(--wc-muted)' }}>Stage</span>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="px-2.5 py-1.5 text-[13px] wc-control"
              style={SELECT_STYLE}
            >
              {[ALL_STAGES, ...stages].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[13px] flex items-center gap-1.5">
            <span className="font-medium" style={{ color: 'var(--wc-muted)' }}>Type</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-[13px] wc-control"
              style={SELECT_STYLE}
            >
              {[ALL_TYPES, ...types].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <section className="wc-card wc-card-pad min-w-0">
        {matching.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <FolderKanban size={18} className="mx-auto" aria-hidden="true" />
            <div className="text-[17px] font-semibold">No matching cases</div>
            <p className="text-[14px]" style={{ color: 'var(--wc-muted)' }}>
              Widen the state, stage or type filters to see other cases.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              {head}
              <tbody>{waiting.map(renderRow)}</tbody>
              {notWaiting.length > 0 && (
                <tbody>
                  <tr>
                    <th colSpan={6} scope="colgroup" className="text-left wc-label pt-5 pb-2 pl-3">
                      Not waiting on a person
                    </th>
                  </tr>
                  {notWaiting.map(renderRow)}
                </tbody>
              )}
            </table>
          </div>
        )}

        {folded.length > 0 && (
          <div className="mt-3 pt-3 pl-3 text-[13.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
            {showAllResolved ? (
              <>
                {folded.length} resolved this week shown ·{' '}
                <button
                  type="button"
                  onClick={() => setShowAllResolved(false)}
                  className="font-semibold underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--wc-primary)' }}
                >
                  Show fewer
                </button>
              </>
            ) : (
              <>
                {moreResolvedLine(folded)} ·{' '}
                <button
                  type="button"
                  onClick={() => setShowAllResolved(true)}
                  className="font-semibold underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--wc-primary)' }}
                >
                  Show all
                </button>
              </>
            )}
          </div>
        )}
      </section>

      <p className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
        A row opens the case page. Decisions are made there, with the evidence, never from this list.
      </p>
    </div>
  );
};
