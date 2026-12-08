import React from 'react';
import { Building2 } from 'lucide-react';
import { DIRECTORY_SYNC_SCHEDULE, NORVIK_GROUP_MAPPING } from '../../data/access/directory';
import { ROLES_BY_ID } from '../../data/access/roles';
import type { DigitalEmployeeRecord } from '../../types/console';

interface LiveOrganisationPageProps {
  organisationName: string;
  /** People who can sign in to the live sample. */
  peopleCount: number;
  /** Digital employees working in the live sample. */
  employees: readonly Pick<DigitalEmployeeRecord, 'id' | 'name' | 'role'>[];
  onStartEmpty: () => void;
}

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

/**
 * OP-01 (interim, until the live versions of the stage pages): Organisation in the live sample.
 * Only facts already true in the live data; set-up is seen by starting from an empty organisation.
 */
export const LiveOrganisationPage: React.FC<LiveOrganisationPageProps> = ({ organisationName, peopleCount, employees, onStartEmpty }) => (
  <div className="max-w-[880px] space-y-5" data-testid="live-organisation">
    <header className="space-y-1.5">
      <p className="wc-label">Sample organisation · live</p>
      <h1 className="font-display text-[26px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
        {organisationName}
      </h1>
      <p className="text-[14px]" style={{ color: 'var(--wc-ink)' }}>
        The sample organisation is live since go-live in June. Set-up is finished: people hold roles through directory groups, and digital employees work in Source to Pay.
      </p>
    </header>

    <section className="wc-card wc-card-pad space-y-3">
      <div className="flex items-start gap-3">
        <Building2 size={20} aria-hidden="true" style={{ color: 'var(--wc-primary)' }} />
        <div className="space-y-2 min-w-0">
          <h2 className="wc-card-title">See how it was set up</h2>
          <p className="text-[13px]" style={muted}>
            Start from an empty organisation to go through the eight set-up stages. This live sample is kept and you can return to it at any time.
          </p>
          <button type="button" onClick={onStartEmpty} className="px-4 py-2 text-[13px] font-semibold wc-btn-primary cursor-pointer">
            Start from an empty organisation
          </button>
        </div>
      </div>
    </section>

    <section className="wc-card wc-card-pad space-y-2">
      <h2 className="wc-card-title">Directory and roles</h2>
      <p className="text-[13px]" style={muted}>
        {peopleCount} people can sign in. Directory sync: {DIRECTORY_SYNC_SCHEDULE.toLowerCase()}. {NORVIK_GROUP_MAPPING.length} directory groups give a role:
      </p>
      <ul className="text-[13px] grid gap-1 sm:grid-cols-2">
        {NORVIK_GROUP_MAPPING.map((m) => (
          <li key={m.group} className="min-w-0 wc-wrap-anywhere">
            <span className="font-medium">{m.group}</span> <span style={muted}>gives {ROLES_BY_ID[m.roleId]?.name ?? m.roleId}</span>
          </li>
        ))}
      </ul>
    </section>

    <section className="wc-card wc-card-pad space-y-2">
      <h2 className="wc-card-title">Digital employees working</h2>
      <ul className="text-[13px] space-y-1">
        {employees.map((e) => (
          <li key={e.id}>
            <span className="font-medium">{e.name}</span> <span style={muted}>· {e.role}</span>
          </li>
        ))}
      </ul>
    </section>
  </div>
);
