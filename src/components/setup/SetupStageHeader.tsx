import React, { useEffect, useRef } from 'react';
import { SetupStageId, SetupStageStatus } from '../../data/setupData';
import { StageRibbon } from './StageRibbon';

interface SetupStageHeaderProps {
  /**
   * The stage's tour caption. SU-01: it is no longer shown on the page; the tour overlay carries
   * the tour's words (SU-07 moves these captions there). Kept so the stage pages need no change now.
   */
  caption?: { stage: number; text: string };
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  title: string;
  /** Chips and buttons on the right of the title. */
  children?: React.ReactNode;
}

/** Stage ribbon and page title of a set-up stage. Opening the stage moves focus to its title. */
export const SetupStageHeader: React.FC<SetupStageHeaderProps> = ({ statusOf, title, children }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <StageRibbon statusOf={statusOf} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-[34px] leading-tight focus:outline-none"
          style={{ color: 'var(--wc-ink)' }}
        >
          {title}
        </h1>
        {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
      </div>
    </>
  );
};

/** Small live-state dot for a chip. */
export const ChipDot: React.FC = () => (
  <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full bg-current" />
);

export const SETUP_BUTTON = 'px-3.5 py-2 text-[13.5px] font-semibold whitespace-nowrap';
