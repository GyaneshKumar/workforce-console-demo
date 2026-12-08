import React from 'react';
import { SETUP_ORGANISATION_NAME } from '../../data/setupData';
import { ROUTE_PATHS } from '../../data/mockData';

interface SetupBreadcrumbProps {
  stageName: string;
  onBackToStart: () => void;
}

/** "Set up Norvik Technologies / Directory", with the first part linking back to the stage list. */
export const SetupBreadcrumb: React.FC<SetupBreadcrumbProps> = ({ stageName, onBackToStart }) => (
  <nav aria-label="Breadcrumb" className="mb-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
    <a
      href={ROUTE_PATHS.setup}
      onClick={(e) => {
        e.preventDefault();
        onBackToStart();
      }}
      className="underline-offset-2 hover:underline"
      style={{ color: 'var(--wc-primary)' }}
    >
      Set up {SETUP_ORGANISATION_NAME}
    </a>
    <span aria-hidden="true"> / </span>
    <span aria-current="page" className="font-semibold" style={{ color: 'var(--wc-ink)' }}>
      {stageName}
    </span>
  </nav>
);
