import React, { useEffect, useMemo, useState } from 'react';
import { ByStageDiagram } from '../components/s2p/ByStageDiagram';
import { StepDetailPanel } from '../components/s2p/StepDetailPanel';
import { WholeMapCanvas } from '../components/s2p/WholeMapCanvas';
import { S2PStep, StepRunPhase } from '../data/s2pFlowData';
import {
  ALL_TC_STEPS,
  TC_MISSION,
  TC_STAGE_STRIP_NOTE,
  TC_STAGES,
} from '../data/tcFlowData';
import { RouteId } from '../types/console';
import { pluralize } from '../utils/format';

interface TradeComplianceFlowPageProps {
  cycleRan: boolean;
  tourTargetId?: string;
  onNavigate: (route: RouteId) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

export const TradeComplianceFlowPage: React.FC<TradeComplianceFlowPageProps> = ({
  cycleRan,
  tourTargetId,
  onNavigate,
  onOpenEmployeeProfile,
}) => {
  const stages = TC_STAGES;
  const allSteps = ALL_TC_STEPS;

  const [showWorkings, setShowWorkings] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'By stage' | 'Whole map'>('By stage');
  const [selectedStageIndex, setSelectedStageIndex] = useState<number>(2);
  const [selectedStep, setSelectedStep] = useState<S2PStep | null>(null);

  const buildPhaseMap = (steps: S2PStep[], final: boolean): Record<string, StepRunPhase> => {
    const map: Record<string, StepRunPhase> = {};
    for (const step of steps) {
      map[step.id] = final ? step.postRunPhase ?? 'done' : 'idle';
    }
    return map;
  };

  const [stepPhases, setStepPhases] = useState<Record<string, StepRunPhase>>(() =>
    buildPhaseMap(allSteps, cycleRan)
  );

  useEffect(() => {
    setStepPhases(buildPhaseMap(allSteps, cycleRan));
  }, [cycleRan, allSteps]);

  useEffect(() => {
    if (tourTargetId === 'tour-tc-step-2-2' || tourTargetId === 'tour-tc-step-2-3') {
      setSelectedStageIndex(2);
      setViewMode('By stage');
    } else if (tourTargetId === 'tour-tc-step-3-2') {
      setSelectedStageIndex(3);
      setViewMode('By stage');
    }
  }, [tourTargetId]);

  const completedStepsCount = useMemo(() => {
    return allSteps.filter((st) => {
      const p = stepPhases[st.id];
      return p === 'done' || p === 'failed' || p === 'blocked';
    }).length;
  }, [allSteps, stepPhases]);

  const showProgressStrip = cycleRan;

  const selectedStage =
    stages.find((s) => s.index === selectedStageIndex) ?? stages[0];

  const getStageResultText = (stageIndex: number): string => {
    const stage = stages.find((s) => s.index === stageIndex);
    if (!stage) return 'Manual today';
    const phases = stage.steps.map((st) => stepPhases[st.id] ?? 'idle');
    if (phases.length === 0) return 'No steps';
    if (phases.every((p) => p === 'idle')) return stage.resultBeforeRun;
    if (phases.some((p) => p === 'running')) return 'Running...';
    if (phases.every((p) => p === 'pending')) return 'Pending';
    if (phases.some((p) => p === 'done' || p === 'failed' || p === 'blocked')) {
      if (phases.every((p) => p === 'done' || p === 'failed' || p === 'blocked')) {
        return stage.resultAfterRun;
      }
      const doneInStage = phases.filter(
        (p) => p === 'done' || p === 'failed' || p === 'blocked'
      ).length;
      return `${doneInStage} of ${stage.steps.length} done`;
    }
    return stage.resultBeforeRun;
  };

  return (
    <div id="flow-diagram-region" className="space-y-5">
      {/* Thin progress strip directly under the top bar */}
      {showProgressStrip && (
        <div
          className="wc-card px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
          aria-live="polite"
        >
          <div className="flex items-center gap-3 flex-1 min-w-[180px]">
            <span className="text-[13px] font-medium tabular-nums shrink-0">
              {completedStepsCount} of {pluralize(allSteps.length, 'step')}
            </span>
            <div
              className="flex-1 h-2 rounded-full overflow-hidden min-w-[60px]"
              style={{ backgroundColor: 'var(--wc-border)' }}
            >
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${
                    allSteps.length > 0
                      ? Math.round((completedStepsCount / allSteps.length) * 100)
                      : 0
                  }%`,
                  backgroundColor: 'var(--wc-primary)',
                }}
              />
            </div>
          </div>
          <span
            className="text-[13px] font-medium wc-wrap-anywhere"
            style={{ color: 'var(--wc-navy-muted)' }}
          >
            Norvik Technologies · 37 screenings · 1 duty variance ($10,500 illustrative) · 1 tariff watch
          </span>
        </div>
      )}

      {/* Mission, Show workings switch & By stage | Whole map */}
      <section className="wc-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-4">
          <div className="space-y-1 max-w-3xl min-w-0 w-full sm:w-auto sm:flex-1">
            <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Norvik Technologies · Trade compliance · Overseen by the Supervisor
            </div>
            <p className="font-display text-[20px] font-medium leading-snug wc-wrap-anywhere">{TC_MISSION}</p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={showWorkings}
            onClick={() => setShowWorkings((prev) => !prev)}
            className="inline-flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <span>Show workings</span>
            <span
              className="w-10 h-5 rounded-full p-0.5 flex items-center transition-colors"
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
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-end gap-3 pt-1">
          <div
            className="inline-flex p-1 wc-control gap-1 self-start sm:self-auto"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
            role="tablist"
            aria-label="Diagram view mode"
          >
            {(['By stage', 'Whole map'] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(mode)}
                  className="px-4 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors whitespace-nowrap"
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

      {/* Row of FOUR stage cards */}
      <section aria-label="Four stages" data-tour="tour-tc-stages" className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {stages.map((stage) => {
            const isSelected = viewMode === 'By stage' && selectedStageIndex === stage.index;
            const resultText = getStageResultText(stage.index);
            const stagePhases = stage.steps.map((st) => stepPhases[st.id] ?? 'idle');
            const hasFailed = stagePhases.includes('failed');
            const hasBlocked = stagePhases.includes('blocked');
            const allCompleted =
              stagePhases.length > 0 &&
              stagePhases.every((p) => p === 'done' || p === 'failed' || p === 'blocked');

            return (
              <button
                key={stage.index}
                type="button"
                onClick={() => {
                  setSelectedStageIndex(stage.index);
                  setViewMode('By stage');
                }}
                className="text-left p-4 wc-control transition-colors cursor-pointer flex flex-col justify-between gap-2 min-w-0"
                style={{
                  borderRadius: '18px',
                  backgroundColor: 'var(--wc-card)',
                  color: 'var(--wc-navy)',
                  border: isSelected
                    ? '2px solid var(--wc-primary)'
                    : '1px solid var(--wc-border)',
                  boxShadow: 'var(--wc-shadow-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className="text-[13px] font-medium tabular-nums"
                    style={{ color: 'var(--wc-navy-muted)' }}
                  >
                    Stage {stage.index}
                  </span>
                  {isSelected && (
                    <span className="wc-badge-data text-[12px] px-2 py-0.5 leading-none">
                      shown below
                    </span>
                  )}
                </div>

                <div
                  className="font-display text-[20px] leading-tight wc-wrap-anywhere"
                  style={{
                    color: 'var(--wc-navy)',
                    fontWeight: isSelected ? 700 : 500,
                  }}
                >
                  {stage.name}
                </div>

                <div
                  className="text-[13px] leading-snug flex items-start gap-1.5 min-w-0"
                  style={{ color: 'var(--wc-navy-muted)' }}
                >
                  {allCompleted && (
                    <span
                      className={`wc-dot mt-1.5 ${
                        hasFailed ? 'wc-dot-brick' : hasBlocked ? 'wc-dot-tan' : 'wc-dot-sage'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="wc-wrap-anywhere">{resultText}</span>
                </div>
              </button>
            );
          })}
        </div>

        <p className="px-1 text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          {TC_STAGE_STRIP_NOTE}
        </p>
      </section>

      {/* Main Diagram Area: By stage OR Whole map */}
      {viewMode === 'By stage' ? (
        <ByStageDiagram
          stage={selectedStage}
          showWorkings={showWorkings}
          stepPhases={stepPhases}
          selectedStepId={selectedStep?.id ?? null}
          inactiveLabel="Designed"
          markAllNonLiveInactive
          inactiveStageHeading="Designed in this stage:"
          inactiveStageAllLiveText="All steps in this stage are live."
          enableS2PTourAnchors={false}
          enableTCTourAnchors={true}
          tourTargetId={tourTargetId}
          onSelectStep={(step) => setSelectedStep(step)}
        />
      ) : (
        <WholeMapCanvas
          stages={stages}
          showWorkings={showWorkings}
          stepPhases={stepPhases}
          selectedStepId={selectedStep?.id ?? null}
          inactiveLabel="Designed"
          markAllNonLiveInactive
          onSelectStep={(step) => setSelectedStep(step)}
        />
      )}

      {/* Step Detail Panel opened when clicking any step box */}
      {selectedStep && (
        <StepDetailPanel
          step={selectedStep}
          phase={stepPhases[selectedStep.id] ?? 'idle'}
          hasRun={cycleRan}
          inactiveLabel="Designed"
          markAllNonLiveInactive
          employeesRoute="tc-employees"
          casesRoute="tc-cases"
          onClose={() => setSelectedStep(null)}
          onNavigate={onNavigate}
          onOpenEmployeeProfile={onOpenEmployeeProfile}
        />
      )}
    </div>
  );
};
