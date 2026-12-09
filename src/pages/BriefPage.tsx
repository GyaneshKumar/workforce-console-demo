import React, { useEffect, useState } from 'react';
import { Calendar, FileText } from 'lucide-react';
import { BUSINESS_DAYS, FLOWS } from '../data/mockData';
import { BRIEF_METRICS } from '../data/briefMetrics';
import { FlowId } from '../types/console';

interface BriefPageProps {
  flowId: FlowId;
  businessDay: number;
  cycleRan: boolean;
  tourTargetId?: string;
}

export const BriefPage: React.FC<BriefPageProps> = ({
  flowId,
  businessDay,
  cycleRan,
  tourTargetId,
}) => {
  const flow = FLOWS[flowId];
  const [selectedDay, setSelectedDay] = useState<number>(businessDay);

  useEffect(() => {
    setSelectedDay(businessDay);
  }, [businessDay]);

  const briefContent =
    flow.briefByDay[selectedDay] ?? flow.briefByDay[2] ?? flow.briefByDay[1] ?? null;
  const showBrief = Boolean(briefContent);

  const highlightStyle =
    tourTargetId === 'brief-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="brief-region" data-tour="brief-region" style={highlightStyle} className="space-y-5">
      {/* Header & Day Picker */}
      <section className="wc-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[28px] font-medium leading-tight wc-wrap-anywhere">
            Weekly brief
          </h2>
          <p className="text-[13px] mt-1 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Norvik Technologies operational digest across Source and onboard, Invoice 5.2 and Invoice 5.4.{' '}
            {cycleRan ? 'Latest operational cycle included.' : 'Weekly baseline digest.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 max-w-full">
          <Calendar size={18} className="shrink-0" />
          <div
            className="inline-flex flex-wrap p-1 wc-control gap-1 max-w-full"
            style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-border)' }}
          >
            {[1, 2].map((d) => {
              const active = selectedDay === d;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedDay(d)}
                  className="px-3 py-1.5 text-[13px] font-medium wc-control cursor-pointer tabular-nums"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {BUSINESS_DAYS[d].chip}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* R9 step 4: the Brief leads with these four figures. */}
      <section aria-label="This week in figures" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {BRIEF_METRICS.map((m) => (
          <div key={m.id} className="wc-card p-4 space-y-1 min-w-0" data-testid={`brief-metric-${m.id}`}>
            <div className="wc-figure font-display text-[28px] font-medium leading-tight tabular-nums">{m.value}</div>
            <div className="text-[15px] font-medium wc-wrap-anywhere">{m.label}</div>
            <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              {m.note}
            </div>
          </div>
        ))}
      </section>

      {/* Brief Body or Empty State */}
      {!showBrief || !briefContent ? (
        <section className="wc-card p-10 text-center space-y-2.5">
          <div
            className="w-11 h-11 mx-auto wc-control flex items-center justify-center"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid var(--wc-border)',
              color: 'var(--wc-navy)',
            }}
          >
            <FileText size={18} />
          </div>
          <h3 className="font-display text-[20px] font-medium">No weekly brief yet</h3>
          <p className="text-[15px] max-w-md mx-auto wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            No weekly brief has been published for {BUSINESS_DAYS[selectedDay]?.chip}. Run today’s cycle or advance to Day 2 in Demo controls to inspect a generated brief.
          </p>
        </section>
      ) : (
        <article className="wc-card p-6 space-y-5">
          <div
            className="pb-4 flex flex-wrap items-start justify-between gap-3"
            style={{ borderBottom: '1px solid var(--wc-border)' }}
          >
            <div className="space-y-1 max-w-3xl min-w-0">
              <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                {BUSINESS_DAYS[selectedDay]?.chip} · {briefContent.authoredBy}
              </div>
              <h3 className="font-display text-[20px] font-medium leading-snug wc-wrap-anywhere">
                {briefContent.headline}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="wc-tile-green p-5 space-y-2.5 min-w-0">
              <div className="text-[13px] font-medium flex items-center gap-2" style={{ color: 'var(--wc-navy-muted)' }}>
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--wc-sage)' }} />
                <span>What completed cleanly</span>
              </div>
              <ul className="space-y-2 text-[15px] leading-relaxed list-disc pl-4 wc-wrap-anywhere">
                {briefContent.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>

            <div className="wc-tile-tan p-5 space-y-2.5 min-w-0">
              <div className="text-[13px] font-medium flex items-center gap-2" style={{ color: 'var(--wc-navy-muted)' }}>
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--wc-tan)' }} />
                <span>Needs human attention</span>
              </div>
              <ul className="space-y-2 text-[15px] leading-relaxed list-disc pl-4 wc-wrap-anywhere">
                {briefContent.attentionItems.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {briefContent.plantOrSegmentNotes.map((note) => (
              <div key={note.label} className="wc-tile-blue p-4 space-y-1 min-w-0">
                <div className="text-[15px] font-medium wc-wrap-anywhere">{note.label}</div>
                <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {note.note}
                </div>
              </div>
            ))}
          </div>
        </article>
      )}
    </div>
  );
};
