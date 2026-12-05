import React, { useState } from 'react';
import { History, RotateCcw, UploadCloud, X } from 'lucide-react';
import { PublishDiffSummary, WorkflowVersionRecord } from '../../../data/s2pWorkflowGraph';

interface PublishDialogProps {
  open: boolean;
  nextVersionLabel: string;
  diff: PublishDiffSummary;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export const PublishDialog: React.FC<PublishDialogProps> = ({
  open,
  nextVersionLabel,
  diff,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  if (!open) return null;

  const hasChanges =
    diff.addedNodes.length > 0 ||
    diff.removedNodes.length > 0 ||
    diff.movedNodes.length > 0 ||
    diff.changedArrows.length > 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Publish workflow version"
    >
      <div
        className="fixed inset-0"
        style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
        onClick={onCancel}
      />

      <div
        className="relative z-10 w-full max-w-lg wc-card p-4 sm:p-6 space-y-5"
        style={{ backgroundColor: 'var(--wc-card)', color: 'var(--wc-navy)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Source to Pay · Norvik Technologies
            </div>
            <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">
              Publish {nextVersionLabel}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close publish dialog"
            className="p-2 wc-btn-outline cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Changes summary */}
        <div className="space-y-2.5 max-h-60 overflow-y-auto">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            What changed since last published version:
          </div>
          {!hasChanges ? (
            <div className="wc-tile-cream p-3.5 text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
              No structural changes detected; publishing will snapshot the current configuration.
            </div>
          ) : (
            <div className="space-y-2 text-[13px]">
              {diff.addedNodes.length > 0 && (
                <div className="wc-banner-sage p-3.5" style={{ borderRadius: 'var(--wc-radius-control)' }}>
                  <div className="font-medium mb-1">Nodes added ({diff.addedNodes.length})</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {diff.addedNodes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {diff.removedNodes.length > 0 && (
                <div
                  className="wc-banner-brick p-3.5"
                  style={{ borderRadius: 'var(--wc-radius-control)', color: 'var(--wc-navy)' }}
                >
                  <div className="font-medium mb-1 flex items-center gap-1.5">
                    <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                    <span>Nodes removed ({diff.removedNodes.length})</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {diff.removedNodes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {diff.movedNodes.length > 0 && (
                <div className="wc-banner-blue p-3.5" style={{ borderRadius: 'var(--wc-radius-control)' }}>
                  <div className="font-medium mb-1">Nodes moved or updated ({diff.movedNodes.length})</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {diff.movedNodes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {diff.changedArrows.length > 0 && (
                <div className="wc-banner-tan p-3.5" style={{ borderRadius: 'var(--wc-radius-control)' }}>
                  <div className="font-medium mb-1">Arrows changed ({diff.changedArrows.length})</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {diff.changedArrows.map((item, idx) => (
                      <li key={`${item}-${idx}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim()) return;
            onConfirm(reason.trim());
            setReason('');
          }}
          className="space-y-4 pt-1"
        >
          <label className="block space-y-1.5 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              One-line reason for this publish
            </span>
            <input
              type="text"
              required
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Added pre-payment compliance check in Stage 6"
              className="w-full px-3.5 py-2.5 text-[15px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!reason.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer disabled:opacity-50"
            >
              <UploadCloud size={16} />
              <span>Confirm &amp; publish</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface VersionHistoryDrawerProps {
  open: boolean;
  versions: WorkflowVersionRecord[];
  onClose: () => void;
  onRestoreAsDraft: (version: WorkflowVersionRecord) => void;
  onResetToV0: () => void;
}

export const VersionHistoryDrawer: React.FC<VersionHistoryDrawerProps> = ({
  open,
  versions,
  onClose,
  onRestoreAsDraft,
  onResetToV0,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Version history"
    >
      <div
        className="fixed inset-0"
        style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
        onClick={onClose}
      />

      <aside
        className="relative z-10 w-full max-w-[420px] h-full overflow-y-auto p-4 sm:p-6 flex flex-col gap-5"
        style={{
          backgroundColor: 'var(--wc-card)',
          borderLeft: '1px solid var(--wc-border)',
          boxShadow: 'var(--wc-shadow-drawer)',
          color: 'var(--wc-navy)',
        }}
      >
        <div
          className="flex items-center justify-between pb-4"
          style={{ borderBottom: '1px solid var(--wc-border)' }}
        >
          <div className="flex items-center gap-2">
            <History size={18} />
            <h2 className="font-display text-[20px] font-medium">Version history</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="p-2 wc-btn-outline cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3 flex-1">
          {versions
            .slice()
            .reverse()
            .map((ver, idx) => (
              <article key={ver.label} className="wc-tile-cream p-4 space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-[20px] font-medium wc-wrap-anywhere">{ver.label}</span>
                  {idx === 0 && (
                    <span className="wc-badge">
                      <span className="wc-dot wc-dot-sage" aria-hidden="true" />
                      <span>Current</span>
                    </span>
                  )}
                </div>
                <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {ver.publishedBy} · {ver.publishedAt}
                </div>
                <p className="text-[15px] leading-snug wc-wrap-anywhere">{ver.reason}</p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onRestoreAsDraft(ver)}
                    className="px-3.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
                  >
                    Restore as draft
                  </button>
                </div>
              </article>
            ))}
        </div>

        <div className="pt-4" style={{ borderTop: '1px solid var(--wc-border)' }}>
          <button
            type="button"
            onClick={onResetToV0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>Reset to v0</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
