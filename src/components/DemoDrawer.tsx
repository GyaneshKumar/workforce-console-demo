import React from 'react';
import { Calendar, Database, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { BUSINESS_DAYS } from '../data/mockData';
import { DataSource, DemoFaults, LlmMode } from '../types/console';

interface DemoDrawerProps {
  open: boolean;
  onClose: () => void;
  businessDay: number;
  cycleRan: boolean;
  llmMode: LlmMode;
  dataSource: DataSource;
  faults: DemoFaults;
  onGoToDay2: () => void;
  onRunCycle: () => void;
  onSetLlmMode: (mode: LlmMode) => void;
  onSetDataSource: (source: DataSource) => void;
  onToggleFault: (key: keyof DemoFaults) => void;
  onResetDemo: () => void;
}

export const DemoDrawer: React.FC<DemoDrawerProps> = ({
  open,
  onClose,
  businessDay,
  cycleRan,
  llmMode,
  dataSource,
  faults,
  onGoToDay2,
  onRunCycle,
  onSetLlmMode,
  onSetDataSource,
  onToggleFault,
  onResetDemo,
}) => {
  if (!open) return null;

  const dayMeta = BUSINESS_DAYS[businessDay] ?? BUSINESS_DAYS[1];

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Demo controls">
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
              Step the business day, language model mode, or fault switches.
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
              ? 'Today’s operational cycle has completed across Inventory and Source to Pay.'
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
            Controls how Inventory enquiries assistant and Daily briefing assistant draft explanations and daily briefs.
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

        {/* Fault Switches */}
        <section className="space-y-3">
          <div className="text-[15px] font-medium flex items-center gap-2">
            <ShieldAlert size={18} />
            <span>Fault switches</span>
          </div>
          <div className="space-y-2.5">
            {(
              [
                {
                  key: 'dataFeedDelay' as const,
                  label: 'Plant South ERP feed delay',
                  detail: 'Holds Inventory data quality analyst Stage 1 sign-off and alerts Supervisor.',
                },
                {
                  key: 'supervisorEscalation' as const,
                  label: 'Supervisor escalation threshold test',
                  detail: 'Raises a Supervisor policy review incident banner.',
                },
                {
                  key: 'depotRunFailure' as const,
                  label: 'Replenishment planner failed run',
                  detail: 'Increments Failed runs and marks Replenishment planner Attention.',
                },
              ] as const
            ).map((item) => {
              const enabled = faults[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => onToggleFault(item.key)}
                  className="w-full text-left p-4 flex items-start justify-between gap-3 cursor-pointer transition-colors"
                  style={{
                    borderRadius: 'var(--wc-radius-tile)',
                    backgroundColor: 'var(--wc-card)',
                    border: enabled ? '1px solid var(--wc-primary)' : '1px solid var(--wc-border)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium flex items-center gap-2">
                      {enabled && <span className="wc-dot wc-dot-brick" />}
                      <span className="wc-wrap-anywhere">{item.label}</span>
                    </div>
                    <div className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      {item.detail}
                    </div>
                  </div>
                  <span
                    className="shrink-0 w-10 h-6 rounded-full p-0.5 transition-colors flex items-center"
                    style={{
                      backgroundColor: enabled ? 'var(--wc-primary)' : 'var(--wc-border-strong)',
                      justifyContent: enabled ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <span
                      className="w-5 h-5 rounded-full"
                      style={{ backgroundColor: 'var(--wc-card)' }}
                    />
                  </span>
                </button>
              );
            })}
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
