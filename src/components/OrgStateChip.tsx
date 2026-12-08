import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { FIRST_OPEN_STRIP } from '../domain/orgState';

const PILL_CLASS = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] whitespace-nowrap shrink-0';
const PILL_STYLE: React.CSSProperties = { backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-line-strong)', color: 'var(--wc-ink)' };

interface OrgStateChipProps {
  label: string;
  /** Empty: a plain chip with no menu (the live sample). */
  menu: { label: string; onSelect: () => void }[];
}

/** OP-01 rule 4 and 5: the top bar chip naming the organisation state; its menu outside the live sample. */
export const OrgStateChip: React.FC<OrgStateChipProps> = ({ label, menu }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  if (menu.length === 0) {
    return (
      <span className={PILL_CLASS} style={{ ...PILL_STYLE, color: 'var(--wc-muted)' }} data-testid="org-state-chip">
        {label}
      </span>
    );
  }

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => el !== null);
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

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        data-testid="org-state-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${PILL_CLASS} cursor-pointer transition-colors hover:bg-[var(--wc-ground)]`}
        style={{ ...PILL_STYLE, borderColor: open ? 'var(--wc-primary)' : 'var(--wc-line-strong)' }}
      >
        {label}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Organisation state"
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-full mt-2 w-[300px] max-w-[calc(100vw-2rem)] z-50 wc-card p-1.5"
          style={{ backgroundColor: 'var(--wc-card)', borderColor: 'var(--wc-border-strong)', boxShadow: 'var(--wc-shadow-hover)' }}
        >
          {menu.map((item, i) => (
            <button
              key={item.label}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="w-full text-left px-3 py-2 rounded-[8px] text-[13.5px] font-medium transition-colors hover:bg-[var(--wc-ground)] focus-visible:bg-[var(--wc-ground)] cursor-pointer block"
              style={{ color: 'var(--wc-ink)' }}
            >
              {item.label}
            </button>
          ))}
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
