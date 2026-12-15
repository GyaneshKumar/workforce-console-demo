import { GoLiveClosesCard } from '../../components/setup/GoLiveClosesCard';
import { SetupCaseChip } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';
import React, { useId, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, HelpCircle, X } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { muted } from '../../components/setup/SetupCaseParts';
import { NORVIK_US } from '../../data/access/assignments';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  acceptGapRefusal,
  declineRecommendation,
  declineRecommendationRefusal,
  lateRecommendations,
  setAsideRecommendations,
  proposeAssignment,
  proposeRefusal,
  gapMustBeFilledReason,
  carryOutRefusal,
  dryRunRefusal,
  findSetupStage,
  firstCycleRefusal,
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
  observeRefusal,
  personName,
  setupPersonWithRole,
  setupRoleHolderIds,
  runFirstCycle,
  SETUP_BOOTSTRAP,
  SETUP_TOUR_CAPTIONS,
  signGoLiveRefusal,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  stopTestRefusal,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';
import { demoNow } from '../../utils/demoClock';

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
  /** K19: rehearsal cases go-live closed, kept on the go-live record in the past tense. */
  rehearsalClosed?: number;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const dayOf = (label: string) => label.replace(/^\w+ /, '');

const STATUS_ICON: Record<GoLiveCheck['status'], { icon: React.ReactNode; style: React.CSSProperties; words: string }> = {
  passed: { icon: <Check size={15} strokeWidth={3} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-ok)', color: 'var(--wc-card)' }, words: 'Passed' },
  'gap-accepted': { icon: <AlertTriangle size={14} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-accent)', color: 'var(--wc-card)' }, words: 'Gap accepted' },
  open: { icon: <X size={15} strokeWidth={3} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-bad)', color: 'var(--wc-card)' }, words: 'Open' },
  'not-checked': { icon: <HelpCircle size={15} aria-hidden="true" />, style: { backgroundColor: 'var(--wc-surface-subtle)', color: 'var(--wc-muted)', border: '1px solid var(--wc-line-strong)' }, words: 'Not checked' },
};


/** One readiness check: mark, title, detail, then "See proof", "Gap accepted" or what the person can do now. */
/** QA PR18 item 2: a recommendation set aside with "Not now" can be proposed at any later time ("Propose it now"). */
const SetAsideRow: React.FC<{ setup: SetupState; personId: string; rec: ReturnType<typeof setAsideRecommendations>[number]; onStep: (step: SetupStep) => void }> = ({
  setup,
  personId,
  rec,
  onStep,
}) => {
  const waiting = setup.digital.assignments.some((a) => a.employeeId === rec.employeeId && a.status === 'waiting');
  const item = waiting ? setupItemFor(setup, 'agent-assignment', { roleId: rec.roleId }) : undefined;
  const proposal = { employeeId: rec.employeeId, roleId: rec.roleId };
  const refusal = waiting ? null : proposeRefusal(setup, personId, proposal);
  return (
    <li className="text-[13px] flex flex-wrap items-center gap-2" style={{ color: 'var(--wc-ink)' }}>
      <span>
        <span className="font-semibold">{rec.name}</span> is set aside{waiting ? ', now proposed: waiting for the role owner' : `: Not now · ${rec.asideReason}`}.
      </span>
      {item ? (
        <SetupCaseChip item={item} personId={personId} />
      ) : (
        <>
          <button
            type="button"
            disabled={refusal !== null}
            title={refusal ?? undefined}
            onClick={() => onStep(proposeAssignment(setup, personId, proposal, demoNow()))}
            className={`px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap ${refusal ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'}`}
          >
            Propose it now
          </button>
          {refusal && (
            <span className="text-[12.5px]" style={muted}>
              {refusal}
            </span>
          )}
        </>
      )}
    </li>
  );
};

type LateRecommendation = ReturnType<typeof lateRecommendations>[number];

/** QA 4, item 3: one recommended digital employee not assigned at go-live, with "Propose it" and "Not now" (reason required, logged). */
const LateRecommendationRow: React.FC<{ setup: SetupState; personId: string; rec: LateRecommendation; onStep: (step: SetupStep) => void }> = ({
  setup,
  personId,
  rec,
  onStep,
}) => {
  const [asideOpen, setAsideOpen] = useState(false);
  const [reason, setReason] = useState('');
  const reasonId = useId();
  const waiting = setup.digital.assignments.find((a) => a.employeeId === rec.employeeId && a.status === 'waiting');
  const item = waiting ? setupItemFor(setup, 'agent-assignment', { roleId: rec.roleId }) : undefined;
  const proposal = { employeeId: rec.employeeId, roleId: rec.roleId };
  const refusal = waiting ? null : proposeRefusal(setup, personId, proposal);
  const asideRefusal = waiting ? null : declineRecommendationRefusal(setup, personId, rec);
  return (
    <li className="text-[13px] grid gap-2" style={{ color: 'var(--wc-ink)' }}>
      <div className="flex flex-wrap items-center gap-2">
        <span>
          <span className="font-semibold">{rec.name}</span> is not assigned{waiting ? ': proposed, waiting for the role owner' : ''}.
        </span>
        {item ? (
          <SetupCaseChip item={item} personId={personId} />
        ) : (
          <>
            <button
              type="button"
              disabled={refusal !== null}
              title={refusal ?? undefined}
              onClick={() => onStep(proposeAssignment(setup, personId, proposal, demoNow()))}
              className={`px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap ${refusal ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'}`}
            >
              Propose it
            </button>
            <button
              type="button"
              disabled={asideRefusal !== null}
              title={asideRefusal ?? undefined}
              aria-expanded={asideOpen}
              onClick={() => setAsideOpen((o) => !o)}
              className={`px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap ${asideRefusal ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'}`}
            >
              Not now
            </button>
          </>
        )}
        {(refusal ?? asideRefusal) && (
          <span className="text-[12.5px]" style={muted}>
            {refusal ?? asideRefusal}
          </span>
        )}
      </div>
      {asideOpen && !item && asideRefusal === null && (
        <div className="grid gap-1.5 max-w-[520px]">
          <label htmlFor={reasonId} className="text-[12.5px] font-semibold">
            Reason · required
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="Say why it is set aside, for the audit trail"
            className="px-2.5 py-1.5 text-[13px] rounded-md border"
            style={{ borderColor: 'var(--wc-line)' }}
          />
          <div>
            <button
              type="button"
              disabled={!reason.trim()}
              title={reason.trim() ? undefined : 'Give a reason first.'}
              onClick={() => {
                onStep(declineRecommendation(setup, personId, rec, reason));
                setAsideOpen(false);
              }}
              className={`px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap ${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
            >
              Set it aside
            </button>
          </div>
        </div>
      )}
    </li>
  );
};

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
      // QA no-holder 3, item 3: every open gap at once, each with its own state and action.
      const open = goLiveRoleGaps(setup).filter((id) => !setup.goLive.acceptedGaps.some((a) => a.roleId === id));
      if (open.length > 0) {
        action = (
          <ul className="mt-2 grid gap-2" aria-label="Roles with no holder">
            {open.map((gap) => {
              // IN-01: the owner of the role accepts the gap on the case in their Inbox; the chip opens it.
              const gapCase = setupItemFor(setup, 'gap', { roleId: gap });
              // Kiran section 13: a gap that must be filled opens the "propose a holder by hand" request.
              const fillCase = setupItemFor(setup, 'role-gap', { roleId: gap });
              const must = gapMustBeFilledReason(gap);
              const note = gapCase || must ? null : acceptGapRefusal(setup, personId, gap);
              return (
                <li key={gap} className="text-[13px]" style={{ color: 'var(--wc-ink)' }}>
                  <span className="font-semibold">{roleName(gap)}</span> has no holder yet.{' '}
                  <span className={`wc-chip ${must ? 'wc-chip-bad' : 'wc-chip-amber'}`}>{must ? 'Must be filled' : 'May be accepted'}</span>
                  <span className="block mt-0.5" style={muted}>
                    {must
                      ? `${must.replace(/^Must be filled: the /, 'The ')} The first administrator proposes a holder by hand, and the owner of the role approves.`
                      : 'Its owner accepts the gap with a reason, or the first administrator proposes a holder by hand.'}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    {!must && gapCase && (
                      <>
                        <span className="text-[12.5px] font-semibold">Accept the gap:</span>
                        <SetupCaseChip item={gapCase} personId={personId} />
                      </>
                    )}
                    {fillCase && (
                      <>
                        <span className="text-[12.5px] font-semibold">Fill it:</span>
                        <SetupCaseChip item={fillCase} personId={personId} />
                      </>
                    )}
                  </span>
                  {note && (
                    <span className="block mt-0.5 text-[12.5px]" style={muted}>
                      {note}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        );
      }
    } else if (check.id === 'digital' && (lateRecommendations(setup).length > 0 || setAsideRecommendations(setup).length > 0)) {
      // QA 4, item 3: each recommended, ready digital employee not assigned: Propose it, or Not now with a reason.
      // QA PR18 item 2: one set aside with "Not now" can still be proposed.
      action = (
        <ul className="mt-2 grid gap-2" aria-label="Recommended, not assigned">
          {lateRecommendations(setup).map((r) => (
            <LateRecommendationRow key={r.employeeId} setup={setup} personId={personId} rec={r} onStep={onStep} />
          ))}
          {setAsideRecommendations(setup).map((r) => (
            <SetAsideRow key={`aside-${r.employeeId}`} setup={setup} personId={personId} rec={r} onStep={onStep} />
          ))}
        </ul>
      );
    } else if (check.id === 'stop' || check.id === 'dry-run') {
      // IN-01: the stop test and the dry run are requests in the right person's Inbox; the chip opens the case.
      const item = setupItemFor(setup, check.id === 'stop' ? 'stop-test' : 'dry-run');
      if (item) action = <SetupCaseChip item={item} personId={personId} className="mt-2.5" />;
      else waitingNote = check.id === 'stop' ? stopTestRefusal(setup, personId) : dryRunRefusal(setup, personId);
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

/** Set-up stage 8, Readiness and go-live (Iris UI-13, o8). */
export const SetupGoLivePage: React.FC<SetupGoLivePageProps> = ({ setup, personId, statusOf, onStep, onOpenStage, logCheck = null, onOpenFirstDay, rehearsalClosed = 0 }) => {
  const checks = goLiveChecks(setup, logCheck);
  const g = setup.goLive;
  const passed = checks.filter((c) => c.status === 'passed').length;
  const acceptedBy = [...new Set(g.acceptedGaps.map((a) => personName(a.byId)))];
  const openCount = checks.filter((c) => c.status === 'open').length;
  const notChecked = checks.filter((c) => c.status === 'not-checked').length;

  const signRefusal = signGoLiveRefusal(setup, personId, logCheck);
  const signCase = setupItemFor(setup, 'go-live', {}, logCheck);
  const carryCase = setupItemFor(setup, 'carry-out', {}, logCheck);
  const observeCase = setupItemFor(setup, 'observe', {}, logCheck);

  const holder = (roleId: RoleId) => setupRoleHolderIds(setup, roleId)[0];
  const carrierId = SETUP_BOOTSTRAP.firstAdminId;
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
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['go-live']} statusOf={statusOf} title={openCount > 0 && !g.carriedOutById ? `Not ready yet: ${openCount} ${openCount === 1 ? 'check' : 'checks'} open` : `Ready to go live for ${GO_LIVE_STAGE_NAME}`}>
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
                    ? `${setupPersonWithRole(setup, g.carriedOutById)} · ${dayOf(GO_LIVE_SIGN_DAY)}, ${GO_LIVE_TIMES.carriedOut}`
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
                {observeCase ? (
                  <div className="mt-3">
                    <SetupCaseChip item={observeCase} personId={personId} />
                  </div>
                ) : (
                  !g.observedById && observeBlock && (
                    <p className="mt-3 text-[13px]" style={muted}>
                      {observeBlock}
                    </p>
                  )
                )}
              </div>
            ) : bothSigned ? (
              <div className="mt-4">
                {carryCase ? (
                  <SetupCaseChip item={carryCase} personId={personId} />
                ) : (
                  <p className="text-[13px]" style={muted}>
                    Both have signed. {carryRefusal ?? ''}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4">
                {/* IN-01: each signer signs on the case GOL-0001, from their Inbox. */}
                {signCase && <SetupCaseChip item={signCase} personId={personId} />}
                <p id="sign-note" className="mt-2.5 text-[13px]" style={muted}>
                  {signRefusal ?? `You sign on the case in your Inbox. Recorded as ${setupPersonWithRole(setup, personId)}.`}
                </p>
              </div>
            )}
          </section>

          {g.carriedOutById && <GoLiveClosesCard count={rehearsalClosed} signed />}

          {g.carriedOutById && (
            <section data-tour="tour-setup-go-live-next" className="wc-card-next wc-card-pad" aria-labelledby="golive-next-title">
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
