import React from 'react';
import { IDENTITY_FACTS } from '../data/identity';

// Review item M8: the CIO's first questions, answered on one page. Each row says what is true
// in this demo today and what the production design commits to, so nothing is over-claimed.

interface TrustRow {
  area: string;
  demo: string;
  production: string;
}

const TRUST_ROWS: TrustRow[] = [
  {
    area: 'Where it runs',
    demo: 'Entirely in your browser on seeded data. The optional Live sandbox adds a gateway on your own machine.',
    production:
      'A single-tenant deployment per client on the reference cloud runtime (Google Cloud), or the client’s own cloud. No client shares an environment with another.',
  },
  {
    area: 'Data residency',
    demo: 'No client data. Norvik is fictional.',
    production:
      'The client picks the region (for example EU or US) at set-up. Records, logs, backups and model calls stay in that region.',
  },
  {
    area: 'What data leaves your systems',
    demo: 'Nothing leaves. The sandbox gateway reads record counts from Odoo on localhost.',
    production:
      'Only the fields a step needs, through connectors with the least scopes (Integrations › Connectors). Systems of record stay the master; the console keeps cases, evidence and the log.',
  },
  {
    area: 'AI model use',
    demo: 'No screen calls a language model. Ask answers from recorded answers.',
    production:
      'A pinned model version per digital employee, recorded on every run. Client data is never used to train any model. A model change is a configuration change and goes through Changes.',
  },
  {
    area: 'Encryption',
    demo: 'Not applicable: nothing is stored outside the browser.',
    production: 'TLS 1.2 or later in transit; AES-256 at rest. Client-managed keys are available.',
  },
  {
    area: 'Keys and secrets',
    demo: 'The sandbox gateway holds the Odoo keys; the browser never sees one. Keys expire after 90 days.',
    production:
      'Every connector credential sits in a secret manager, scoped to one service identity, rotated on a schedule and never shown to a person or a digital employee.',
  },
  {
    area: 'Untrusted input',
    demo: 'Seeded documents only.',
    production:
      'Supplier documents and emails are data, never instructions. Extracted fields are checked against the supplier form; bank details are taken only from the form and confirmed by call-back.',
  },
  {
    area: 'Audit log',
    demo: 'One SHA-256 hash chain over every action, verified on Logs, with an evidence pack per case.',
    production: 'The same chain, written to append-only storage and retained for 7 years (configurable). Auditors read it without changing it.',
  },
  {
    area: 'Retention and exit',
    demo: 'Reset demo clears everything.',
    production:
      'Case documents follow the client’s retention policy. On exit, data is returned in open formats and deleted within 30 days, with a deletion certificate.',
  },
  {
    area: 'Stopping it',
    demo: 'Governance has the stop switch: all digital employees, one process, or one digital employee.',
    production: 'The same switch. People keep full read and approval access while digital employees are stopped.',
  },
];

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

export const TrustPage: React.FC = () => (
  <div className="space-y-6">
    <p className="text-[14px] max-w-3xl wc-wrap-anywhere">
      Where the console runs, what data it touches, how it uses AI models and how people sign in. Each row says what is true
      in this demo today and what a production deployment commits to.
    </p>

    <section className="wc-card p-5 sm:p-6" aria-labelledby="trust-table">
      <h2 id="trust-table" className="font-display text-[20px] font-medium mb-3">
        Security and data
      </h2>
      <div className="wc-table-wrap">
        <table className="wc-table">
          <thead>
            <tr>
              <th className="py-2.5 pr-4 min-w-[150px]">Area</th>
              <th className="py-2.5 pr-4 min-w-[240px]">This demo, today</th>
              <th className="py-2.5 min-w-[320px]">Production design</th>
            </tr>
          </thead>
          <tbody>
            {TRUST_ROWS.map((r) => (
              <tr key={r.area}>
                <td className="py-3 pr-4 font-medium align-top">{r.area}</td>
                <td className="py-3 pr-4 text-[13.5px] align-top" style={muted}>
                  {r.demo}
                </td>
                <td className="py-3 text-[13.5px] align-top">{r.production}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section className="wc-card p-5 sm:p-6 space-y-3" aria-labelledby="trust-identity">
      <h2 id="trust-identity" className="font-display text-[20px] font-medium">
        Identity
      </h2>
      <ul className="grid gap-2 text-[13.5px]">
        {IDENTITY_FACTS.map((f) => (
          <li key={f.label}>
            <b className="font-semibold">{f.label}:</b> {f.value}. <span style={muted}>{f.note}</span>
          </li>
        ))}
      </ul>
      <p className="text-[12.5px]" style={muted}>
        Illustrative for Norvik. Details for each person are on People and access.
      </p>
    </section>
  </div>
);
