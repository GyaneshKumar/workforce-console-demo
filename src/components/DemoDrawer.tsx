import React, { useEffect } from 'react';
import { Building2, Calendar, Clock, Database, FileCheck2, Power, RotateCcw, X } from 'lucide-react';
import { SWITCH_ON_DONE, SWITCH_ON_HELP } from '../domain/switchOn';
import { OnboardingDemoControls } from './OnboardingDemoControls';
import { BUSINESS_DAYS } from '../data/mockData';
import { personName, SETUP_BOOTSTRAP } from '../data/setupData';
import { DataSource, LlmMode } from '../types/console';
import type { EvidenceControl } from '../utils/evidenceControl';
import { useModalFocus } from './useModalFocus';

interface DemoDrawerProps {
  open: boolean;
  onClose: () => void;
  businessDay: number;
  cycleRan: boolean;
  llmMode: LlmMode;
  dataSource: DataSource;
  onGoToDay2: () => void;
  onRunCycle: () => void;
  onSetLlmMode: (mode: LlmMode) => void;
  onSetDataSource: (source: DataSource) => void;
  onResetDemo: () => void;
  onStartSetup: () => void;
  /** OP-01: whether the live sample organisation is open (Return is offered only when it is not). */
  inLiveSample: boolean;
  onReturnToLive: () => void;
  /** "Tembusu evidence received" (R7). */
  evidence: EvidenceControl;
  onEvidenceReceived: () => void;
  /** The demo clock, as "Tue 17 Nov, 11:30" (K6). */
  clockLabel: string;
  /** K6 "Move time forward": the demo clock moves on 24 hours; time limits that pass escalate. */
  onMoveTimeForward: () => void;
  /** D3: whether "Switch on three more digital employees" has been used since the last reset. */
  switchedOn: boolean;
  onSwitchOn: () => void;
}

export const DemoDrawer: React.FC<DemoDrawerProps> = ({
  open,
  onClose,
  businessDay,
  cycleRan,
  llmMode,
  dataSource,
  onGoToDay2,
  onRunCycle,
  onSetLlmMode,
  onSetDataSource,
  onResetDemo,
  onStartSetup,
  inLiveSample,
  onReturnToLive,
  evidence,
  onEvidenceReceived,
  clockLabel,
  onMoveTimeForward,
  switchedOn,
  onSwitchOn,
}) => {
  // Escape closes the drawer, as on every other dialog.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const dialogRef = useModalFocus<HTMLDivElement>(open);

  if (!open) return null;

  const dayMeta = BUSINESS_DAYS[businessDay] ?? BUSINESS_DAYS[1];

  return (
    <div ref={dialogRef} className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Demo controls">
      <div
        className="fixed inset-0"
        style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
        onClick={onClose}
      />

      <aside
        className="relative z-10 w-full max-w-[400px] h-full overflow-y-auto p-6 flex flex-col gap-5"
        style={{
          backgroundColor: 'var(--wc-card)',
          borderLeft: '1px solid var(--wc-border)',
          boxShadow: 'var(--wc-shadow-drawer)',
          color: 'var(--wc-navy)',
        }}
      >
        <div
          className="flex items-start justify-between gap-3 pb-4"
          style={{ borderBottom: '1px solid var(--wc-border)' }}
        >
          <div className="min-w-0">
            <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">Demo controls</h2>
            <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Step the business day, language model mode, or data source.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo controls"
            className="p-2 wc-btn-outline cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* The duty case's evidence arriving (rohan-s2p-process.md section 4.2) */}
        <section className="space-y-2.5 min-w-0" data-tour="tour-demo-evidence">
          <div className="text-[15px] font-medium flex items-center gap-2">
            <FileCheck2 size={18} />
            <span>Case {evidence.caseId}</span>
          </div>
          <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {evidence.help}
          </p>
          <button
            type="button"
            onClick={onEvidenceReceived}
            disabled={!evidence.enabled}
            aria-describedby={evidence.why ? 'demo-evidence-why' : undefined}
            className={`px-4 py-2 text-[13px] font-medium ${evidence.enabled ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
          >
            {evidence.label}
          </button>
          {evidence.why && (
            <p id="demo-evidence-why" className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              {evidence.why}
            </p>
          )}
        </section>

        {/* Three more digital employees (rohan-digital-employees.md section 5) */}
        <section className="space-y-2.5 min-w-0" data-tour="tour-demo-switch-on">
          <div className="text-[15px] font-medium flex items-center gap-2">
            <Power size={18} />
            <span>Three more digital employees</span>
          </div>
          <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {SWITCH_ON_HELP}
          </p>
          <button
            type="button"
            onClick={onSwitchOn}
            disabled={switchedOn}
            aria-describedby={switchedOn ? 'demo-switch-on-done' : undefined}
            className={`px-4 py-2 text-[13px] font-medium ${switchedOn ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'}`}
          >
            Switch on three more digital employees
          </button>
          {switchedOn && (
            <p id="demo-switch-on-done" className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              {SWITCH_ON_DONE}
            </p>
          )}
        </section>

        {/* The demo clock (K6): time limits pass and cases move to the role above */}
        <section className="space-y-2.5 min-w-0" data-tour="tour-demo-clock">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[15px] font-medium flex items-center gap-2">
              <Clock size={18} />
              <span>Demo clock</span>
            </span>
            <span className="text-[13px] font-medium tabular-nums">{clockLabel}</span>
          </div>
          <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Moves the clock on 24 hours. A case whose time limit passes moves to the role above.
          </p>
          <button
            type="button"
            onClick={onMoveTimeForward}
            className="px-4 py-2 text-[13px] font-medium wc-btn-secondary cursor-pointer"
          >
            Move time forward 24 hours
          </button>
        </section>

        {/* EO-04, EO-05: the first review, and a person joins, leaves or moves, after go-live */}
        <OnboardingDemoControls />

        {/* Business Day */}
        <section className="wc-tile-green p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-medium flex items-center gap-1.5" style={{ color: 'var(--wc-navy-muted)' }}>
              <Calendar size={18} className="shrink-0" />
              <span>Business day</span>
            </span>
            <span className="text-[13px] font-medium tabular-nums">{dayMeta.chip}</span>
          </div>
          <p className="text-[15px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {cycleRan
              ? 'Today’s operational cycle has completed across Source to Pay.'
              : 'No cycle has run yet on this business day.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {!cycleRan && (
              <button
                type="button"
                onClick={onRunCycle}
                className="px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer"
              >
                Run today&apos;s cycle
              </button>
            )}
            <button
              type="button"
              onClick={onGoToDay2}
              disabled={businessDay === 2}
              className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer disabled:opacity-50"
            >
              {businessDay === 2 ? 'On Day 2' : 'Go to day 2'}
            </button>
          </div>
        </section>

        {/* Language Model Mode */}
        <section className="space-y-2.5 min-w-0">
          <div className="text-[15px] font-medium">Language model</div>
          <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Controls how Ask answers questions. Off: Ask answers nothing and points to the query builder. Recorded: Ask replies with seeded answers. Live: no model is connected in this demo, so Ask says so and replies with the seeded answer.
          </p>
          <div
            className="grid grid-cols-3 gap-1.5 p-1.5 wc-control"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
          >
            {(['Off', 'Recorded', 'Live'] as LlmMode[]).map((mode) => {
              const active = llmMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSetLlmMode(mode)}
                  className="py-2 px-2 text-[13px] font-medium wc-control transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </section>

        {/* Data source */}
        <section className="space-y-2.5 min-w-0">
          <div className="text-[15px] font-medium flex items-center gap-2">
            <Database size={18} />
            <span>Data source</span>
          </div>
          <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Seeded runs on demo data with nothing else running. Live sandbox reads Norvik&apos;s records from Odoo through the integration gateway.
          </p>
          <div
            className="grid grid-cols-2 gap-1.5 p-1.5 wc-control"
            role="radiogroup"
            aria-label="Data source"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
          >
            {(['Seeded', 'Live sandbox'] as DataSource[]).map((source) => {
              const active = dataSource === source;
              return (
                <button
                  key={source}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSetDataSource(source)}
                  className="py-2 px-2 text-[13px] font-medium wc-control transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {source}
                </button>
              );
            })}
          </div>
        </section>

        {/* OP-01 rule 8: Organisation state */}
        <section className="space-y-2.5 min-w-0" data-testid="demo-organisation-state">
          <div className="text-[15px] font-medium flex items-center gap-2">
            <Building2 size={18} />
            <span>Organisation state</span>
          </div>
          <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {inLiveSample ? 'You are in the live sample organisation.' : 'You are in the empty organisation; the live sample organisation is kept.'} The empty organisation opens the set-up of Norvik Technologies signed in as {personName(SETUP_BOOTSTRAP.firstAdminId)}, the first administrator. Only they and {personName(SETUP_BOOTSTRAP.sponsorId)}, the sponsor, can sign in yet.
          </p>
          <div className="flex flex-col items-start gap-2">
            <button type="button" onClick={onResetDemo} className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer">
              Reset the live sample organisation
            </button>
            <button type="button" onClick={onStartSetup} className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer">
              Start from an empty organisation
            </button>
            {!inLiveSample && (
              <button type="button" onClick={onReturnToLive} className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer">
                Return to the live sample organisation
              </button>
            )}
          </div>
        </section>

        {/* Reset */}
        <div className="mt-auto pt-4" style={{ borderTop: '1px solid var(--wc-border)' }}>
          <button
            type="button"
            onClick={onResetDemo}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-[15px] font-medium wc-btn-outline cursor-pointer"
          >
            <RotateCcw size={18} />
            <span>Reset demo</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
