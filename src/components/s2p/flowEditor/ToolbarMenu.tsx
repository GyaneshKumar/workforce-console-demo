import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface MenuItem {
  label: string;
  hint?: string;
  checked?: boolean;
  /** Shown greyed; `disabledReason` is its tooltip. */
  disabled?: boolean;
  disabledReason?: string;
  /** An on/off item (Snap to grid): a check box, not one of a set. */
  toggle?: boolean;
  /** A thin line above this item. */
  divider?: boolean;
  onSelect: () => void;
}

interface ToolbarMenuProps {
  label: React.ReactNode;
  ariaLabel: string;
  items: MenuItem[];
  title?: string;
  /** Tooltip shown under the button (the toolbar's own style). */
  tip?: string;
  disabled?: boolean;
  buttonClassName?: string;
  /** Opens above the button (the floating bar sits above the selection). */
  align?: 'left' | 'right';
  dataTour?: string;
}

/**
 * A toolbar button that opens a short list. Arrow keys move through it, Enter chooses, Escape or
 * a click outside closes it and gives focus back to the button.
 */
export const ToolbarMenu: React.FC<ToolbarMenuProps> = ({
  label,
  ariaLabel,
  items,
  title,
  tip,
  disabled,
  buttonClassName = 'fe-tb-btn',
  align = 'left',
  dataTour,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const list = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? []);
        if (!list.length) return;
        e.preventDefault();
        e.stopPropagation();
        const i = list.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
        list[next].focus();
      }
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', key, true);
    // Focus the first item when the menu opens from the keyboard or the pointer alike.
    const first = listRef.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]:not([aria-disabled="true"])');
    first?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div className="fe-menu" ref={ref} data-tour={dataTour}>
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={title}
        data-tip={open ? undefined : tip}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className={`fe-menu-list ${align === 'right' ? 'is-right' : ''}`} role="menu" aria-label={ariaLabel} ref={listRef}>
          {items.map((item) => (
            <React.Fragment key={item.label}>
              {item.divider && <div className="fe-menu-divider" role="separator" />}
              <button
                type="button"
                role={item.checked === undefined ? 'menuitem' : item.toggle ? 'menuitemcheckbox' : 'menuitemradio'}
                aria-checked={item.checked}
                aria-disabled={item.disabled || undefined}
                title={item.disabled ? item.disabledReason : undefined}
                className={`fe-menu-item ${item.checked ? 'is-checked' : ''} ${item.disabled ? 'is-disabled' : ''}`}
                onClick={() => {
                  if (item.disabled) return;
                  setOpen(false);
                  buttonRef.current?.focus({ preventScroll: true });
                  item.onSelect();
                }}
              >
                <span>{item.label}</span>
                {item.hint && <span className="fe-menu-hint">{item.hint}</span>}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
