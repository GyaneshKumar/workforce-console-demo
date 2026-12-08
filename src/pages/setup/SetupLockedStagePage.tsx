import React from 'react';
import { StageRibbon } from '../../components/setup/StageRibbon';
import { SetupBreadcrumb } from '../../components/setup/SetupBreadcrumb';
import { SETUP_STAGES, SetupStage, SetupStageId, SetupStageStatus } from '../../data/setupData';

interface SetupLockedStagePageProps {
  stage: SetupStage;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onBackToStart: () => void;
}

/** Shown at #/setup/<stage> while that stage is locked: the stage, why it is locked, and the way back. */
export const SetupLockedStagePage: React.FC<SetupLockedStagePageProps> = ({
  stage,
  statusOf,
  onBackToStart,
}) => {
  const previous = SETUP_STAGES[stage.number - 2];
  return (
    <div className="max-w-[1180px]">
      <SetupBreadcrumb stageName={stage.name} onBackToStart={onBackToStart} />
      <StageRibbon statusOf={statusOf} />
      <section className="wc-card wc-card-pad max-w-[720px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-[28px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
            {stage.name}
          </h2>
          <span className="wc-chip wc-chip-neutral">Locked</span>
        </div>
        <p className="mt-2 text-[14.5px]" style={{ color: 'var(--wc-ink)' }}>
          {stage.what}.
        </p>
        <p className="mt-1 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
          Done by: {stage.doneBy}
        </p>
        {previous && (
          <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            This stage opens when {previous.name} is approved. Stages open one at a time, in order.
          </p>
        )}
        <button
          type="button"
          onClick={onBackToStart}
          className="mt-4 wc-btn-secondary px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer"
        >
          Back to the set-up stages
        </button>
      </section>
    </div>
  );
};
