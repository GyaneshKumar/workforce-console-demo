import React, { useEffect, useState } from 'react';
import type { PendingDecision } from './usePendingDecision';

function secondsLeft(pending: PendingDecision): number {
  return Math.max(0, Math.ceil((pending.writeAt - Date.now()) / 1000));
}

/**
 * QA: during the 10-second undo a decision is not written yet, so Inbox, Cases and Home still
 * count the case as waiting. This line, under the top bar on every page but the case's own,
 * says so, so no count looks stuck or counted twice.
 */
export const PendingDecisionStrip: React.FC<{ pending: PendingDecision; onUndo: () => void }> = ({ pending, onUndo }) => {
  const [left, setLeft] = useState(() => secondsLeft(pending));
  useEffect(() => {
    const timer = window.setInterval(() => setLeft(secondsLeft(pending)), 250);
    return () => window.clearInterval(timer);
  }, [pending]);
  return (
    <div
      className="mb-3 rounded-[10px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5"
      style={{ backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-ink)' }}
      data-testid="pending-decision-strip"
    >
      <span role="status" aria-live="polite" className="text-[13.5px] min-w-0">
        <b className="font-semibold">{pending.label}</b> on {pending.caseId} is recorded in <span className="tabular-nums">{left}</span>{' '}
        {left === 1 ? 'second' : 'seconds'}. Until then {pending.caseId} still counts as waiting.
      </span>
      <button type="button" onClick={onUndo} className="wc-btn-secondary px-3.5 py-1.5 text-[13.5px] font-semibold cursor-pointer shrink-0">
        Undo
      </button>
    </div>
  );
};
