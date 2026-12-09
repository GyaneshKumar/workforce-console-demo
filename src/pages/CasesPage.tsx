import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { IN_PROGRESS_FILTER_STATUSES, TO_DECIDE_STATUS } from '../data/access/caseNames';
import { PEOPLE } from '../data/mockData';
import {
  caseFilterCounts,
  S2P_MORE_RESOLVED_IDS,
  timeLeftHours,
  timeLeftLabel,
  type CaseFilterCounts,
} from '../data/s2pCases';
import { money } from '../data/s2pStory';
import type { CaseStatusName, S2PStage } from '../types/access';
import { FlowId, OperationalCase, PersonProfile } from '../types/console';
import { RETURNED_FILTER_HELP, decidesCell, isOwnCase, matchesSearch, questionSubline, stagesOf, stateCell } from '../utils/casesList';
import { casesVisibleTo } from '../utils/visibleCases';

// The Cases list (iris-ui-ux.md UI-05, cases.png; rohan-s2p-process.md section 3.4).
// The list holds only cases the person may open (`casesVisibleTo`). Counts come from
// `caseFilterCounts` over the same rows, after the stage and search filters, so each pill
// equals what that filter shows. The 57 resolved match exceptions sit behind the
// "57 more resolved this week · Show all" footer and are counted in it.

interface CasesPageProps {
  flowId: FlowId;
  /** The signed-in person: the list holds only cases they may open. */
  currentUser: PersonProfile;
  cases: OperationalCase[];
  /** Set-up cases for this person (`setupCasesFor`): the same cases as their set-up Inbox, plus the decided ones. */
  setupCases?: OperationalCase[];
  tourTargetId?: string;
  onOpenCase: (caseId: string) => void;
  /** K19: the new organisation's rehearsal cases, after go-live only: the "Rehearsal" filter, off by default. */
  rehearsalCases?: OperationalCase[] | null;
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

const ALL_STAGES = 'all';

function matchesStatus(status: CaseStatusName, filter: StatusFilter): boolean {
  if (filter === 'All') return true;
  if (filter === 'In progress') return IN_PROGRESS_FILTER_STATUSES.includes(status);
  return status === filter;
}

/** Words for an empty filter: "Nothing is sent back right now." */
const EMPTY_FILTER_TEXT: Record<StatusFilter, string> = {
  'Needs a person': 'No case is waiting on a person right now.',
  'In progress': 'No case is in progress right now.',
  'Sent back': 'No case has been sent back.',
  Returned: 'No case has been returned.',
  Resolved: 'No case has been resolved this week.',
  All: 'There are no cases to show.',
};

const PILL_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--wc-card)',
  border: '1px solid var(--wc-line-strong)',
  color: 'var(--wc-ink)',
};

const CHIP_CLASS: Record<ReturnType<typeof stateCell>['tone'], string> = {
  neutral: 'wc-chip wc-chip-neutral',
  primary: 'wc-chip wc-chip-primary',
  ok: 'wc-chip wc-chip-ok',
  bad: 'wc-chip wc-chip-bad',
};

const DOT_CLASS: Record<ReturnType<typeof stateCell>['tone'], string> = {
  neutral: 'wc-dot',
  primary: 'wc-dot wc-dot-primary',
  ok: 'wc-dot wc-dot-ok',
  bad: 'wc-dot wc-dot-bad',
};

export const CasesPage: React.FC<CasesPageProps> = ({ rehearsalCases = null, flowId, currentUser, cases, setupCases, tourTargetId, onOpenCase }) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [stageFilter, setStageFilter] = useState<S2PStage | typeof ALL_STAGES>(ALL_STAGES);
  const [query, setQuery] = useState('');
  const [showAllResolved, setShowAllResolved] = useState(false);

  const [rehearsalOn, setRehearsalOn] = useState(false);
  const listed = useMemo(
    () => {
      if (rehearsalOn && rehearsalCases) return casesVisibleTo(currentUser, rehearsalCases.map((c) => ({ ...c, listed: true })), flowId);
      const setupIds = new Set((setupCases ?? []).map((c) => c.id));
      return [...(setupCases ?? []), ...casesVisibleTo(currentUser, cases, flowId).filter((c) => !setupIds.has(c.id))].filter((c) => c.listed !== false);
    },
    [setupCases, cases, flowId, currentUser, rehearsalOn, rehearsalCases]
  );
  const stages = useMemo(() => stagesOf(listed), [listed]);

  // A tour step that points at a case row clears the filters so the row is on screen.
  useEffect(() => {
    if (!tourTargetId?.startsWith('tour-case-')) return;
    setStatusFilter('All');
    setStageFilter(ALL_STAGES);
    setQuery('');
  }, [tourTargetId]);

  // Stage and search narrow the rows; the pills count what each state filter would then show.
  const narrowed = useMemo(
    () =>
      listed
        .filter((c) => stageFilter === ALL_STAGES || c.stage === stageFilter)
        .filter((c) => matchesSearch(c, query)),
    [listed, stageFilter, query]
  );
  const counts = useMemo(() => caseFilterCounts(narrowed), [narrowed]);

  const matching = narrowed.filter((c) => matchesStatus(c.status, statusFilter));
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

  const stageName = stageFilter === ALL_STAGES ? 'all' : stages.find((s) => s.id === stageFilter)?.label ?? 'all';

  const renderRow = (c: OperationalCase) => {
    const needsPerson = c.status === TO_DECIDE_STATUS;
    const own = isOwnCase(c, currentUser);
    const timeLeft = needsPerson ? timeLeftLabel(c) : null;
    // Amber edge: a person is needed. The person's own case is tinted and its edge follows priority.
    const edge = !needsPerson ? 'transparent' : own && c.severity === 'High' ? 'var(--wc-bad)' : 'var(--wc-accent)';
    const decides = decidesCell(c, currentUser, PEOPLE);
    const state = stateCell(c, currentUser, PEOPLE);
    const open = () => onOpenCase(c.id);
    return (
      <tr
        key={c.id}
        data-tour={`tour-case-${c.id}`}
        onClick={open}
        className="cursor-pointer align-middle hover:bg-[var(--wc-hover)]"
        style={{ borderTop: '1px solid var(--wc-line)', backgroundColor: own ? 'var(--wc-primary-soft)' : undefined }}
      >
        <td
          className="py-4 pl-4 pr-3 tabular-nums whitespace-nowrap text-[13.5px]"
          style={{ boxShadow: `inset 3px 0 0 ${edge}`, color: 'var(--wc-muted)' }}
        >
          {c.id}
        </td>
        <td className="py-4 pr-4 min-w-[200px]">
          <a
            href={`#/cases/${encodeURIComponent(c.id)}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              open();
            }}
            className={`${needsPerson ? 'font-semibold' : 'font-medium'} hover:underline underline-offset-4`}
            style={{ color: 'var(--wc-ink)' }}
          >
            {c.title}
          </a>
          <div className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
            {questionSubline(c)}
          </div>
        </td>
        <td className="py-4 pr-4 min-w-[140px] xl:min-w-[190px]">
          <div>{decides.role}</div>
          {decides.person && (
            <div className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {decides.person}
            </div>
          )}
          {decides.second && (
            <div className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {decides.second}
            </div>
          )}
        </td>
        <td className="py-4 pr-4 text-right tabular-nums whitespace-nowrap wc-figure">
          {c.amount === undefined ? '' : money(c.amount)}
        </td>
        <td className="py-4 pr-4 whitespace-nowrap">
          {timeLeft && (
            <span className="wc-chip wc-chip-amber">
              <span className="wc-dot wc-dot-amber" aria-hidden="true" />
              {timeLeft}
            </span>
          )}
          {needsPerson && c.businessDeadline && (
            <div className="text-[13px] mt-1" style={{ color: 'var(--wc-muted)' }}>
              {c.businessDeadline}
            </div>
          )}
        </td>
        <td className="py-4 pr-2">
          <span className={CHIP_CLASS[c.closedOutcome ? 'neutral' : state.tone]} style={{ whiteSpace: 'normal' }}>
            {state.live && !c.closedOutcome && <span className={DOT_CLASS[state.tone]} aria-hidden="true" />}
            {c.closedOutcome ?? state.label}
          </span>
        </td>
        <td className="py-4 pr-4 w-6 hidden xl:table-cell" aria-hidden="true" style={{ color: 'var(--wc-muted)' }}>
          <ChevronRight size={16} />
        </td>
      </tr>
    );
  };

  const emptyText =
    listed.length === 0
      ? 'No cases are in your scope. Cases appear here when they reach a stage, category and entity you cover.'
      : query.trim()
        ? `No case matches "${query.trim()}"${statusFilter === 'All' ? '' : ` under ${statusFilter}`}.`
        : EMPTY_FILTER_TEXT[statusFilter];

  return (
    <div id="cases-region" style={highlightStyle} className="space-y-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[34px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          Cases
        </h1>
        <label className="relative flex items-center w-full sm:w-[320px]">
          <span className="sr-only">Search cases</span>
          <Search size={15} className="absolute left-3.5 pointer-events-none" style={{ color: 'var(--wc-muted)' }} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cases, POs, suppliers"
            className="w-full rounded-full pl-9 pr-4 py-2 text-[14px]"
            style={PILL_STYLE}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter by state" className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                title={f.id === 'Returned' ? RETURNED_FILTER_HELP : undefined}
                onClick={() => setStatusFilter(f.id)}
                className="px-3.5 py-1.5 text-[13.5px] font-semibold rounded-full cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--wc-primary)' : 'var(--wc-card)',
                  color: active ? 'var(--wc-card)' : 'var(--wc-ink)',
                  border: `1px solid ${active ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`,
                }}
              >
                {f.id}
                <span className="ml-2 tabular-nums font-medium" style={{ opacity: active ? 0.85 : 1, color: active ? undefined : 'var(--wc-muted)' }}>
                  {counts[f.count]}
                </span>
              </button>
            );
          })}
          {rehearsalCases && (
            <button
              type="button"
              aria-pressed={rehearsalOn}
              onClick={() => setRehearsalOn((v) => !v)}
              data-testid="cases-rehearsal-filter"
              className="px-3.5 py-1.5 text-[13.5px] font-semibold rounded-full cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: rehearsalOn ? 'var(--wc-primary)' : 'var(--wc-card)',
                color: rehearsalOn ? 'var(--wc-card)' : 'var(--wc-ink)',
                border: `1px solid ${rehearsalOn ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`,
              }}
            >
              Rehearsal
              <span className="ml-2 tabular-nums font-medium" style={{ opacity: rehearsalOn ? 0.85 : 1, color: rehearsalOn ? undefined : 'var(--wc-muted)' }}>
                {rehearsalCases.length}
              </span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative inline-flex items-center rounded-full text-[13.5px] font-medium" style={PILL_STYLE}>
            <span className="pl-3.5 pointer-events-none whitespace-nowrap">Stage: {stageName}</span>
            <select
              aria-label="Stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as S2PStage | typeof ALL_STAGES)}
              className="absolute inset-0 opacity-0 cursor-pointer"
            >
              <option value={ALL_STAGES}>All stages</option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <span className="pr-3.5 pl-1.5 pointer-events-none" aria-hidden="true">⌄</span>
          </label>
          <span className="px-3.5 py-1.5 rounded-full text-[13.5px] whitespace-nowrap" style={{ ...PILL_STYLE, color: 'var(--wc-muted)' }}>
            Sorted by time left
          </span>
        </div>
      </div>

      {statusFilter === 'Returned' && (
        <p className="text-[13.5px]" style={{ color: 'var(--wc-muted)' }} data-testid="cases-returned-help">
          {RETURNED_FILTER_HELP}
        </p>
      )}

      <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }}>
        {matching.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-1.5">
            <div className="text-[16px] font-semibold">{emptyText}</div>
            {listed.length > 0 && (statusFilter !== 'All' || stageFilter !== ALL_STAGES || query.trim()) && (
              <p className="text-[14px]" style={{ color: 'var(--wc-muted)' }}>
                Choose All, another stage or clear the search to see other cases.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14.5px] border-collapse">
              <thead>
                <tr className="text-left wc-label">
                  <th scope="col" className="py-3.5 pl-4 pr-3 font-semibold">Case</th>
                  <th scope="col" className="py-3.5 pr-4 font-semibold">Question</th>
                  <th scope="col" className="py-3.5 pr-4 font-semibold">Decides</th>
                  <th scope="col" className="py-3.5 pr-4 font-semibold text-right">Amount</th>
                  <th scope="col" className="py-3.5 pr-4 font-semibold">Time left</th>
                  <th scope="col" className="py-3.5 pr-2 font-semibold">State</th>
                  <th scope="col" className="py-3.5 pr-4 hidden xl:table-cell"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              {waiting.length > 0 && <tbody>{waiting.map(renderRow)}</tbody>}
              {notWaiting.length > 0 && (
                <tbody>
                  {waiting.length > 0 && (
                    <tr style={{ backgroundColor: 'var(--wc-ground)', borderTop: '1px solid var(--wc-line)' }}>
                      <th colSpan={7} scope="colgroup" className="text-left wc-label py-2.5 pl-4">
                        Not waiting on a person
                      </th>
                    </tr>
                  )}
                  {notWaiting.map(renderRow)}
                </tbody>
              )}
            </table>
          </div>
        )}

        {folded.length > 0 && (
          <div className="px-4 py-3.5 text-[14px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
            {showAllResolved ? `${folded.length} more resolved this week shown` : `${folded.length} more resolved this week`}
            {' · '}
            <button
              type="button"
              onClick={() => setShowAllResolved((v) => !v)}
              className="font-semibold hover:underline underline-offset-4 cursor-pointer"
              style={{ color: 'var(--wc-primary)' }}
            >
              {showAllResolved ? 'Show fewer' : 'Show all'}
            </button>
          </div>
        )}
      </section>

      <p className="text-[14px]" style={{ color: 'var(--wc-muted)' }}>
        A row opens the case page. Decisions are made there, with the evidence, never from this list.
      </p>
    </div>
  );
};
