import React, { useEffect, useState } from 'react';
import { ArrowRight, Bot, Cog, User, X } from 'lucide-react';
import { FLOWS, NORVIK_CAST } from '../data/mockData';
import { FlowId, FlowStep } from '../types/console';
import { pluralize } from '../utils/format';

interface FlowOverviewPageProps {
  flowId: FlowId;
  tourTargetId?: string;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

function getShortTitle(title: string, maxWords: number = 6): string {
  const words = title.trim().split(/\s+/);
  if (words.length <= maxWords) return title;
  return words.slice(0, maxWords).join(' ');
}

export const FlowOverviewPage: React.FC<FlowOverviewPageProps> = ({
  flowId,
  tourTargetId,
  onOpenEmployeeProfile,
}) => {
  const flow = FLOWS[flowId];
  const defaultStageId = flowId === 'source-to-pay' ? flow.stages[1]?.id : flow.stages[0]?.id;
  const [selectedStageId, setSelectedStageId] = useState<string>(defaultStageId ?? '');
  const [showWorkings, setShowWorkings] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'By stage' | 'Whole map'>('By stage');
  const [selectedStep, setSelectedStep] = useState<FlowStep | null>(null);

  useEffect(() => {
    const initial = flowId === 'source-to-pay' ? flow.stages[1]?.id : flow.stages[0]?.id;
    setSelectedStageId(initial ?? flow.stages[0]?.id ?? '');
    setViewMode('By stage');
  }, [flowId, flow.stages]);

  useEffect(() => {
    if (flowId === 'inventory' && tourTargetId === 'tour-inv-act-replenishment') {
      setSelectedStageId('inv-stage-3');
      setViewMode('By stage');
    }
  }, [flowId, tourTargetId]);

  const selectedStage =
    flow.stages.find((s) => s.id === selectedStageId) ?? flow.stages[0];

  const renderStepCard = (step: FlowStep) => {
    const isDigital = step.actorKind === 'digital';
    const isPerson = step.actorKind === 'person';

    let boxStyle: React.CSSProperties = {
      backgroundColor: 'var(--wc-card)',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: 'var(--wc-border-strong)',
    };
    if (isDigital) {
      boxStyle = {
        backgroundColor: 'var(--wc-card)',
        borderWidth: '2px',
        borderStyle: 'solid',
        borderColor: 'var(--wc-navy)',
      };
    } else if (isPerson) {
      boxStyle = {
        backgroundColor: 'var(--wc-card)',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--wc-navy)',
      };
    }

    if (!step.live) {
      boxStyle = {
        backgroundColor: 'var(--wc-card)',
        borderWidth: '1.5px',
        borderStyle: 'dashed',
        borderColor: 'var(--wc-border-dashed)',
      };
    }

    const shortTitle = getShortTitle(step.title, 6);
    const tooltipText = step.workings ? `${step.title}: ${step.workings}` : step.title;

    return (
      <div
        key={step.id}
        id={step.id === 'inv-3-1' ? 'tour-inv-act-replenishment' : undefined}
        data-tour={step.id === 'inv-3-1' ? 'tour-inv-act-replenishment' : undefined}
        onClick={() => setSelectedStep(step)}
        title={tooltipText}
        className="p-3.5 wc-control space-y-2 cursor-pointer transition-colors hover:bg-[var(--wc-hover)] min-w-0"
        style={boxStyle}
      >
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex items-center gap-1.5 text-[12px] font-medium min-w-0"
            style={{ color: step.live ? 'var(--wc-navy)' : 'var(--wc-navy-muted)' }}
          >
            {isDigital ? (
              <Bot size={15} className="shrink-0" />
            ) : isPerson ? (
              <User size={15} className="shrink-0" />
            ) : (
              <Cog size={15} className="shrink-0" />
            )}
            <span className="tabular-nums font-semibold">Step {step.code}</span>
          </div>
          {step.live ? (
            <span className="wc-badge shrink-0 py-0.5 px-2 text-[11px]">
              <span className="wc-dot wc-dot-sage" />
              <span>Live</span>
            </span>
          ) : (
            <span
              className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
              }}
            >
              Not onboarded
            </span>
          )}
        </div>

        <div
          className="font-display text-[16px] font-medium leading-snug wc-wrap-anywhere"
          style={{ color: step.live ? 'var(--wc-navy)' : 'var(--wc-navy-muted)' }}
        >
          {shortTitle}
        </div>

        <div
          className="text-[12px] flex items-center justify-between gap-2"
          style={{ color: 'var(--wc-navy-muted)' }}
        >
          <span className="truncate">
            Actor:{' '}
            <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>
              {step.actorName}
            </span>
          </span>
          <span
            className="text-[11px] shrink-0 underline underline-offset-2"
            style={{ color: 'var(--wc-navy)' }}
          >
            Details
          </span>
        </div>
      </div>
    );
  };

  return (
    <div id="flow-diagram-region" className="space-y-5">
      {/* Mission Line & Controls */}
      <section className="wc-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl min-w-0 w-full lg:w-auto lg:flex-1">
          <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {flow.companyContext ? `${flow.companyContext} · ` : ''}
            {flow.supervisorName === 'Supervisor'
              ? 'Overseen by the Supervisor'
              : `Overseen by ${flow.supervisorName}`}
          </div>
          <p className="font-display text-[20px] font-medium leading-snug wc-wrap-anywhere">{flow.mission}</p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center items-start gap-3 shrink-0">
          {/* Show workings switch (neutral with navy selected state) */}
          <button
            type="button"
            role="switch"
            aria-checked={showWorkings}
            onClick={() => setShowWorkings((prev) => !prev)}
            className="inline-flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer self-start sm:self-auto"
          >
            <span>Show workings</span>
            <span
              className="w-9 h-5 rounded-full p-0.5 flex items-center transition-colors"
              style={{
                backgroundColor: showWorkings ? 'var(--wc-primary)' : 'var(--wc-border-strong)',
                justifyContent: showWorkings ? 'flex-end' : 'flex-start',
              }}
            >
              <span
                className="w-4 h-4 rounded-full"
                style={{ backgroundColor: 'var(--wc-card)' }}
              />
            </span>
          </button>

          {/* By stage / Whole map toggle */}
          <div
            className="inline-flex p-1 wc-control gap-1 self-start sm:self-auto"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
          >
            {(['By stage', 'Whole map'] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className="px-3.5 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors whitespace-nowrap"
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
        </div>
      </section>

      {/* Stage Cards Selector — neutral white; selected shown by 2px navy outline & bold title */}
      <section
        aria-label="Stages"
        data-tour={flowId === 'inventory' ? 'tour-inv-stages' : undefined}
        className={`grid gap-4 ${
          flow.stages.length === 4
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-6'
        }`}
      >
        {flow.stages.map((stage) => {
          const selected = viewMode === 'By stage' && stage.id === selectedStage?.id;
          const liveCount = stage.steps.filter((st) => st.live).length;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => {
                setSelectedStageId(stage.id);
                setViewMode('By stage');
              }}
              className="text-left wc-card p-4 space-y-1.5 cursor-pointer transition-colors min-w-0"
              style={{
                backgroundColor: 'var(--wc-card)',
                borderColor: selected ? 'var(--wc-primary)' : 'var(--wc-border)',
                borderWidth: selected ? '2px' : '1px',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                <span>Stage {stage.index}</span>
                <span>
                  {liveCount}/{stage.steps.length} live
                </span>
              </div>
              <div
                className="font-display text-[18px] leading-snug wc-wrap-anywhere"
                style={{ fontWeight: selected ? 700 : 500 }}
              >
                {stage.name}
              </div>
              <div
                className="text-[12px] leading-snug truncate line-clamp-1"
                style={{ color: 'var(--wc-navy-muted)' }}
                title={stage.summary}
              >
                {stage.summary}
              </div>
            </button>
          );
        })}
      </section>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-5 px-1 text-[13px] font-medium">
        <span className="inline-flex items-center gap-2">
          <span
            className="w-4 h-4 rounded-[4px]"
            style={{ backgroundColor: 'var(--wc-card)', border: '2px solid var(--wc-navy)' }}
          />
          <Bot size={15} />
          <span>Digital employee</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="w-4 h-4 rounded-[4px]"
            style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-navy)' }}
          />
          <User size={15} />
          <span>Person</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="w-4 h-4 rounded-[4px]"
            style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-border-strong)' }}
          />
          <Cog size={15} />
          <span>System job</span>
        </span>
      </div>

      {/* Swimlane Diagram (By Stage OR Whole Map) */}
      {viewMode === 'By stage' && selectedStage ? (
        <section className="wc-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                Stage {selectedStage.index} swimlane
              </div>
              <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">{selectedStage.name}</h2>
            </div>
            <div className="text-[13px] shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
              {pluralize(selectedStage.steps.length, 'step')} in stage
            </div>
          </div>

          {/* Lanes */}
          <div className="space-y-4">
            {(['Digital employee', 'Person', 'System job'] as const).map((laneName, laneIdx) => {
              const laneSteps = selectedStage.steps.filter((s) => s.lane === laneName);
              if (laneSteps.length === 0) return null;
              return (
                <div
                  key={laneName}
                  className="p-4 wc-control space-y-3 min-w-0"
                  style={{
                    backgroundColor:
                      laneIdx % 2 === 0 ? 'var(--wc-band-white)' : 'var(--wc-band-grey)',
                    border: '1px solid var(--wc-border)',
                  }}
                >
                  <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {laneName} lane
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {laneSteps.map((st) => renderStepCard(st))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Dashed Not onboarded yet in this stage chips */}
          <div className="pt-2 space-y-2">
            <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              Not onboarded yet in this stage
            </div>
            {selectedStage.notOnboardedChips.length === 0 ? (
              <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                All planned steps in this stage are onboarded.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {selectedStage.notOnboardedChips.map((chip) => (
                  <span
                    key={chip}
                    className="px-3.5 py-2 text-[13px] font-medium wc-control max-w-full"
                    style={{
                      backgroundColor: 'var(--wc-card)',
                      border: '1px dashed var(--wc-border-dashed)',
                      color: 'var(--wc-navy-muted)',
                    }}
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="space-y-5">
          {flow.stages.map((stage) => (
            <div key={stage.id} className="wc-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere min-w-0">
                  {stage.index}. {stage.name}
                </h3>
                <span className="text-[13px] tabular-nums shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                  {pluralize(stage.steps.length, 'step')}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {stage.steps.map((st) => renderStepCard(st))}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Norvik context cast when on Source to Pay */}
      {flowId === 'source-to-pay' && (
        <section className="wc-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere min-w-0">
              Norvik Technologies operational cast
            </h3>
            <span className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              16 steps total · 2 live flows (Source 2.7 &amp; Pay 6.1) · 14 not onboarded yet
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {NORVIK_CAST.map((m) => (
              <div key={m.name} className="wc-tile-tan p-4 space-y-1 min-w-0">
                <div className="text-[15px] font-medium wc-wrap-anywhere">{m.name}</div>
                <div className="text-[13px] font-medium wc-wrap-anywhere">{m.role}</div>
                <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {m.scope}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Step details panel modal */}
      {selectedStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
          onClick={() => setSelectedStep(null)}
        >
          <div
            className="wc-card max-w-lg w-full p-6 space-y-4 shadow-xl min-w-0"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="step-details-title"
          >
            <div className="flex items-start justify-between gap-3 min-w-0">
              <div className="space-y-1 min-w-0">
                <div
                  className="flex items-center gap-2 text-[12px] font-medium"
                  style={{ color: 'var(--wc-navy-muted)' }}
                >
                  <span className="tabular-nums">Step {selectedStep.code}</span>
                  <span>· {selectedStep.lane}</span>
                  {selectedStep.live ? (
                    <span className="wc-badge text-[11px] py-0.5 px-2">
                      <span className="wc-dot wc-dot-sage" />
                      Live
                    </span>
                  ) : (
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--wc-card)',
                        border: '1px dashed var(--wc-border-dashed)',
                        color: 'var(--wc-navy-muted)',
                      }}
                    >
                      Not onboarded yet
                    </span>
                  )}
                </div>
                <h3 id="step-details-title" className="font-display text-[20px] font-medium leading-snug">
                  {selectedStep.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStep(null)}
                className="p-1 rounded-sm text-[13px] hover:bg-[var(--wc-hover)] cursor-pointer shrink-0"
                style={{ color: 'var(--wc-navy-muted)' }}
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-[13px]">
              <div
                className="p-3 wc-control"
                style={{ backgroundColor: 'var(--wc-surface-subtle)', border: '1px solid var(--wc-border)' }}
              >
                <span className="text-[12px] block font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Actor
                </span>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[14px]">{selectedStep.actorName}</span>
                  {selectedStep.actorKind === 'digital' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStep(null);
                        onOpenEmployeeProfile(selectedStep.actorName);
                      }}
                      className="text-[12px] font-medium underline underline-offset-2 cursor-pointer"
                      style={{ color: 'var(--wc-navy)' }}
                    >
                      View profile
                    </button>
                  )}
                </div>
              </div>

              {selectedStep.workings && (
                <div className="space-y-1">
                  <span className="text-[12px] font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    Detailed workings
                  </span>
                  <p
                    className="leading-relaxed p-3 wc-control"
                    style={{ backgroundColor: 'var(--wc-surface-subtle)', border: '1px solid var(--wc-border)' }}
                  >
                    {selectedStep.workings}
                  </p>
                </div>
              )}

              {selectedStep.handOffLabel && (
                <div className="space-y-1">
                  <span className="text-[12px] font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    Hand-off
                  </span>
                  <div
                    className="p-3 wc-control flex items-start gap-2"
                    style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-border)' }}
                  >
                    <ArrowRight size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--wc-navy-muted)' }} />
                    <div className="min-w-0">
                      {selectedStep.handOffTo && (
                        <div className="font-medium text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                          To: {selectedStep.handOffTo}
                        </div>
                      )}
                      <div>{selectedStep.handOffLabel}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end" style={{ borderTop: '1px solid var(--wc-border)' }}>
              <button
                type="button"
                onClick={() => setSelectedStep(null)}
                className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
