import { VALUE_HEADLINE } from '../data/valueModel';
import React, { useRef, useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import {
  ALL_S2P_STEPS,
  S2P_STAGE_NAMES,
  S2P_MISSION,
  S2P_STAGES,
  s2pLiveStepCodes,
} from '../data/s2pFlowData';
import { S2P_STORY, S2PStageName } from '../data/s2pStory';
import { demoTodayLabel } from '../utils/demoClock';
import {
  HOME_FIGURES,
  homeControls,
  homeCountsFor,
  homeDecisionRows,
  homeDigitalEmployees,
  homeStages,
  PART_TIMELINE_TITLE,
  partTimeline,
  suggestedNextStep,
  type HomeDigitalEmployee,
} from '../data/cfoData';
import { PEOPLE } from '../data/mockData';
import { S2P_HISTORY_CASES } from '../data/s2pCases';
import { DigitalEmployeeRecord, OperationalCase, PersonProfile, RouteId } from '../types/console';
import { pluralize } from '../utils/format';

export interface S2PMoveSummary {
  stageNumber: number;
  name: S2PStageName;
  live: boolean;
  status: string;
}

const PRIORITY_EMPLOYEE_ORDER = [
  'emp-onboarding-assistant',
  'emp-trade-compliance-analyst',
  'emp-match-assistant',
];

export function selectTopSixEmployees(employees: DigitalEmployeeRecord[]): DigitalEmployeeRecord[] {
  const rank = (id: string) => {
    const idx = PRIORITY_EMPLOYEE_ORDER.indexOf(id);
    return idx === -1 ? PRIORITY_EMPLOYEE_ORDER.length : idx;
  };
  return [...employees].sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 6);
}

/** What each stage card says once today's run is done, credited to a live step (build spec section 2). */
function afterRunNote(stageIndex: number): string | null {
  if (stageIndex === 2) {
    const checks = ALL_S2P_STEPS.find((st) => st.code === '2.5');
    return checks ? `${checks.doneHeadline} at ${checks.code}` : null;
  }
  // Section 13.2: no "matched today" figure; the weekly figure is the one shown.
  if (stageIndex === 5) return `${S2P_STORY.weeklyInvoices.touchless} matched this week`;
  return null;
}

/**
 * One card a stage for the Home of people other than the CFO. Which steps are live comes
 * from the step table in `s2pFlowData.ts`, so a person step is never credited as live.
 */
export function buildS2PSixMoves(cycleRan: boolean, seedWeekHistory = false): S2PMoveSummary[] {
  return S2P_STAGES.map((stage, i) => {
    const liveCodes = s2pLiveStepCodes(stage.index);
    const live = liveCodes.length > 0;
    let status = 'Manual today';
    if (live) {
      const base = `${liveCodes.join(', ')} live`;
      const note = afterRunNote(stage.index);
      status = cycleRan && note ? `${base} · ${note}` : seedWeekHistory ? `${base} · week active` : base;
    }
    return { stageNumber: i + 1, name: S2P_STAGE_NAMES[i], live, status };
  });
}

export const DigitalEmployeeTodayItem: React.FC<{
  emp: DigitalEmployeeRecord;
  runs: number;
  emergencyStop: boolean;
  onClick: () => void;
}> = ({ emp, runs, emergencyStop, onClick }) => {
  const hasIssue = emergencyStop;
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left px-3.5 py-2.5 wc-tile-blue cursor-pointer transition-colors hover:bg-[var(--wc-hover)] min-w-0"
    >
      <div className="flex items-start justify-between gap-3 min-w-0">
        <div className="text-[14px] font-medium leading-snug min-w-0 flex-1">
          {emp.name}
        </div>
        <div className="text-[12px] font-medium tabular-nums whitespace-nowrap shrink-0 pt-0.5">
          {pluralize(runs, 'run')}
        </div>
      </div>
      <div
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mt-0.5 text-[12px] leading-snug"
        style={{ color: 'var(--wc-navy-muted)' }}
      >
        <span className="min-w-0">
          Norvik S2P · {emp.role}
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
          {hasIssue && <span className="wc-dot wc-dot-brick" />}
          <span>{emergencyStop ? 'Stopped' : emp.autonomy}</span>
        </span>
      </div>
    </button>
  );
};

const HEALTH_CHIP: Record<HomeDigitalEmployee['health'], string> = {
  Healthy: 'wc-chip-ok',
  Attention: 'wc-chip-amber',
  Stopped: 'wc-chip-bad',
};

const DOT_FOR_TONE = { ok: 'wc-dot-ok', amber: 'wc-dot-amber', primary: 'wc-dot-primary', neutral: '' } as const;

const HOME_VALUE_LINE = {
  hours: VALUE_HEADLINE[0].value,
  saving: VALUE_HEADLINE[2].value,
  payback: VALUE_HEADLINE[3].value,
};

interface CfoHomeViewProps {
  currentUser: PersonProfile;
  emergencyStop: boolean;
  cases: OperationalCase[];
  tourTargetId?: string;
  onNavigate: (route: RouteId) => void;
  onOpenCase: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

/**
 * Home for the CFO (UI-06, `home-cobalt.png`). Elena decides nothing here: every row opens
 * the case page. Every figure and line comes from `src/data/cfoData.ts`.
 */
export const CfoHomeView: React.FC<CfoHomeViewProps> = ({
  currentUser,
  emergencyStop,
  cases,
  tourTargetId,
  onNavigate,
  onOpenCase,
  onOpenEmployeeProfile,
}) => {
  const [partOpen, setPartOpen] = useState(false);
  const partRef = useRef<HTMLElement>(null);

  const counts = homeCountsFor(currentUser, cases, 'your team');
  const rows = homeDecisionRows(counts.withOthers, PEOPLE);
  const stages = homeStages(cases, counts.withOthers, PEOPLE);
  const next = suggestedNextStep(cases, PEOPLE);
  const controls = homeControls(cases);
  const employees = homeDigitalEmployees(emergencyStop);
  const timeline = partTimeline(currentUser, cases, S2P_HISTORY_CASES);

  const highlight = (id: string): React.CSSProperties | undefined =>
    tourTargetId === id ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' } : undefined;

  const togglePart = () => {
    const opening = !partOpen;
    setPartOpen(opening);
    if (opening) {
      requestAnimationFrame(() => partRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };

  const muted = { color: 'var(--wc-muted)' } as const;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] xl:grid-rows-[auto_auto_1fr]">
      {/* Date line and headline */}
      <header
        id="home-cycle-header"
        data-tour="home-cycle-header"
        style={highlight('home-cycle-header')}
        className="min-w-0 xl:col-start-1 xl:row-start-1"
      >
        <div className="wc-label">{demoTodayLabel()}</div>
        <h1
          className="mt-2 text-[30px] xl:text-[34px] font-semibold leading-[1.15] wc-wrap-anywhere"
          style={{ color: 'var(--wc-ink)', letterSpacing: '-0.02em' }}
        >
          {counts.headline}
        </h1>
      </header>

      {/* Suggested next step: always the same place, the one card with the next action */}
      {next && (
        <section
          id="tour-home-next-step"
          data-tour="tour-home-next-step"
          aria-labelledby="home-next-step-title"
          style={highlight('tour-home-next-step')}
          className="wc-card-next wc-card-pad min-w-0 xl:col-start-2 xl:row-start-1 xl:row-span-2 self-start"
        >
          <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
            Suggested next step
          </div>
          <h2 id="home-next-step-title" className="mt-2 text-[22px] font-semibold leading-snug" style={{ color: 'var(--wc-ink)' }}>
            {next.title}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed" style={muted}>
            {next.body}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              data-tour="tour-home-open-case"
              onClick={() => onOpenCase(next.caseId)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[14px] font-semibold wc-btn-primary cursor-pointer"
            >
              <span>Open the case</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={togglePart}
              aria-expanded={partOpen}
              aria-controls="home-part-timeline"
              className="inline-flex items-center px-4 py-2.5 text-[14px] font-medium wc-btn-secondary cursor-pointer"
            >
              {partOpen ? 'Hide the part end to end' : 'Follow the part end to end'}
            </button>
          </div>
        </section>
      )}

      {/* Main column */}
      <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-start-2 xl:row-span-2">
        {/* Where the work is today */}
        <section
          id="tour-home-stages"
          data-tour="tour-home-stages"
          aria-labelledby="home-stages-title"
          style={highlight('tour-home-stages')}
          className="wc-card wc-card-pad min-w-0"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="home-stages-title" className="wc-card-title">Where the work is today</h2>
            <span className="text-[13px]" style={muted}>
              {S2P_MISSION.replace(/\.$/, '')}
            </span>
          </div>
          <ol className="relative mt-5 grid grid-cols-6 gap-2">
            <span
              aria-hidden="true"
              className="absolute top-[15px] left-[8%] right-[8%] h-px"
              style={{ backgroundColor: 'var(--wc-line)' }}
            />
            {stages.map((stage) => {
              const waiting = stage.waiting.length > 0;
              return (
                <li key={stage.name} className="relative flex flex-col items-center text-center gap-1 min-w-0">
                  <span
                    className="w-[31px] h-[31px] rounded-full flex items-center justify-center text-[13px] font-semibold tabular-nums"
                    style={
                      waiting
                        ? { backgroundColor: 'var(--wc-accent)', color: 'var(--wc-card)' }
                        : { backgroundColor: 'var(--wc-card)', color: 'var(--wc-muted)', border: '1.5px solid var(--wc-line-strong)' }
                    }
                    aria-hidden="true"
                  >
                    {stage.number}
                  </span>
                  <span className="mt-1.5 text-[14px] font-semibold leading-snug" style={{ color: 'var(--wc-ink)' }}>
                    <span className="sr-only">Stage {stage.number}: </span>
                    {stage.name}
                  </span>
                  <span className="text-[13px] leading-snug wc-wrap-anywhere" style={muted}>
                    {stage.line}
                  </span>
                  <span className={`wc-chip ${stage.live ? 'wc-chip-primary' : 'wc-chip-neutral'} mt-1`}>
                    {stage.live ? 'Digital employee' : 'Manual today'}
                  </span>
                  {stage.waiting.map((w) => (
                    <span key={w.onWhom} className="mt-1 text-[13px] font-semibold leading-snug" style={{ color: 'var(--wc-accent-ink)' }}>
                      {w.text}
                    </span>
                  ))}
                </li>
              );
            })}
          </ol>
        </section>

        {/* Decisions with your team */}
        <section
          id="tour-home-decisions"
          data-tour="tour-home-decisions"
          aria-labelledby="home-decisions-title"
          style={highlight('tour-home-decisions')}
          className="wc-card min-w-0 overflow-hidden"
        >
          <div className="wc-card-pad pb-4 flex items-center justify-between gap-3">
            <h2 id="home-decisions-title" className="wc-card-title">Decisions with your team</h2>
            <button
              type="button"
              onClick={() => onNavigate('s2p-cases')}
              className="inline-flex items-center gap-1 text-[13.5px] font-semibold cursor-pointer"
              style={{ color: 'var(--wc-primary)' }}
            >
              <span>All cases</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
          {rows.length === 0 ? (
            <p className="px-[22px] py-4 text-[14px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              No decisions are waiting with your team.
            </p>
          ) : (
            <ul>
              {rows.map((row) => (
                <li key={row.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                  <button
                    type="button"
                    data-tour={`tour-home-case-${row.id}`}
                    onClick={() => onOpenCase(row.id)}
                    className="w-full text-left px-[22px] py-3.5 flex items-center gap-4 cursor-pointer transition-colors hover:bg-[var(--wc-ground)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold leading-snug" style={{ color: 'var(--wc-ink)' }}>
                        {row.question}
                      </span>
                      <span className="block mt-0.5 text-[13px] leading-snug" style={muted}>
                        {row.line}
                      </span>
                    </span>
                    {row.timeLeft && (
                      <span className="wc-chip wc-chip-amber shrink-0">
                        <span className="wc-dot wc-dot-amber" aria-hidden="true" />
                        {row.timeLeft}
                      </span>
                    )}
                    <span className="wc-figure text-[20px] shrink-0 min-w-[84px] text-right" style={{ color: 'var(--wc-ink)' }}>
                      {row.amount ?? <span className="sr-only">No amount</span>}
                    </span>
                    <ChevronRight size={16} aria-hidden="true" className="shrink-0" style={muted} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="px-[22px] py-3.5 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
            A case reaches you if it is in your amount band, or when every role below you in its chain misses the time limit.
          </p>
        </section>

        {/* Four figures, each with a period and a comparison */}
        <section
          id="tour-home-value"
          data-tour="tour-home-value"
          aria-label="This week's figures"
          style={highlight('tour-home-value')}
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {HOME_FIGURES.map((fig) => (
            <article key={fig.label} className="wc-card wc-card-pad min-w-0">
              <div className="wc-figure text-[32px] leading-none" style={{ color: 'var(--wc-ink)' }}>
                {fig.value}
              </div>
              <div className="mt-3 text-[13.5px] font-semibold leading-snug" style={{ color: 'var(--wc-ink)' }}>
                {fig.label}
              </div>
              <div className="mt-0.5 text-[13px] leading-snug" style={muted}>
                {fig.detail}
              </div>
            </article>
          ))}
        </section>

        {/* Review item M1: the money behind the counts, one click away */}
        <button
          type="button"
          onClick={() => onNavigate('value')}
          className="wc-card wc-card-pad w-full text-left flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-[var(--wc-hover)]"
        >
          <span className="text-[14px]">
            <b className="font-semibold">{HOME_VALUE_LINE.hours}</b> returned to the AP team this week ·{' '}
            <b className="font-semibold">{HOME_VALUE_LINE.saving}</b> net saving a year · payback{' '}
            <b className="font-semibold">{HOME_VALUE_LINE.payback}</b>
            <span style={muted}> · illustrative</span>
          </span>
          <span className="text-[13px] font-medium" style={{ color: 'var(--wc-primary)' }}>
            See value and cash →
          </span>
        </button>

        {/* The part end to end, opened from the Suggested next step */}
        {partOpen && (
          <section
            id="home-part-timeline"
            ref={partRef}
            data-tour="tour-home-end-to-end"
            aria-labelledby="home-part-title"
            tabIndex={-1}
            className="wc-card wc-card-pad min-w-0 scroll-mt-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="home-part-title" className="wc-card-title">{PART_TIMELINE_TITLE}</h2>
              <span className="text-[13px]" style={muted}>
                {S2P_STORY.po4471.part.name} · {S2P_STORY.po4471.supplier.name}
              </span>
            </div>
            <ol className="mt-3">
              {timeline.map((row, i) => (
                <li
                  key={`${row.when}-${i}`}
                  className="py-2.5 grid grid-cols-[120px_minmax(0,1fr)] lg:grid-cols-[130px_minmax(0,1fr)_auto] gap-x-4 gap-y-1 items-start"
                  style={{ borderTop: i === 0 ? undefined : '1px solid var(--wc-line)' }}
                >
                  <div className="text-[13px] tabular-nums" style={muted}>
                    <div>{row.when}</div>
                    {row.stage && <div className="font-semibold" style={{ color: 'var(--wc-ink)' }}>{row.stage}</div>}
                  </div>
                  <div className="text-[13.5px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
                    {row.event}
                    {row.caseLabel && (
                      <div className="mt-0.5">
                        {row.caseId ? (
                          <button
                            type="button"
                            onClick={() => onOpenCase(row.caseId as string)}
                            className="text-[13px] font-semibold underline underline-offset-2 cursor-pointer"
                            style={{ color: 'var(--wc-primary)' }}
                          >
                            {row.caseLabel}
                          </button>
                        ) : (
                          <span className="text-[13px]" style={muted}>{row.caseLabel}</span>
                        )}
                      </div>
                    )}
                  </div>
                  {row.state && (
                    <span className={`wc-chip ${row.tone === 'neutral' ? 'wc-chip-neutral' : `wc-chip-${row.tone}`} col-start-2 lg:col-start-3 justify-self-start`}>
                      {row.tone !== 'neutral' && <span className={`wc-dot ${DOT_FOR_TONE[row.tone]}`} aria-hidden="true" />}
                      {row.state}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {/* Right column below the next step: controls and digital employees */}
      <div className="min-w-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-5 content-start xl:col-start-2 xl:row-start-3">
        <section aria-labelledby="home-controls-title" className="wc-card wc-card-pad min-w-0">
          <h2 id="home-controls-title" className="wc-card-title">Controls held this week</h2>
          <ul className="mt-3 space-y-2.5">
            {controls.map((c) => (
              <li key={c.label} className="flex items-center justify-between gap-3 text-[14px]" style={{ color: 'var(--wc-ink)' }}>
                <span className="min-w-0">{c.label}</span>
                <span className={`wc-chip ${c.tone === 'amber' ? 'wc-chip-amber' : 'wc-chip-ok'} tabular-nums shrink-0`}>
                  {c.count}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="home-employees-title" className="wc-card wc-card-pad min-w-0">
          <h2 id="home-employees-title" className="wc-card-title">Digital employees</h2>
          <ul className="mt-3 space-y-3">
            {employees.map((emp) => (
              <li key={emp.id} className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenEmployeeProfile(emp.id)}
                  className="text-left min-w-0 cursor-pointer"
                >
                  <span className="block text-[14px] font-semibold hover:underline" style={{ color: 'var(--wc-ink)' }}>
                    {emp.name}
                  </span>
                  <span className="block text-[13px]" style={muted}>
                    Runs under {emp.runsUnder}
                  </span>
                </button>
                <span className={`wc-chip ${HEALTH_CHIP[emp.health]} shrink-0`}>
                  <span
                    className={`wc-dot ${emp.health === 'Healthy' ? 'wc-dot-ok' : emp.health === 'Attention' ? 'wc-dot-amber' : 'wc-dot-bad'}`}
                    aria-hidden="true"
                  />
                  {emp.health}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
