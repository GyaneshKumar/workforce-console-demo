import React from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import {
  CFO_END_TO_END_STORY,
  CFO_NEEDS_DECISION,
  CFO_PILLAR_CARDS,
  CFO_VALUE_TILES,
} from '../data/cfoData';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import {
  DemoFaults,
  DigitalEmployeeRecord,
  InboxDecision,
  OperationalCase,
  PersonProfile,
  ProcessScope,
  RouteId,
} from '../types/console';
import { formatProcessLabel, pluralize } from '../utils/format';
import { getDecisionsForUser } from '../utils/inboxDecisions';

export interface S2PMoveSummary {
  moveNumber: number;
  name: 'Need' | 'Source' | 'Order' | 'Receive' | 'Invoice' | 'Pay';
  live: boolean;
  status: string;
}

const PRIORITY_EMPLOYEE_ORDER = [
  'emp-depot',
  'emp-onboarding-assistant',
  'emp-trade-compliance-analyst',
  'emp-match-assistant',
  'emp-sentry',
  'emp-scout',
];

export function selectTopSixEmployees(employees: DigitalEmployeeRecord[]): DigitalEmployeeRecord[] {
  const rank = (id: string) => {
    const idx = PRIORITY_EMPLOYEE_ORDER.indexOf(id);
    return idx === -1 ? PRIORITY_EMPLOYEE_ORDER.length : idx;
  };
  return [...employees].sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 6);
}

const CASE_DECISION_META: Record<string, { amount: string; stepLabel: string }> = {
  'S2P-6104': { amount: '$42,000 · illustrative', stepLabel: 'Source 2.7' },
  'S2P-6105': { amount: '$10,500 · illustrative', stepLabel: 'Pay 6.1' },
  'S2P-3102': { amount: '$42,000 · illustrative', stepLabel: 'Order 3.1' },
  'STK-2042': { amount: '$11,200 · illustrative', stepLabel: 'Inventory Act' },
};

export function buildS2PSixMoves(cycleRan: boolean, seedWeekHistory = false): S2PMoveSummary[] {
  const activeRun = cycleRan || seedWeekHistory;
  return [
    {
      moveNumber: 1,
      name: 'Need',
      live: false,
      status: activeRun ? 'Manual · req intake' : 'Not onboarded yet',
    },
    {
      moveNumber: 2,
      name: 'Source',
      live: true,
      status: cycleRan
        ? '2.7 live · 3 cleared'
        : seedWeekHistory
          ? '2.7 live · week active'
          : '2.7 live',
    },
    {
      moveNumber: 3,
      name: 'Order',
      live: false,
      status: activeRun ? 'Manual · PO-4471' : 'Not onboarded yet',
    },
    {
      moveNumber: 4,
      name: 'Receive',
      live: false,
      status: activeRun ? 'Manual · lot L-2211' : 'Not onboarded yet',
    },
    {
      moveNumber: 5,
      name: 'Invoice',
      live: false,
      status: activeRun ? 'Manual · 4-doc pack' : 'Not onboarded yet',
    },
    {
      moveNumber: 6,
      name: 'Pay',
      live: true,
      status: cycleRan
        ? '6.1 live · 7 matched'
        : seedWeekHistory
          ? '6.1 live · week active'
          : '6.1 live',
    },
  ];
}

export const DigitalEmployeeTodayItem: React.FC<{
  emp: DigitalEmployeeRecord;
  runs: number;
  emergencyStop: boolean;
  isDepotFault: boolean;
  onClick: () => void;
}> = ({ emp, runs, emergencyStop, isDepotFault, onClick }) => {
  const hasIssue = emergencyStop || isDepotFault;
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
          {isDepotFault ? '1 failed' : pluralize(runs, 'run')}
        </div>
      </div>
      <div
        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mt-0.5 text-[12px] leading-snug"
        style={{ color: 'var(--wc-navy-muted)' }}
      >
        <span className="min-w-0">
          {emp.process === 'all'
            ? 'Shared (Inv, S2P & Trade)'
            : emp.flowId === 'source-to-pay'
              ? 'Norvik S2P'
              : formatProcessLabel(emp.flowId)}{' '}
          · {emp.role}
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
          {hasIssue && <span className="wc-dot wc-dot-brick" />}
          <span>{emergencyStop ? 'Stopped' : isDepotFault ? 'Attention' : emp.autonomy}</span>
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
  faults: DemoFaults;
  cases: OperationalCase[];
  decisions: InboxDecision[];
  dutyDecisionOutcome: 'pending' | 'approved' | 'rejected';
  processScope: ProcessScope;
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
  const decisionCases = getDecisionsForUser({
    currentUser,
    cycleRan,
    cases,
    processScope: 'all',
  });

  const visibleDecisions = decisionCases.map((c, idx) => {
    const meta = CASE_DECISION_META[c.id];
    const fallback = CFO_NEEDS_DECISION[idx];
    return {
      id: c.id,
      question: c.title,
      amount: meta?.amount ?? fallback?.amount ?? 'illustrative',
      proposedBy: c.digitalEmployee,
      stepLabel: meta?.stepLabel ?? c.scope,
      targetRoute: (c.flowId === 'inventory'
        ? 'inventory-cases'
        : c.flowId === 'trade-compliance'
          ? 'tc-cases'
          : 's2p-cases') as RouteId,
    };
  });

  const recentDecisionsToday = decisions
    .filter((d) => d.period === 'Today')
    .slice(0, 3);

  const endToEndStory = CFO_END_TO_END_STORY.map((step) => {
    if (step.stepNumber !== 6) return step;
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
              : `This week your digital employees handled the routine work across inventory, procurement and trade compliance. ${visibleDecisions.length} ${visibleDecisions.length === 1 ? 'decision needs' : 'decisions need'} you.`}
          </p>
        </div>
      </section>

      {/* 2. VALUE TILES (5 in ONE row of equal width whenever content width > 900px) */}
      <section
        id="tour-home-value"
        data-tour="tour-home-value"
        aria-label="Weekly value metrics"
        style={highlightStyle('tour-home-value')}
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

      {/* BY PILLAR ROW (3 equal cards: Procurement, Inventory, Trade compliance) */}
      <section aria-label="By pillar" className="space-y-1.5 min-w-0">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="font-display text-[17px] font-medium leading-tight">By pillar</h3>
          <span className="text-[11px]" style={{ color: 'var(--wc-navy-subtle)' }}>
            illustrative
          </span>
        </div>

        <div className="cfo-pillars-grid">
          {CFO_PILLAR_CARDS.map((pillar) => (
            <article
              key={pillar.id}
              data-tour={`tour-pillar-${pillar.id}`}
              className="wc-card p-3 space-y-2 min-w-0 flex flex-col justify-between"
            >
              <div
                className="flex items-center justify-between gap-2 pb-1.5"
                style={{ borderBottom: '1px solid var(--wc-border)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <h4 className="font-display text-[16px] font-medium leading-tight truncate">
                    {pillar.name}
                  </h4>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0"
                    style={{ color: 'var(--wc-navy-muted)' }}
                  >
                    <span
                      className={`wc-dot ${pillar.statusTone === 'sage' ? 'wc-dot-sage' : 'wc-dot-tan'}`}
                      aria-hidden="true"
                    />
                    <span>{pillar.status}</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(pillar.flowRoute)}
                  className="inline-flex items-center gap-1 text-[12px] font-medium underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
                  style={{ color: 'var(--wc-navy)' }}
                >
                  <span>Open</span>
                  <ArrowRight size={12} />
                </button>
              </div>

              <div className="space-y-1.5">
                {pillar.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="flex items-baseline justify-between gap-2 text-[12px] leading-tight min-w-0"
                  >
                    <span
                      className="min-w-0 truncate"
                      style={{ color: 'var(--wc-navy-muted)' }}
                      title={metric.label}
                    >
                      {metric.label}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap tabular-nums">
                      <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>
                        {metric.value}
                      </span>
                      {metric.detail && (
                        <span className="text-[11px]" style={{ color: 'var(--wc-navy-muted)' }}>
                          ({metric.detail})
                        </span>
                      )}
                      {metric.trend === 'up' ? (
                        <ArrowUpRight size={12} style={{ color: 'var(--wc-sage)' }} aria-hidden="true" />
                      ) : metric.trend === 'down' ? (
                        <ArrowDownRight size={12} style={{ color: 'var(--wc-sage)' }} aria-hidden="true" />
                      ) : (
                        <ArrowRight size={12} style={{ color: 'var(--wc-tan)' }} aria-hidden="true" />
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3. TWO COLUMNS: Left 2/3 Needs your decision + Decided today; Right 1/3 Can you trust it? */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-start">
        {/* Left Column (about 2/3 width): Needs your decision & Decided today */}
        <div className="lg:col-span-2 wc-card p-3.5 sm:p-4 space-y-2.5 min-w-0">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-[17px] font-medium">Needs your decision</h3>
                <p className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                  {pluralize(visibleDecisions.length, 'decision')} waiting · illustrative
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

            {visibleDecisions.length === 0 ? (
              <div
                className="p-2.5 text-[13px] wc-control"
                style={{
                  backgroundColor: 'transparent',
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                All pending decisions have been resolved.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
                {visibleDecisions.map((item) => (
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
                        <span className="font-medium tabular-nums" style={{ color: 'var(--wc-navy)' }}>
                          {item.amount}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Proposed by{' '}
                          <button
                            type="button"
                            onClick={() => onOpenEmployeeProfile(item.proposedBy)}
                            className="font-medium underline underline-offset-2 cursor-pointer"
                            style={{ color: 'var(--wc-navy)' }}
                          >
                            {item.proposedBy}
                          </button>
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

          {/* Top section: Handled without you (Inventory, Source to Pay, Trade compliance) */}
          <div className="space-y-1">
            <div
              className="text-[12px] font-medium"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              Handled without you
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[12.5px] py-0.5">
                <span className="font-medium whitespace-nowrap">212 stock checks</span>
                <span className="text-[11.5px] truncate text-right" style={{ color: 'var(--wc-navy-muted)' }}>
                  Inventory · positions &amp; bounded restocks
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-[12.5px] py-0.5">
                <span className="font-medium whitespace-nowrap">148 invoices</span>
                <span className="text-[11.5px] truncate text-right" style={{ color: 'var(--wc-navy-muted)' }}>
                  Source to Pay · within $25 / 1% tolerance
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-[12.5px] py-0.5">
                <span className="font-medium whitespace-nowrap">37 screenings</span>
                <span className="text-[11.5px] truncate text-right" style={{ color: 'var(--wc-navy-muted)' }}>
                  Trade compliance · 0 hits &amp; origin checks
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
              <div className="flex items-center justify-between gap-2 text-[12.5px] py-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="wc-dot wc-dot-sage shrink-0" />
                  <span className="truncate">0 segregation-of-duties breaks</span>
                </div>
                <span className="text-[11.5px] shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                  Enforced
                </span>
              </div>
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
                  <span className="truncate">1 supervisor incident open</span>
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

      {/* 4. ONE PART, END TO END (compact single row of six small cards, full width) */}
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

        <div className="cfo-end-to-end-grid">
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
                  <button
                    type="button"
                    onClick={() => onOpenEmployeeProfile(step.digitalEmployee)}
                    className="font-medium underline underline-offset-2 text-left cursor-pointer"
                    style={{ color: 'var(--wc-navy)' }}
                    title={step.digitalEmployee}
                  >
                    {step.digitalEmployee}
                  </button>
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
