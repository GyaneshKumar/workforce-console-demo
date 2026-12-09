import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ROLES_BY_ID } from '../../data/access/roles';
import { money } from '../../data/s2pStory';
import {
  catalogueEntry,
  setupDayLabel,
  FIRST_CYCLE_AT,
  firstCycleFigures,
  firstCycleSummary,
  firstDayCases,
  FIRST_DAY_CASE,
  personName,
  POLICY_APPROVED_AT,
  SetupState,
} from '../../data/setupData';
import { ChipDot, SETUP_BUTTON } from './SetupStageHeader';
import { muted } from './SetupCaseParts';
import type { OperationalCase } from '../../types/console';
import { timeLeftHours, timeLeftWords } from '../../data/s2pCases';
import { waitingOnLabel } from '../../utils/inboxDecisions';
import type { SinceGoLiveCase } from '../../domain/orgMode';

interface FirstDayInboxProps {
  setup: SetupState;
  personId: string;
  /** The cases waiting for this person's decision, from the same queue as the Inbox badge (`getDecisionsForUser`). */
  decisionIds: readonly string[];
  /**
   * The workspace's records of the cases waiting for this person: who they wait on (route() in this
   * workspace, after any escalation) and who claimed them are read from these, as in the daily Inbox.
   */
  records?: readonly OperationalCase[];
  /** The cases this person may take now ("Take this case"), as `can(..., 'case.claim')` says. */
  claimableIds?: readonly string[];
  /** "Take this case": claims the case for the signed-in person and opens it, as in the daily story. */
  onTakeCase: (caseId: string) => void;
  /** "Open the case": the case page of a first-day case. */
  onOpenCase: (caseId: string) => void;
  /** "Switch to the Auditor": signs in as the Auditor and opens Logs. */
  onSwitchToAuditor: (() => void) | null;
  /** INT-11: other cases waiting for this person's decision, raised today (an "Ask the owner" request, a joiner). */
  otherDecisions?: readonly { id: string; opens: string; title: string; raised: string }[];
  /** First-day cases a person has already decided (status Resolved), so the headline no longer says they wait. */
  decidedIds?: readonly string[];
  /** Everything waiting for this person, from the one selector the Inbox badge reads (`firstDayInboxFor`): the rows listed here and in the set-up part below. */
  waitingCount: number;
  /** Every case record of the workspace, for the one first-cycle selector (the batch confirmed or not). */
  allRecords?: readonly OperationalCase[];
  /** QA noor2 item 1: every case raised since go-live, from the list Home and Cases read (`sinceGoLiveCases`). */
  sinceGoLive?: readonly SinceGoLiveCase[];
}

/** "23h left", or "Time limit passed", from the case record's own time limit on the demo clock. */
function firstDayTimeLeft(record: OperationalCase | undefined, routedHours: number): string {
  const h = record ? timeLeftHours(record) : null;
  return timeLeftWords(h ?? routedHours);
}

const article = (word: string) => (/^[AEIOU]/.test(word) ? 'an' : 'a');

/** The Inbox on the first day live (Iris UI-13, o9a): the first case in the AP lead queue and the "First cycle" card. */
export const FirstDayInbox: React.FC<FirstDayInboxProps> = ({ setup, personId, decisionIds, records = [], claimableIds = [], onTakeCase, onOpenCase, onSwitchToAuditor, otherDecisions = [], decidedIds = [], waitingCount, allRecords = [], sinceGoLive = [] }) => {
  const raised = firstDayCases(setup);
  const all = raised.filter((c) => !decidedIds.includes(c.id));
  const mine = all.filter((c) => decisionIds.includes(c.id));
  const figures = firstCycleFigures(setup, allRecords);
  const summary = firstCycleSummary(setup, allRecords);
  // 14.1: the cases wait in more than one queue (the AP lead's and the Controller's); name them all,
  // where each is now (a case whose time limit passed has moved to the role above).
  const actingNow = (c: (typeof all)[number]) => {
    const r = allRecords.find((x) => x.id === c.id);
    return (r && (r.escalatedToRoleId ?? r.decidingRoleId)) || c.actingRoleId;
  };
  const queues = [...new Set(all.map((c) => ROLES_BY_ID[actingNow(c)].name))];
  const queueText = queues.map((q) => `${article(q)} ${q}`).join(' and ');
  const headline =
    !setup.goLive.firstCycleRan
      ? 'The first cycle has not run yet.'
      : raised.length === 0
      ? 'No case was raised for a person.'
      : all.length === 0
        ? waitingCount > 0
          ? `${waitingCount === 1 ? 'One case waits' : `${waitingCount} cases wait`} for you.`
          : `${raised.length === 1 ? "The first cycle's case is" : `All ${raised.length} of the first cycle's cases are`} decided.`
        : mine.length > 0
          ? `${mine.length === 1 ? 'One case waits' : `${mine.length} cases wait`} for your decision.`
          : `${all.length === 1 ? 'One case is' : `${all.length} cases are`} waiting for ${queueText}.`;
  const claimedBy = setup.goLive.firstCaseClaimedById;
  const later = sinceGoLive.filter((c) => !c.firstCycle);

  return (
    <div className="max-w-[1180px]">
      <div className="wc-label">
        {setupDayLabel(setup)} · {setup.goLive.monthEndPassed ? 'after the first month-end' : 'first day live'}
      </div>
      <h1 className="font-display text-[34px] leading-tight mt-1.5" style={{ color: 'var(--wc-ink)' }}>
        {headline}
      </h1>
      {/* QA noor2 item 1: Home, Cases and this page count the same cases since go-live; the later ones are named here. */}
      {setup.goLive.firstCycleRan && later.length > 0 && (
        <p className="mt-2 text-[14.5px]" data-since-go-live style={{ color: 'var(--wc-navy-muted)' }}>
          {all.length === 0 && waitingCount > 0 ? `All ${raised.length} of the first cycle's cases are decided. ` : ''}
          {later.length === 1 ? 'One more case since go-live' : `${later.length} more cases since go-live`}:{' '}
          {later.map((c, i) => (
            <React.Fragment key={c.id}>
              {i > 0 ? '; ' : ''}
              <a
                href={`#/cases/${encodeURIComponent(c.id)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenCase(c.id);
                }}
                className="font-medium underline underline-offset-4"
                style={{ color: 'var(--wc-ink)' }}
              >
                {c.id} · {c.title}
              </a>
              {`, ${c.line.split(' · ').filter((part) => !part.startsWith('raised ')).join(', ').replace(/^\w/, (ch) => ch.toLowerCase())}`}
            </React.Fragment>
          ))}
          .
        </p>
      )}

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-5 min-w-0">
          <section data-tour="tour-setup-first-day" className="wc-card overflow-hidden" aria-labelledby="fd-needs-title">
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4" style={{ borderBottom: '1px solid var(--wc-line)' }}>
              <h2 id="fd-needs-title" className="wc-card-title">
                Needs a decision · {waitingCount}
              </h2>
              <span className="text-[13px]" style={muted}>
                Sorted by time left
              </span>
            </div>
            {mine.length === 0 ? (
              <p className="px-6 py-4 text-[13.5px]" style={muted}>
                {waitingCount > 0
                  ? `No first-day case waits for you. ${waitingCount === 1 ? 'One other case below waits' : `${waitingCount} other cases below wait`} for your decision.`
                  : 'Nothing waits for you to decide.'}
                {queues.length ? ` The first cycle's cases are in the ${queues.join(' and ')} ${queues.length === 1 ? 'queue' : 'queues'}.` : ''}
              </p>
            ) : (
              <ul>
                {mine.map((c) => {
                  const entry = catalogueEntry(c.employeeId);
                  const record = records.find((r) => r.id === c.id);
                  const role = ROLES_BY_ID[c.runningUnderRoleId ?? c.actingRoleId].name;
                  // QA cycle fix 1: who it waits on is the case's routed role in this workspace, never who raised it.
                  const waitingOn = (record && waitingOnLabel(record)) ?? `Waiting on ${ROLES_BY_ID[c.actingRoleId].name}`;
                  const claimed = record?.claimedBy?.personId ?? (c.id === FIRST_DAY_CASE.id ? (claimedBy ?? undefined) : undefined);
                  // QA cycle fix 3: every row as in the daily Inbox: "Take this case" while it may be taken, else "Open the case".
                  const mayTake = !claimed && claimableIds.includes(c.id);
                  return (
                    <li key={c.id} className="px-6 py-4" style={{ boxShadow: 'inset 3px 0 0 var(--wc-accent)' }}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 basis-[320px]">
                          <h3 className="text-[16px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
                            {c.question}
                          </h3>
                          <p className="mt-1 text-[13.5px]" style={muted}>
                            {c.id} · {c.kind} · raised {c.raisedAt} by {entry?.name}, running under {role}
                          </p>
                          <p className="mt-1.5 text-[13.5px]">
                            {money(c.amount)} · {c.facts}
                          </p>
                          {c.noHolderLine && (
                            <p className="mt-1 text-[13.5px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
                              {c.noHolderLine}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="wc-chip wc-chip-amber">
                            <ChipDot />
                            {/* Lead ruling (14.3 B): the case's own time limit on the clock, as on any day. */}
                            {firstDayTimeLeft(record, c.hoursLeft)}
                          </span>
                          {mayTake ? (
                            <button type="button" onClick={() => onTakeCase(c.id)} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
                              Take this case
                            </button>
                          ) : (
                            <button type="button" onClick={() => onOpenCase(c.id)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                              Open the case
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <span className="wc-chip wc-chip-neutral">{waitingOn}</span>
                        <span className={`wc-chip ${claimed === personId ? 'wc-chip-primary' : 'wc-chip-neutral'}`}>
                          {claimed ? (claimed === personId ? 'Claimed by you' : `Claimed by ${personName(claimed)}`) : 'Not claimed yet'}
                        </span>
                        <span className="wc-chip wc-chip-neutral">{c.policy}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {all.length > 0 && (
              <p className="px-6 py-4 text-[13.5px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
                The digital employee proposed. The case was routed to a role by the policy approved on {POLICY_APPROVED_AT.split(',')[0]}. A person
                decides it.
              </p>
            )}
          </section>

          {otherDecisions.length > 0 && (
            <section className="wc-card overflow-hidden" aria-labelledby="fd-other-title">
              <h2 id="fd-other-title" className="wc-card-title px-6 py-4" style={{ borderBottom: '1px solid var(--wc-line)' }}>
                Also waiting for you · {otherDecisions.length}
              </h2>
              <ul>
                {otherDecisions.map((c) => (
                  <li key={c.id} data-inbox-row={c.id} className="px-6 py-4 flex flex-wrap items-start justify-between gap-3" style={{ boxShadow: 'inset 3px 0 0 var(--wc-accent)' }}>
                    <div className="min-w-0 flex-1 basis-[320px]">
                      <a
                        href={`#/cases/${encodeURIComponent(c.opens)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenCase(c.opens);
                        }}
                        className="text-[16px] font-semibold hover:underline underline-offset-4"
                        style={{ color: 'var(--wc-ink)' }}
                      >
                        {c.title}
                      </a>
                      <p className="mt-1 text-[13.5px]" style={muted}>
                        {c.raised}
                      </p>
                    </div>
                    <button type="button" onClick={() => onOpenCase(c.opens)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                      Open the case
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="wc-card overflow-hidden" aria-labelledby="fd-info-title">
            <h2 id="fd-info-title" className="wc-card-title px-6 py-4" style={{ borderBottom: '1px solid var(--wc-line)' }}>
              For information · 0
            </h2>
            <p className="px-6 py-4 text-[13.5px]" style={muted}>
              Cases you are told about but do not decide appear here.
            </p>
          </section>
        </div>

        <div className="grid gap-5 min-w-0">
          <section className="wc-card wc-card-pad" aria-labelledby="fd-cycle-title">
            <h2 id="fd-cycle-title" className="wc-card-title">
              First cycle · {FIRST_CYCLE_AT}
            </h2>
            {!setup.goLive.firstCycleRan ? (
              <p className="mt-2 text-[13.5px]" style={muted}>
                Not run yet. Nothing has been read, matched or raised since go-live.
              </p>
            ) : (
              <p className="mt-2 text-[13.5px] font-semibold" data-first-cycle-line style={{ color: 'var(--wc-ink)' }}>
                {summary.line}
              </p>
            )}
            <dl className="mt-3 grid gap-2.5 text-[13.5px]">
              {figures.map((f) => (
                <div key={f.label} className="flex items-start justify-between gap-3">
                  <dt>
                    {f.label}
                    {f.note ? <span className="block text-[12.5px]" style={muted}>{f.note}</span> : null}
                  </dt>
                  <dd className="wc-figure">{f.value}</dd>
                </div>
              ))}
            </dl>
            {summary.notMatchedLine && <p className="mt-3 text-[13.5px]">{summary.notMatchedLine}</p>}
            <p className="mt-3 pt-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              {summary.ran ? `${money(summary.amount)} read in all · touchless rate ${summary.touchless}${summary.touchlessNote ? `, ${summary.touchlessNote.toLowerCase()}` : ''}. ` : ''}{summary.exceptions.endsWith('acts within limits') ? 'The Exceptions analyst acts within limits since the move-up.' : 'Nothing is written while digital employees are in "proposes only".'}
            </p>
          </section>

          {onSwitchToAuditor && (
            <section className="wc-card-next wc-card-pad" aria-labelledby="fd-next-title">
              <h2 id="fd-next-title" className="wc-label" style={{ color: 'var(--wc-primary)' }}>
                Suggested next step
              </h2>
              <p className="mt-2 font-display text-[22px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
                See the whole onboarding as one record
              </p>
              <button type="button" onClick={onSwitchToAuditor} className={`mt-3 wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}>
                Switch to the Auditor <ArrowRight size={14} aria-hidden="true" />
              </button>
            </section>
          )}

        </div>
      </div>
    </div>
  );
};
