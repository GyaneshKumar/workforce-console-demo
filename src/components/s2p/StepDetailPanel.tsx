import React from 'react';
import { AlertCircle, Bot, Cog, ExternalLink, Globe, Lock, User, X } from 'lucide-react';
import { S2PStep, StepRunPhase } from '../../data/s2pFlowData';
import { RouteId } from '../../types/console';

interface StepDetailPanelProps {
  step: S2PStep;
  phase: StepRunPhase;
  hasRun: boolean;
  inactiveLabel?: string;
  markAllNonLiveInactive?: boolean;
  employeesRoute?: RouteId;
  casesRoute?: RouteId;
  onClose: () => void;
  onNavigate: (route: RouteId) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

export const StepDetailPanel: React.FC<StepDetailPanelProps> = ({
  step,
  phase,
  hasRun,
  inactiveLabel = 'Not onboarded yet',
  markAllNonLiveInactive = false,
  employeesRoute = 's2p-employees',
  casesRoute = 's2p-cases',
  onClose,
  onNavigate,
  onOpenEmployeeProfile,
}) => {
  const ActorIcon =
    step.actorKind === 'digital'
      ? Bot
      : step.actorKind === 'person'
        ? User
        : step.actorKind === 'external'
          ? Globe
          : Cog;

  const avatarOutline: React.CSSProperties =
    step.actorKind === 'digital'
      ? { border: '2px solid var(--wc-navy)' }
      : step.actorKind === 'person'
        ? { border: '1px solid var(--wc-navy)' }
        : step.actorKind === 'external'
          ? { border: '1.5px dashed var(--wc-border-dashed)' }
          : { border: '1px solid var(--wc-border-strong)' };

  const actorKindLabel =
    step.actorKind === 'digital'
      ? 'Digital employee'
      : step.actorKind === 'person'
        ? 'Person'
        : step.actorKind === 'external'
          ? 'External'
          : 'System job';

  const statusBadgeText =
    phase === 'failed'
      ? 'Match exception'
      : phase === 'blocked'
        ? 'Waiting on a person'
        : phase === 'running'
          ? 'Running'
          : phase === 'done'
            ? // The headline, not "Completed": some steps (6.2, 6.3) are still due after the run.
              step.doneHeadline || 'Completed'
            : phase === 'pending'
              ? 'Pending'
              : 'Ready';

  return (
    <section
      aria-label={`Step details for ${step.code}`}
      className="wc-card p-6 space-y-5"
      style={{ borderColor: 'var(--wc-border-strong)' }}
    >
      {/* Top row: Avatar, Name + Job Title, Status Badges, Close */}
      <div
        className="flex flex-wrap items-start justify-between gap-4 pb-4"
        style={{ borderBottom: '1px solid var(--wc-border)' }}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className="w-11 h-11 wc-control flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--wc-card)',
              color: 'var(--wc-navy)',
              ...avatarOutline,
            }}
          >
            <ActorIcon size={20} />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-[20px] font-medium leading-tight wc-wrap-anywhere">
                {step.code} {step.title}
              </span>
            </div>
            <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              {step.actorKind === 'digital' ? (
                <button
                  type="button"
                  onClick={() => onOpenEmployeeProfile(step.jobTitle)}
                  className="font-medium underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--wc-navy)' }}
                >
                  {step.jobTitle}
                </button>
              ) : (
                step.jobTitle
              )}{' '}
              · {step.secondaryRole && step.secondaryRole !== step.jobTitle ? step.secondaryRole : actorKindLabel}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {step.disabledLine && step.actorKind === 'digital' ? (
            <span className="wc-chip wc-chip-amber" data-step-disabled>
              {step.disabledChip ?? 'Disabled'}
            </span>
          ) : step.live && step.actorKind === 'digital' ? (
            <span className="wc-badge">
              <span className="wc-dot wc-dot-sage" aria-hidden="true" />
              <span>Live</span>
            </span>
          ) : (markAllNonLiveInactive ? !step.live : step.actorKind === 'digital') ? (
            <span
              className="wc-badge"
              style={{
                border: '1px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
                fontWeight: 400,
              }}
            >
              {inactiveLabel}
            </span>
          ) : (
            <span className="wc-badge-data">{actorKindLabel}</span>
          )}

          {/* QA noor2 item 2: a disabled step shows one state, "Disabled", never "Ready" beside it. */}
          {!(step.disabledLine && step.actorKind === 'digital') && (
          <span
            className="wc-badge"
            style={{ color: 'var(--wc-navy)' }}
          >
            <span
              className={`wc-dot ${
                phase === 'failed'
                  ? 'wc-dot-brick'
                  : phase === 'blocked'
                    ? 'wc-dot-tan'
                    : 'wc-dot-sage'
              }`}
              aria-hidden="true"
            />
            {phase === 'failed' && <AlertCircle size={15} />}
            {phase === 'blocked' && <Lock size={15} />}
            <span>{statusBadgeText}</span>
          </span>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close step panel"
            className="p-2 wc-btn-outline cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* One plain sentence */}
      <p className="text-[15px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy)' }}>
        {step.plainSentence}
      </p>

      {/* Structured 4-cell grid: neutral white with hairline borders */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="wc-tile-cream p-4 space-y-1 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Reads
          </div>
          <div className="text-[15px] leading-snug wc-wrap-anywhere">{step.reads}</div>
        </div>

        <div className="wc-tile-cream p-4 space-y-1 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Produces
          </div>
          <div className="text-[15px] leading-snug wc-wrap-anywhere">{step.produces}</div>
        </div>

        <div className="wc-tile-cream p-4 space-y-1 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            {step.authorityLabel}
          </div>
          <div className="text-[15px] leading-snug wc-wrap-anywhere">{step.authorityDetail}</div>
        </div>

        <div className="wc-tile-cream p-4 space-y-1 min-w-0">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Today&apos;s count
          </div>
          <div className="text-[15px] font-medium tabular-nums leading-snug wc-wrap-anywhere">
            {hasRun ? step.countAfterRun : step.countBeforeRun}
          </div>
        </div>
      </div>

      {/* Links to Digital employee, Cases, Last run — neutral outline buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          {step.blockedReason ? step.blockedReason : 'Open related operational views:'}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {step.digitalEmployee && (
            <button
              type="button"
              onClick={() => onOpenEmployeeProfile(step.digitalEmployee ?? step.jobTitle)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
            >
              <span>View profile</span>
              <ExternalLink size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate(employeesRoute)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <span>Digital employees</span>
            <ExternalLink size={15} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate(casesRoute)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <span>Cases</span>
            <ExternalLink size={15} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('logs')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <span>Last run</span>
            <ExternalLink size={15} />
          </button>
        </div>
      </div>
    </section>
  );
};
