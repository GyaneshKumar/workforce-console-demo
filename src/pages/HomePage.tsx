import React from 'react';
import { ArrowRight, Bot, CheckCircle2, Play, UserCheck } from 'lucide-react';
import {
  buildS2PSixMoves,
  CfoHomeView,
  DigitalEmployeeTodayItem,
  selectTopSixEmployees,
} from '../components/CfoHomeView';
import { SOURCE_TO_PAY_ROSTER } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import { employeeListsFor } from '../domain/switchOn';
import { OperationalCase, PersonProfile, RouteId } from '../types/console';
import { formatProcessLabel } from '../utils/format';
import { caseFilterCounts, timeLeftLine } from '../data/s2pCases';
import { decisionRowLine, homeCountsFor, notRunningNames, s2pStepCounts, waitingOn, type NotRunningInput } from '../data/cfoData';
import { S2P_STORY } from '../data/s2pStory';
import { holdsRole } from '../access/can';
import { personLineFor } from '../utils/personLine';
import { demoDayChip } from '../utils/demoClock';
import { casesVisibleTo } from '../utils/visibleCases';

interface HomePageProps {
  currentUser: PersonProfile;
  businessDay: number;
  cycleRan: boolean;
  emergencyStop: boolean;
  cases: OperationalCase[];
  tourTargetId?: string;
  onRunCycle: () => void;
  onNavigate: (route: RouteId) => void;
  onOpenCase: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
  /** Access spec section 14.3: digital employees that may not run now (disabled, or paused since), or run in "proposes only" since a resume. */
  notRunningEmployees?: NotRunningInput;
}

export const HomePage: React.FC<HomePageProps> = ({
  currentUser,
  businessDay,
  cycleRan,
  emergencyStop,
  cases,
  tourTargetId,
  onRunCycle,
  onNavigate,
  onOpenCase,
  onOpenEmployeeProfile,
  notRunningEmployees = [],
}) => {
  const firstName = currentUser.name.split(' ')[0];

  // Access spec section 14.3: one disabled for the organisation, or paused since, is not working today.
  const offNames = notRunningNames(notRunningEmployees);
  const scopedEmployees = employeeListsFor(cases).live.filter((e) => !offNames.includes(e.name));
  // QA item 1: one source for the totals and the stage strip.
  const stepCounts = s2pStepCounts(cases, notRunningEmployees);
  const scopedCases = cases.filter((c) => c.process === 'source-to-pay');

  // Same selectors as Inbox (the toDecide queue) and Cases (the cases the person may see), so
  // "Waiting for you" is the Inbox and the two tiles add up to the Cases "Needs a person" count.
  const counts = homeCountsFor(currentUser, cases, 'others');
  const needsYouList = counts.forYou;
  const waitingWithOthers = counts.withOthers;
  const headline = counts.headline;
  const visibleCases = casesVisibleTo(currentUser, scopedCases, 'source-to-pay');
  const resolvedThisWeek = caseFilterCounts(visibleCases).resolved;
  const matchedTile = S2P_STORY.homeTiles.matched;
  const topSixEmployees = selectTopSixEmployees(scopedEmployees);

  const s2pSixMoves = buildS2PSixMoves(cycleRan, true, cases, notRunningEmployees);
  if (holdsRole(currentUser, 'cfo')) {
    return (
      <CfoHomeView
        currentUser={currentUser}
        emergencyStop={emergencyStop}
        cases={cases}
        tourTargetId={tourTargetId}
        onNavigate={onNavigate}
        onOpenCase={onOpenCase}
        onOpenEmployeeProfile={onOpenEmployeeProfile}
        notRunningEmployees={notRunningEmployees}
      />
    );
  }

  const highlightStyle = (id: string) =>
    tourTargetId === id
      ? {
          outline: '3px solid var(--wc-primary)',
          outlineOffset: '4px',
        }
      : undefined;

  return (
    <div className="space-y-5">
      {/* Greeting & Run cycle card */}
      <section
        id="home-cycle-header"
        style={highlightStyle('home-cycle-header')}
        className="wc-card p-6 flex flex-wrap items-center justify-between gap-5"
      >
        <div className="space-y-1 min-w-0 flex-1">
          <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {demoDayChip(businessDay)} · {personLineFor(currentUser)}
          </div>
          <h1 className="font-display text-[28px] font-medium leading-tight wc-wrap-anywhere">
            Good morning, {firstName}
          </h1>
          <p className="text-[15px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {emergencyStop ? 'Digital employees are paused under Governance emergency stop.' : headline}
          </p>
        </div>

        <button
          type="button"
          onClick={onRunCycle}
          disabled={cycleRan || emergencyStop}
          className="inline-flex items-center gap-2 px-5 py-3 text-[15px] font-medium wc-btn-primary transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          {cycleRan ? <CheckCircle2 size={18} /> : <Play size={18} />}
          <span>{cycleRan ? "Today's cycle ran" : "Run today's cycle"}</span>
        </button>
      </section>

      {/* Source to Pay stage strip */}
      <section
        id="home-stage-strips"
        style={highlightStyle('home-stage-strips')}
        className="grid grid-cols-1 gap-5"
      >
        {/* Source to Pay Card */}
        <div className="wc-card p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">Source to Pay</h3>
              <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                Norvik Technologies · 6 stages, {stepCounts.total} steps ({stepCounts.live} live)
              </p>
              {stepCounts.notRunningLine && (
                <p className="text-[13px] mt-0.5 font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-accent-ink)' }} data-home-not-running>
                  {stepCounts.notRunningLine}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('s2p-flow')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0"
            >
              <span>Open flow</span>
              <ArrowRight size={18} />
            </button>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
          >
            {s2pSixMoves.map((move) => (
              <div
                key={move.name}
                className="p-3 space-y-1 wc-tile-cream min-w-0"
                style={
                  !move.live
                    ? {
                        borderStyle: 'dashed',
                        borderColor: 'var(--wc-border-dashed)',
                      }
                    : undefined
                }
              >
                <div className="text-[12px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                  Stage {move.stageNumber}
                </div>
                <div className="text-[15px] font-medium leading-snug">{move.name}</div>
                <div
                  className="text-[12px] font-medium pt-0.5 flex items-center gap-1.5"
                  style={{ color: 'var(--wc-navy-muted)' }}
                >
                  {move.live && <span className="wc-dot wc-dot-sage" />}
                  <span>{move.status}</span>
                </div>
                {move.notRunning.map((t) => (
                  <span key={t} className="wc-chip wc-chip-amber" style={{ whiteSpace: 'normal', height: 'auto', maxWidth: '100%' }} data-stage-not-running>
                    {t}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Four tiles: what waits for this person, what waits with others, this week's figures */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Waiting for you
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">{needsYouList.length}</div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {needsYouList.length === 1 ? 'decision' : 'decisions'} in your Inbox
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Waiting with others
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">{waitingWithOthers.length}</div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {waitingWithOthers.length === 1 ? 'decision' : 'decisions'} other people hold
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Resolved cases
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">{resolvedThisWeek}</div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            this week
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            {matchedTile.label.charAt(0).toUpperCase() + matchedTile.label.slice(1)}
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">{matchedTile.value}</div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {matchedTile.period} · {matchedTile.note}
          </div>
        </div>
      </section>

      {/* Bottom 3-region grid: Needs you, Waiting for people, Digital employees today */}
      <section
        id="home-columns"
        style={highlightStyle('home-columns')}
        className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch"
      >
        {/* Left 2 columns: Needs you & Waiting for people */}
        <div className="lg:col-span-2 flex flex-col gap-5">
          {/* Needs you */}
          <div className="wc-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[20px] font-medium">Needs you</h3>
              <button
                type="button"
                onClick={() => onNavigate('inbox')}
                className="text-[13px] font-medium underline underline-offset-4 cursor-pointer"
                style={{ color: 'var(--wc-navy)' }}
              >
                Open inbox
              </button>
            </div>

            {needsYouList.length === 0 ? (
              <div
                className="p-4 text-[15px] wc-control"
                style={{
                  backgroundColor: 'transparent',
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                Nothing is waiting specifically for {currentUser.name} right now.
              </div>
            ) : (
              <div className="space-y-3">
                {needsYouList.map((item) => (
                  <div
                    key={item.id}
                    className="wc-tile-tan p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        {item.id} · {formatProcessLabel(item.flowId)} · {item.scope}
                      </div>
                      <div className="text-[15px] font-medium wc-wrap-anywhere">{item.title}</div>
                      <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        {decisionRowLine(item, PEOPLE)}
                        {timeLeftLine(item) && ` · ${timeLeftLine(item)}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCase(item.id)}
                      className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0"
                    >
                      Open case
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Waiting for people */}
          <div className="wc-card p-5 sm:p-6 space-y-4 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-[20px] font-medium">Waiting for people</h3>
              <span className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                {waitingWithOthers.length} pending
              </span>
            </div>

            {waitingWithOthers.length === 0 ? (
              <div
                className="p-4 text-[15px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                No operational cases are waiting on colleagues right now.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
                {waitingWithOthers.map((item) => (
                  <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium wc-wrap-anywhere">{item.title}</div>
                      <div className="text-[13px] mt-0.5 flex items-start gap-2" style={{ color: 'var(--wc-navy-muted)' }}>
                        <UserCheck size={16} className="shrink-0 mt-0.5" />
                        <span className="wc-wrap-anywhere">
                          Waiting on {waitingOn(item, PEOPLE)} · Sent by{' '}
                          {item.digitalEmployee ? (
                            <button
                              type="button"
                              onClick={() => onOpenEmployeeProfile(item.digitalEmployee)}
                              className="font-medium underline underline-offset-4 cursor-pointer"
                              style={{ color: 'var(--wc-navy)' }}
                            >
                              {item.digitalEmployee}
                            </button>
                          ) : (
                            <span className="font-medium" style={{ color: 'var(--wc-navy)' }}>{item.raisedByLabel}</span>
                          )}
                        </span>
                      </div>
                    </div>
                    <span className="wc-badge shrink-0">
                      <span className="wc-dot wc-dot-tan" />
                      <span>Needs a person</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Digital employees today (capped to 6 most relevant) */}
        <aside className="wc-card p-5 sm:p-6 flex flex-col justify-between gap-3.5 min-w-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[20px] font-medium">Digital employees today</h3>
              <Bot size={18} className="shrink-0" />
            </div>
            <p className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
              Active workforce for Norvik Source to Pay.
            </p>

            <div className="space-y-2">
              {topSixEmployees.map((emp) => {
                const runs = cycleRan ? emp.runsTodayAfterCycle : emp.runsTodayBase;
                return (
                  <DigitalEmployeeTodayItem
                    key={emp.id}
                    emp={emp}
                    runs={runs}
                    emergencyStop={emergencyStop}
                    onClick={() => onOpenEmployeeProfile(emp.profileId ?? emp.name)}
                  />
                );
              })}
            </div>
          </div>

          <div className="pt-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
            <button
              type="button"
              onClick={() => onNavigate('directory')}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium underline underline-offset-4 cursor-pointer"
              style={{ color: 'var(--wc-navy)' }}
            >
              <span>See all {SOURCE_TO_PAY_ROSTER.length} in the directory</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </aside>
      </section>
    </div>
  );
};
