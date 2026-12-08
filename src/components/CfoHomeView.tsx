import React from 'react';
import {
  ALL_S2P_STEPS,
  S2P_STAGE_NAMES,
  S2P_STAGES,
  s2pLiveStepCodes,
} from '../data/s2pFlowData';
import { money, S2P_STORY, S2PStageName } from '../data/s2pStory';
import { homeDecisionsHeadline, teamDecisionsFor, timeLeftLabel } from '../data/s2pCases';
import { ArrowRight } from 'lucide-react';
import {
  CFO_END_TO_END_STORY,
  CFO_VALUE_TILES,
} from '../data/cfoData';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import { SUPERVISOR_INCIDENTS } from '../data/mockData';
import {
  DigitalEmployeeRecord,
  InboxDecision,
  OperationalCase,
  PersonProfile,
  RouteId,
} from '../types/console';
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
 * One card a stage for Home. Which steps are live comes from the step table in
 * `s2pFlowData.ts`, so a person step is never credited as live.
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

const Sparkline: React.FC<{ values: number[]; label: string }> = ({ values, label }) => {
  const width = 42;
  const height = 16;
  const pad = 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const coords = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / range) * (height - pad * 2);
    return { x, y };
  });

  const points = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      role="img"
      aria-label={`${label} 8-week trend`}
    >
      <polyline
        fill="none"
        stroke="var(--wc-navy)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      {last && (
        <circle
          cx={last.x}
          cy={last.y}
          r="2"
          fill="var(--wc-navy)"
        />
      )}
    </svg>
  );
};

interface CfoHomeViewProps {
  currentUser: PersonProfile;
  businessDay: number;
  cycleRan: boolean;
  emergencyStop: boolean;
  cases: OperationalCase[];
  decisions: InboxDecision[];
  dutyDecisionOutcome: 'pending' | 'approved' | 'rejected';
  scopedEmployees: DigitalEmployeeRecord[];
  limitsChangedCount?: number;
  tourTargetId?: string;
  onRunCycle: () => void;
  onNavigate: (route: RouteId) => void;
  onOpenCaseModal: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

export const CfoHomeView: React.FC<CfoHomeViewProps> = ({
  currentUser,
  cycleRan,
  emergencyStop,
  cases,
  decisions,
  dutyDecisionOutcome,
  limitsChangedCount = 2,
  tourTargetId,
  onNavigate,
  onOpenCaseModal,
  onOpenEmployeeProfile,
}) => {
  // R5: the CFO decides none of the open cases; the four are with her team, in time-left order.
  const headline = homeDecisionsHeadline(currentUser, cases);
  const teamDecisions = teamDecisionsFor(currentUser, cases).map((c) => ({
    id: c.id,
    question: c.title,
    amount: c.amount === undefined ? null : money(c.amount),
    raisedBy: c.raisedByLabel ?? c.digitalEmployee,
    raisedByDigital: c.raisedBy?.kind !== 'person',
    stepLabel: [c.stageLine ?? c.scope, c.decidesText, timeLeftLabel(c) && `${timeLeftLabel(c)} left`]
      .filter(Boolean)
      .join(' · '),
  }));

  const recentDecisionsToday = decisions
    .filter((d) => d.period === 'Today')
    .slice(0, 3);

  const lastStoryStep = CFO_END_TO_END_STORY.length;
  const endToEndStory = CFO_END_TO_END_STORY.map((step) => {
    if (step.stepNumber !== lastStoryStep) return step;
    if (dutyDecisionOutcome === 'approved') {
      return {
        ...step,
        title: 'Correction approved',
        statusTone: 'sage' as const,
      };
    }
    if (dutyDecisionOutcome === 'rejected') {
      return {
        ...step,
        title: 'Returned to Trade compliance analyst',
        statusTone: 'tan' as const,
      };
    }
    return step;
  });

  const highlightStyle = (id: string) =>
    tourTargetId === id
      ? {
          outline: '3px solid var(--wc-primary)',
          outlineOffset: '4px',
        }
      : undefined;

  return (
    <div className="space-y-3 @container">
      {/* 1. GREETING CARD */}
      <section
        id="home-cycle-header"
        style={highlightStyle('home-cycle-header')}
        className="wc-card px-4 sm:px-5 py-3 min-w-0"
      >
        <div className="space-y-0.5">
          <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Week of 11-17 Nov · Norvik Technologies · figures illustrative
          </div>
          <h2 className="font-display text-[22px] font-medium leading-snug">
            Good morning, Elena
          </h2>
          <p className="text-[13px] leading-snug" style={{ color: 'var(--wc-navy-muted)' }}>
            {emergencyStop
              ? 'Digital employees are paused under Governance emergency stop.'
              : headline}
          </p>
        </div>
      </section>

      {/* 2. VALUE TILES (5 in ONE row of equal width whenever content width > 900px) */}
      <section
        id="tour-home-value"
        data-tour="tour-home-value"
        aria-label="Weekly value metrics"
        style={
          {
            ...highlightStyle('tour-home-value'),
            '--cfo-cols': CFO_VALUE_TILES.length,
          } as React.CSSProperties
        }
        className="cfo-value-tiles-grid"
      >
        {CFO_VALUE_TILES.map((tile) => (
          <article
            key={tile.id}
            className="wc-card p-2.5 flex flex-col justify-between gap-1.5 min-w-0"
          >
            <div className="flex items-start justify-between gap-1 min-w-0">
              <div
                className="text-[12px] font-medium leading-tight min-w-0 truncate"
                style={{ color: 'var(--wc-navy-muted)' }}
                title={tile.label}
              >
                {tile.label}
              </div>
              <span
                className="text-[10px] shrink-0 whitespace-nowrap"
                style={{ color: 'var(--wc-navy-subtle)' }}
              >
                illustrative
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-1.5">
              <div className="font-display text-[22px] font-medium leading-none tabular-nums">
                {tile.value}
              </div>
              <Sparkline values={tile.sparkline} label={tile.label} />
            </div>

            <p className="text-[11px] leading-tight truncate" style={{ color: 'var(--wc-navy-muted)' }} title={tile.note}>
              {tile.note}
            </p>
          </article>
        ))}
      </section>

      {/* 3. TWO COLUMNS: Left 2/3 Needs your decision + Decided today; Right 1/3 Can you trust it? */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-start">
        {/* Left Column (about 2/3 width): Needs your decision & Decided today */}
        <div className="lg:col-span-2 wc-card p-3.5 sm:p-4 space-y-2.5 min-w-0">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-[17px] font-medium">Decisions with your team</h3>
                <p className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                  {pluralize(teamDecisions.length, 'decision')} waiting
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="text-[12px] font-medium underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                style={{ color: 'var(--wc-navy)' }}
              >
                Open inbox
              </button>
            </div>

            {teamDecisions.length === 0 ? (
              <div
                className="p-2.5 text-[13px] wc-control"
                style={{
                  backgroundColor: 'transparent',
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                No decisions are waiting.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
                {teamDecisions.map((item) => (
                  <div
                    key={item.id}
                    className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium leading-snug">
                        {item.question}
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]"
                        style={{ color: 'var(--wc-navy-muted)' }}
                      >
                        {item.amount && (
                          <>
                            <span className="font-medium tabular-nums" style={{ color: 'var(--wc-navy)' }}>
                              {item.amount}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>
                          Raised by{' '}
                          {item.raisedByDigital ? (
                            <button
                              type="button"
                              onClick={() => onOpenEmployeeProfile(item.raisedBy)}
                              className="font-medium underline underline-offset-2 cursor-pointer"
                              style={{ color: 'var(--wc-navy)' }}
                            >
                              {item.raisedBy}
                            </button>
                          ) : (
                            <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>
                              {item.raisedBy}
                            </span>
                          )}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.stepLabel}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenCaseModal(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Open case</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Decided today directly under the list */}
          <div className="pt-2.5 space-y-1.5" style={{ borderTop: '1px solid var(--wc-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Decided today
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="text-[11px] font-medium underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                style={{ color: 'var(--wc-navy)' }}
              >
                See history in inbox
              </button>
            </div>
            {recentDecisionsToday.length === 0 ? (
              <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                No decisions recorded today yet.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
                {recentDecisionsToday.map((dec) => (
                  <div
                    key={dec.id}
                    className="py-1 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-medium wc-wrap-anywhere">{dec.caseTitle}</span>
                      <span style={{ color: 'var(--wc-navy-muted)' }}>
                        {' '}· {dec.decidedBy}
                      </span>
                    </div>
                    <span
                      className="text-[11px] whitespace-nowrap shrink-0 tabular-nums"
                      style={{ color: 'var(--wc-navy-muted)' }}
                    >
                      {dec.timestamp.replace('Today · ', '')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (about 1/3 width): Can you trust it? panel */}
        <div className="wc-card p-3.5 sm:p-4 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-[17px] font-medium">Can you trust it?</h3>
            <span className="text-[11px] shrink-0" style={{ color: 'var(--wc-navy-subtle)' }}>
              illustrative
            </span>
          </div>

          {/* Top section: Handled without you */}
          <div className="space-y-1">
            <div
              className="text-[12px] font-medium"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              Handled without you
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[12.5px] py-0.5">
                <span className="font-medium whitespace-nowrap">
                  {pluralize(S2P_STORY.weeklyInvoices.touchless, 'invoice')}
                </span>
                <span className="text-[11.5px] truncate text-right" style={{ color: 'var(--wc-navy-muted)' }}>
                  Source to Pay · {S2P_STORY.tolerance}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom section: Controls */}
          <div className="pt-2 space-y-1" style={{ borderTop: '1px solid var(--wc-border)' }}>
            <div
              className="text-[12px] font-medium"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              Controls
            </div>
            <div className="space-y-1">
              {/* Section 3.5: controls held this week, from the story. */}
              {S2P_STORY.controlsHeld
                .filter((control) => control.label !== 'supervisor incident open')
                .map((control) => (
                  <div key={control.label} className="flex items-center justify-between gap-2 text-[12.5px] py-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`wc-dot ${control.tone === 'amber' ? 'wc-dot-amber' : 'wc-dot-ok'} shrink-0`} />
                      <span className="leading-snug">
                        {control.label} {control.count}
                      </span>
                    </div>
                  </div>
                ))}
              <div className="flex items-center justify-between gap-2 text-[12.5px] py-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="wc-dot wc-dot-navy shrink-0" />
                  <span className="truncate">
                    {limitsChangedCount} {limitsChangedCount === 1 ? 'limit' : 'limits'} changed with approval
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('governance')}
                  className="text-[11.5px] font-medium underline underline-offset-2 shrink-0 cursor-pointer"
                  style={{ color: 'var(--wc-navy)' }}
                >
                  Governance
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[12.5px] py-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="wc-dot wc-dot-tan shrink-0" />
                  <span className="truncate">
                    {pluralize(SUPERVISOR_INCIDENTS.length, 'supervisor incident')} open
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('supervisor')}
                  className="text-[11.5px] font-medium underline underline-offset-2 shrink-0 cursor-pointer"
                  style={{ color: 'var(--wc-navy)' }}
                >
                  Supervisor
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ONE PART, END TO END (compact single row of small cards, full width) */}
      <section
        id="tour-home-end-to-end"
        data-tour="tour-home-end-to-end"
        style={highlightStyle('tour-home-end-to-end')}
        className="wc-card p-3.5 space-y-2 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-[17px] font-medium">One part, end to end</h3>
            <p className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
              NVK-IC-2207 driver chip (NX-800 module · Tembusu Microdevices Sdn Bhd · illustrative)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('s2p-flow')}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            style={{ color: 'var(--wc-navy)' }}
          >
            <span>See the whole story</span>
            <ArrowRight size={13} />
          </button>
        </div>

        <div
          className="cfo-end-to-end-grid"
          style={{ '--cfo-cols': endToEndStory.length } as React.CSSProperties}
        >
          {endToEndStory.map((step) => (
            <div
              key={step.stepNumber}
              className="wc-tile-cream p-2.5 flex flex-col justify-between gap-1.5 min-w-0"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                  <span className={`wc-dot ${step.statusTone === 'sage' ? 'wc-dot-sage' : 'wc-dot-tan'}`} />
                  <span>Step {step.stepNumber}</span>
                </div>
                <div className="text-[13px] font-medium leading-snug line-clamp-2" title={step.title}>
                  {step.title}
                </div>
              </div>

              <div
                className="pt-1.5 space-y-0.5 text-[11px] leading-tight"
                style={{ borderTop: '1px solid var(--wc-border)' }}
              >
                <div>
                  <span style={{ color: 'var(--wc-navy-muted)' }}>Digital: </span>
                  {step.digitalEmployee ? (
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeProfile(step.digitalEmployee ?? '')}
                      className="font-medium underline underline-offset-2 text-left cursor-pointer"
                      style={{ color: 'var(--wc-navy)' }}
                      title={step.digitalEmployee}
                    >
                      {step.digitalEmployee}
                    </button>
                  ) : (
                    <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>
                      Manual today
                    </span>
                  )}
                </div>
                <div>
                  <span style={{ color: 'var(--wc-navy-muted)' }}>Person: </span>
                  <span className="font-medium" style={{ color: 'var(--wc-navy)' }} title={step.decidedBy}>
                    {step.decidedBy}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
