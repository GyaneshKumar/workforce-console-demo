import React, { useEffect, useRef } from 'react';
import { StageRibbon } from '../../components/setup/StageRibbon';
import { StageWhoActs } from '../../components/setup/StageWhoActs';
import { SETUP_STAGES, SetupStage, SetupStageId, SetupStageStatus, SetupState } from '../../data/setupData';

interface SetupLockedStagePageProps {
  stage: SetupStage;
  setup: SetupState;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onBackToStart: () => void;
}

/** Shown at #/setup/<stage> while that stage is locked: the stage, why it is locked, and the way back. */
export const SetupLockedStagePage: React.FC<SetupLockedStagePageProps> = ({
  stage,
  setup,
  statusOf,
  onBackToStart,
}) => {
  const previous = SETUP_STAGES[stage.number - 2];
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Opening the stage moves focus to its heading, so keyboard and screen-reader users land here.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [stage.id]);

  return (
    <div className="max-w-[1180px]">
      <StageRibbon statusOf={statusOf} />
      <section className="wc-card wc-card-pad max-w-[720px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-[28px] leading-tight focus:outline-none"
            style={{ color: 'var(--wc-ink)' }}
          >
            {stage.name}
          </h1>
          <span className="wc-chip wc-chip-neutral">Locked</span>
        </div>
        <p className="mt-2 text-[14.5px]" style={{ color: 'var(--wc-ink)' }}>
          {stage.what}.
        </p>
        <div className="mt-1">
          <StageWhoActs setup={setup} stageId={stage.id} />
        </div>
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
