import React from 'react';
import type { CaseChipTone, CaseDocumentCard } from '../../types/caseDetail';

const CHIP_CLASS: Record<CaseChipTone, string> = {
  ok: 'wc-chip wc-chip-ok',
  bad: 'wc-chip wc-chip-bad',
  amber: 'wc-chip wc-chip-amber',
  neutral: 'wc-chip wc-chip-neutral',
};

const DOT: Record<CaseChipTone, string> = {
  ok: 'wc-dot wc-dot-ok',
  bad: 'wc-dot wc-dot-bad',
  amber: 'wc-dot wc-dot-amber',
  neutral: 'wc-dot',
};

/** One document under "What was compared"; the failing one is red. */
export const DocumentCard: React.FC<{ doc: CaseDocumentCard }> = ({ doc }) => {
  const failing = doc.tone === 'bad';
  return (
    <div
      className="rounded-[10px] px-[13px] py-[11px] min-w-0"
      style={{
        border: `1px solid ${failing ? 'var(--wc-bad)' : 'var(--wc-line)'}`,
        backgroundColor: failing ? 'var(--wc-bad-soft)' : 'var(--wc-card)',
      }}
    >
      <div className="wc-label">{doc.kind}</div>
      <div className="text-[14.5px] font-semibold mt-1 mb-0.5 wc-wrap-anywhere">{doc.headline}</div>
      {doc.detail && (
        <div className="text-[13px] mb-2" style={{ color: 'var(--wc-muted)' }}>
          {doc.detail}
        </div>
      )}
      <span
        className={`${CHIP_CLASS[doc.tone]} max-w-full`}
        style={{ whiteSpace: 'normal', ...(failing ? { backgroundColor: 'var(--wc-card)' } : {}) }}
      >
        <span className={DOT[doc.tone]} aria-hidden="true" />
        {doc.chip}
      </span>
    </div>
  );
};
