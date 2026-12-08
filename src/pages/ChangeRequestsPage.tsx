import React, { useMemo, useState } from 'react';
import { ArrowRight, Wrench } from 'lucide-react';
import { CHANGE_REQUESTS_INITIAL } from '../data/mockData';
import { ProcessScope } from '../types/console';

interface ChangeRequestsPageProps {
  processScope: ProcessScope;
  tourTargetId?: string;
}

const PIPELINE_STAGES: Array<{
  name: 'Approved' | 'In delivery' | 'Deployed' | 'Verified';
  desc: string;
}> = [
  { name: 'Approved', desc: 'Owner and Governance agree on limit or rule change.' },
  { name: 'In delivery', desc: 'Engineer implements and tests in staging.' },
  { name: 'Deployed', desc: 'Promoted to active digital employee configuration.' },
  { name: 'Verified', desc: 'Auditor confirms intact logs and expected output.' },
];

export const ChangeRequestsPage: React.FC<ChangeRequestsPageProps> = ({
  processScope,
  tourTargetId,
}) => {
  const [tab, setTab] = useState<'Open' | 'Finished'>('Open');

  const items = useMemo(
    () =>
      CHANGE_REQUESTS_INITIAL.filter(
        (cr) =>
          cr.status === tab && (processScope === 'all' || cr.process === processScope)
      ),
    [tab, processScope]
  );

  const highlightStyle =
    tourTargetId === 'changes-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="changes-region" style={highlightStyle} className="space-y-5">
      {/* How a change moves */}
      <section className="wc-card p-6 space-y-4">
        <div>
          <h2 className="font-display text-[20px] font-medium">How a change moves</h2>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
            No digital employee limit or rule changes silently. Every update passes through four visible gates.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PIPELINE_STAGES.map((stage, idx) => (
            <div key={stage.name} className="wc-tile-cream p-4 space-y-1.5 relative min-w-0">
              <div className="flex items-center justify-between text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                <span className="tabular-nums">Step {idx + 1}</span>
                {idx < PIPELINE_STAGES.length - 1 && <ArrowRight size={18} className="hidden lg:block shrink-0" />}
              </div>
              <div className="font-display text-[20px] font-medium wc-wrap-anywhere">{stage.name}</div>
              <p className="text-[15px] leading-relaxed wc-wrap-anywhere">{stage.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Open / Finished Tabs & Process-Scoped Table */}
      <section className="wc-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-[20px] font-medium">Change requests</h3>

          <div
            className="inline-flex p-1 wc-control gap-1"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
          >
            {(['Open', 'Finished'] as const).map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className="px-3.5 py-1.5 text-[13px] font-medium wc-control cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {items.length === 0 ? (
          <div
            className="p-8 text-center space-y-2 wc-control"
            style={{
              backgroundColor: 'transparent',
              border: '1px dashed var(--wc-border-dashed)',
            }}
          >
            <div
              className="inline-flex p-2.5 wc-control"
              style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-border)' }}
            >
              <Wrench size={18} />
            </div>
            <div className="font-display text-[20px] font-medium">
              No {tab.toLowerCase()} change requests
            </div>
            <p className="text-[15px] max-w-md mx-auto" style={{ color: 'var(--wc-navy-muted)' }}>
              No configuration updates match the selected tab and process scope.
            </p>
          </div>
        ) : (
          <div className="wc-table-wrap">
            <table className="wc-table">
              <thead>
                <tr>
                  <th className="py-2.5 pr-4 wc-sticky-col min-w-[110px]">ID</th>
                  <th className="py-2.5 pr-4 min-w-[240px]">Request</th>
                  <th className="py-2.5 pr-4 min-w-[130px]">Process</th>
                  <th className="py-2.5 pr-4 min-w-[120px]">Department</th>
                  <th className="py-2.5 pr-4 min-w-[150px]">Requested by</th>
                  <th className="py-2.5 pr-4 min-w-[110px]">Updated</th>
                  <th className="py-2.5 min-w-[140px] text-right">Stage</th>
                </tr>
              </thead>
              <tbody>
                {items.map((cr) => (
                  <tr key={cr.id}>
                    <td className="py-3.5 pr-4 font-medium tabular-nums wc-sticky-col min-w-[110px] whitespace-nowrap align-top">
                      {cr.id}
                    </td>
                    <td className="py-3.5 pr-4 align-top min-w-[240px] max-w-[340px]">
                      <div className="font-medium text-[15px] line-clamp-2" title={cr.title}>
                        {cr.title}
                      </div>
                      <div
                        className="text-[13px] mt-0.5 line-clamp-2"
                        style={{ color: 'var(--wc-navy-muted)' }}
                        title={cr.summary}
                      >
                        {cr.summary}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 min-w-[130px] whitespace-nowrap align-top">{cr.flow}</td>
                    <td className="py-3.5 pr-4 min-w-[120px] whitespace-nowrap align-top">{cr.department}</td>
                    <td className="py-3.5 pr-4 min-w-[150px] align-top">{cr.requestedBy}</td>
                    <td
                      className="py-3.5 pr-4 min-w-[110px] whitespace-nowrap tabular-nums align-top"
                      style={{ color: 'var(--wc-navy-muted)' }}
                    >
                      {cr.updatedAt}
                    </td>
                    <td className="py-3.5 min-w-[140px] text-right whitespace-nowrap align-top">
                      <span className={cr.stage === 'Verified' ? 'wc-badge' : 'wc-badge-data'}>
                        {cr.stage === 'Verified' && <span className="wc-dot wc-dot-sage" aria-hidden="true" />}
                        <span>{cr.stage}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
