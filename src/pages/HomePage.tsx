import React from 'react';
import { ArrowRight, Bot, CheckCircle2, Play, UserCheck } from 'lucide-react';
import {
  buildS2PSixMoves,
  CfoHomeView,
  DigitalEmployeeTodayItem,
  selectTopSixEmployees,
} from '../components/CfoHomeView';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import { BUSINESS_DAYS, FLOWS } from '../data/mockData';
import { DemoFaults, InboxDecision, OperationalCase, PersonProfile, ProcessScope, RouteId } from '../types/console';
import { formatProcessLabel } from '../utils/format';
import { getDecisionsForUser } from '../utils/inboxDecisions';

interface HomePageProps {
  currentUser: PersonProfile;
  businessDay: number;
  cycleRan: boolean;
  emergencyStop: boolean;
  faults: DemoFaults;
  cases: OperationalCase[];
  decisions: InboxDecision[];
  dutyDecisionOutcome: 'pending' | 'approved' | 'rejected';
  processScope: ProcessScope;
  limitsChangedCount?: number;
  tourTargetId?: string;
  onRunCycle: () => void;
  onNavigate: (route: RouteId) => void;
  onOpenCaseModal: (caseId: string) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  currentUser,
  businessDay,
  cycleRan,
  emergencyStop,
  faults,
  cases,
  decisions,
  dutyDecisionOutcome,
  processScope,
  limitsChangedCount = 2,
  tourTargetId,
  onRunCycle,
  onNavigate,
  onOpenCaseModal,
  onOpenEmployeeProfile,
}) => {
  const firstName = currentUser.name.split(' ')[0];
  const dayMeta = BUSINESS_DAYS[businessDay] ?? BUSINESS_DAYS[1];

  const showInventory = processScope === 'all' || processScope === 'inventory';
  const showS2P = processScope === 'all' || processScope === 'source-to-pay';
  const showTC = processScope === 'all' || processScope === 'trade-compliance';

  const rawScopedEmployees = [
    ...(showInventory ? FLOWS.inventory.activeEmployees : []),
    ...(showS2P ? FLOWS['source-to-pay'].activeEmployees : []),
    ...(showTC ? FLOWS['trade-compliance'].activeEmployees : []),
  ];
  const scopedEmployees = Array.from(
    new Map(rawScopedEmployees.map((emp) => [emp.id, emp])).values()
  );

  const scopedCases = cases.filter((c) =>
    processScope === 'all' ? true : c.process === processScope
  );

  const openCases = scopedCases.filter((c) => c.status !== 'Resolved');
  const waitingForPerson = scopedCases.filter((c) => c.status === 'Needs a person');
  const resolvedWithoutPerson = scopedEmployees.reduce(
    (sum, emp) =>
      sum + (cycleRan ? emp.releasedWithoutPersonAfterCycle : emp.runsTodayBase),
    0
  );
  const needsYouList = getDecisionsForUser({
    currentUser,
    cycleRan,
    cases,
    processScope,
  });
  const topSixEmployees = selectTopSixEmployees(scopedEmployees);

  const inventoryStages = FLOWS.inventory.stages.map((s) => ({
    name: s.name,
    status:
      faults.dataFeedDelay && s.index === 1
        ? 'Feed delay'
        : cycleRan
          ? 'Completed'
          : 'Active baseline',
  }));

  const s2pSixMoves = buildS2PSixMoves(cycleRan, true);
  const tcFourStages = FLOWS['trade-compliance'].stages.map((s) => ({
    name: s.name,
    live: s.index === 2 || s.index === 3,
    status:
      s.index === 2
        ? cycleRan
          ? '2.2 & 2.3 live · 37 screened'
          : '2.2 & 2.3 live'
        : s.index === 3
          ? cycleRan
            ? '3.2 live · 1 duty hold'
            : '3.2 live'
          : 'Designed',
  }));

  if (currentUser.id === 'elena-marsh' || currentUser.role.toLowerCase() === 'cfo') {
    return (
      <CfoHomeView
        currentUser={currentUser}
        businessDay={businessDay}
        cycleRan={cycleRan}
        emergencyStop={emergencyStop}
        faults={faults}
        cases={cases}
        decisions={decisions}
        dutyDecisionOutcome={dutyDecisionOutcome}
        processScope={processScope}
        scopedEmployees={scopedEmployees}
        limitsChangedCount={limitsChangedCount}
        tourTargetId={tourTargetId}
        onRunCycle={onRunCycle}
        onNavigate={onNavigate}
        onOpenCaseModal={onOpenCaseModal}
        onOpenEmployeeProfile={onOpenEmployeeProfile}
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
            {dayMeta.chip} · {currentUser.scope}
          </div>
          <h2 className="font-display text-[28px] font-medium leading-tight wc-wrap-anywhere">
            Good morning, {firstName}
          </h2>
          <p className="text-[15px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            {emergencyStop
              ? 'Digital employees are paused under Governance emergency stop.'
              : cycleRan
                ? 'Today’s operational cycle has run. Review items waiting for people below.'
                : 'Today’s cycle has not started yet. Run the cycle to let digital employees check positions and prepare proposals.'}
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

      {/* Four-stage strip per selected process flow */}
      <section
        id="home-stage-strips"
        style={highlightStyle('home-stage-strips')}
        className={`grid grid-cols-1 ${processScope === 'all' ? 'xl:grid-cols-2' : ''} gap-5`}
      >
        {/* Inventory Card */}
        {showInventory && (
          <div className="wc-card p-6 space-y-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">Inventory</h3>
                <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  Inventory asset management · Plant North, Plant Central, Plant South
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inventory-flow')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0"
              >
                <span>Open flow</span>
                <ArrowRight size={18} />
              </button>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                processScope === 'inventory' ? 'lg:grid-cols-4' : ''
              } gap-3`}
            >
              {inventoryStages.map((stage, i) => {
                const isFault = stage.status === 'Feed delay';
                return (
                  <div
                    key={stage.name}
                    className="p-3.5 space-y-1 wc-tile-green min-w-0"
                  >
                    <div className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                      Stage {i + 1}
                    </div>
                    <div className="text-[15px] font-medium leading-snug wc-wrap-anywhere">{stage.name}</div>
                    <div
                      className="text-[13px] font-medium pt-1 flex items-center gap-1.5"
                      style={{ color: 'var(--wc-navy-muted)' }}
                    >
                      <span
                        className="wc-dot"
                        style={{
                          backgroundColor: isFault ? 'var(--wc-brick)' : 'var(--wc-sage)',
                        }}
                      />
                      <span className="wc-wrap-anywhere">{stage.status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Source to Pay Card */}
        {showS2P && (
          <div className="wc-card p-6 space-y-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">Source to Pay</h3>
                <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  Norvik Technologies · 6 moves, 16 steps (2.7 &amp; 6.1 live)
                </p>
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
              className={`grid grid-cols-2 sm:grid-cols-3 ${
                processScope === 'source-to-pay' ? 'lg:grid-cols-6' : ''
              } gap-2.5`}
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
                    Move {move.moveNumber}
                  </div>
                  <div className="text-[15px] font-medium leading-snug">{move.name}</div>
                  <div
                    className="text-[12px] font-medium pt-0.5 flex items-center gap-1.5"
                    style={{ color: 'var(--wc-navy-muted)' }}
                  >
                    {move.live && <span className="wc-dot wc-dot-sage" />}
                    <span>{move.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Trade compliance Card */}
        {showTC && (
          <div className={`wc-card p-6 space-y-4 min-w-0 ${processScope === 'all' ? 'xl:col-span-2' : ''}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">Trade compliance</h3>
                <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  Norvik Technologies · 4 stages, 11 steps (2.2, 2.3 &amp; 3.2 live)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tc-flow')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0"
              >
                <span>Open flow</span>
                <ArrowRight size={18} />
              </button>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                processScope === 'trade-compliance' ? 'lg:grid-cols-4' : 'lg:grid-cols-4'
              } gap-3`}
            >
              {tcFourStages.map((stage, i) => (
                <div
                  key={stage.name}
                  className="p-3.5 space-y-1 wc-tile-cream min-w-0"
                  style={
                    !stage.live
                      ? {
                          borderStyle: 'dashed',
                          borderColor: 'var(--wc-border-dashed)',
                        }
                      : undefined
                  }
                >
                  <div className="text-[12px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                    Stage {i + 1}
                  </div>
                  <div className="text-[15px] font-medium leading-snug">{stage.name}</div>
                  <div
                    className="text-[12px] font-medium pt-0.5 flex items-center gap-1.5"
                    style={{ color: 'var(--wc-navy-muted)' }}
                  >
                    {stage.live && <span className="wc-dot wc-dot-sage" />}
                    <span className="wc-wrap-anywhere">{stage.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Four KPI Tiles — neutral white with hairline borders */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Open cases
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {openCases.length}
          </div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {processScope === 'all'
              ? 'Across all flows'
              : `Across ${formatProcessLabel(processScope)}`}
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Resolved without a person
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {resolvedWithoutPerson}
          </div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            Released within policy limits
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Waiting for a person
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {waitingForPerson.length}
          </div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            Escalated for human judgment
          </div>
        </div>

        <div className="wc-card p-6 space-y-1.5">
          <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
            Digital employees
          </div>
          <div className="font-display text-4xl font-medium tabular-nums">
            {scopedEmployees.length}
          </div>
          <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {processScope === 'all'
              ? '5 Inventory · 2 Source to Pay · 1 Shared'
              : processScope === 'inventory'
                ? 'Inventory workforce'
                : processScope === 'source-to-pay'
                  ? 'Norvik Source to Pay'
                  : 'Norvik Trade compliance'}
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
                        {item.proposedAction}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCaseModal(item.id)}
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
                {waitingForPerson.length} pending
              </span>
            </div>

            {waitingForPerson.length === 0 ? (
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
                {waitingForPerson.map((item) => (
                  <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium wc-wrap-anywhere">{item.title}</div>
                      <div className="text-[13px] mt-0.5 flex items-start gap-2" style={{ color: 'var(--wc-navy-muted)' }}>
                        <UserCheck size={16} className="shrink-0 mt-0.5" />
                        <span className="wc-wrap-anywhere">
                          Waiting on {item.assignedTo} · Sent by{' '}
                          <button
                            type="button"
                            onClick={() => onOpenEmployeeProfile(item.digitalEmployee)}
                            className="font-medium underline underline-offset-4 cursor-pointer"
                            style={{ color: 'var(--wc-navy)' }}
                          >
                            {item.digitalEmployee}
                          </button>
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
              {processScope === 'all'
                ? 'Active workforce across Inventory, Source to Pay, and Trade compliance.'
                : processScope === 'inventory'
                  ? 'Active workforce for Inventory.'
                  : processScope === 'source-to-pay'
                    ? 'Active workforce for Norvik Source to Pay.'
                    : 'Active workforce for Norvik Trade compliance.'}
            </p>

            <div className="space-y-2">
              {topSixEmployees.map((emp) => {
                const runs = cycleRan ? emp.runsTodayAfterCycle : emp.runsTodayBase;
                const isDepotFault = faults.depotRunFailure && emp.id === 'emp-depot';
                return (
                  <DigitalEmployeeTodayItem
                    key={emp.id}
                    emp={emp}
                    runs={runs}
                    emergencyStop={emergencyStop}
                    isDepotFault={isDepotFault}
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
              <span>See all {DIGITAL_EMPLOYEES_ROSTER.length} in the directory</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </aside>
      </section>
    </div>
  );
};
