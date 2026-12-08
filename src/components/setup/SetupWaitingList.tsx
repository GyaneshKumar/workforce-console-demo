import React from 'react';
import { ArrowRight } from 'lucide-react';
import { findSetupStage, SetupStageId, SetupWaitingItem } from '../../data/setupData';
import { SETUP_BUTTON } from './SetupStageHeader';

interface SetupWaitingListProps {
  items: SetupWaitingItem[];
  onOpenStage: (stageId: SetupStageId) => void;
}

/**
 * "Waiting for you in set-up": the set-up decisions the signed-in person makes now (the conflict
 * choice, the role owner's case, the move-up, go-live signatures). Set-up cases stay on the
 * set-up screens and never appear in the business Inbox.
 */
export const SetupWaitingList: React.FC<SetupWaitingListProps> = ({ items, onOpenStage }) => {
  if (items.length === 0) return null;
  return (
    <section className="wc-card-next wc-card-pad" aria-labelledby="setup-waiting-title">
      <h2 id="setup-waiting-title" className="wc-card-title">
        Waiting for you in set-up · {items.length}
      </h2>
      <ul className="mt-2.5 grid gap-2.5">
        {items.map((item, i) => {
          const stage = findSetupStage(item.stageId);
          return (
            <li key={`${item.id}-${i}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[13.5px]">
              <span className="min-w-0 flex-1 basis-[220px]">
                <span className="tabular-nums" style={{ color: 'var(--wc-muted)' }}>
                  {item.id}
                </span>{' '}
                {item.title}
              </span>
              <button
                type="button"
                onClick={() => onOpenStage(item.stageId)}
                className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
              >
                Open {stage?.name ?? 'stage'}
                <span className="sr-only">: {item.title}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
