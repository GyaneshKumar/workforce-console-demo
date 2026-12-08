import React, { useEffect, useRef } from 'react';
import { LEAVE_SETUP_TOUR, NEW_ORG_CONFIRM, WORKSPACE_RESET, type WorkspaceId } from '../../workspace/workspace';

interface ChoiceDialogProps {
  id: string;
  title: string;
  body?: string;
  primary: { label: string; onClick: () => void };
  secondary: { label: string; onClick: () => void };
  onCancel: () => void;
}

/** A small focus-trapped dialog; Escape cancels and focus returns where it was. */
const ChoiceDialog: React.FC<ChoiceDialogProps> = ({ id, title, body, primary, secondary, onCancel }) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    primaryRef.current?.focus();
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key !== 'Tab' || !cardRef.current) return;
    const focusables = [...cardRef.current.querySelectorAll<HTMLElement>('button')];
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--wc-tour-scrim)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      onKeyDown={onKeyDown}
    >
      <div
        ref={cardRef}
        className="w-full max-w-[480px] wc-card wc-card-pad"
        style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-line-strong)', boxShadow: 'var(--wc-shadow-hover)' }}
      >
        <h2 id={`${id}-title`} className="font-display text-[20px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
          {title}
        </h2>
        {body && (
          <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--wc-ink)' }}>
            {body}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button ref={primaryRef} type="button" onClick={primary.onClick} className="px-4 py-2 text-[13px] font-semibold wc-btn-primary cursor-pointer whitespace-nowrap">
            {primary.label}
          </button>
          <button type="button" onClick={secondary.onClick} className="px-4 py-2 text-[13px] font-medium wc-btn-secondary cursor-pointer whitespace-nowrap">
            {secondary.label}
          </button>
        </div>
      </div>
    </div>
  );
};

/** K19, rule 3: the one confirmation before a new organisation is started from the sample. */
export const EmptyOrganisationPrompt: React.FC<{ onConfirm: () => void; onCancel: () => void }> = ({ onConfirm, onCancel }) => (
  <ChoiceDialog
    id="empty-org-confirm"
    title={NEW_ORG_CONFIRM.title}
    body={NEW_ORG_CONFIRM.body}
    primary={{ label: NEW_ORG_CONFIRM.confirm, onClick: onConfirm }}
    secondary={{ label: 'Cancel', onClick: onCancel }}
    onCancel={onCancel}
  />
);

/** OP-01 rule 4: leaving the set-up tour midway. Escape keeps setting up by hand. */
export const LeaveSetupTourPrompt: React.FC<{ onKeep: () => void; onReturn: () => void }> = ({ onKeep, onReturn }) => (
  <ChoiceDialog
    id="leave-setup-tour"
    title={LEAVE_SETUP_TOUR.title}
    primary={{ label: LEAVE_SETUP_TOUR.keep, onClick: onKeep }}
    secondary={{ label: LEAVE_SETUP_TOUR.back, onClick: onReturn }}
    onCancel={onKeep}
  />
);

/** K19: the reset of one workspace asks first, naming it. Escape cancels. */
export const ResetWorkspacePrompt: React.FC<{ workspace: WorkspaceId; onConfirm: () => void; onCancel: () => void }> = ({ workspace, onConfirm, onCancel }) => (
  <ChoiceDialog
    id="reset-workspace-confirm"
    title={WORKSPACE_RESET[workspace].confirmTitle}
    body={WORKSPACE_RESET[workspace].body}
    primary={{ label: WORKSPACE_RESET[workspace].action, onClick: onConfirm }}
    secondary={{ label: 'Cancel', onClick: onCancel }}
    onCancel={onCancel}
  />
);
