import React, { useId, useState } from 'react';
import {
  connectableSystem,
  EMPTY_SYSTEM_FORM,
  lateConnectionFor,
  lateConnectionRefusal,
  lateSystemApproverRoleId,
  proposeLateConnection,
  setupRoleHolderIds,
  personName,
  SETUP_SYSTEMS,
  SYSTEM_ACCESS_LEVELS,
  systemConnection,
  systemFormErrors,
  systemsToConnectLater,
  type ConnectableSystemId,
  type SetupState,
  type SetupStep,
  type SystemAccessLevel,
  type SystemConnectionForm,
} from '../../data/setupData';
import { ROLES_BY_ID } from '../../data/access/roles';
import { setupItemFor } from '../../domain/setupInbox';
import { SetupCaseChip } from './SetupCaseLink';
import { SETUP_BUTTON } from './SetupStageHeader';

/** The id "Connect it in Systems" links to: the section receives focus. */
export const CONNECT_ANOTHER_SYSTEM_ID = 'connect-another-system';

const INPUT =
  'mt-1.5 w-full wc-control px-3 py-2 text-[14px] bg-[var(--wc-card)] focus:outline-2 focus:outline-offset-1 focus:outline-[var(--wc-primary)]';
const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

const ConnectForm: React.FC<{
  id: ConnectableSystemId;
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
  onCancel: () => void;
}> = ({ id, setup, personId, onStep, onCancel }) => {
  const uid = useId();
  const spec = connectableSystem(id);
  const [form, setForm] = useState<SystemConnectionForm>({ ...EMPTY_SYSTEM_FORM });
  const [access, setAccess] = useState<SystemAccessLevel>('read-only');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errors = shown ? systemFormErrors(form) : {};
  const approver = lateSystemApproverRoleId(id);
  const holder = setupRoleHolderIds(setup, approver)[0];
  const fields: { key: keyof SystemConnectionForm; label: string; placeholder: string }[] = [
    { key: 'address', label: spec.labels.address, placeholder: 'https://' },
    { key: 'account', label: spec.labels.account, placeholder: '' },
    { key: 'keyRef', label: 'Key, as a vault reference', placeholder: 'vault://' },
  ];
  const send = () => {
    setShown(true);
    if (Object.keys(systemFormErrors(form)).length) return;
    const step = proposeLateConnection(setup, personId, id, form, access);
    if (!step.ok) {
      setError(step.reason);
      return;
    }
    setError(null);
    onStep(step);
  };
  return (
    <div className="mt-3 rounded-[9px] p-3" style={{ border: '1px solid var(--wc-line)' }}>
      <button
        type="button"
        onClick={() => {
          setForm({ ...spec.example });
          setShown(false);
        }}
        className="text-[13.5px] font-semibold cursor-pointer hover:underline"
        style={{ color: 'var(--wc-primary)' }}
      >
        Fill example values
      </button>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {fields.map((f) => {
          const e = errors[f.key] ?? null;
          const fid = `${uid}-${f.key}`;
          return (
            <div key={f.key}>
              <label htmlFor={fid} className="block text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }}>
                {f.label}
              </label>
              <input
                id={fid}
                type="text"
                spellCheck={false}
                autoComplete="off"
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(ev) => setForm({ ...form, [f.key]: ev.target.value })}
                aria-invalid={Boolean(e)}
                aria-describedby={e ? `${fid}-err` : undefined}
                className={INPUT}
                style={{ border: `1px solid ${e ? 'var(--wc-bad)' : 'var(--wc-line-strong)'}`, color: 'var(--wc-ink)' }}
              />
              {e && (
                <p id={`${fid}-err`} className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
                  {e}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <fieldset className="mt-3">
        <legend className="text-[13.5px] font-medium">Access</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {SYSTEM_ACCESS_LEVELS.map((a) => (
            <label key={a.id} className="inline-flex items-center gap-2 text-[14px] cursor-pointer">
              <input type="radio" name={`${uid}-access`} checked={access === a.id} onChange={() => setAccess(a.id)} />
              {a.label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 text-[13px]" style={muted}>
        The connection is tested, then sent to the {ROLES_BY_ID[approver].name}
        {holder ? `, ${personName(holder)},` : ''} to approve. Nothing is connected until then.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[13.5px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={send} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
          Test and send for approval
        </button>
        <button type="button" onClick={onCancel} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
          Cancel
        </button>
      </div>
    </div>
  );
};

/**
 * QA connectors-fix2 item 2: after the Systems stage is sent, and after go-live, the Admin connects
 * a catalogue system this organisation has not connected. Same configuration and access as stage 3,
 * then its own case for the system's approver (Inbox, Cases, Logs). Approved: connected here only.
 */
export const ConnectAnotherSystem: React.FC<{
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
}> = ({ setup, personId, onStep }) => {
  const [open, setOpen] = useState<ConnectableSystemId | null>(null);
  const ids = systemsToConnectLater(setup);
  return (
    <section
      id={CONNECT_ANOTHER_SYSTEM_ID}
      tabIndex={-1}
      className="wc-card wc-card-pad min-w-0 focus:outline-2 focus:outline-[var(--wc-primary)]"
      aria-labelledby={`${CONNECT_ANOTHER_SYSTEM_ID}-title`}
    >
      <h3 id={`${CONNECT_ANOTHER_SYSTEM_ID}-title`} className="wc-card-title">
        Connect another system
      </h3>
      {ids.length === 0 ? (
        <p className="mt-1 text-[13.5px]" style={muted}>
          {(() => {
            // QA PR16 2a: only what can be connected here is connected; the planned systems are not.
            const planned = SETUP_SYSTEMS.filter((s) => s.state === 'planned').map((s) => s.name);
            return planned.length === 0
              ? 'Every system in the catalogue is connected.'
              : `Every system that can be connected now is connected. Not connected yet: ${planned.join('; ')}. These are planned for when later stages go live.`;
          })()}
        </p>
      ) : (
        <ul className="mt-2 grid gap-3">
          {ids.map((id) => {
            const spec = connectableSystem(id);
            const waiting = lateConnectionFor(setup, id);
            const item = waiting ? setupItemFor(setup, 'late-system', { key: waiting.id }) : undefined;
            const refusal = lateConnectionRefusal(setup, personId, id);
            const leftOut = systemConnection(setup, id)?.leftOutReason;
            return (
              <li key={id} className="pt-2" style={{ borderTop: '1px solid var(--wc-line)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold">{spec.system.name}</p>
                    <p className="text-[13px]" style={muted}>
                      Reads {spec.system.reads.toLowerCase()}. {leftOut ? `Left out in Systems. Reason: ${leftOut}` : 'Not connected.'}
                    </p>
                  </div>
                  {waiting ? (
                    item ? <SetupCaseChip item={item} personId={personId} /> : <span className="wc-chip wc-chip-amber">Sent for approval</span>
                  ) : open !== id ? (
                    <span className="text-right">
                      <button
                        type="button"
                        disabled={Boolean(refusal)}
                        aria-describedby={refusal ? `${CONNECT_ANOTHER_SYSTEM_ID}-${id}-why` : undefined}
                        onClick={() => setOpen(id)}
                        className={`${refusal ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON}`}
                      >
                        Connect {spec.system.name}
                      </button>
                      {refusal && (
                        <span id={`${CONNECT_ANOTHER_SYSTEM_ID}-${id}-why`} className="block mt-1 text-[13px]" style={muted}>
                          {refusal}
                        </span>
                      )}
                    </span>
                  ) : null}
                </div>
                {open === id && !waiting && (
                  <ConnectForm
                    id={id}
                    setup={setup}
                    personId={personId}
                    onCancel={() => setOpen(null)}
                    onStep={(step) => {
                      setOpen(null);
                      onStep(step);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

/** "Connect it in Systems": scrolls to and focuses the control once the page has rendered it. */
export function focusConnectAnotherSystem(): void {
  window.setTimeout(() => {
    const el = document.getElementById(CONNECT_ANOTHER_SYSTEM_ID);
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  }, 60);
}
