import React, { useEffect, useId, useRef, useState } from 'react';
import { OctagonAlert } from 'lucide-react';
import { ROLES_BY_ID } from '../../data/access/roles';
import type { AccessPerson } from '../../access/can';
import {
  isEmployeeStopped,
  isProcessStopped,
  isTargetStopped,
  STOP_CONFIRMATION_WORD,
  stopAccess,
  stopRequestProblem,
  stopTargetLabel,
  type StoppableEmployee,
  type Stops,
  type StopTarget,
} from '../../access/stops';
import type { FlowId } from '../../types/console';

// K8 (R12): the stop control on Governance. Three levels: everything, one process, one
// digital employee. Each row shows its state to everyone; the Stop or Resume button appears
// only for a person whose role may use it, and the reason from can() stands in its place
// otherwise. Stopping asks for a reason and the typed word STOP; resuming asks for a reason.

interface StopControlProps {
  person: AccessPerson;
  stops: Stops;
  processId: FlowId;
  employees: readonly StoppableEmployee[];
  /** Returns why the request was refused, or null when it was carried out. */
  onRequest: (target: StopTarget, on: boolean, reason: string, confirmation: string) => string | null;
}

function targetKey(target: StopTarget): string {
  return target.level === 'employee' ? `employee:${target.employee.id}` : target.level === 'process' ? `process:${target.processId}` : 'all';
}

const StopForm: React.FC<{
  target: StopTarget;
  on: boolean;
  onSubmit: (reason: string, confirmation: string) => string | null;
  onCancel: () => void;
}> = ({ target, on, onSubmit, onCancel }) => {
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const reasonId = useId();
  const confirmId = useId();
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    fieldRef.current?.focus();
  }, []);
  const problem = stopRequestProblem({ on, reason, confirmation });
  const label = target.level === 'all' ? 'every digital employee' : stopTargetLabel(target);
  const fieldStyle = { border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' };
  return (
    <div
      className="mt-3 w-full"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <label htmlFor={reasonId} className="block text-[13.5px] font-semibold">
        Reason{' '}
        <span className="font-normal" style={{ color: 'var(--wc-muted)' }}>
          · required to {on ? 'stop' : 'resume'}
        </span>
      </label>
      <textarea
        ref={fieldRef}
        id={reasonId}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Say why, for the audit trail"
        rows={2}
        className="mt-1.5 w-full rounded-[9px] px-3 py-2 text-[13.5px] resize-y"
        style={fieldStyle}
      />
      {on && (
        <>
          <label htmlFor={confirmId} className="mt-2 block text-[13.5px] font-semibold">
            Type {STOP_CONFIRMATION_WORD} to confirm
          </label>
          <input
            id={confirmId}
            type="text"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            autoComplete="off"
            className="mt-1.5 w-full sm:w-48 rounded-[9px] px-3 py-2 text-[13.5px]"
            style={fieldStyle}
          />
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={problem !== null}
          onClick={() => setRefusal(onSubmit(reason, confirmation))}
          className={`px-4 py-2 text-[14px] font-semibold ${problem === null ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
        >
          {problem ?? `${on ? 'Stop' : 'Resume'} ${label}`}
        </button>
        <button type="button" onClick={onCancel} className="wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
          Cancel
        </button>
      </div>
      {refusal && (
        <p role="alert" className="mt-2 text-[13px]" style={{ color: 'var(--wc-ink)' }}>
          {refusal}
        </p>
      )}
      <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
        {on ? 'The stop' : 'The resume'}, the level, the target and your reason are recorded in Logs under your name and role.
      </p>
    </div>
  );
};

export const StopControl: React.FC<StopControlProps> = ({ person, stops, processId, employees, onRequest }) => {
  const [open, setOpen] = useState<string | null>(null);
  const openers = useRef(new Map<string, HTMLButtonElement | null>());

  const close = (key: string) => {
    setOpen(null);
    window.setTimeout(() => openers.current.get(key)?.focus(), 0);
  };

  const rows: { target: StopTarget; title: string; detail: string; covered: boolean; stopped: boolean }[] = [
    {
      target: { level: 'all' },
      title: 'Every digital employee',
      detail: 'Level: everything',
      covered: false,
      stopped: stops.all,
    },
    {
      target: { level: 'process', processId },
      title: stopTargetLabel({ level: 'process', processId }),
      detail: 'Level: one process',
      covered: stops.all,
      stopped: isProcessStopped(stops, processId),
    },
    ...employees.map((employee) => ({
      target: { level: 'employee' as const, employee },
      title: employee.name,
      detail: `Level: one digital employee · runs under ${ROLES_BY_ID[employee.runsUnderRoleId].name}`,
      covered: isProcessStopped(stops, employee.process),
      stopped: isEmployeeStopped(stops, employee),
    })),
  ];

  return (
    <section className={`p-6 space-y-4 ${stops.all || stops.processes.length > 0 ? 'wc-banner-brick' : 'wc-card'}`} aria-labelledby="stop-control-title">
      <div className="flex items-start gap-3 min-w-0">
        <div
          className="w-10 h-10 wc-control flex items-center justify-center shrink-0"
          style={{ border: '1px solid var(--wc-border)', color: 'var(--wc-navy)' }}
        >
          <OctagonAlert size={18} />
        </div>
        <div className="min-w-0">
          <h2 id="stop-control-title" className="font-display text-[20px] font-medium wc-wrap-anywhere">
            Stop control
          </h2>
          <p className="text-[15px] mt-1 leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            A stopped digital employee proposes nothing and carries nothing out. People can still decide every case. Stopping
            needs a reason and the typed word {STOP_CONFIRMATION_WORD}; resuming needs a reason.
          </p>
        </div>
      </div>

      <ul className="divide-y" style={{ borderColor: 'var(--wc-line)' }}>
        {rows.map((row) => {
          const key = targetKey(row.target);
          const access = stopAccess(person, row.target);
          const ownStop = isTargetStopped(stops, row.target);
          const reasonId = `${key}-reason`;
          return (
            <li key={key} className="py-3 flex flex-wrap items-start justify-between gap-3" data-stop-target={key}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold wc-wrap-anywhere">{row.title}</span>
                  <span className={`wc-chip ${row.stopped ? 'wc-chip-bad' : 'wc-chip-ok'}`}>
                    {row.stopped ? (ownStop ? 'Stopped' : 'Stopped with a wider stop') : 'Running'}
                  </span>
                </div>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                  {row.detail}
                </p>
                {!access.allowed && (
                  <p id={reasonId} className="text-[13px] mt-1 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {access.reason}
                  </p>
                )}
                {open === key && access.allowed && (
                  <StopForm
                    target={row.target}
                    on={!ownStop}
                    onSubmit={(reason, confirmation) => {
                      const refusal = onRequest(row.target, !ownStop, reason, confirmation);
                      if (refusal === null) close(key);
                      return refusal;
                    }}
                    onCancel={() => close(key)}
                  />
                )}
              </div>
              {access.allowed && open !== key && !(row.covered && !ownStop) && (
                <button
                  ref={(el) => {
                    openers.current.set(key, el);
                  }}
                  type="button"
                  onClick={() => setOpen(key)}
                  className={`px-4 py-2 text-[13px] font-semibold cursor-pointer shrink-0 ${ownStop ? 'wc-btn-primary' : 'wc-btn-secondary'}`}
                >
                  {ownStop ? 'Resume' : 'Stop'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
