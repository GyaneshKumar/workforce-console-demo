import React from 'react';
import { IDENTITY_FACTS, IDENTITY_NOTE } from '../../data/identity';

/** Review item M9: how people sign in and lose access (SSO, MFA, SCIM, access review). */
export const IdentityPanel: React.FC = () => (
  <section className="wc-card p-5 sm:p-6 space-y-3" aria-labelledby="identity-heading">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="identity-heading" className="font-display text-[20px] font-medium">
        Identity and access control
      </h2>
      <span className="text-[12.5px]" style={{ color: 'var(--wc-navy-muted)' }}>
        {IDENTITY_NOTE}
      </span>
    </div>
    <dl className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
      {IDENTITY_FACTS.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="text-[12.5px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            {f.label}
          </dt>
          <dd className="text-[14px] font-semibold wc-wrap-anywhere">{f.value}</dd>
          <dd className="text-[12.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {f.note}
          </dd>
        </div>
      ))}
    </dl>
  </section>
);
