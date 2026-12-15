import React, { useEffect, useId, useRef, useState } from 'react';
import {
  canSubmitDecision,
  decisionButtonLabel,
  labelInSentence,
  reasonHint,
  type DecisionChoice,
} from '../../utils/caseView';
import { CALL_BACK_HELP, CALL_BACK_WHY, callBackFilled, type CallBack } from '../../domain/decide';
import type { PendingDecision } from './usePendingDecision';

export type DecisionCardMode =
  | { kind: 'decide' }
  /** K5: nobody has taken the case and this person may: "Take this case" replaces the button. */
  | { kind: 'claim' }
  /** The person may not decide: the reason comes from can(). `takeOver`: they may take it over with a reason. */
  | { kind: 'read-only'; reason: string; takeOver?: boolean }
  /** The case is no longer waiting on a person. */
  | { kind: 'closed'; status: string; line?: string; subLine?: string; /** The state's chip class (caseView `SCREEN_TONE_CHIP`). */ chipClass?: string };

interface DecisionCardProps {
  mode: DecisionCardMode;
  /** Above the choices, from the case type: "Whatever you choose, ...". */
  intro?: string;
  choices: DecisionChoice[];
  /** "Priya Raman (Trade compliance lead)". */
  recordedAs: string;
  pending: PendingDecision | null;
  /** Shown above the reason when every outcome needs one (decided outside the case's own row). */
  reasonNote?: string;
  /** R8: `callBack` is set when the chosen outcome confirms a call-back. */
  onSubmit: (choice: DecisionChoice, reason: string, callBack?: CallBack) => void;
  onUndo: () => void;
  onTake: () => void;
  onTakeOver: (reason: string) => void;
  /**
   * The tour's pre-filled choice and reason (CFO tour step 5): shown in the card, chosen and in
   * the reason box, so the presenter sees them before Next files the decision.
   */
  prefill?: { choiceId: string; reason: string } | null;
}

/** K5: "Take over this case", then a required reason and a confirm step. Escape cancels. */
const TakeOver: React.FC<{ onTakeOver: (reason: string) => void }> = ({ onTakeOver }) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const reasonId = useId();
  const openRef = useRef<HTMLButtonElement | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (open) fieldRef.current?.focus();
  }, [open]);
  const cancel = () => {
    setOpen(false);
    setReason('');
    window.setTimeout(() => openRef.current?.focus(), 0);
  };
  if (!open) {
    return (
      <button
        ref={openRef}
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 w-full wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer"
      >
        Take over this case
      </button>
    );
  }
  const ready = reason.trim().length > 0;
  return (
    <div
      className="mt-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          cancel();
        }
      }}
    >
      <label htmlFor={reasonId} className="block text-[13.5px] font-semibold">
        Reason{' '}
        <span className="font-normal" style={{ color: 'var(--wc-muted)' }}>
          · required to take over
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
        style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' }}
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (ready) onTakeOver(reason.trim());
          }}
          className={`flex-1 px-4 py-2 text-[14px] font-semibold ${ready ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
        >
          {ready ? 'Confirm take-over' : 'Give a reason to continue'}
        </button>
        <button type="button" onClick={cancel} className="wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
          Cancel
        </button>
      </div>
      <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
        The take-over and your reason are recorded in Logs under your name and role.
      </p>
    </div>
  );
};

function secondsLeft(pending: PendingDecision): number {
  return Math.max(0, Math.ceil((pending.writeAt - Date.now()) / 1000));
}

/** The undo bar shown for ten seconds after a decision is pressed. */
const UndoBar: React.FC<{ pending: PendingDecision; onUndo: () => void }> = ({ pending, onUndo }) => {
  const [left, setLeft] = useState(() => secondsLeft(pending));
  const undoRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    undoRef.current?.focus();
    const timer = window.setInterval(() => setLeft(secondsLeft(pending)), 250);
    return () => window.clearInterval(timer);
  }, [pending]);
  return (
    <div
      className="mt-3 rounded-[10px] px-3.5 py-3 flex items-center justify-between gap-3"
      style={{ backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-ink)' }}
    >
      <span role="status" aria-live="polite" className="text-[13.5px]">
        <b className="font-semibold">{pending.label}</b> is recorded in{' '}
        <span className="tabular-nums">{left}</span> {left === 1 ? 'second' : 'seconds'}. Until then the case still counts as waiting.
      </span>
      <button
        ref={undoRef}
        type="button"
        onClick={onUndo}
        className="wc-btn-secondary px-3.5 py-1.5 text-[13.5px] font-semibold cursor-pointer shrink-0"
      >
        Undo
      </button>
    </div>
  );
};

/** The sticky "Your decision" card (iris-ui-ux.md section 4, item 4). */
export const DecisionCard: React.FC<DecisionCardProps> = ({
  mode,
  intro,
  choices,
  recordedAs,
  pending,
  reasonNote,
  onSubmit,
  onUndo,
  onTake,
  onTakeOver,
  prefill = null,
}) => {
  const [callBack, setCallBack] = useState<CallBack>({ spokeTo: '', time: '' });
  const calledBack = callBackFilled(callBack);
  // R8: a call-back outcome stays unavailable until both call-back fields are filled.
  const shown = choices.map((c) =>
    c.callBackRequired && !c.unavailable && !calledBack ? { ...c, unavailable: { tag: 'Not available yet', why: CALL_BACK_WHY } } : c,
  );
  const needsCallBack = choices.some((c) => c.callBackRequired);
  const [chosen, setSelected] = useState<DecisionChoice | null>(null);
  // A choice that is no longer offered, or no longer available, is not chosen.
  const selected = chosen && shown.some((c) => c.id === chosen.id && !c.unavailable) ? chosen : null;
  const [reason, setReason] = useState('');
  // A new prefill replaces the choice and the reason once; the presenter may still change them.
  const prefillKey = prefill ? `${prefill.choiceId}\u0000${prefill.reason}` : null;
  const [appliedPrefill, setAppliedPrefill] = useState<string | null>(null);
  if (prefill && prefillKey !== appliedPrefill) {
    setAppliedPrefill(prefillKey);
    const choice = choices.find((c) => c.id === prefill.choiceId && !c.unavailable);
    if (choice) setSelected(choice);
    setReason(prefill.reason);
  }
  const groupName = useId();
  const reasonId = useId();
  const spokeToId = useId();
  const timeId = useId();
  const callBackHelpId = useId();

  // QA: a person who can see the case but not decide it (a watcher) never reads "Your decision":
  // the card says who decides, whatever is pending.
  if (mode.kind === 'read-only' || (mode.kind === 'closed' && !pending)) {
    return (
      <section className="wc-card wc-card-pad" aria-labelledby={`${groupName}-h`}>
        <h2 id={`${groupName}-h`} className="wc-label">
          {mode.kind === 'read-only' ? 'Who decides' : 'Decision'}
        </h2>
        {mode.kind === 'closed' ? (
          <>
            <p className="mt-2 text-[14.5px] font-semibold">
              {mode.chipClass ? (
                <span className={mode.chipClass} style={{ whiteSpace: 'normal' }} data-testid="decision-state">
                  {mode.status}
                </span>
              ) : (
                mode.status
              )}
            </p>
            {mode.subLine && <p className="mt-0.5 text-[13.5px]">{mode.subLine}</p>}
            {mode.line && (
              <p className="mt-1 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                {mode.line}
              </p>
            )}
          </>
        ) : (
          <>
            <p className="mt-2 text-[14.5px]">{mode.reason}</p>
            {mode.takeOver && <TakeOver onTakeOver={onTakeOver} />}
          </>
        )}
      </section>
    );
  }

  const claiming = mode.kind === 'claim' && !pending;
  const ready = !claiming && canSubmitDecision(selected, reason);

  return (
    <section className="wc-card-next wc-card-pad" aria-labelledby={`${groupName}-h`}>
      <h2 id={`${groupName}-h`} className="wc-label" style={{ color: 'var(--wc-primary)' }}>
        Your decision
      </h2>
      {intro && <p className="mt-2 text-[14.5px]">{intro}</p>}
      {needsCallBack && (
        <fieldset
          className="mt-3 rounded-[10px] px-3 py-2.5 grid gap-2 text-[13.5px]"
          style={{ border: '1px solid var(--wc-line)', backgroundColor: 'var(--wc-ground)' }}
          disabled={pending !== null || claiming}
          aria-describedby={callBackHelpId}
        >
          <legend className="px-1 font-semibold">Call-back</legend>
          <p id={callBackHelpId} className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            {CALL_BACK_HELP}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_140px] gap-2">
            <label htmlFor={spokeToId} className="font-semibold">
              Who you spoke to
              <input
                id={spokeToId}
                type="text"
                value={callBack.spokeTo}
                onChange={(e) => setCallBack((cb) => ({ ...cb, spokeTo: e.target.value }))}
                autoComplete="off"
                className="mt-1 w-full rounded-[9px] px-3 py-1.5 font-normal"
                style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' }}
              />
            </label>
            <label htmlFor={timeId} className="font-semibold">
              Time of call
              <input
                id={timeId}
                type="time"
                required
                value={callBack.time}
                onChange={(e) => setCallBack((cb) => ({ ...cb, time: e.target.value }))}
                autoComplete="off"
                className="mt-1 w-full rounded-[9px] px-3 py-1.5 font-normal"
                style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' }}
              />
            </label>
          </div>
        </fieldset>
      )}
      <fieldset className="grid gap-2 mt-3 text-[13.5px]" disabled={pending !== null || claiming}>
        <legend className="sr-only">Choose an outcome</legend>
        {shown.length === 0 && (
          <p style={{ color: 'var(--wc-muted)' }}>No outcomes are set up for this case type yet.</p>
        )}
        {shown.map((choice) => {
          const checked = selected?.id === choice.id;
          if (choice.unavailable) {
            // Not available yet: dashed and grey, says what opens it, and has no radio, so it
            // cannot be reached by mouse or keyboard (iris-ui-ux.md section 4, item 4).
            return (
              <div
                key={choice.id}
                className="rounded-[10px] px-3 py-2.5 block"
                style={{ border: '1px dashed var(--wc-line-strong)', backgroundColor: 'var(--wc-ground)' }}
                aria-disabled="true"
              >
                <span className="flex items-center justify-between gap-3">
                  <b className="font-semibold" style={{ color: 'var(--wc-muted)' }}>
                    {choice.label}
                  </b>
                  <span className="text-[12.5px] shrink-0" style={{ color: 'var(--wc-muted)' }}>
                    {choice.unavailable.tag}
                  </span>
                </span>
                <span className="block mt-0.5" style={{ color: 'var(--wc-muted)' }}>
                  {choice.effect}
                </span>
                {choice.unavailable.why && !choice.effect.includes(choice.unavailable.why) && (
                  <span className="block mt-0.5 font-semibold" style={{ color: 'var(--wc-muted)' }}>
                    {choice.unavailable.why}
                  </span>
                )}
              </div>
            );
          }
          return (
            <label
              key={choice.id}
              className="rounded-[10px] px-3 py-2.5 cursor-pointer block"
              style={{
                border: `1px solid ${checked ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`,
                backgroundColor: checked ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
              }}
            >
              <span className="flex items-center justify-between gap-3">
                <b className="font-semibold">{choice.label}</b>
                <input
                  type="radio"
                  name={groupName}
                  value={choice.id}
                  checked={checked}
                  onChange={() => setSelected(choice)}
                  className="w-4 h-4 shrink-0 cursor-pointer"
                  style={{ accentColor: 'var(--wc-primary)' }}
                />
              </span>
              <span className="block mt-0.5" style={{ color: 'var(--wc-muted)' }}>
                {choice.effect}
              </span>
            </label>
          );
        })}
      </fieldset>

      {reasonNote && !claiming && (
        <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-accent-ink)' }}>
          {reasonNote}
        </p>
      )}
      <label htmlFor={reasonId} className="block mt-3.5 text-[13.5px] font-semibold">
        Reason{' '}
        <span className="font-normal" style={{ color: 'var(--wc-muted)' }}>
          · {selected ? (selected.reasonRequired ? `required to ${labelInSentence(selected.label)}` : 'optional') : reasonHint(shown)}
        </span>
      </label>
      <textarea
        id={reasonId}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        disabled={pending !== null || claiming}
        placeholder="Say why, for the audit trail"
        rows={2}
        className="mt-1.5 w-full rounded-[9px] px-3 py-2 text-[13.5px] resize-y"
        style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' }}
      />

      {claiming ? (
        <button
          type="button"
          onClick={onTake}
          className="mt-3 w-full px-4 py-2.5 text-[14.5px] font-semibold wc-btn-primary cursor-pointer"
        >
          Take this case
        </button>
      ) : pending ? (
        <UndoBar
          pending={pending}
          onUndo={() => {
            // Undo clears the chosen outcome; the reason stays for a second try.
            setSelected(null);
            onUndo();
          }}
        />
      ) : (
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (selected && ready) onSubmit(selected, reason.trim(), selected.callBackRequired ? callBack : undefined);
          }}
          className={`mt-3 w-full px-4 py-2.5 text-[14.5px] font-semibold ${ready ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
        >
          {selected && !ready ? 'Give a reason to continue' : decisionButtonLabel(selected)}
        </button>
      )}
      <p className="mt-2 text-[13px] text-center" style={{ color: 'var(--wc-muted)' }}>
        {claiming
          ? 'Take this case to decide it. Others in your role then see it as claimed by you.'
          : `You can undo for 10 seconds. Recorded as ${recordedAs}.`}
      </p>
    </section>
  );
};
