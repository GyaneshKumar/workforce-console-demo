import React from 'react';
import { AlertCircle, Bot, Cog, Globe, Lock, User } from 'lucide-react';
import { S2PStep, StepRunPhase } from '../../data/s2pFlowData';

interface StepBoxCardProps {
  step: S2PStep;
  phase: StepRunPhase;
  showWorkings: boolean;
  isSelected: boolean;
  isHovered: boolean;
  compact?: boolean;
  inactiveLabel?: string;
  markAllNonLiveInactive?: boolean;
  onSelect: (step: S2PStep) => void;
  onHoverChange: (stepId: string | null) => void;
}

export const StepBoxCard: React.FC<StepBoxCardProps> = ({
  step,
  phase,
  showWorkings,
  isSelected,
  isHovered,
  compact = false,
  inactiveLabel = 'Not onboarded',
  markAllNonLiveInactive = false,
  onSelect,
  onHoverChange,
}) => {
  const isInactiveStep = markAllNonLiveInactive
    ? !step.live
    : step.actorKind === 'digital' && !step.live;
  const isFailed = phase === 'failed';
  const isBlocked = phase === 'blocked';
  const isRunning = phase === 'running';
  const isDone = phase === 'done';

  // Every box has a pure white (#FFFFFF) fill; tell box types apart by outline weight, dash, and small icon
  let borderStyle: 'solid' | 'dashed' = 'solid';
  let borderColor = 'var(--wc-border-strong)';
  let borderWidth = '1px';

  if (isInactiveStep) {
    borderColor = 'var(--wc-border-dashed)';
    borderStyle = 'dashed';
    borderWidth = '1.5px';
  } else if (step.actorKind === 'digital') {
    borderColor = 'var(--wc-navy)';
    borderStyle = 'solid';
    borderWidth = '2px';
  } else if (step.actorKind === 'person') {
    borderColor = 'var(--wc-navy)';
    borderStyle = 'solid';
    borderWidth = '1px';
  } else if (step.actorKind === 'system') {
    borderColor = 'var(--wc-border-strong)';
    borderStyle = 'solid';
    borderWidth = '1px';
  } else if (step.actorKind === 'external') {
    borderColor = 'var(--wc-border-dashed)';
    borderStyle = 'dashed';
    borderWidth = '1.5px';
  }

  if (isFailed) {
    borderColor = 'var(--wc-navy)';
    borderStyle = 'solid';
    borderWidth = '2px';
  }

  const ActorIcon =
    step.actorKind === 'digital'
      ? Bot
      : step.actorKind === 'person'
        ? User
        : step.actorKind === 'external'
          ? Globe
          : Cog;

  const showPendingPersonCount =
    (isDone || isFailed || isBlocked) &&
    typeof step.pendingDecisionsAfterRun === 'number' &&
    step.pendingDecisionsAfterRun > 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(step)}
      onMouseEnter={() => onHoverChange(step.id)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={() => onHoverChange(step.id)}
      onBlur={() => onHoverChange(null)}
      className={`w-full h-full text-left flex flex-col justify-between transition-all duration-150 cursor-pointer select-none ${
        compact ? 'p-3' : 'p-3.5'
      } ${isHovered ? '-translate-y-0.5' : ''} ${isRunning ? 'ring-2 ring-[var(--wc-primary)]/30 animate-pulse' : ''}`}
      style={{
        borderRadius: '14px',
        backgroundColor: 'var(--wc-card)',
        borderWidth,
        borderStyle,
        borderColor,
        boxShadow: isSelected
          ? '0 0 0 2px var(--wc-primary)'
          : isHovered
            ? 'var(--wc-shadow-hover)'
            : 'var(--wc-shadow-card)',
        color: isInactiveStep ? 'var(--wc-navy-muted)' : 'var(--wc-navy)',
      }}
    >
      {/* Top row: code + live / status badges */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium tabular-nums">
            <ActorIcon size={16} aria-hidden="true" />
            <span>{step.code}</span>
          </span>

          <div className="flex items-center gap-1 flex-wrap">
            {step.control && (
              <span className="wc-chip wc-chip-neutral leading-none">Control</span>
            )}
            {step.disabledLine && step.actorKind === 'digital' && (
              <span className="wc-chip wc-chip-amber leading-none" data-step-disabled>
                {step.disabledChip ?? 'Disabled'}
              </span>
            )}
            {step.live && step.actorKind === 'digital' && !step.disabledLine && (
              <span className="wc-badge leading-none">
                <span className="wc-dot wc-dot-sage" aria-hidden="true" />
                <span>Live</span>
              </span>
            )}
            {isInactiveStep && (
              <span
                className="wc-badge leading-none"
                style={{
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                  fontWeight: 400,
                }}
              >
                {inactiveLabel}
              </span>
            )}
            {isBlocked && (
              <span
                className="wc-badge leading-none"
                title={step.blockedReason}
              >
                <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                <Lock size={13} />
                <span>Waiting on a person</span>
              </span>
            )}
            {isFailed && (
              <span className="wc-badge leading-none">
                <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                <AlertCircle size={13} />
                <span>Exception</span>
              </span>
            )}
          </div>
        </div>

        {/* Title */}
        <div
          className={`font-medium leading-snug wc-wrap-anywhere ${compact ? 'text-[14px]' : 'text-[15px]'}`}
          style={{
            color: isInactiveStep ? 'var(--wc-navy-muted)' : 'var(--wc-navy)',
          }}
        >
          {step.title}
        </div>

        {/* Job title beneath for digital employees (and role subtitle for others) */}
        <div className="text-[13px] leading-snug wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          {step.jobTitle}
          {step.disabledLine ? ` · ${step.disabledLine}` : ''}
        </div>
      </div>

      {/* Bottom status / pending decisions / workings */}
      <div className="pt-2 space-y-1 min-w-0">
        {phase === 'pending' && (
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            Pending
          </div>
        )}
        {phase === 'running' && (
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy)' }}>
            Running...
          </div>
        )}
        {(phase === 'done' || phase === 'failed' || phase === 'blocked') && (
          <div
            className="text-[13px] font-medium leading-snug flex items-center justify-between gap-1.5 min-w-0"
            style={{
              color: isInactiveStep ? 'var(--wc-navy-muted)' : 'var(--wc-navy)',
            }}
          >
            <span className="truncate">{step.doneHeadline}</span>
            {showPendingPersonCount && (
              <span className="wc-badge tabular-nums shrink-0 leading-none">
                <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                <span>{step.pendingDecisionsAfterRun}</span>
              </span>
            )}
          </div>
        )}
        {showWorkings && (
          <div
            className="mt-1.5 p-2 text-[13px] leading-snug wc-control wc-wrap-anywhere"
            style={{
              backgroundColor: 'var(--wc-surface-subtle)',
              border: '1px solid var(--wc-border)',
              color: 'var(--wc-navy)',
            }}
          >
            {step.workings}
          </div>
        )}
      </div>
    </button>
  );
};
