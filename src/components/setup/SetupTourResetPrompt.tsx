import React, { useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { personName, SETUP_BOOTSTRAP } from '../../data/setupData';

interface SetupTourResetPromptProps {
  onResetAndStart: () => void;
  onCancel: () => void;
  /** SU-07: set-up was left at this stage; the tour can continue from it. Null: start again only. */
  continueStage?: number | null;
  onContinue?: () => void;
  /** QA no-holder 3: the new organisation has set-up progress that "Start again" would clear. */
  hasProgress?: boolean;
}

/**
 * UI-14: the onboarding tour starts from an empty console, so starting it from a demo that has
 * already been used asks to reset first. Escape or Cancel leaves the demo as it is.
 */
export const SetupTourResetPrompt: React.FC<SetupTourResetPromptProps> = ({ onResetAndStart, onCancel, continueStage = null, onContinue, hasProgress = false }) => {
  const canContinue = continueStage !== null && onContinue !== undefined;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    primaryRef.current?.focus();
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key !== 'Tab' || !cardRef.current) return;
    const focusables = [...cardRef.current.querySelectorAll<HTMLElement>('button')];
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--wc-tour-scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-tour-reset-title"
      aria-describedby="setup-tour-reset-body"
      onKeyDown={onKeyDown}
    >
      <div
        ref={cardRef}
        className="w-full max-w-[480px] wc-card wc-card-pad"
        style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-line-strong)', boxShadow: 'var(--wc-shadow-hover)' }}
      >
        <h2 id="setup-tour-reset-title" className="font-display text-[20px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
          {canContinue ? `Continue from stage ${continueStage}?` : hasProgress ? 'Start the set-up again?' : 'Reset the demo first?'}
        </h2>
        <p id="setup-tour-reset-body" className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--wc-ink)' }}>
          {canContinue &&
            `Set-up stands at stage ${continueStage}, as it was left. Continue: the tour joins there and keeps every choice already made, saying where it skips or adapts a card. `}
          {hasProgress
            ? 'Start again clears the current set-up of the new organisation: every choice made so far, its requests and its log. '
            : 'Starting again empties the set-up and its log. '}
          Then the tour starts as {personName(SETUP_BOOTSTRAP.firstAdminId)}, the first administrator. Your live sample organisation is kept.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canContinue && (
            <button
              ref={primaryRef}
              type="button"
              onClick={onContinue}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold wc-btn-primary cursor-pointer whitespace-nowrap"
            >
              Continue from stage {continueStage}
            </button>
          )}
          <button
            ref={canContinue ? undefined : primaryRef}
            type="button"
            onClick={onResetAndStart}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13px] whitespace-nowrap cursor-pointer ${canContinue ? 'font-medium wc-btn-secondary' : 'font-semibold wc-btn-primary'}`}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {canContinue || hasProgress ? 'Start again' : 'Start set-up again'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 text-[13px] font-medium wc-btn-secondary cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
