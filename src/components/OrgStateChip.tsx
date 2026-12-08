import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { FIRST_OPEN_STRIP } from '../workspace/workspace';

const PILL_CLASS = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] whitespace-nowrap shrink-0';
/** Neutral in the sample, amber-soft in the new organisation, so the two are told apart without reading. */
const pillStyle = (tone: 'sample' | 'new-org', open: boolean): React.CSSProperties =>
  tone === 'sample'
    ? { backgroundColor: 'var(--wc-card)', border: `1px solid ${open ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`, color: 'var(--wc-ink)' }
    : { backgroundColor: 'var(--wc-accent-soft)', border: `1px solid ${open ? 'var(--wc-primary)' : 'var(--wc-accent)'}`, color: 'var(--wc-accent-ink)' };

export interface WorkspacePillRow {
  id: string;
  name: string;
  line: string;
  active: boolean;
  /** Null: shown, not chosen (a workspace not started yet). */
  onSelect: (() => void) | null;
}

interface WorkspacePillProps {
  label: string;
  tone: 'sample' | 'new-org';
  rows: WorkspacePillRow[];
  /** "Start a new organisation", when none exists. */
  extra: { label: string; onSelect: () => void } | null;
}

/** K19 and Iris's ruling, item 1: the workspace pill at the left of the top bar, with its menu. */
export const OrgStateChip: React.FC<WorkspacePillProps> = ({ label, tone, rows, extra }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current.find((el) => el && !el.disabled)?.focus();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => el !== null && !el.disabled);
    const i = items.findIndex((el) => el === document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const choose = (onSelect: () => void) => {
    setOpen(false);
    onSelect();
  };

  return (
    <div ref={ref} className="relative shrink-0 min-w-0">
      <button
        ref={buttonRef}
        type="button"
        data-testid="org-state-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${PILL_CLASS} cursor-pointer transition-colors max-w-full`}
        style={pillStyle(tone, open)}
      >
        <span className="truncate">{label}</span>
        <ChevronDown size={14} aria-hidden="true" className="shrink-0" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Workspace"
          onKeyDown={onMenuKeyDown}
          className="absolute left-0 top-full mt-2 w-[320px] max-w-[calc(100vw-2rem)] z-50 wc-card p-1.5"
          style={{ backgroundColor: 'var(--wc-card)', borderColor: 'var(--wc-border-strong)', boxShadow: 'var(--wc-shadow-hover)' }}
        >
          {rows.map((row, i) => (
            <button
              key={row.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={row.active}
              disabled={row.onSelect === null && !row.active}
              data-testid={`workspace-row-${row.id}`}
              onClick={() => (row.active ? setOpen(false) : row.onSelect && choose(row.onSelect))}
              className="w-full text-left px-3 py-2 rounded-[8px] transition-colors hover:bg-[var(--wc-ground)] focus-visible:bg-[var(--wc-ground)] cursor-pointer disabled:cursor-default disabled:hover:bg-transparent flex items-start gap-2"
              style={{ color: 'var(--wc-ink)' }}
            >
              <span className="w-4 shrink-0 pt-0.5" aria-hidden="true">
                {row.active ? <Check size={14} /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-medium">{row.name}</span>
                <span className="block text-[12.5px]" style={{ color: 'var(--wc-muted)' }}>
                  {row.line}
                </span>
              </span>
            </button>
          ))}
          {extra && (
            <button
              ref={(el) => {
                itemRefs.current[rows.length] = el;
              }}
              type="button"
              role="menuitem"
              data-testid="workspace-start-new"
              onClick={() => choose(extra.onSelect)}
              className="w-full text-left px-3 py-2 mt-1 rounded-[8px] text-[13.5px] font-semibold transition-colors hover:bg-[var(--wc-ground)] focus-visible:bg-[var(--wc-ground)] cursor-pointer block"
              style={{ color: 'var(--wc-primary)', borderTop: '1px solid var(--wc-border)' }}
            >
              {extra.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface FirstOpenStripProps {
  onTakeTour: () => void;
  onSetUpFromEmpty: () => void;
  onSwitchPerson: () => void;
  onDismiss: () => void;
}

/** OP-01 rule 6: one line under the top bar, dismissible, shown once. No modal before Home. */
export const FirstOpenStrip: React.FC<FirstOpenStripProps> = ({ onTakeTour, onSetUpFromEmpty, onSwitchPerson, onDismiss }) => {
  const [tour, setUp, switchPerson] = FIRST_OPEN_STRIP.links;
  const link = 'font-semibold underline underline-offset-2 cursor-pointer whitespace-nowrap';
  return (
    <div
      role="note"
      data-testid="first-open-strip"
      className="wc-card mb-3 px-4 py-2 flex items-center gap-3 text-[13px]"
      style={{ color: 'var(--wc-ink)', borderColor: 'var(--wc-border)' }}
    >
      <p className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span>{FIRST_OPEN_STRIP.text}</span>
        <button type="button" className={link} style={{ color: 'var(--wc-primary)' }} onClick={onTakeTour}>
          {tour}
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" className={link} style={{ color: 'var(--wc-primary)' }} onClick={onSetUpFromEmpty}>
          {setUp}
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" className={link} style={{ color: 'var(--wc-primary)' }} onClick={onSwitchPerson}>
          {switchPerson}
        </button>
      </p>
      <button type="button" aria-label="Dismiss" onClick={onDismiss} className="p-1 cursor-pointer shrink-0 rounded-[6px] hover:bg-[var(--wc-ground)]">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
};
