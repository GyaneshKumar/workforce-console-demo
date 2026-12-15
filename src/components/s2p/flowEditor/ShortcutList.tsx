import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/** FE-05 "?": the editor's shortcuts. Escape or "Close" shuts it and gives focus back. */

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = IS_MAC ? 'Cmd' : 'Ctrl';

const GROUPS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Move around and select',
    rows: [
      ['Tab, Shift+Tab', 'Next or previous box in flow order, then connectors'],
      ['Space + drag', 'Move the view with any tool'],
      [`${MOD} + scroll`, 'Zoom at the pointer'],
      ['Shift+1', 'Fit everything'],
      ['Shift+2', 'Fit the selection'],
      [`${MOD}+A`, 'Select everything'],
      ['Escape', 'Stop typing, then clear the selection'],
      ['/', 'Search objects'],
      ['?', 'This list'],
    ],
  },
  {
    title: 'Edit',
    rows: [
      ['Arrow keys', 'Nudge the selection 8 px'],
      ['Shift + arrow keys', 'Nudge 1 px'],
      ['Enter', 'Type the title of the selected box'],
      ['Delete, Backspace', 'Delete the selection'],
      [`${MOD}+C, ${MOD}+V`, 'Copy, paste at the pointer'],
      [`${MOD}+D`, 'Duplicate'],
      ['Alt + drag', 'Drag out a copy'],
      [`${MOD}+Z`, 'Undo'],
      [`${MOD}+Shift+Z, ${MOD}+Y`, 'Redo'],
    ],
  },
];

export const ShortcutList: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        // One focusable control: keep focus inside the dialog.
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      before?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return (
    <div className="fe-dialog-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialogRef} className="fe-dialog fe-shortcuts" role="dialog" aria-modal="true" aria-labelledby="fe-shortcuts-title">
        <div className="fe-dialog-head">
          <h2 id="fe-shortcuts-title" className="fe-dialog-title">
            Keyboard shortcuts
          </h2>
          <button ref={closeRef} type="button" className="fe-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="fe-shortcuts-body">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="fe-shortcuts-group">{g.title}</h3>
              <dl>
                {g.rows.map(([keys, what]) => (
                  <div key={keys} className="fe-shortcut-row">
                    <dt>
                      {keys.split(', ').map((k, i) => (
                        <React.Fragment key={k}>
                          {i > 0 && <span className="fe-kbd-or">or</span>}
                          <kbd className="fe-kbd">{k}</kbd>
                        </React.Fragment>
                      ))}
                    </dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
