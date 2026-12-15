import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import type { SetupState } from '../data/setupData';
import { roleChangeRefusal, welcomeView, type WelcomeRole } from '../data/setup/welcome';
import { personName } from '../data/setupData';
import type { PersonProfile } from '../types/console';

interface WelcomePageProps {
  setup: SetupState;
  currentUser: PersonProfile;
  /** The person's Inbox count: the same number as the badge. */
  waitingCount: number;
  /** "Monday 15 June · Your first day in the console", or "My role". */
  eyebrow: string;
  onOpenInbox: () => void;
  onGoHome: () => void;
  onTakeCaseTour: () => void;
  /** Opens the digital employee's joining record (set-up) or its profile. */
  onOpenDigitalEmployee: (employeeId: string, joining: boolean) => void;
  /** Raises the access-request case to the owner; returns why it was refused, or null. */
  onAskChange: (roleId: WelcomeRole['roleId'], what: string) => string | null;
}

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };
const LABEL = 'text-[12.5px] font-semibold tracking-[0.08em] uppercase';

const AskChange: React.FC<{ role: WelcomeRole; refusal: string | null; onAsk: (what: string) => string | null }> = ({ role, refusal, onAsk }) => {
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  if (!role.ownerId) return null;
  const owner = personName(role.ownerId);
  const submit = () => {
    const why = onAsk(what);
    if (why) setResult({ ok: false, text: why });
    else {
      setResult({ ok: true, text: `Sent to ${owner}. Nothing changes until ${owner} decides.` });
      setOpen(false);
      setWhat('');
    }
  };
  return (
    <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--wc-line)' }}>
      <p className="text-[14px] font-semibold">Something wrong here?</p>
      {refusal ? (
        <button type="button" disabled title={refusal} className="mt-2 wc-btn-unavailable px-4 py-2 text-[14px] font-semibold">
          Ask {owner} to change it
        </button>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-2 wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
          Ask {owner} to change it
        </button>
      ) : (
        <div className="mt-2">
          <label htmlFor={`ask-${role.roleId}`} className="block text-[13.5px] font-semibold">
            What should change?
          </label>
          <input
            id={`ask-${role.roleId}`}
            autoFocus
            value={what}
            onChange={(e) => setWhat(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
              if (e.key === 'Escape') setOpen(false);
            }}
            className="mt-1 w-full rounded-md px-3 py-2 text-[14px]"
            style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
          />
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={submit} className="wc-btn-primary px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer">
              Send to {owner}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="wc-btn-secondary px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer">
              Cancel
            </button>
          </div>
        </div>
      )}
      <p className="mt-2 text-[13.5px]" style={muted} role={result ? 'status' : undefined}>
        {result ? result.text : refusal ?? 'You cannot change your own role or scope.'}
      </p>
    </div>
  );
};

/**
 * EO-02 (e2.png): a person's welcome page on first sign-in after go-live, and "My role" after
 * that. Every line comes from the data can() reads; nothing is typed in.
 */
export const WelcomePage: React.FC<WelcomePageProps> = ({
  setup,
  currentUser,
  waitingCount,
  eyebrow,
  onOpenInbox,
  onGoHome,
  onTakeCaseTour,
  onOpenDigitalEmployee,
  onAskChange,
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [currentUser.id]);
  const view = welcomeView(setup, currentUser.id);
  const first = view.roles[0];

  return (
    <div className="max-w-[1240px]" data-tour="tour-welcome">
      <p className={LABEL} style={muted}>
        {eyebrow}
      </p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[36px] leading-tight focus:outline-none" style={{ color: 'var(--wc-ink)' }}>
        Welcome, {view.firstName}
      </h1>
      {first ? (
        <p className="mt-2 max-w-[860px] text-[16px]" style={muted}>
          You hold the{' '}
          {view.roles.map((r, i) => (
            <React.Fragment key={r.roleId}>
              {i > 0 && (i === view.roles.length - 1 ? ' and ' : ', ')}
              <b style={{ color: 'var(--wc-ink)' }}>{r.roleName}</b>
            </React.Fragment>
          ))}{' '}
          {view.roles.length > 1 ? 'roles' : 'role'} for Source to Pay. Here is what that means before you start.
        </p>
      ) : (
        <p className="mt-2 text-[16px]" style={muted}>
          You hold no role in Source to Pay yet, so the console shows you nothing. The owner of a role gives you one.
        </p>
      )}

      {first && (
        <div className="mt-6 grid gap-5 items-start lg:grid-cols-2 xl:grid-cols-3">
          <div className="grid gap-5 min-w-0">
            {view.roles.map((r) => (
              <section key={r.roleId} className="wc-card wc-card-pad min-w-0" aria-labelledby={`role-${r.roleId}`}>
                <p className={LABEL} style={muted}>
                  Your role
                </p>
                <h2 id={`role-${r.roleId}`} className="mt-1 text-[22px] font-semibold">
                  {r.roleName}
                </h2>
                <dl className="mt-3 grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[14.5px]">
                  <dt style={muted}>Scope</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {r.scopeChips.map((c) => (
                      <span key={c} className="wc-chip wc-chip-primary">
                        {c}
                      </span>
                    ))}
                  </dd>
                  <dt style={muted}>Approved by</dt>
                  <dd>{r.approvedBy}</dd>
                  <dt style={muted}>Your cover</dt>
                  <dd>{r.cover}</dd>
                  <dt style={muted}>You cover</dt>
                  <dd>{r.youCover}</dd>
                  <dt style={muted}>From</dt>
                  <dd>{r.from}</dd>
                </dl>
                <AskChange role={r} refusal={roleChangeRefusal(setup, currentUser.id, r.roleId)} onAsk={(what) => onAskChange(r.roleId, what)} />
              </section>
            ))}
          </div>

          <section className="wc-card wc-card-pad min-w-0" aria-labelledby="can-title">
            <h2 id="can-title" className={LABEL} style={muted}>
              What you can and cannot do
            </h2>
            <ul className="mt-3 grid gap-2.5 text-[14.5px]">
              {view.can.map((t) => (
                <li key={t} className="flex gap-2.5">
                  <Check size={17} className="mt-0.5 shrink-0" style={{ color: 'var(--wc-ok)' }} aria-label="You can" />
                  <span>{t}</span>
                </li>
              ))}
              {view.cannot.map((t) => (
                <li key={t} className="flex gap-2.5">
                  <X size={17} className="mt-0.5 shrink-0" style={{ color: 'var(--wc-bad)' }} aria-label="You cannot" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[14px]" style={muted}>
              {view.limitLine}
            </p>
          </section>

          <div className="grid gap-5 min-w-0">
            <section className="wc-card-next wc-card-pad" aria-labelledby="waiting-title">
              <h2 className={LABEL} style={{ color: 'var(--wc-primary)' }}>
                Waiting for you
              </h2>
              {waitingCount > 0 ? (
                <>
                  <p id="waiting-title" className="mt-1 text-[22px] font-semibold">
                    {waitingCount} {waitingCount === 1 ? 'case' : 'cases'} in your Inbox
                  </p>
                  <button type="button" onClick={onOpenInbox} className="mt-3 wc-btn-primary px-4 py-2 text-[14px] font-semibold cursor-pointer inline-flex items-center gap-2">
                    Open your Inbox <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </>
              ) : (
                <p id="waiting-title" className="mt-1 text-[16px]">
                  Nothing is waiting for you yet
                </p>
              )}
            </section>

            {view.workingUnder.length > 0 && (
              <section className="wc-card wc-card-pad" aria-labelledby="under-title">
                <h2 id="under-title" className={LABEL} style={muted}>
                  Working under your role
                </h2>
                {view.workingUnder.map((d) => (
                  <div key={d.employeeId} className="mt-3">
                    <p className="text-[16px] font-semibold">{d.name}</p>
                    <p className="text-[13.5px]" style={muted}>
                      Digital employee · {d.mode}
                    </p>
                    <p className="mt-2 text-[14px]" style={muted}>
                      {d.text} {d.review ?? ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenDigitalEmployee(d.employeeId, d.joining)}
                      className="mt-1 text-[14px] font-semibold cursor-pointer hover:underline"
                      style={{ color: 'var(--wc-primary)' }}
                    >
                      {d.joining ? 'See its joining record' : 'See what it does'}
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px]" style={muted}>
          This page stays under your name at the bottom left, as "My role".
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={onTakeCaseTour} className="wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
            Take the 3-minute tour of a case
          </button>
          <button type="button" onClick={onGoHome} className="wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
            Go to Home
          </button>
        </div>
      </div>
    </div>
  );
};
