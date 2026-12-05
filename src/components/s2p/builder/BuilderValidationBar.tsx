import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { ValidationIssue } from '../../../data/s2pWorkflowGraph';
import { pluralize } from '../../../utils/format';

interface BuilderValidationBarProps {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  open: boolean;
  onToggleOpen: () => void;
  onSelectIssue: (issue: ValidationIssue) => void;
}

export const BuilderValidationBar: React.FC<BuilderValidationBarProps> = ({
  errors,
  warnings,
  open,
  onToggleOpen,
  onSelectIssue,
}) => {
  const totalIssues = errors.length + warnings.length;

  return (
    <section
      aria-label="Workflow validation"
      style={{
        backgroundColor: 'var(--wc-card)',
        borderTop: '1px solid var(--wc-border)',
      }}
    >
      <button
        type="button"
        onClick={onToggleOpen}
        className="w-full px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-[13px] font-medium min-w-0">
          <span>Validation</span>
          <span
            className="wc-badge tabular-nums"
            style={{ color: 'var(--wc-navy)' }}
          >
            <span
              className={`wc-dot ${errors.length > 0 ? 'wc-dot-brick' : 'wc-dot-sage'}`}
              aria-hidden="true"
            />
            {errors.length > 0 ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
            <span>
              {pluralize(errors.length, 'error')}
            </span>
          </span>
          <span className="wc-badge tabular-nums">
            {warnings.length > 0 && <span className="wc-dot wc-dot-tan" aria-hidden="true" />}
            <AlertTriangle size={15} />
            <span>
              {pluralize(warnings.length, 'warning')}
            </span>
          </span>
          {errors.length > 0 && (
            <span className="font-normal wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Fix all errors before publishing.
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1 text-[13px] font-medium shrink-0">
          <span>{open ? 'Collapse' : 'Inspect'}</span>
          {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </span>
      </button>

      {open && (
        <div
          className="max-h-44 overflow-y-auto px-4 sm:px-5 pb-3 pt-2 space-y-2"
          style={{ borderTop: '1px solid var(--wc-border)' }}
        >
          {totalIssues === 0 ? (
            <div
              className="p-3 text-[13px] flex items-center gap-2 wc-banner-sage wc-wrap-anywhere"
              style={{ borderRadius: 'var(--wc-radius-control)', color: 'var(--wc-navy)' }}
            >
              <span className="wc-dot wc-dot-sage" aria-hidden="true" />
              <CheckCircle2 size={16} className="shrink-0" />
              <span>All validation checks passed. Ready to publish.</span>
            </div>
          ) : (
            <>
              {errors.map((err) => (
                <button
                  key={err.id}
                  type="button"
                  onClick={() => onSelectIssue(err)}
                  className="w-full text-left px-3 py-2 text-[13px] flex items-center gap-2 cursor-pointer hover:opacity-90 wc-banner-brick wc-wrap-anywhere"
                  style={{
                    borderRadius: 'var(--wc-radius-control)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                  <AlertCircle size={15} className="shrink-0" />
                  <span className="font-medium min-w-0 wc-wrap-anywhere">{err.message}</span>
                </button>
              ))}
              {warnings.map((warn) => (
                <button
                  key={warn.id}
                  type="button"
                  onClick={() => onSelectIssue(warn)}
                  className="w-full text-left px-3 py-2 text-[13px] flex items-center gap-2 cursor-pointer hover:opacity-90 wc-banner-tan wc-wrap-anywhere"
                  style={{
                    borderRadius: 'var(--wc-radius-control)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                  <AlertTriangle size={15} className="shrink-0" />
                  <span className="font-medium min-w-0 wc-wrap-anywhere">{warn.message}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
};
