import React, { useState } from 'react';
import { CheckCircle2, Inbox as InboxIcon, ShieldCheck } from 'lucide-react';
import { HANDLED_WITHOUT_YOU_TODAY } from '../data/mockData';
import {
  FlowId,
  InboxDecision,
  OperationalCase,
  PersonProfile,
  ProcessScope,
  RouteId,
} from '../types/console';
import { formatProcessLabel, pluralize } from '../utils/format';
import { getDecisionsForUser } from '../utils/inboxDecisions';

interface InboxPageProps {
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
  decisions: InboxDecision[];
  processScope: ProcessScope;
  tourTargetId?: string;
  onNavigate: (route: RouteId) => void;
  onOpenCaseModal: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

const ProcessBadge: React.FC<{ process: FlowId }> = ({ process }) => {
  return (
    <span className="wc-badge-data shrink-0">
      {formatProcessLabel(process)}
    </span>
  );
};

export const InboxPage: React.FC<InboxPageProps> = ({
  currentUser,
  cycleRan,
  cases,
  decisions,
  processScope,
  tourTargetId,
  onNavigate,
  onOpenCaseModal,
  onOpenEmployeeProfile,
}) => {
  const [tab, setTab] = useState<'Today' | 'Earlier'>('Today');

  const baseNeedsCurrentUser = getDecisionsForUser({
    currentUser,
    cycleRan,
    cases,
    processScope,
  });

  const isTourDutyStep = tourTargetId === 'tour-inbox-duty-decision';
  const dutyDecisionCase = cases.find((c) => c.id === 'S2P-6105');
  const needsCurrentUser =
    isTourDutyStep &&
    dutyDecisionCase &&
    !baseNeedsCurrentUser.some((c) => c.id === dutyDecisionCase.id)
      ? [dutyDecisionCase, ...baseNeedsCurrentUser]
      : baseNeedsCurrentUser;

  const filteredDecisions = decisions.filter(
    (d) => d.period === tab && (processScope === 'all' || d.process === processScope)
  );

  const handledItems = HANDLED_WITHOUT_YOU_TODAY.filter((item) =>
    processScope === 'all' ? true : item.process === processScope
  );

  return (
    <div id="inbox-main" className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      {/* Main Column */}
      <div className="xl:col-span-2 space-y-5">
        {/* Primary Inbox Headline / Queue */}
        <section className="wc-card p-6 space-y-4">
          {needsCurrentUser.length === 0 ? (
            <div className="py-5 flex flex-col items-start gap-2.5">
              <div
                className="w-10 h-10 wc-control flex items-center justify-center"
                style={{
                  backgroundColor: 'transparent',
                  border: '1px solid var(--wc-border)',
                  color: 'var(--wc-navy)',
                }}
              >
                <InboxIcon size={18} />
              </div>
              <h2 className="font-display text-[28px] font-medium leading-tight">
                Nothing needs you right now
              </h2>
              <p className="text-[15px] max-w-xl" style={{ color: 'var(--wc-navy-muted)' }}>
                All items within {currentUser.name}&apos;s scope were handled within digital limits or routed to another specialist.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-[28px] font-medium wc-wrap-anywhere">
                  {pluralize(needsCurrentUser.length, 'item')} {needsCurrentUser.length === 1 ? 'needs' : 'need'} your decision
                </h2>
                <span className="wc-badge shrink-0">
                  <span className="wc-dot wc-dot-tan" />
                  <span>Needs a person</span>
                </span>
              </div>
              <div className="space-y-3">
                {needsCurrentUser.map((item) => (
                  <div
                    key={item.id}
                    data-tour={item.id === 'S2P-6105' ? 'tour-inbox-duty-decision' : undefined}
                    className="wc-tile-tan p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                        <ProcessBadge process={item.process} />
                        <span className="wc-wrap-anywhere">
                          {item.id} · {item.scope}
                        </span>
                      </div>
                      <div className="text-[15px] font-medium wc-wrap-anywhere">{item.title}</div>
                      <p
                        className="text-[14px] leading-snug line-clamp-2 wc-wrap-anywhere"
                        style={{ color: 'var(--wc-navy-muted)' }}
                        title={`${item.summary} ${item.proposedAction}`}
                      >
                        {item.summary}
                      </p>
                      <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        Raised by{' '}
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeProfile(item.digitalEmployee)}
                          className="font-medium underline underline-offset-4 cursor-pointer"
                          style={{ color: 'var(--wc-navy)' }}
                        >
                          {item.digitalEmployee}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCaseModal(item.id)}
                      className="px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer shrink-0"
                    >
                      Open case
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Decided today with Today/Earlier tabs */}
        <section className="wc-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-[20px] font-medium">Decided today</h3>
            <div
              className="inline-flex p-1 wc-control gap-1"
              style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
            >
              {(['Today', 'Earlier'] as const).map((t) => {
                const active = tab === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className="px-3.5 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors"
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

          {filteredDecisions.length === 0 ? (
            <div
              className="p-4 text-[15px] wc-control"
              style={{
                backgroundColor: 'transparent',
                border: '1px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
              }}
            >
              No human decisions recorded for {tab.toLowerCase()} in this scope yet.
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
              {filteredDecisions.map((dec) => (
                <div key={dec.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                      <ProcessBadge process={dec.process} />
                      <span>{dec.timestamp}</span>
                    </div>
                    <div className="text-[15px] font-medium wc-wrap-anywhere">{dec.caseTitle}</div>
                    <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      {dec.decidedBy}: {dec.outcome}
                    </div>
                  </div>
                  <span className="wc-badge shrink-0">
                    <span className="wc-dot wc-dot-sage" />
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>Recorded</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Side Panels */}
      <aside className="space-y-5 min-w-0">
        <div className="wc-card p-5 sm:p-6 space-y-3 min-w-0">
          <h3 className="font-display text-[20px] font-medium">Handled without you today</h3>
          <ul className="space-y-2.5 text-[15px]">
            {handledItems.map((item) => (
              <li key={item.id} className="wc-tile-green p-4 space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium flex items-center gap-2 min-w-0">
                    <span className="wc-dot wc-dot-sage" />
                    <span className="wc-wrap-anywhere">{item.title}</span>
                  </div>
                  <ProcessBadge process={item.process} />
                </div>
                <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {item.detail}
                </div>
                {item.examplesRoute && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.examplesRoute!)}
                      className="text-[13px] font-medium underline underline-offset-4 cursor-pointer"
                      style={{ color: 'var(--wc-navy)' }}
                    >
                      See examples
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="wc-card p-5 sm:p-6 space-y-3 min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="shrink-0" />
            <h3 className="font-display text-[20px] font-medium">What reaches your inbox</h3>
          </div>
          <ul className="space-y-2.5 text-[15px] leading-relaxed" style={{ color: 'var(--wc-navy-muted)' }}>
            {(processScope === 'all' || processScope === 'inventory') && (
              <>
                <li className="wc-tile-blue p-4 space-y-1.5 min-w-0" style={{ color: 'var(--wc-navy)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium wc-wrap-anywhere">Over-limit proposals</span>
                    <ProcessBadge process="inventory" />
                  </div>
                  <div className="wc-wrap-anywhere">Replenishment POs above $4,000 or orders breaching daily spend caps.</div>
                </li>
                <li className="wc-tile-blue p-4 space-y-1.5 min-w-0" style={{ color: 'var(--wc-navy)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium wc-wrap-anywhere">Trusted position holds</span>
                    <ProcessBadge process="inventory" />
                  </div>
                  <div className="wc-wrap-anywhere">Negative bin counts, unit mismatches, lot origin conflicts, or stale plant feeds flagged by the Inventory data quality analyst.</div>
                </li>
              </>
            )}
            {(processScope === 'all' || processScope === 'source-to-pay') && (
              <li className="wc-tile-blue p-4 space-y-1.5 min-w-0" style={{ color: 'var(--wc-navy)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium wc-wrap-anywhere">Norvik compliance holds</span>
                  <ProcessBadge process="source-to-pay" />
                </div>
                <div className="wc-wrap-anywhere">Source 2.7 bank/origin holds and Pay 6.1 four-way match / duty variances above $25 / 1%.</div>
              </li>
            )}
            {(processScope === 'all' || processScope === 'trade-compliance') && (
              <li className="wc-tile-blue p-4 space-y-1.5 min-w-0" style={{ color: 'var(--wc-navy)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium wc-wrap-anywhere">Trade compliance holds</span>
                  <ProcessBadge process="trade-compliance" />
                </div>
                <div className="wc-wrap-anywhere">Broker corrections above $1,000, HTS classification changes, and restricted-party or 50% rule hits.</div>
              </li>
            )}
          </ul>
        </div>
      </aside>
    </div>
  );
};
