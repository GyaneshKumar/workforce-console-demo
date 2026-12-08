import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { PART_TIMELINE_TITLE, type PartStageRow, type PartStageState } from '../../data/s2pPartTimeline';
import { S2P_STORY } from '../../data/s2pStory';

interface PartTimelineProps {
  rows: readonly PartStageRow[];
  /** The stage whose row is hovered or focused, so the Flow page can mark it. */
  onHighlightStage: (stageIndex: number | null) => void;
  onOpenCase: (caseId: string) => void;
  onClose: () => void;
}

const CHIP: Record<PartStageState, { chip: string; dot: string | null }> = {
  Closed: { chip: 'wc-chip-ok', dot: 'wc-dot-ok' },
  'Closed without a person': { chip: 'wc-chip-ok', dot: 'wc-dot-ok' },
  Open: { chip: 'wc-chip-amber', dot: 'wc-dot-amber' },
  'Not yet due': { chip: 'wc-chip-neutral', dot: null },
};

const muted = { color: 'var(--wc-muted)' } as const;
const ink = { color: 'var(--wc-ink)' } as const;

function StateChip({ state }: { state: PartStageState }) {
  const tone = CHIP[state];
  return (
    <span className={`wc-chip ${tone.chip} whitespace-nowrap`}>
      {tone.dot && <span className={`wc-dot ${tone.dot}`} aria-hidden="true" />}
      {state}
    </span>
  );
}

/**
 * "Follow the part end to end" (prompt R10): the part's path through the six stages, one row
 * per stage, from section 3.3 of the build spec.
 */
export const PartTimeline: React.FC<PartTimelineProps> = ({ rows, onHighlightStage, onOpenCase, onClose }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Opened from Home: focus goes to the title. The Flow page scrolls so the stages show above.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      id="s2p-part-timeline"
      aria-labelledby="s2p-part-timeline-title"
      className="wc-card wc-card-pad min-w-0 scroll-mt-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="wc-label">Follow the part end to end</div>
          <h2
            id="s2p-part-timeline-title"
            ref={headingRef}
            tabIndex={-1}
            className="mt-1 text-[20px] font-semibold leading-tight outline-none"
            style={ink}
          >
            {PART_TIMELINE_TITLE}
          </h2>
          <p className="mt-1 text-[13px]" style={muted}>
            {S2P_STORY.po4471.part.name} · {S2P_STORY.po4471.supplier.name}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the part timeline"
          className="p-1.5 rounded-md cursor-pointer shrink-0 hover:bg-[var(--wc-hover)]"
          style={muted}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <ol className="mt-3" onMouseLeave={() => onHighlightStage(null)}>
        {rows.map((row, i) => {
          const linkedCaseId = row.caseId;
          return (
          <li
            key={row.stage}
            tabIndex={0}
            aria-label={`Stage ${row.stageIndex}, ${row.stage}: ${row.state}`}
            onMouseEnter={() => onHighlightStage(row.stageIndex)}
            onFocus={() => onHighlightStage(row.stageIndex)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onHighlightStage(null);
            }}
            className="lg:scroll-mt-[272px] py-3 grid grid-cols-[112px_minmax(0,1fr)] lg:grid-cols-[150px_minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 items-start rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--wc-primary)] hover:bg-[var(--wc-surface-subtle)] px-2 -mx-2"
            style={{ borderTop: i === 0 ? undefined : '1px solid var(--wc-line)' }}
          >
            <div className="text-[13px] tabular-nums min-w-0">
              <div className="font-semibold" style={ink}>
                {row.stageIndex} · {row.stage}
              </div>
              <div style={muted}>{row.when}</div>
            </div>

            <div className="min-w-0 text-[13.5px] leading-snug" style={ink}>
              {row.events.length > 0 ? (
                <ul className="space-y-1.5">
                  {row.events.map((ev) => (
                    <li key={`${ev.time}-${ev.event}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="tabular-nums text-[13px]" style={muted}>
                        {ev.time}
                        {ev.step ? ` · ${ev.step}` : ''}
                      </span>
                      <span className="min-w-0">{ev.event}</span>
                      {ev.state && ev.state !== row.state && <StateChip state={ev.state} />}
                    </li>
                  ))}
                </ul>
              ) : (
                <div>{row.event}</div>
              )}
              {row.detail && (
                <div className="mt-1 text-[13px]" style={muted}>
                  {row.detail}
                </div>
              )}
              <div className="mt-1 text-[13px]" style={muted}>
                {row.who}
              </div>
              {row.caseLabel && (
                <div className="mt-1">
                  {linkedCaseId ? (
                    <button
                      type="button"
                      onClick={() => onOpenCase(linkedCaseId)}
                      className="text-[13px] font-semibold underline underline-offset-2 cursor-pointer"
                      style={{ color: 'var(--wc-primary)' }}
                    >
                      Open {row.caseLabel}
                    </button>
                  ) : (
                    <span className="text-[13px]" style={muted}>
                      {row.caseLabel}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="col-start-2 lg:col-start-3 justify-self-start">
              <StateChip state={row.state} />
            </div>
          </li>
          );
        })}
      </ol>
    </section>
  );
};
