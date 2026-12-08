import React from 'react';
import { Department } from '../types/console';

export type DepartmentFilter = 'All' | Department;

interface DepartmentFilterRowProps {
  value: DepartmentFilter;
  onChange: (next: DepartmentFilter) => void;
  /** When given, only these departments get a chip (besides All). Order follows DEPARTMENTS. */
  available?: ReadonlySet<Department>;
}

const DEPARTMENTS: DepartmentFilter[] = [
  'All',
  'Procurement',
  'Accounts payable',
  'Finance',
  'Trade compliance',
  'Operations',
  'Oversight',
];

export const DepartmentFilterRow: React.FC<DepartmentFilterRowProps> = ({
  value,
  onChange,
  available,
}) => {
  const shown = available
    ? DEPARTMENTS.filter((dept) => dept === 'All' || available.has(dept))
    : DEPARTMENTS;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Department filter">
      <span className="text-[13px] font-medium mr-1" style={{ color: 'var(--wc-navy-muted)' }}>
        Department:
      </span>
      {shown.map((dept) => {
        const active = value === dept;
        return (
          <button
            key={dept}
            type="button"
            onClick={() => onChange(dept)}
            aria-pressed={active}
            className="px-3 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors whitespace-nowrap"
            style={{
              backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
              color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
              border: active ? '1px solid var(--wc-primary)' : '1px solid var(--wc-border)',
            }}
          >
            {dept}
          </button>
        );
      })}
    </div>
  );
};
