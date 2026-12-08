import React from 'react';

export interface ActivityRow {
  key: string;
  at: string;
  /** Left out on a line that records an effect rather than an action. */
  actor?: string;
  /** "running under Trade compliance lead" or "Receiving clerk": the role the actor acted in. */
  role?: string;
  text: string;
}

/** Activity lines, newest first. Every line names the role the actor ran under. */
export const ActivityList: React.FC<{ rows: ActivityRow[] }> = ({ rows }) => (
  <ul className="grid gap-3">
    {rows.map((row) => (
      <li key={row.key} className="flex items-start gap-3.5 text-[14.5px]">
        <span className="text-[13px] w-11 shrink-0 tabular-nums pt-0.5" style={{ color: 'var(--wc-muted)' }}>
          {row.at}
        </span>
        <span
          className="w-2 h-2 rounded-full mt-2 shrink-0"
          style={{ backgroundColor: 'var(--wc-line-strong)' }}
          aria-hidden="true"
        />
        <span className="min-w-0">
          {row.actor && (
            <>
              <b className="font-semibold">{row.actor}</b>{' '}
              {row.role && <span style={{ color: 'var(--wc-muted)' }}>({row.role}) </span>}
            </>
          )}
          {row.text}
        </span>
      </li>
    ))}
  </ul>
);
