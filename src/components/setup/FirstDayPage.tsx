import type React from 'react';
import { EmployeeMode } from '../EmployeeMode';
import { ROUTE_PATHS } from '../../data/mockData';
import { SYSTEMS_LEFT_OUT_TITLE } from '../../data/setupData';
import { focusConnectAnotherSystem } from './ConnectAnotherSystem';
import type { FirstDayView } from '../../domain/orgMode';

/**
 * A daily page after go-live of a new organisation: only what set-up created (the people confirmed,
 * the digital employees assigned in stage 7) and what happened since go-live, on one clock. A page
 * with nothing yet says so, never the daily story.
 */
export function FirstDayPage({
  view,
  onOpenCase,
  onOpenInbox,
  children,
}: {
  view: FirstDayView;
  onOpenCase: (id: string) => void;
  onOpenInbox: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-5 min-w-0" data-org-mode="first-day">
      <div className="space-y-2">
        <div className="wc-label" style={{ color: 'var(--wc-muted)' }}>
          {view.dateLabel} · Since go-live
        </div>
        <h1 className="font-display text-[30px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          {view.title}
        </h1>
        <p className="text-[15px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          {view.status}
        </p>
      </div>

      {children}

      {view.empty ? (
        <section className="wc-card wc-card-pad min-w-0" aria-label="Since go-live">
          <p className="text-[14.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
            {view.empty}
          </p>
        </section>
      ) : null}

      {view.invoiceStage ? (
        <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-label="Invoice stage">
          <h2 className="wc-card-title">Invoice stage</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {view.invoiceStage.map((r) => (
              <div key={r.label}>
                <dt className="wc-label" style={{ color: 'var(--wc-muted)' }}>
                  {r.label}
                </dt>
                <dd className="text-[14.5px] font-semibold" data-invoice-stage={r.label} style={{ color: 'var(--wc-ink)' }}>
                  {r.value}
                </dd>
                {r.note ? (
                  <dd className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                    {r.note}
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {view.figures.length > 0 ? (
        <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-label="Since go-live figures">
          <h2 className="wc-card-title">Since go-live</h2>
          {view.cycle ? (
            <p className="text-[15px] font-semibold wc-wrap-anywhere" data-first-cycle-line style={{ color: 'var(--wc-ink)' }}>
              {view.cycle.ran ? view.cycle.line : 'The first cycle has not run yet.'}
            </p>
          ) : null}
          {view.cycle?.notMatchedLine ? <p className="text-[14px] wc-wrap-anywhere">{view.cycle.notMatchedLine}</p> : null}
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {view.figures.map((f) => (
              <div key={f.label}>
                <dt className="wc-label" style={{ color: 'var(--wc-muted)' }}>
                  {f.label}
                </dt>
                <dd className="wc-figure">{f.value}</dd>
                {f.note ? (
                  <dd className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
                    {f.note}
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {view.cases.length > 0 ? (
        <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-label="Cases since go-live">
          <h2 className="wc-card-title">Cases since go-live · {view.cases.length}</h2>
          <ul className="space-y-2">
            {view.cases.map((c) => (
              <li key={c.id} className="text-[14px]">
                <button type="button" className="font-medium underline cursor-pointer text-left" onClick={() => onOpenCase(c.id)}>
                  {c.id} · {c.title}
                </button>
                <span style={{ color: 'var(--wc-muted)' }}> · {c.line}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="wc-btn-secondary px-4 py-2 text-[13px] font-medium cursor-pointer" onClick={onOpenInbox}>
            Open Inbox
          </button>
        </section>
      ) : null}

      {view.employees.length > 0 ? (
        <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-label="Digital employees">
          <h2 className="wc-card-title">Digital employees · {view.employees.filter((e) => e.live).length} live</h2>
          <ul className="space-y-1">
            {view.employees.map((e) => (
              <li key={e.id} className="text-[14px] flex flex-wrap items-center gap-2">
                <span className="font-medium">{e.name}</span>
                <span className={`wc-chip ${e.live ? 'wc-chip-ok' : 'wc-chip-neutral'}`}>{e.state}</span>
                {e.connect ? (
                  e.connect.mayConnect ? (
                    <a href={ROUTE_PATHS.integrations} onClick={() => focusConnectAnotherSystem()} className="text-[13px] font-semibold underline" style={{ color: 'var(--wc-primary)' }}>
                      Propose connecting {e.connect.names} in Integrations
                    </a>
                  ) : (
                    <span className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                      {e.connect.who} can propose connecting {e.connect.names} in Integrations, under &quot;{SYSTEMS_LEFT_OUT_TITLE}&quot;.
                    </span>
                  )
                ) : null}
                {e.mode ? <EmployeeMode employeeId={e.id} mode={e.mode.mode} actsWithinLimitsFor={e.mode.actsWithinLimitsFor} className="basis-full" /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {view.people.length > 0 ? (
        <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-label="People">
          <h2 className="wc-card-title">People confirmed in set-up · {view.people.length}</h2>
          <ul className="space-y-1">
            {view.people.map((p) => (
              <li key={p.id} className="text-[14px]">
                <span className="font-medium">{p.name}</span>
                <span style={{ color: 'var(--wc-muted)' }}> · {p.line}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
