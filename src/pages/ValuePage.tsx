import React from 'react';
import { bankChangeOpen } from '../data/cfoData';
import {
  cashThisWeek,
  RUN_COST,
  VALUE_ASSUMPTIONS,
  VALUE_HEADLINE,
  VALUE_NOT_YET_BANKED,
  type ValueFigure,
} from '../data/valueModel';
import { money } from '../data/s2pStory';
import type { OperationalCase } from '../types/console';

// Review items M1 and M2: what the digital workforce returns, what it costs, when it pays back,
// and this week's cash. Every figure shows its formula; all are illustrative.

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

const FigureCard: React.FC<{ figure: ValueFigure }> = ({ figure }) => (
  <div className="wc-card p-5 space-y-2 min-w-0">
    <div className="text-[13px] font-medium" style={muted}>
      {figure.label}
    </div>
    <div className="text-[26px] font-semibold tabular-nums wc-wrap-anywhere">{figure.value}</div>
    <p className="text-[12.5px] wc-wrap-anywhere" style={muted}>
      <span className="font-semibold">How it is worked out: </span>
      {figure.formula}
    </p>
    {figure.note && <p className="text-[12.5px] wc-wrap-anywhere">{figure.note}</p>}
  </div>
);

export const ValuePage: React.FC<{ cases: OperationalCase[] }> = ({ cases }) => {
  const cash = cashThisWeek(bankChangeOpen(cases));
  return (
    <div className="space-y-6">
      <p className="text-[14px] max-w-3xl wc-wrap-anywhere">
        What Source to Pay returns, what it costs to run and when it pays back. Every figure is illustrative, built from
        Norvik&rsquo;s seeded week, and shows how it is worked out. Payback counts only AP cost saved; value that is found
        but not yet banked is shown separately and left out.
      </p>

      <section className="space-y-3" aria-labelledby="value-returned">
        <h2 id="value-returned" className="font-display text-[20px] font-medium">
          Time given back and money saved
        </h2>
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {VALUE_HEADLINE.map((f) => (
            <FigureCard key={f.label} figure={f} />
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="value-cash">
        <h2 id="value-cash" className="font-display text-[20px] font-medium">
          Cash this week
        </h2>
        <div className="wc-card p-5">
          <table className="wc-table">
            <tbody>
              {cash.map((line) => (
                <tr key={line.label}>
                  <td className="py-3 pr-4 font-medium">{line.label}</td>
                  <td className="py-3 pr-4 text-right tabular-nums font-semibold whitespace-nowrap">{line.value}</td>
                  <td className="py-3 text-[13px]" style={muted}>
                    {line.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="value-run-cost">
        <h2 id="value-run-cost" className="font-display text-[20px] font-medium">
          What it costs to run
        </h2>
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {RUN_COST.map((f) => (
            <FigureCard key={f.label} figure={f} />
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="value-not-banked">
        <h2 id="value-not-banked" className="font-display text-[20px] font-medium">
          Found, not yet banked
        </h2>
        <p className="text-[13px] max-w-3xl" style={muted}>
          Shown so nothing is hidden, and never counted in payback until the money arrives.
        </p>
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {VALUE_NOT_YET_BANKED.map((f) => (
            <FigureCard key={f.label} figure={f} />
          ))}
        </div>
      </section>

      <section className="wc-card p-5 space-y-2" aria-labelledby="value-assumptions">
        <h2 id="value-assumptions" className="font-display text-[18px] font-medium">
          Assumptions (illustrative, replaced with the client&rsquo;s own)
        </h2>
        <ul className="grid gap-1 text-[13.5px]">
          <li>Loaded AP hourly rate: {money(VALUE_ASSUMPTIONS.loadedHourlyRate)}</li>
          <li>Cost per invoice at go-live in June: {money(VALUE_ASSUMPTIONS.baselineCostPerInvoice)}, all people time</li>
          <li>
            Run cost per invoice: {money(VALUE_ASSUMPTIONS.runCostPerInvoice)} (platform fee spread over volume, cloud and
            model use)
          </li>
          <li>One-off set-up: {money(VALUE_ASSUMPTIONS.oneOffSetupCost)}</li>
          <li>{VALUE_ASSUMPTIONS.weeksPerYear} working weeks a year</li>
        </ul>
      </section>
    </div>
  );
};
