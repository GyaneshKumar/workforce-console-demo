import React from 'react';
import { ROLES_BY_ID } from '../../data/access/roles';
import { setupExceptionHoldings, type SetupState } from '../../data/setupData';

/**
 * Kiran section 13, amendments 1 and 2: every holding that is an exception, labelled with its
 * reason and who approved it. Set-up People, Organisation and People and access show it.
 */
export const ExceptionHoldersCard: React.FC<{ setup: SetupState; className?: string }> = ({ setup, className = '' }) => {
  const rows = setupExceptionHoldings(setup);
  if (rows.length === 0) return null;
  return (
    <section className={`wc-card wc-card-pad ${className}`} aria-labelledby="exception-holders-title" data-testid="exception-holders">
      <h2 id="exception-holders-title" className="wc-card-title">
        Held as an exception
      </h2>
      <ul className="mt-2 grid gap-2 text-[13.5px]">
        {rows.map((r) => (
          <li key={`${r.roleId}|${r.key}`} className="min-w-0 wc-wrap-anywhere">
            <span className="font-semibold">{r.name}</span> holds {ROLES_BY_ID[r.roleId].name}{' '}
            <span className="wc-chip wc-chip-amber whitespace-nowrap">Exception</span>
            <span className="block text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {r.line.replace(/^Exception · /, '')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
