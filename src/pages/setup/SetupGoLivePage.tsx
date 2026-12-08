import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, HelpCircle, X } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { muted } from '../../components/setup/SetupCaseParts';
import { NORVIK_US } from '../../data/access/assignments';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  acceptGap,
  acceptGapRefusal,
  carryOutGoLive,
  carryOutRefusal,
  dryRunRefusal,
  findSetupStage,
  firstCycleRefusal,
  GAP_REASON_SUGGESTION,
  GO_LIVE_CARRIER_ROLE_ID,
  GO_LIVE_OBSERVER_ROLE_ID,
  GO_LIVE_SIGN_DAY,
  GO_LIVE_SIGNERS,
  GO_LIVE_STAGE_NAME,
  GO_LIVE_TIMES,
  goLiveChecks,
  goLiveRoleGaps,
  goLiveScope,
  GoLiveCheck,
  LogChainCheck,
  observeGoLive,
  observeRefusal,
  personName,
  personWithRole,
  roleHolderIds,
  runDryRun,
  runFirstCycle,
  runStopTest,
  SETUP_SPONSOR,
  SETUP_TOUR_CAPTIONS,
  signGoLive,
  signGoLiveRefusal,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  stopTestRefusal,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';

interface SetupGoLivePageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** The log chain recomputed, or null while the chain is not in this build ("Log verifies" then shows as not checked). */
  logCheck?: LogChainCheck;
  /** Shows the first day in the Inbox (o9a). */
  onOpenFirstDay: () => void;
}

const UNDO_SECONDS = 10;
const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const dayOf = (label: string) => label.replace(/^\w+ /, '');

const STATUS_ICON: Record<GoLiveCheck['status'], { icon: React.ReactNode; style: React.CSSProperties; words: string }> = {
  passed: { icon: <Check size={15} strokeWidth={3} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-ok)', color: 'var(--wc-card)' }, words: 'Passed' },
  'gap-accepted': { icon: <AlertTriangle size={14} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-accent)', color: 'var(--wc-card)' }, words: 'Gap accepted' },
  open: { icon: <X size={15} strokeWidth={3} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-bad)', color: 'var(--wc-card)' }, words: 'Open' },
  'not-checked': { icon: <HelpCircle size={15} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-surface-subtle)', color: 'var(--wc-muted)', border: '1px solid var(--wc-line-strong)' }, words: 'Not checked' },
};

/** "Accept the gap", with a required reason, for the owner of the role. */
const AcceptGapForm: React.FC<{ roleId: RoleId; onAccept: (reason: string) => string | null }> = ({ roleId, onAccept }) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  return (
    <div className="mt-2.5">
      <label htmlFor={id} className="block text-[13px]">
        <b className="font-semibold">Reason</b> <span style={muted}>· required to accept the {roleName(roleId)} gap</span>
      </label>
      <div className="mt-1.5 flex flex-wrap items-start gap-2">
        <input
          id={id}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={`For example: ${GAP_REASON_SUGGESTION.toLowerCase()}`}
          className="flex-1 min-w-[200px] rounded-[8px] px-3 py-2 text-[13.5px]"
          style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
        />
        <button
          type="button"
          disabled={!reason.trim()}
          onClick={() => setError(onAccept(reason))}
          className={`${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
        >
          Accept the gap
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
    </div>
  );
};

/** One readiness check: mark, title, detail, then "See proof", "Gap accepted" or what the person can do now. */
const CheckItem: React.FC<{
  check: GoLiveCheck;
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
}> = ({ check, setup, personId, onStep, onOpenStage }) => {
  const [open, setOpen] = useState(false);
  const proofId = useId();
  const mark = STATUS_ICON[check.status];
  const accepted = check.status === 'gap-accepted';
  const stage = check.stageId ? findSetupStage(check.stageId) : undefined;

  let action: React.ReactNode = null;
  let waitingNote: string | null = null;
  if (check.status === 'open') {
    if (check.id === 'roles') {
      const gap = goLiveRoleGaps().find((id) => !setup.goLive.acceptedGaps.some((a) => a.roleId === id));
      if (gap) {
        const refusal = acceptGapRefusal(setup, personId, gap);
        if (refusal === null) {
          action = (
            <AcceptGapForm
              roleId={gap}
              onAccept={(reason) => {
                const step = acceptGap(setup, personId, gap, reason);
                if (!step.ok) return step.reason;
                onStep(step);
                return null;
              }}
            />
          );
        } else waitingNote = refusal;
      }
    } else if (check.id === 'stop') {
      const refusal = stopTestRefusal(setup, personId);
      if (refusal === null) {
        action = (
          <button type="button" onClick={() => onStep(runStopTest(setup, personId))} className={`mt-2.5 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
            {setup.goLive.stopTest.stoppedById ? 'Resume, as second person' : 'Stop all digital employees, as a rehearsal'}
          </button>
        );
      } else waitingNote = refusal;
    } else if (check.id === 'dry-run') {
      const refusal = dryRunRefusal(setup, personId);
      if (refusal === null) {
        action = (
          <button type="button" onClick={() => onStep(runDryRun(setup, personId))} className={`mt-2.5 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
            Run the dry run on May invoices
          </button>
        );
      } else waitingNote = refusal;
    } else if (stage) {
      waitingNote = `Settled in ${stage.name}.`;
    }
  }

  return (
    <li className="px-5 py-4" style={{ borderTop: '1px solid var(--wc-line)' }}>
      <div className="flex items-start gap-3.5">
        <span className="mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full shrink-0" style={mark.style}>
          {mark.icon}
          <span className="sr-only">{mark.words}</span>
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
            {check.title}
          </h3>
          <p className="text-[13.5px]" style={accepted ? { color: 'var(--wc-accent-ink)' } : muted}>
            {check.detail}
          </p>
          {action}
          {waitingNote && (
            <p className="mt-1.5 text-[12.5px]" style={muted}>
              {waitingNote}
            </p>
          )}
          {open && (
            <div id={proofId} className="mt-2.5 p-3 rounded-[10px] text-[13px]" style={{ backgroundColor: 'var(--wc-surface-subtle)' }}>
              <ul className="grid gap-1">
                {check.proof.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              {stage && (
                <button type="button" onClick={() => onOpenStage(stage.id)} className="mt-2 font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                  Open {stage.name} →
                </button>
              )}
            </div>
          )}
        </div>
        <div className="shrink-0">
          {accepted ? (
            <span className="wc-chip wc-chip-amber">Gap accepted</span>
          ) : check.proof.length > 0 && check.status === 'passed' ? (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={proofId}
              onClick={() => setOpen((v) => !v)}
              className="text-[13.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{ color: 'var(--wc-primary)' }}
            >
              {open ? 'Hide proof' : 'See proof →'}
              <span className="sr-only">: {check.title}</span>
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
};

/**
 * "Sign go-live for Invoice": pressed, then 10 seconds to undo, then recorded (the case page's
 * pattern). Leaving the page records it at once.
 */
function usePendingSign(commit: () => void) {
  const [pendingUntil, setPendingUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const commitRef = useRef(commit);
  const pendingRef = useRef<number | null>(null);
  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);
  useEffect(() => {
    pendingRef.current = pendingUntil;
    if (pendingUntil === null) return;
    const tick = window.setInterval(() => setNow(Date.now()), 250);
    const done = window.setTimeout(() => {
      pendingRef.current = null;
      setPendingUntil(null);
      commitRef.current();
    }, Math.max(0, pendingUntil - Date.now()));
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(done);
    };
  }, [pendingUntil]);
  useEffect(
    () => () => {
      if (pendingRef.current !== null) commitRef.current();
    },
    [],
  );
  return {
    pending: pendingUntil !== null,
    secondsLeft: pendingUntil === null ? 0 : Math.max(0, Math.ceil((pendingUntil - now) / 1000)),
    start: () => {
      setNow(Date.now());
      setPendingUntil(Date.now() + UNDO_SECONDS * 1000);
    },
    undo: () => setPendingUntil(null),
  };
}

/** Set-up stage 8, Readiness and go-live (Iris UI-13, o8). */
export const SetupGoLivePage: React.FC<SetupGoLivePageProps> = ({ setup, personId, statusOf, onStep, onOpenStage, logCheck = null, onOpenFirstDay }) => {
  const checks = goLiveChecks(setup, logCheck);
  const g = setup.goLive;
  const passed = checks.filter((c) => c.status === 'passed').length;
  const acceptedBy = [...new Set(g.acceptedGaps.map((a) => personName(a.byId)))];
  const openCount = checks.filter((c) => c.status === 'open').length;
  const notChecked = checks.filter((c) => c.status === 'not-checked').length;

  const signRefusal = signGoLiveRefusal(setup, personId, logCheck);
  const latest = useRef({ setup, personId, logCheck, onStep });
  latest.current = { setup, personId, logCheck, onStep };
  const sign = usePendingSign(() => {
    const l = latest.current;
    l.onStep(signGoLive(l.setup, l.personId, l.logCheck));
  });
  const undoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sign.pending) undoRef.current?.focus();
  }, [sign.pending]);

  const holder = (roleId: RoleId) => roleHolderIds(roleId)[0];
  const carrierId = SETUP_SPONSOR.adminIds[0] ?? holder(GO_LIVE_CARRIER_ROLE_ID);
  const observerId = holder(GO_LIVE_OBSERVER_ROLE_ID);
  const signerRow = (roleId: RoleId, signedById: string | null, at: string) => {
    const h = holder(roleId);
    const you = h === personId;
    return {
      role: roleName(roleId),
      line: signedById ? `${personName(signedById)} · ${dayOf(GO_LIVE_SIGN_DAY)}, ${at}` : you ? 'You' : h ? personName(h) : 'No holder',
      chip: signedById ? (
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Signed
        </span>
      ) : (
        <span className="wc-chip wc-chip-amber">
          <ChipDot />
          {you ? 'Waiting for you' : 'Waiting'}
        </span>
      ),
    };
  };
  const signers = [
    signerRow(GO_LIVE_SIGNERS.first, g.controllerSignedById, GO_LIVE_TIMES.controllerSigned),
    signerRow(GO_LIVE_SIGNERS.second, g.cfoSignedById, GO_LIVE_TIMES.cfoSigned),
  ];
  const bothSigned = !!g.controllerSignedById && !!g.cfoSignedById;
  const carryRefusal = carryOutRefusal(setup, personId);
  const observeBlock = observeRefusal(setup, personId);
  const scope = goLiveScope();

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['go-live']} statusOf={statusOf} title={`Ready to go live for ${GO_LIVE_STAGE_NAME}`}>
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          {passed} passed
        </span>
        {g.acceptedGaps.length > 0 && (
          <span className="wc-chip wc-chip-amber">
            <ChipDot />
            {g.acceptedGaps.length} {g.acceptedGaps.length === 1 ? 'gap' : 'gaps'} accepted by {acceptedBy.join(' and ')}
          </span>
        )}
        {openCount > 0 && (
          <span className="wc-chip wc-chip-bad">
            <ChipDot />
            {openCount} open
          </span>
        )}
        {notChecked > 0 && <span className="wc-chip wc-chip-neutral">{notChecked} not checked</span>}
      </SetupStageHeader>

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <section data-tour="tour-setup-go-live-checks" className="wc-card overflow-hidden" aria-labelledby="checks-title">
          <h2 id="checks-title" className="sr-only">
            Go-live checks
          </h2>
          <ol className="-mt-px">
            {checks.map((c) => (
              <CheckItem key={c.id} check={c} setup={setup} personId={personId} onStep={onStep} onOpenStage={onOpenStage} />
            ))}
          </ol>
        </section>

        <div className="grid gap-5 min-w-0">
          <section data-tour="tour-setup-go-live-sign" className="wc-card-next wc-card-pad" aria-labelledby="sign-title">
            <h2 id="sign-title" className="wc-label" style={{ color: 'var(--wc-primary)' }}>
              Go-live is signed by two people
            </h2>
            <dl className="mt-3 grid gap-3 text-[13.5px]">
              {signers.map((s) => (
                <div key={s.role} className="flex items-start justify-between gap-3">
                  <div>
                    <dt className="font-semibold" style={{ color: 'var(--wc-ink)' }}>
                      {s.role}
                    </dt>
                    <dd style={muted}>{s.line}</dd>
                  </div>
                  {s.chip}
                </div>
              ))}
              <div>
                <dt className="font-semibold" style={{ color: 'var(--wc-ink)' }}>
                  Carried out by
                </dt>
                <dd style={muted}>
                  {g.carriedOutById
                    ? `${personWithRole(g.carriedOutById)} · ${dayOf(GO_LIVE_SIGN_DAY)}, ${GO_LIVE_TIMES.carriedOut}`
                    : `${carrierId ? `${personName(carrierId)} (${roleName(GO_LIVE_CARRIER_ROLE_ID)})` : roleName(GO_LIVE_CARRIER_ROLE_ID)}, who cannot sign`}
                </dd>
              </div>
              <div>
                <dt className="font-semibold" style={{ color: 'var(--wc-ink)' }}>
                  Observed by
                </dt>
                <dd style={muted}>
                  {observerId ? `${personName(observerId)} (${roleName(GO_LIVE_OBSERVER_ROLE_ID)})` : roleName(GO_LIVE_OBSERVER_ROLE_ID)}
                  {g.observedById ? ` · no exceptions recorded, ${GO_LIVE_TIMES.observed}` : ''}
                </dd>
              </div>
            </dl>

            {g.carriedOutById ? (
              <div className="mt-4">
                <span className="wc-chip wc-chip-ok">
                  <ChipDot />
                  Go-live carried out. {GO_LIVE_STAGE_NAME} starts {scope[0].when}
                </span>
                {observeBlock === null && (
                  <button type="button" onClick={() => onStep(observeGoLive(setup, personId))} className={`mt-3 w-full wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                    Record the observation: no exceptions
                  </button>
                )}
              </div>
            ) : bothSigned ? (
              <div className="mt-4">
                {carryRefusal === null ? (
                  <button type="button" onClick={() => onStep(carryOutGoLive(setup, personId))} className="w-full wc-btn-primary px-4 py-2.5 text-[14.5px] font-semibold cursor-pointer">
                    Carry out go-live for {GO_LIVE_STAGE_NAME}
                  </button>
                ) : (
                  <p className="text-[13px]" style={muted}>
                    Both have signed. {carrierId ? personName(carrierId) : `An ${roleName(GO_LIVE_CARRIER_ROLE_ID)}`} carries it out.
                  </p>
                )}
              </div>
            ) : sign.pending ? (
              <div className="mt-4 rounded-[10px] px-3.5 py-3 flex items-center justify-between gap-3" style={{ backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-ink)' }}>
                <span role="status" aria-live="polite" className="text-[13.5px]">
                  <b className="font-semibold">Sign go-live for {GO_LIVE_STAGE_NAME}</b> is recorded in <span className="tabular-nums">{sign.secondsLeft}</span>{' '}
                  {sign.secondsLeft === 1 ? 'second' : 'seconds'}.
                </span>
                <button ref={undoRef} type="button" onClick={sign.undo} className="wc-btn-secondary px-3.5 py-1.5 text-[13.5px] font-semibold cursor-pointer shrink-0">
                  Undo
                </button>
              </div>
            ) : (
              <div className="mt-4">
                <button
                  type="button"
                  disabled={signRefusal !== null}
                  aria-describedby="sign-note"
                  onClick={sign.start}
                  className={`w-full px-4 py-2.5 text-[14.5px] font-semibold ${signRefusal === null ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
                >
                  Sign go-live for {GO_LIVE_STAGE_NAME}
                </button>
                <p id="sign-note" className="mt-2.5 text-center text-[13px]" style={muted}>
                  {signRefusal ?? `Asks you to confirm, with 10 seconds to undo. Recorded as ${personWithRole(personId)}.`}
                </p>
              </div>
            )}
          </section>

          {g.carriedOutById && (
            <section className="wc-card-next wc-card-pad" aria-labelledby="golive-next-title">
              <h2 id="golive-next-title" className="wc-label" style={{ color: 'var(--wc-primary)' }}>
                Suggested next step
              </h2>
              <p className="mt-2 text-[14px]">
                {g.firstCycleRan ? 'The first cycle has run.' : `The first cycle runs on ${GO_LIVE_STAGE_NAME} at ${scope[0].when.split(', ')[1]}, in "proposes only".`}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (firstCycleRefusal(setup) === null) onStep(runFirstCycle(setup));
                  onOpenFirstDay();
                }}
                className={`mt-3 wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
              >
                {g.firstCycleRan ? 'Open the first day' : `Go to the first day, ${scope[0].when.split(',')[0]}`}
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </section>
          )}

          <section className="wc-card wc-card-pad" aria-labelledby="goes-live-title">
            <h2 id="goes-live-title" className="wc-card-title">
              What goes live
            </h2>
            <dl className="mt-3 grid gap-2.5 text-[13.5px]">
              {scope.map((s) => (
                <div key={s.name} className="flex items-center justify-between gap-3">
                  <dt className="font-semibold" style={{ color: 'var(--wc-ink)' }}>
                    {s.name}
                  </dt>
                  <dd>
                    <span className={`wc-chip ${s.live ? 'wc-chip-ok' : 'wc-chip-neutral'}`}>{s.when}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 pt-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              One stage at a time, for {NORVIK_US} only.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
