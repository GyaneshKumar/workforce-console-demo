import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { catalogueEntry, type SetupStageId, type SetupStageStatus, type SetupStep, type SetupState } from '../../data/setupData';
import {
  joiningChip,
  joiningRecord,
  pauseJoining,
  pauseJoiningRefusal,
  resumeJoining,
  resumeJoiningRefusal,
  type JoiningStep,
} from '../../data/setup/joining';
import { personName } from '../../data/setupData';
import { ChipDot, SETUP_BUTTON } from '../../components/setup/SetupStageHeader';
import { StageRibbon } from '../../components/setup/StageRibbon';

interface DigitalEmployeeJoiningPageProps {
  setup: SetupState;
  personId: string;
  employeeId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Opens a case (the first review) on its case page. */
  onOpenCase: (caseId: string) => void;
}

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

const StepMark: React.FC<{ state: JoiningStep['state'] }> = ({ state }) => {
  const size = 28;
  if (state === 'done') {
    return (
      <span aria-hidden="true" className="inline-flex items-center justify-center rounded-full shrink-0" style={{ width: size, height: size, backgroundColor: 'var(--wc-primary)', color: 'var(--wc-card)' }}>
        <Check size={16} strokeWidth={3} />
      </span>
    );
  }
  if (state === 'current') {
    return (
      <span aria-hidden="true" className="inline-flex items-center justify-center rounded-full shrink-0" style={{ width: size, height: size, backgroundColor: 'var(--wc-accent)' }}>
        <span className="w-[6px] h-[6px] rounded-full" style={{ backgroundColor: 'var(--wc-card)' }} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-block rounded-full shrink-0"
      style={{ width: size, height: size, border: `2px ${state === 'stopped' ? 'dashed' : 'solid'} var(--wc-line-strong)` }}
    />
  );
};

const STATE_WORDS: Record<JoiningStep['state'], string> = {
  done: 'done',
  current: 'next',
  later: 'later',
  stopped: 'stopped by the pause',
};

/**
 * EO-04 (e4.png): a digital employee's joining record, from proposed to the first review after
 * 30 days. Every line is computed from the set-up state; "Pause joining" stops later steps at once.
 */
export const DigitalEmployeeJoiningPage: React.FC<DigitalEmployeeJoiningPageProps> = ({ setup, personId, employeeId, statusOf, onStep, onOpenStage, onOpenCase }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [pausing, setPausing] = useState(false);
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [employeeId]);
  useEffect(() => {
    if (!pausing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPausing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pausing]);

  const rec = joiningRecord(setup, employeeId);
  const entry = catalogueEntry(employeeId);
  const name = rec?.name ?? entry?.name ?? 'Digital employee';
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const breadcrumb = (
    <nav aria-label="Breadcrumb" className="text-[13.5px] mb-3" style={muted}>
      <button type="button" onClick={() => onOpenStage('digital-employees')} className="cursor-pointer hover:underline" style={{ color: 'var(--wc-primary)' }}>
        Digital employees
      </button>
      <span aria-hidden="true"> / </span>
      <span style={{ color: 'var(--wc-ink)' }}>{name}</span>
    </nav>
  );

  if (!rec) {
    return (
      <div className="max-w-[1180px]">
        <StageRibbon statusOf={statusOf} />
        {breadcrumb}
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-[34px] leading-tight focus:outline-none" style={{ color: 'var(--wc-ink)' }}>
          {name}
        </h1>
        <section className="wc-card wc-card-pad mt-5 max-w-[720px]">
          <h2 className="wc-card-title">No joining record yet</h2>
          <p className="mt-2 text-[14px]">
            A joining record starts when the owner of a role approves this digital employee for that role. Until then nothing is assigned and it
            has no access.
          </p>
          <button type="button" onClick={() => onOpenStage('digital-employees')} className={`mt-3 wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
            Open Digital employees
          </button>
        </section>
      </div>
    );
  }

  const chip = joiningChip(rec);
  const pauseBlock = pauseJoiningRefusal(setup, personId, employeeId);
  const resumeBlock = resumeJoiningRefusal(setup, personId, employeeId);
  const submitPause = () => {
    const step = pauseJoining(setup, personId, employeeId, reason);
    if (!step.ok) {
      setRefusal(step.reason);
      return;
    }
    onStep(step);
    setPausing(false);
    setReason('');
    setRefusal(null);
  };

  return (
    <div className="max-w-[1180px]" data-tour="tour-joining-record">
      <StageRibbon statusOf={statusOf} />
      {breadcrumb}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center rounded-full shrink-0 font-bold text-[16px]"
            style={{ width: 56, height: 56, backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-primary)' }}
          >
            {initials}
          </span>
          <div className="min-w-0">
            <h1 ref={headingRef} tabIndex={-1} className="font-display text-[34px] leading-tight focus:outline-none" style={{ color: 'var(--wc-ink)' }}>
              {rec.name}
            </h1>
            <p className="text-[15px]" style={muted}>
              Digital employee · joining the {rec.roleName} role
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`wc-chip wc-chip-${chip.tone}`}>
            <ChipDot />
            {chip.text}
          </span>
          {rec.pause ? (
            resumeBlock === null ? (
              <button type="button" onClick={() => onStep(resumeJoining(setup, personId, employeeId))} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                Resume joining
              </button>
            ) : (
              <button type="button" disabled title={resumeBlock} className={`wc-btn-unavailable ${SETUP_BUTTON}`}>
                Resume joining
              </button>
            )
          ) : pauseBlock === null ? (
            <button type="button" onClick={() => setPausing(true)} aria-expanded={pausing} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Pause joining
            </button>
          ) : (
            <button type="button" disabled title={pauseBlock} className={`wc-btn-unavailable ${SETUP_BUTTON}`}>
              Pause joining
            </button>
          )}
        </div>
      </div>
      {!rec.pause && pauseBlock !== null && (
        <p className="mt-2 text-[13px] text-right" style={muted}>
          {pauseBlock}
        </p>
      )}
      {rec.pause && resumeBlock !== null && (
        <p className="mt-2 text-[13px] text-right" style={muted}>
          {resumeBlock}
        </p>
      )}

      {pausing && (
        <section className="wc-card wc-card-pad mt-4" aria-labelledby="pause-title">
          <h2 id="pause-title" className="wc-card-title">
            Pause joining at once
          </h2>
          <p className="mt-1 text-[13.5px]" style={muted}>
            Every later step stops now. Nobody else is asked. It is written to the log with your reason.
          </p>
          <label className="block mt-3 text-[13.5px] font-semibold" htmlFor="pause-reason">
            Reason
          </label>
          <input
            id="pause-reason"
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitPause();
            }}
            className="mt-1 w-full max-w-[560px] rounded-md px-3 py-2 text-[14px]"
            style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
          />
          {refusal && (
            <p role="alert" className="mt-2 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
              {refusal}
            </p>
          )}
          <div className="mt-3 flex gap-2.5">
            <button type="button" onClick={submitPause} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
              Pause now
            </button>
            <button type="button" onClick={() => setPausing(false)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Cancel
            </button>
          </div>
        </section>
      )}

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="wc-card wc-card-pad min-w-0" aria-labelledby="joining-title">
          <h2 id="joining-title" className="wc-card-title">
            Joining the role
          </h2>
          {rec.pause && (
            <p className="mt-2 text-[13.5px] rounded-md px-3 py-2" style={{ backgroundColor: 'var(--wc-bad-soft)', color: 'var(--wc-bad)' }}>
              Paused by {personName(rec.pause.byId)} · {rec.pause.at}. Reason: {rec.pause.reason}
            </p>
          )}
          <ol className="mt-2">
            {rec.steps.map((s) => (
              <li key={s.n} className="flex gap-4 py-4" style={{ borderTop: s.n === 1 ? 'none' : '1px solid var(--wc-line)' }}>
                <StepMark state={s.state} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-[15.5px] font-semibold" style={{ color: s.state === 'done' || s.state === 'current' ? 'var(--wc-ink)' : 'var(--wc-muted)' }}>
                      {s.title}
                      <span className="sr-only">: {STATE_WORDS[s.state]}</span>
                    </h3>
                    <span className="text-[13.5px] tabular-nums" style={muted}>
                      {s.state === 'stopped' ? 'Stopped' : s.when}
                    </span>
                  </div>
                  <p className="mt-1 text-[14px]" style={muted}>
                    {s.detail}
                  </p>
                  {s.caseId && (
                    <button type="button" onClick={() => onOpenCase(s.caseId!)} className="mt-1 text-[13.5px] font-semibold cursor-pointer hover:underline" style={{ color: 'var(--wc-primary)' }}>
                      Open {s.caseId} →
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <p className="pt-4 text-[13.5px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
            Every step is in the log with who did it. The owner of the role, or any holder of it, can pause it at any step, at once, without
            asking anyone.
          </p>
        </section>

        <div className="grid gap-5 min-w-0">
          <section className="wc-card wc-card-pad" aria-labelledby="job-title">
            <h2 id="job-title" className="wc-card-title">
              Its job in this role
            </h2>
            <dl className="mt-3 grid grid-cols-[120px_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[14px]">
              {rec.job.map((j) => (
                <React.Fragment key={j.label}>
                  <dt style={muted}>{j.label}</dt>
                  <dd>{j.value}</dd>
                </React.Fragment>
              ))}
            </dl>
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="answers-title">
            <h2 id="answers-title" className="wc-card-title">
              Who answers for it
            </h2>
            <p className="mt-2 text-[14px]" style={muted}>
              {rec.whoAnswers}
            </p>
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="changed-title">
            <h2 id="changed-title" className="wc-card-title">
              Changed from the proposal
            </h2>
            {rec.changes.length === 0 ? (
              <p className="mt-2 text-[14px]" style={muted}>
                Nothing. It was proposed as recommended and approved as proposed.
              </p>
            ) : (
              <ul className="mt-2 grid gap-1.5 text-[14px]" style={muted}>
                {rec.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
