import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import { ProcessScope } from '../types/console';

interface ProcessSwitcherProps {
  value: ProcessScope;
  locked: boolean;
  onChange: (next: ProcessScope) => void;
}

const PROCESS_OPTIONS: Array<{ value: ProcessScope; label: string }> = [
  { value: 'all', label: 'All processes' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'source-to-pay', label: 'Source to Pay' },
  { value: 'trade-compliance', label: 'Trade compliance' },
];

export const PROCESS_LABELS: Record<ProcessScope, string> = {
  all: 'All processes',
  inventory: 'Inventory',
  'source-to-pay': 'Source to Pay',
  'trade-compliance': 'Trade compliance',
};

export const ProcessSwitcher: React.FC<ProcessSwitcherProps> = ({
  value,
  locked,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (locked) setOpen(false);
  }, [locked]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          if (!locked) setOpen((prev) => !prev);
        }}
        aria-haspopup="listbox"
        aria-expanded={!locked && open}
        aria-disabled={locked}
        title={locked ? 'Your scope is set by your role' : 'Select process scope'}
        className={`inline-flex items-center gap-2 px-3.5 py-2 text-[13px] wc-btn-outline transition-colors whitespace-nowrap shrink-0 ${
          locked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
        }`}
        style={{ borderColor: 'var(--wc-border)' }}
      >
        <span className="font-normal" style={{ color: 'var(--wc-navy-muted)' }}>
          Process
        </span>
        <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>
          {PROCESS_LABELS[value]}
        </span>
        {locked ? (
          <Lock size={14} aria-label="Your scope is set by your role" />
        ) : (
          <ChevronDown size={15} />
        )}
      </button>

      {open && !locked && (
        <div
          role="listbox"
          aria-label="Process switcher"
          className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-64 max-w-[calc(100vw-2.5rem)] py-1.5 z-50 wc-control"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-border-strong)',
            boxShadow: 'var(--wc-shadow-hover)',
          }}
        >
          {PROCESS_OPTIONS.map((opt) => {
            const selected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2 text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer hover:bg-[rgba(30,60,83,0.04)]"
                style={{
                  backgroundColor: selected ? 'var(--wc-nav-active-bg)' : 'transparent',
                  color: 'var(--wc-navy)',
                  fontWeight: selected ? 600 : 400,
                }}
              >
                <span>{opt.label}</span>
                {selected && <Check size={15} />}
              </button>
            );
          })}

          <div
            className="my-1"
            style={{ borderTop: '1px solid var(--wc-border)' }}
            aria-hidden="true"
          />

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="w-full text-left px-3.5 py-2 text-[13px] cursor-not-allowed"
            style={{ color: 'var(--wc-navy-muted)' }}
          >
            More processes can be added in Settings
          </button>
        </div>
      )}
    </div>
  );
};
