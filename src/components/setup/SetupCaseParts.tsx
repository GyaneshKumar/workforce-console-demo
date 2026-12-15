import React, { useEffect, useId, useState } from 'react';
import { Check, X } from 'lucide-react';
import { SETUP_BUTTON } from './SetupStageHeader';

export const muted = { color: 'var(--wc-muted)' } as const;

/** Meta line above a set-up case title: kind, time left, who raised it. */
export const CaseMeta: React.FC<{ kind: string; timer: string | null; raisedBy: string }> = ({ kind, timer, raisedBy }) => (
  <div className="flex flex-wrap items-center gap-2.5 text-[13px]" style={muted}>
    <span className="wc-chip wc-chip-neutral">{kind}</span>
    {timer && (
      <span className="wc-chip wc-chip-amber">
        <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full bg-current" />
        {timer}
      </span>
    )}
    <span>{raisedBy}</span>
  </div>
);

/** A check row: label, value, and a passed or not-passed mark (the mark is never the only signal). */
export const CheckRow: React.FC<{ label: string; value: string; passed: boolean }> = ({ label, value, passed }) => (
  <div className="grid grid-cols-[130px_1fr_auto] gap-3 items-start py-1.5 text-[13px]">
    <span style={muted}>{label}</span>
    <span>{value}</span>
    <span
      className="inline-flex items-center justify-center w-6 h-6 rounded-[6px]"
      style={
        passed
          ? { backgroundColor: 'var(--wc-ok-soft)', color: 'var(--wc-ok)' }
          : { backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }
      }
    >
      {passed ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
      <span className="sr-only">{passed ? 'Passed' : 'Not passed'}</span>
    </span>
  </div>
);

/** A step of the role and who does it: "Digital employee prepares" or "Stays with the <role>". */
export const StepLine: React.FC<{ text: string; code: string; prepares: boolean; roleName: string }> = ({
  text,
  code,
  prepares,
  roleName,
}) => (
  <div className="flex items-start justify-between gap-3 py-1 text-[13.5px]">
    <span>
      {text} <span className="text-[12px] tabular-nums" style={muted}>· step {code}</span>
    </span>
    <span
      className="shrink-0 px-2 py-0.5 rounded-[6px] text-[12.5px] font-semibold"
      style={
        prepares
          ? { backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-primary)' }
          : { backgroundColor: 'var(--wc-surface-subtle)', color: 'var(--wc-muted)', border: '1px solid var(--wc-line)' }
      }
    >
      {prepares ? 'Digital employee prepares' : `Stays with the ${roleName}`}
    </span>
  </div>
);

/** Segmented bar: N of M steps prepared. Text beside it says the same in words. */
export const StepBar: React.FC<{ n: number; m: number }> = ({ n, m }) => (
  <span className="inline-flex gap-1 align-middle mr-2" aria-hidden="true">
    {Array.from({ length: m }, (_, i) => (
      <span
        key={i}
        className="inline-block w-5 h-1.5 rounded-full"
        style={{ backgroundColor: i < n ? 'var(--wc-primary)' : 'var(--wc-line-strong)' }}
      />
    ))}
  </span>
);

export interface DecisionOption {
  id: string;
  label: string;
  effect: string;
  reasonRequired: boolean;
  /** Set when the choice is not open yet: shown dashed and grey, saying what opens it. */
  unavailable?: string;
}

/**
 * "Your decision": choose one outcome, give a reason where it is required, then decide.
 * The button says "Choose an outcome to continue" until an outcome is chosen.
 */
export const DecisionCard: React.FC<{
  options: DecisionOption[];
  reasonHint: string;
  recordedAs: string;
  note?: string;
  onDecide: (optionId: string, reason: string) => string | null;
}> = ({ options, reasonHint, recordedAs, note, onDecide }) => {
  const [choice, setChoice] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const groupName = useId();
  const reasonId = useId();
  const chosen = options.find((o) => o.id === choice) ?? null;
  const ready = !!chosen && (!chosen.reasonRequired || reason.trim().length > 0);
  return (
    <section className="wc-card-next wc-card-pad" aria-labelledby={`${groupName}-title`}>
      <h2 id={`${groupName}-title`} className="wc-label" style={{ color: 'var(--wc-primary)' }}>
        Your decision
      </h2>
      <fieldset className="mt-3 grid gap-2.5">
        <legend className="sr-only">Outcome</legend>
        {options.map((o) => {
          const selected = choice === o.id;
          if (o.unavailable) {
            return (
              <div
                key={o.id}
                className="p-3 rounded-[10px]"
                style={{ border: '1px dashed var(--wc-line-strong)', backgroundColor: 'var(--wc-surface-subtle)', color: 'var(--wc-muted)' }}
              >
                <span className="block text-[14px] font-semibold">{o.label}</span>
                <span className="block mt-0.5 text-[13px]">{o.effect}</span>
                <span className="block mt-1 text-[12.5px]">Not available yet. {o.unavailable}</span>
              </div>
            );
          }
          return (
            <label
              key={o.id}
              className="flex items-start gap-3 p-3 rounded-[10px] cursor-pointer"
              style={{ border: `1px solid ${selected ? 'var(--wc-primary)' : 'var(--wc-line)'}`, backgroundColor: selected ? 'var(--wc-primary-soft)' : undefined }}
            >
              <span className="flex-1">
                <span className="block text-[14px] font-semibold">{o.label}</span>
                <span className="block mt-0.5 text-[13px]" style={muted}>
                  {o.effect}
                </span>
              </span>
              <input
                type="radio"
                name={groupName}
                value={o.id}
                checked={selected}
                onChange={() => {
                  setChoice(o.id);
                  setError(null);
                }}
                className="mt-1"
              />
            </label>
          );
        })}
      </fieldset>
      <label htmlFor={reasonId} className="block mt-3.5 text-[13px]">
        <b className="font-semibold">Reason</b> <span style={muted}>· {reasonHint}</span>
      </label>
      <textarea
        id={reasonId}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        placeholder="Say why, for the audit trail"
        className="mt-1.5 w-full rounded-[8px] px-3 py-2 text-[13.5px]"
        style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
      />
      <button
        type="button"
        disabled={!ready}
        onClick={() => {
          if (!chosen) return;
          setError(onDecide(chosen.id, reason));
        }}
        className={`mt-3 w-full ${ready ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
      >
        {!chosen ? 'Choose an outcome to continue' : !ready ? 'Give a reason to continue' : chosen.label}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
      <p className="mt-2.5 text-center text-[12.5px]" style={muted}>
        {note ? `${note} ` : ''}
        {recordedAs}
      </p>
    </section>
  );
};

/** "Undo" for 10 seconds after a decision; then it goes away. */
export const UndoForTenSeconds: React.FC<{ onUndo: () => void }> = ({ onUndo }) => {
  const [left, setLeft] = useState(10);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);
  if (left <= 0) return null;
  return (
    <button type="button" onClick={onUndo} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
      Undo · {left}s
    </button>
  );
};

/** Two-column facts list. */
export const Facts: React.FC<{ rows: [string, React.ReactNode][] }> = ({ rows }) => (
  <dl className="mt-3 grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-[13px]">
    {rows.map(([k, v], i) => (
      <React.Fragment key={`${k}-${i}`}>
        <dt style={muted}>{k}</dt>
        <dd>{v}</dd>
      </React.Fragment>
    ))}
  </dl>
);
