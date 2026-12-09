import type React from 'react';
import type { DayZeroView } from '../../domain/orgMode';

/**
 * A daily page in a new organisation, before go-live: the set-up date, where set-up stands, why
 * the page is empty and the stage that fills it, linked to Organisation. `children` holds what
 * set-up has created for the page (the Inbox's set-up items, the set-up log).
 */
export function DayZeroPage({
  view,
  onOpenOrganisation,
  children,
}: {
  view: DayZeroView;
  onOpenOrganisation: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-5 min-w-0" data-org-mode="new-organisation">
      <div className="space-y-2">
        <div className="wc-label" style={{ color: 'var(--wc-muted)' }}>
          {view.dateLabel} · Set-up
        </div>
        <h1 className="font-display text-[30px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          {view.title}
        </h1>
        <p className="text-[15px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          {view.status}
        </p>
      </div>

      {children}

      <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-label="Before go-live">
        {view.enabledLine ? (
          <p className="text-[14.5px] font-semibold wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }} data-enabled-for-org-line>
            {view.enabledLine}
          </p>
        ) : null}
        <p className="text-[14.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          {view.empty}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="wc-btn-secondary px-4 py-2 text-[13px] font-medium cursor-pointer" onClick={onOpenOrganisation}>
            Open Organisation
          </button>
          <span className="text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
            {view.createdIn.label}
          </span>
        </div>
        {view.page === 'directory' || view.page === 'welcome' ? (
          <div className="pt-1">
            <div className="wc-label" style={{ color: 'var(--wc-muted)' }}>
              People with an account · {view.people.length}
            </div>
            <ul className="mt-1.5 space-y-1">
              {view.people.map((p) => (
                <li key={p.id} className="text-[14px]">
                  <span className="font-medium">{p.name}</span>
                  <span style={{ color: 'var(--wc-muted)' }}> · {p.line}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
