import React, { useEffect, useId, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { useModalFocus } from '../useModalFocus';
import { enableSwitchAnchor, enableSwitchView, type EnablementControl } from '../../workspace/enabledEmployees';

export type { EnablementControl };

/**
 * Iris FE-06 "The switch" with Kiran's ruling 14.2: "Enabled for Norvik" on each digital employee's
 * roster card and profile. Enabling (Admin alone) asks for a reason and acts at once: it grants
 * nothing. Disabling one that is assigned or live opens a confirmation that first shows the counts
 * of what will happen and the flows and steps that use it, then asks for a reason and the typed
 * word. A person without the right sees the state read-only, with who can change it.
 */
const FIELD_STYLE = { border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' } as const;
const MUTED = { color: 'var(--wc-muted)' } as const;

/** The switch itself: a button with role "switch". */
const SwitchButton: React.FC<{ on: boolean; disabled: boolean; name: string; describedBy: string; onToggle: () => void }> = ({
  on,
  disabled,
  name,
  describedBy,
  onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={name}
    aria-describedby={describedBy}
    aria-disabled={disabled || undefined}
    onClick={() => {
      if (!disabled) onToggle();
    }}
    data-enable-switch
    className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
    style={{
      backgroundColor: on ? 'var(--wc-primary)' : 'var(--wc-line-strong)',
      opacity: disabled ? 0.55 : 1,
    }}
  >
    <span
      aria-hidden="true"
      className="inline-block h-[18px] w-[18px] rounded-full transition-transform"
      style={{ backgroundColor: 'var(--wc-card)', transform: on ? 'translateX(21px)' : 'translateX(3px)' }}
    />
  </button>
);

/** Turning it on: a reason, then "Enable for Norvik". */
const EnableForm: React.FC<{ label: string; onSubmit: (reason: string) => string | null; onCancel: () => void }> = ({ label, onSubmit, onCancel }) => {
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const id = useId();
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => ref.current?.focus(), []);
  const ready = reason.trim().length > 0;
  return (
    <div
      className="mt-2"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <label htmlFor={id} className="block text-[13px] font-semibold">
        Reason <span className="font-normal" style={MUTED}>· required to enable</span>
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Say why, for the audit trail"
        className="mt-1 w-full rounded-[9px] px-3 py-2 text-[13.5px] resize-y"
        style={FIELD_STYLE}
      />
      <p className="mt-1 text-[12.5px]" style={MUTED}>
        Enabling grants no access and starts nothing. A role owner still approves any assignment.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => setRefusal(onSubmit(reason))}
          className={`px-3.5 py-1.5 text-[13.5px] font-semibold ${ready ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
        >
          {ready ? label.replace('Enabled', 'Enable') : 'Give a reason to enable it'}
        </button>
        <button type="button" onClick={onCancel} className="wc-btn-secondary px-3.5 py-1.5 text-[13.5px] font-semibold cursor-pointer">
          Cancel
        </button>
      </div>
      {refusal && (
        <p role="alert" className="mt-2 text-[13px]">
          {refusal}
        </p>
      )}
    </div>
  );
};

/** Turning it off: the counts first, then the flows and steps, the reason and the typed word. */
const DisableDialog: React.FC<{
  view: ReturnType<typeof enableSwitchView>;
  onSubmit: (reason: string, confirmation: string) => string | null;
  onCancel: () => void;
}> = ({ view, onSubmit, onCancel }) => {
  const ref = useModalFocus<HTMLDivElement>(true, onCancel);
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const titleId = useId();
  const reasonId = useId();
  const confirmId = useId();
  const word = view.confirmationWord;
  const problem = !reason.trim() ? 'Give a reason to disable it' : word && confirmation.trim() !== word ? `Type ${word} to confirm` : null;
  const byFlow = new Map<string, string[]>();
  for (const s of view.preview.steps) byFlow.set(s.stageName, [...(byFlow.get(s.stageName) ?? []), `${s.code} ${s.title}`]);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(15, 23, 42, 0.35)' }}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-disable-dialog
        className="wc-card w-full max-w-[560px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 text-left"
      >
        <h2 id={titleId} className="font-display text-[20px] font-medium">
          Disable the {view.name} for {view.org}?
        </h2>
        <p className="mt-1 text-[13.5px]" style={MUTED}>
          {view.assigned
            ? 'It takes effect at once, as stop control does. Switching it back on resumes nothing: each role owner decides.'
            : 'It is not assigned to any role. It cannot be added to a flow or proposed until it is enabled again.'}
        </p>
        <h3 className="mt-4 text-[13.5px] font-semibold">What happens now</h3>
        <ul className="mt-1.5 space-y-1 text-[13.5px] list-disc pl-5" data-disable-counts>
          {view.previewLines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <h3 className="mt-4 text-[13.5px] font-semibold">Flows and steps that use it</h3>
        {byFlow.size === 0 ? (
          <p className="mt-1 text-[13.5px]" style={MUTED}>
            No published step uses it.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1 text-[13.5px]">
            {[...byFlow].map(([flow, steps]) => (
              <li key={flow}>
                <span className="font-semibold">{flow}:</span> {steps.join(' · ')}
              </li>
            ))}
          </ul>
        )}
        <label htmlFor={reasonId} className="mt-4 block text-[13.5px] font-semibold">
          Reason <span className="font-normal" style={MUTED}>· required to disable</span>
        </label>
        <textarea
          id={reasonId}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Say why, for the audit trail"
          className="mt-1.5 w-full rounded-[9px] px-3 py-2 text-[13.5px] resize-y"
          style={FIELD_STYLE}
        />
        {word && (
          <>
            <label htmlFor={confirmId} className="mt-3 block text-[13.5px] font-semibold">
              Type {word} to confirm
            </label>
            <input
              id={confirmId}
              type="text"
              autoComplete="off"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className="mt-1.5 w-full sm:w-48 rounded-[9px] px-3 py-2 text-[13.5px]"
              style={FIELD_STYLE}
            />
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={problem !== null}
            onClick={() => setRefusal(onSubmit(reason, confirmation))}
            className={`px-4 py-2 text-[14px] font-semibold ${problem === null ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
          >
            {problem ?? `Disable the ${view.name}`}
          </button>
          <button type="button" onClick={onCancel} className="wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
            Keep it enabled
          </button>
        </div>
        {refusal && (
          <p role="alert" className="mt-2 text-[13px]">
            {refusal}
          </p>
        )}
      </div>
    </div>
  );
};

/** "Ask to enable" requests waiting for an Admin: each closes when it is enabled, or declined with a reason. */
const AskRequests: React.FC<{ view: ReturnType<typeof enableSwitchView>; onDecline: (caseId: string, reason: string) => string | null }> = ({ view, onDecline }) => {
  const [declining, setDeclining] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const id = useId();
  if (view.asks.length === 0) return null;
  return (
    <div className="mt-2 rounded-[9px] px-3 py-2" style={{ border: '1px solid var(--wc-line)', backgroundColor: 'var(--wc-card)' }} data-enable-asks>
      <p className="text-[12.5px] font-semibold">Asked to enable</p>
      <ul className="mt-1 space-y-1.5">
        {view.asks.map((a) => (
          <li key={a.caseId} className="text-[12.5px] wc-wrap-anywhere">
            <span>{a.line}</span>
            {view.mayDeclineAsks && declining !== a.caseId && (
              <button
                type="button"
                onClick={() => {
                  setDeclining(a.caseId);
                  setReason('');
                  setRefusal(null);
                }}
                className="ml-2 underline underline-offset-2 cursor-pointer"
              >
                Decline
              </button>
            )}
            {declining === a.caseId && (
              <div
                className="mt-1.5"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setDeclining(null);
                  }
                }}
              >
                <label htmlFor={id} className="block text-[12.5px] font-semibold">
                  Reason <span className="font-normal" style={MUTED}>· the person who asked sees it</span>
                </label>
                <textarea
                  id={id}
                  autoFocus
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-[9px] px-3 py-2 text-[13px] resize-y"
                  style={FIELD_STYLE}
                />
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!reason.trim()}
                    onClick={() => {
                      const why = onDecline(a.caseId, reason);
                      setRefusal(why);
                      if (!why) setDeclining(null);
                    }}
                    className={`px-3 py-1 text-[13px] font-semibold ${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
                  >
                    {reason.trim() ? 'Decline the request' : 'Give a reason to decline'}
                  </button>
                  <button type="button" onClick={() => setDeclining(null)} className="wc-btn-secondary px-3 py-1 text-[13px] font-semibold cursor-pointer">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[12px]" style={MUTED}>
        {view.mayDeclineAsks ? 'Turning the switch on closes it as enabled.' : 'An Admin enables it or declines with a reason.'}
      </p>
      {refusal && (
        <p role="alert" className="mt-1 text-[12.5px]">
          {refusal}
        </p>
      )}
    </div>
  );
};

export const EnableSwitch: React.FC<{
  control: EnablementControl;
  employeeId: string;
  className?: string;
  /** A roster card's footer: the switch and its words on one line, the details beside them. */
  layout?: 'stacked' | 'bar';
}> = ({ control, employeeId, className = '', layout = 'stacked' }) => {
  const view = enableSwitchView(control.state, control.personId, employeeId);
  const [mode, setMode] = useState<'idle' | 'enabling' | 'disabling'>('idle');
  const lineId = useId();
  const readOnly = !view.mayChange;
  return (
    <div id={enableSwitchAnchor(employeeId)} className={`min-w-0 ${className}`} data-enable-for-org={employeeId} style={{ scrollMarginTop: 96 }}>
      <div className={layout === 'bar' ? 'flex flex-wrap items-start gap-x-4 gap-y-1.5' : ''}>
      <div className="flex items-center gap-2.5 shrink-0">
        <SwitchButton
          on={view.on}
          disabled={readOnly || mode !== 'idle'}
          name={view.switchName}
          describedBy={lineId}
          onToggle={() => setMode(view.on ? 'disabling' : 'enabling')}
        />
        <span className="text-[13.5px] font-semibold" aria-hidden="true">
          {view.label}
        </span>
        {!view.designed && (
          <span className={`wc-chip ${view.on ? 'wc-chip-ok' : 'wc-chip-neutral'}`} aria-hidden="true">
            {view.on ? 'On' : 'Off'}
          </span>
        )}
        {readOnly && !view.designed && <Lock size={13} aria-hidden="true" style={MUTED} />}
      </div>
      <p id={lineId} className={`${layout === 'bar' ? 'pt-0.5 flex-1 min-w-[220px]' : 'mt-1'} text-[12.5px] wc-wrap-anywhere`} style={MUTED} data-enable-line>
        {view.line}
        {view.readOnlyLine ? ` ${view.readOnlyLine}` : ''}
      </p>
      </div>
      {view.stateLine && (
        <p className="mt-1">
          <span className="wc-chip wc-chip-amber" style={{ whiteSpace: 'normal', height: 'auto' }} data-enable-state>
            {view.stateLine}
          </span>
        </p>
      )}
      {view.lastChange && (
        <p className="mt-1 text-[12px] wc-wrap-anywhere" style={MUTED}>
          {view.lastChange}
        </p>
      )}
      <AskRequests view={view} onDecline={control.onDeclineAsk} />
      {mode === 'enabling' && (
        <EnableForm
          label={view.label}
          onCancel={() => setMode('idle')}
          onSubmit={(reason) => {
            const why = control.onEnable(employeeId, reason);
            if (!why) setMode('idle');
            return why;
          }}
        />
      )}
      {mode === 'disabling' && (
        <DisableDialog
          view={view}
          onCancel={() => setMode('idle')}
          onSubmit={(reason, confirmation) => {
            const why = control.onDisable(employeeId, reason, confirmation);
            if (!why) setMode('idle');
            return why;
          }}
        />
      )}
    </div>
  );
};
