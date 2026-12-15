import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { type PeopleChangeRow, type OpenCheck } from '../../access/peopleChanges';
import { DIRECTORY_SYNC_SCHEDULE } from '../../data/access/directory';
import { NORVIK_GROUP_MAPPING } from '../../data/access/directory';
import { clockTime } from '../../utils/caseView';

interface PeopleChangesPageProps {
  rows: readonly PeopleChangeRow[];
  checks: readonly OpenCheck[];
  /** "Tue 17 Nov 11:30": the demo clock of the last sync, or null before one this session. */
  lastSyncLabel: string | null;
  nameOf: (personId: string) => string;
  /** Whether the case is still waiting for a person. */
  isOpen: (caseId: string) => boolean;
  onOpenCase: (caseId: string) => void;
  onOpenPeopleAccess: () => void;
}

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };
const KIND: Record<PeopleChangeRow['kind'], { label: string; tone: string }> = {
  joined: { label: 'Joined', tone: 'wc-chip-primary' },
  left: { label: 'Left', tone: 'wc-chip-bad' },
  moved: { label: 'Moved', tone: 'wc-chip-amber' },
};

/**
 * EO-05 (e5.png): after go-live, what the console did when the directory changed: joined, left,
 * moved. Rows come from the sync (src/access/peopleChanges.ts); decisions are cases in the owner's Inbox.
 */
export const PeopleChangesPage: React.FC<PeopleChangesPageProps> = ({ rows, checks, lastSyncLabel, nameOf, isOpen, onOpenCase, onOpenPeopleAccess }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="max-w-[1240px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-[34px] leading-tight focus:outline-none" style={{ color: 'var(--wc-ink)' }}>
          People changes from the directory
        </h1>
        <p className="text-[14px] pt-3" style={muted}>
          {lastSyncLabel ? `Last sync ${lastSyncLabel} · ` : ''}
          {DIRECTORY_SYNC_SCHEDULE}
        </p>
      </div>
      <p className="mt-2 max-w-[860px] text-[15px]" style={muted}>
        After go-live the console keeps reading the kept groups. Someone leaving loses access at once. Someone joining gets nothing until the
        owner of the role approves.
      </p>

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="wc-card min-w-0" aria-labelledby="changes-title">
          <h2 id="changes-title" className="wc-card-title px-6 pt-5 pb-3">
            {rows.length === 0 ? 'No changes found yet' : `${rows.length} ${rows.length === 1 ? 'change' : 'changes'} found`}
          </h2>
          {rows.length === 0 && (
            <p className="px-6 pb-5 text-[14px]" style={muted}>
              The directory matches the console. Changes appear here after a sync finds them (in the demo: Demo controls, Onboarding after go-live).
            </p>
          )}
          <ul>
            {rows.map((r) => {
              const open = r.caseIds.filter(isOpen);
              return (
                <li key={r.id} className="px-6 py-4 grid gap-3 md:grid-cols-[90px_minmax(0,1fr)_auto]" style={{ borderTop: '1px solid var(--wc-line)' }}>
                  <span>
                    <span className={`wc-chip ${KIND[r.kind].tone}`}>{KIND[r.kind].label}</span>
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15.5px] font-semibold">
                      {r.name} · {r.jobTitle}
                    </p>
                    <p className="mt-0.5 text-[14px]">{r.what}</p>
                    <p className="mt-1.5 text-[14px]" style={muted}>
                      {r.consequence}
                    </p>
                    <p className="mt-1 text-[12.5px] tabular-nums" style={muted}>
                      Sync at {clockTime(r.at)} · {r.id}
                    </p>
                  </div>
                  <div className="flex flex-col items-start md:items-end gap-1.5">
                    {open.length > 0 && r.waitsOnId ? (
                      <span className="wc-chip wc-chip-amber">With {nameOf(r.waitsOnId)}</span>
                    ) : (
                      <span className="wc-chip wc-chip-ok">Done</span>
                    )}
                    {r.caseIds.map((id) => (
                      <button key={id} type="button" onClick={() => onOpenCase(id)} className="text-[14px] font-semibold cursor-pointer hover:underline" style={{ color: 'var(--wc-primary)' }}>
                        Open {id}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="px-6 py-4 text-[14px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
            Removing or narrowing access never waits for approval. Giving or widening access always does. Cases belong to the role, not the person.
          </p>
        </section>

        <div className="grid gap-5 min-w-0">
          <section className="wc-card-next wc-card-pad" aria-labelledby="open-title">
            <h2 id="open-title" className="wc-card-title">
              What this leaves open
            </h2>
            <ul className="mt-2 grid gap-2 text-[14px]">
              {checks.map((c) => (
                <li key={c.text} className="flex gap-2" style={{ color: c.ok ? 'var(--wc-ok)' : 'var(--wc-accent-ink)' }}>
                  {c.ok ? <Check size={16} className="mt-0.5 shrink-0" aria-label="In order" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-label="Open" />}
                  <span>{c.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px]" style={muted}>
              If a role loses its last holder, the digital employee under it pauses, its open cases go to the role above, and the pause is in the
              log.
            </p>
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="groups-title">
            <h2 id="groups-title" className="wc-card-title">
              Kept groups
            </h2>
            <p className="mt-2 text-[14px]" style={muted}>
              {NORVIK_GROUP_MAPPING.length} groups give a role and are read at each sync. Every other group is left out and never read.
            </p>
            <button type="button" onClick={onOpenPeopleAccess} className="mt-3 wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
              Change groups
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
