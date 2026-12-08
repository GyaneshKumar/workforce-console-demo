import React from 'react';
import { Check } from 'lucide-react';
import { SETUP_STAGES, SetupStageId, SetupStageStatus } from '../../data/setupData';

const STATUS_WORDS: Record<SetupStageStatus, string> = {
  done: 'done',
  current: 'current stage',
  locked: 'locked',
};

/** Numbered circle for a set-up stage: cobalt tick when done, amber when current, outlined when later. */
export const StageCircle: React.FC<{ number: number; status: SetupStageStatus; size: number }> = ({
  number,
  status,
  size,
}) => {
  const style: React.CSSProperties =
    status === 'done'
      ? { backgroundColor: 'var(--wc-primary)', color: 'var(--wc-card)' }
      : status === 'current'
        ? { backgroundColor: 'var(--wc-accent)', color: 'var(--wc-card)' }
        : { border: '2px solid var(--wc-line-strong)', color: 'var(--wc-muted)' };
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-full shrink-0 font-bold tabular-nums"
      style={{ width: size, height: size, fontSize: size > 24 ? 12.5 : 11.5, ...style }}
    >
      {status === 'done' ? <Check size={size - 10} strokeWidth={3} /> : number}
    </span>
  );
};

interface StageRibbonProps {
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
}

/** Eight-stage progress line on set-up screens. Shows done, current and later stages. */
export const StageRibbon: React.FC<StageRibbonProps> = ({ statusOf }) => (
  <nav aria-label="Set-up stages" className="wc-card px-5 py-3.5 mb-[18px]">
    <ol className="flex flex-wrap items-center justify-start xl:justify-between gap-x-5 gap-y-2.5">
      {SETUP_STAGES.map((stage) => {
        const status = statusOf(stage.id);
        return (
          <li
            key={stage.id}
            className="flex items-center gap-1.5 whitespace-nowrap"
            aria-current={status === 'current' ? 'step' : undefined}
          >
            <StageCircle number={stage.number} status={status} size={22} />
            <span
              className="text-[12.5px] font-semibold"
              style={{ color: status === 'locked' ? 'var(--wc-muted)' : 'var(--wc-ink)' }}
            >
              {stage.name}
            </span>
            <span className="sr-only">, {STATUS_WORDS[status]}</span>
          </li>
        );
      })}
    </ol>
  </nav>
);
