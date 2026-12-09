import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useToolbarDensity } from './FlowToolbar';

/**
 * "Discard draft" in the toolbar. The question ("Discard this draft? The published version stays
 * as it is.") opens under the button, so the toolbar keeps its one line. Escape or "Keep editing"
 * closes it and gives focus back to the button. In the tight toolbar the button is an icon.
 */
export const DiscardDraftControl: React.FC<{ onDiscard: () => void }> = ({ onDiscard }) => {
  const density = useToolbarDensity();
  const [asking, setAsking] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!asking) return;
    keepRef.current?.focus({ preventScroll: true });
    const close = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !wrapRef.current?.contains(e.target)) setAsking(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setAsking(false);
      buttonRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', key, true);
    };
  }, [asking]);

  const iconOnly = density === 'tight';
  return (
    <div className="fe-discard" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`fe-tb-action ${iconOnly ? 'is-icon' : ''} ${asking ? 'is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={asking}
        aria-label="Discard draft"
        data-tip={iconOnly && !asking ? 'Discard draft' : undefined}
        onClick={() => setAsking((v) => !v)}
      >
        {iconOnly ? <Trash2 size={15} aria-hidden="true" /> : <span>Discard draft</span>}
      </button>
      {asking && (
        <div className="fe-discard-pop" role="alertdialog" aria-label="Discard this draft?" aria-describedby="fe-discard-text">
          <p id="fe-discard-text" className="fe-discard-text">
            <strong>Discard this draft?</strong> The published version stays as it is.
          </p>
          <div className="fe-discard-actions">
            <button ref={keepRef} type="button" className="fe-discard-keep" onClick={() => {
              setAsking(false);
              buttonRef.current?.focus({ preventScroll: true });
            }}>
              Keep editing
            </button>
            <button type="button" className="fe-discard-go" onClick={() => {
              setAsking(false);
              onDiscard();
            }}>
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
