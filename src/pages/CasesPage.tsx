import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FolderKanban, ShieldCheck } from 'lucide-react';
import { FLOWS } from '../data/mockData';
import { CaseStatus, FlowId, OperationalCase } from '../types/console';

interface CasesPageProps {
  flowId: FlowId;
  cycleRan: boolean;
  cases: OperationalCase[];
  tourTargetId?: string;
  onResolveCase: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

const STATUS_FILTERS: Array<'Needs a person' | 'In progress' | 'Resolved' | 'All'> = [
  'Needs a person',
  'In progress',
  'Resolved',
  'All',
];

export const CasesPage: React.FC<CasesPageProps> = ({
  flowId,
  cycleRan,
  cases,
  tourTargetId,
  onResolveCase,
  onOpenEmployeeProfile,
}) => {
  const flow = FLOWS[flowId];
  const [statusFilter, setStatusFilter] = useState<CaseStatus | 'All'>('All');
  const [scopeFilter, setScopeFilter] = useState<string>(flow.scopes[0]);
  const [typeFilter, setTypeFilter] = useState<string>(flow.caseTypes[0]);

  useEffect(() => {
    setStatusFilter('All');
    setScopeFilter(flow.scopes[0]);
    setTypeFilter(flow.caseTypes[0]);
  }, [flowId, flow.scopes, flow.caseTypes]);

  useEffect(() => {
    if (tourTargetId?.startsWith('tour-case-')) {
      setStatusFilter('All');
      setScopeFilter(flow.scopes[0]);
      setTypeFilter(flow.caseTypes[0]);
    }
  }, [tourTargetId, flow.scopes, flow.caseTypes]);

  const flowCases = useMemo(() => {
    const severityOrder = { High: 0, Medium: 1, Low: 2 };
    return cases
      .filter((c) => c.flowId === flowId)
      .filter((c) => (statusFilter === 'All' ? true : c.status === statusFilter))
      .filter((c) => (scopeFilter === flow.scopes[0] ? true : c.scope === scopeFilter))
      .filter((c) => (typeFilter === flow.caseTypes[0] ? true : c.type === typeFilter))
      .sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  }, [cases, flowId, statusFilter, scopeFilter, typeFilter, flow.scopes, flow.caseTypes]);

  const highlightStyle =
    tourTargetId === 'cases-region'
      ? { outline: '3px solid var(--wc-navy)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="cases-region" style={highlightStyle} className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      {/* Main Column */}
      <div className="xl:col-span-2 space-y-5 min-w-0">
        <section className="wc-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[28px] font-medium leading-tight wc-wrap-anywhere">
                Every case, worst first
              </h2>
              <p className="text-[13px] mt-1 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                {flow.name} exceptions sorted by severity and operational impact.
              </p>
            </div>
            <span className="text-[13px] font-medium tabular-nums shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
              {flowCases.length} shown
            </span>
          </div>

          {/* Filter Chips + Scope & Type dropdowns */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((f) => {
                const active = statusFilter === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStatusFilter(f)}
                    className="px-3.5 py-2 text-[13px] font-medium wc-control cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--wc-navy)' : 'transparent',
                      color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                      border: active ? '1px solid var(--wc-navy)' : '1px solid var(--wc-border)',
                    }}
                  >
                    {f}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 max-w-full min-w-0">
              <label className="text-[13px] flex items-center gap-1.5 max-w-full min-w-0">
                <span className="font-medium shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                  Scope
                </span>
                <select
                  value={scopeFilter}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="px-3 py-2 text-[13px] font-medium wc-control max-w-full min-w-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  {flow.scopes.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[13px] flex items-center gap-1.5 max-w-full min-w-0">
                <span className="font-medium shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                  Type
                </span>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-3 py-2 text-[13px] font-medium wc-control max-w-full min-w-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  {flow.caseTypes.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Empty or Populated Cases List */}
          {flowCases.length === 0 ? (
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
                <FolderKanban size={18} />
              </div>
              <div className="font-display text-[20px] font-medium">
                No matching cases
              </div>
              <p className="text-[15px] max-w-md mx-auto" style={{ color: 'var(--wc-navy-muted)' }}>
                Try widening your status, scope, or type filters to see other cases in this flow.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {flowCases.map((c) => {
                const needsPerson = c.status === 'Needs a person';
                const resolved = c.status === 'Resolved';
                return (
                  <article
                    key={c.id}
                    data-tour={`tour-case-${c.id}`}
                    className="p-4 sm:p-5 space-y-3 wc-tile-cream min-w-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[13px] font-medium tabular-nums wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        {c.id} · {c.scope} · {c.type} · Updated {c.updatedAt}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="wc-badge">
                          {c.severity === 'High' && <span className="wc-dot wc-dot-brick" />}
                          {c.severity === 'Medium' && <span className="wc-dot wc-dot-tan" />}
                          <span style={{ color: 'var(--wc-navy)' }}>
                            {c.severity} severity
                          </span>
                        </span>
                        <span className="wc-badge">
                          <span
                            className="wc-dot"
                            style={{
                              backgroundColor: needsPerson
                                ? 'var(--wc-tan)'
                                : resolved
                                  ? 'var(--wc-sage)'
                                  : 'var(--wc-navy)',
                            }}
                          />
                          <span>{c.status}</span>
                        </span>
                      </div>
                    </div>

                    <div className="font-display text-[20px] font-medium wc-wrap-anywhere">{c.title}</div>
                    <p className="text-[15px] leading-relaxed wc-wrap-anywhere">{c.summary}</p>

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        Raised by{' '}
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeProfile(c.digitalEmployee)}
                          className="font-medium underline underline-offset-4 cursor-pointer"
                          style={{ color: 'var(--wc-navy)' }}
                        >
                          {c.digitalEmployee}
                        </button>{' '}
                        · Assigned to <span className="font-medium">{c.assignedTo}</span>
                      </div>
                      {!resolved ? (
                        <button
                          type="button"
                          onClick={() => onResolveCase(c.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer shrink-0"
                        >
                          <CheckCircle2 size={18} />
                          <span>Approve &amp; resolve</span>
                        </button>
                      ) : (
                        <span className="wc-badge shrink-0">
                          <span className="wc-dot wc-dot-sage" />
                          <span>Resolved</span>
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right Panel: What you can see and do */}
      <aside className="space-y-5 min-w-0">
        <div className="wc-card p-6 space-y-4 min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="shrink-0" />
            <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">What you can see and do</h3>
          </div>
          <ul className="space-y-2.5">
            {flow.whatYouCanSeeAndDo.map((point) => (
              <li key={point} className="wc-tile-blue p-4 text-[15px] leading-relaxed min-w-0 wc-wrap-anywhere">
                {point}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
};
