import React from 'react';
import { ArrowRight } from 'lucide-react';
import { can, canAtAll } from '../access/can';
import { caseResource } from '../access/caseResource';
import { canOpenRoute } from '../access/screens';
import { PEOPLE } from '../data/mockData';
import { timeLeftLabel } from '../data/s2pCases';
import { OperationalCase, PersonProfile, RouteId } from '../types/console';
import { demoTodayLabel } from '../utils/demoClock';
import {
  accessRowsFor,
  decidesAnyCase,
  factsLine,
  getDecisionsForUser,
  inboxHeadline,
  informedCasesFor,
  raisedLine,
  waitingOnLabel,
} from '../utils/inboxDecisions';

// Inbox (iris-ui-ux.md UI-07, o9a.png and t6a.png). "Needs a decision" is exactly what the
// Inbox badge counts (`getDecisionsForUser`, Kiran's routing through `can`). "For information"
// lists cases the person is told about and does not decide; they do not count in the badge.

interface InboxPageProps {
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
  tourTargetId?: string;
  onNavigate: (route: RouteId) => void;
  onOpenCase: (caseId: string) => void;
  /** "Take this case": claims the case for the signed-in person and opens the case page. */
  onTakeCase: (caseId: string) => void;
}

const DUTY_TOUR_TARGET = 'tour-inbox-duty-decision';
const DUTY_CASE_ID = 'S2P-6105';

const nameOf = (id: string) => PEOPLE.find((p) => p.id === id)?.name ?? id;

interface NextStep {
  title: string;
  label: string;
  run: () => void;
}

export const InboxPage: React.FC<InboxPageProps> = ({
  currentUser,
  cycleRan,
  cases,
  tourTargetId,
  onNavigate,
  onOpenCase,
  onTakeCase,
}) => {
  const decisions = getDecisionsForUser({ currentUser, cycleRan, cases });
  const informed = informedCasesFor(currentUser, cases);
  const access = accessRowsFor(currentUser);
  const headline = inboxHeadline(decisions);
  const firstName = currentUser.name.split(' ')[0];

  // The CFO tour points at the duty case; when it is not in this list the section holds the target.
  const dutyCardShown = decisions.some((c) => c.id === DUTY_CASE_ID);
  const tourOnDuty = tourTargetId === DUTY_TOUR_TARGET;

  // One suggested next step, from what this person can do now.
  const firstUnclaimed = decisions.find((c) => !c.claimedBy);
  const firstMine = decisions.find((c) => c.claimedBy?.personId === currentUser.id);
  const nextStep: NextStep | null = firstMine
    ? { title: `Decide ${firstMine.id}, the case you have taken`, label: 'Open the case', run: () => onOpenCase(firstMine.id) }
    : firstUnclaimed
      ? { title: `Take ${firstUnclaimed.id}, the case with the least time left`, label: 'Take this case', run: () => onTakeCase(firstUnclaimed.id) }
      : canOpenRoute(currentUser, 's2p-cases').allowed && canAtAll(currentUser, 'case.view').allowed
        ? { title: 'See what is waiting with others on the Cases list', label: 'Open Cases', run: () => onNavigate('s2p-cases') }
        : canOpenRoute(currentUser, 's2p-flow').allowed
          ? { title: 'Check how Source to Pay is set up', label: 'Open Flow', run: () => onNavigate('s2p-flow') }
          : null;

  const renderDecision = (c: OperationalCase) => {
    const claimer = c.claimedBy?.personId;
    const mine = claimer === currentUser.id;
    const timeLeft = timeLeftLabel(c);
    const waitingOn = waitingOnLabel(c);
    const mayClaim = !claimer && can(currentUser, 'case.claim', caseResource(c)).allowed;
    return (
      <li
        key={c.id}
        data-tour={c.id === DUTY_CASE_ID ? DUTY_TOUR_TARGET : undefined}
        className="px-6 py-5 space-y-2.5"
        style={{ borderTop: '1px solid var(--wc-line)', boxShadow: 'inset 3px 0 0 var(--wc-accent)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <a
              href={`#/cases/${encodeURIComponent(c.id)}`}
              onClick={(e) => {
                e.preventDefault();
                onOpenCase(c.id);
              }}
              className="text-[17px] font-semibold hover:underline underline-offset-4 wc-wrap-anywhere"
              style={{ color: 'var(--wc-ink)' }}
            >
              {c.title}
            </a>
            <div className="text-[13.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
              {raisedLine(c)}
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {timeLeft && (
              <span className="wc-chip wc-chip-amber">
                <span className="wc-dot wc-dot-amber" aria-hidden="true" />
                {timeLeft} left
              </span>
            )}
            {mayClaim ? (
              <button
                type="button"
                onClick={() => onTakeCase(c.id)}
                className="px-4 py-2 text-[14px] font-semibold wc-btn-primary cursor-pointer"
              >
                Take this case
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenCase(c.id)}
                className="px-4 py-2 text-[14px] font-semibold wc-btn-secondary cursor-pointer"
              >
                Open the case
              </button>
            )}
          </div>
        </div>
        <p className="text-[14.5px] wc-wrap-anywhere">{factsLine(c)}</p>
        <div className="flex flex-wrap items-center gap-2">
          {waitingOn && <span className="wc-chip wc-chip-neutral">{waitingOn}</span>}
          <span className={`wc-chip ${mine ? 'wc-chip-primary' : 'wc-chip-neutral'}`}>
            {mine && <span className="wc-dot wc-dot-primary" aria-hidden="true" />}
            {!claimer ? 'Not claimed yet' : mine ? 'Claimed by you' : `Claimed by ${nameOf(claimer)}`}
          </span>
        </div>
      </li>
    );
  };

  return (
    <div id="inbox-main" className="space-y-5 min-w-0">
      <div className="space-y-2">
        <div className="wc-label" style={{ color: 'var(--wc-muted)' }}>
          {demoTodayLabel()}
        </div>
        <h1 className="font-display text-[34px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          {headline}
        </h1>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div className="xl:col-span-2 space-y-5 min-w-0">
          <section
            className="wc-card min-w-0 overflow-hidden"
            style={{ padding: 0 }}
            aria-labelledby="inbox-decide-title"
            data-tour={tourOnDuty && !dutyCardShown ? DUTY_TOUR_TARGET : undefined}
          >
            <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-2">
              <h2 id="inbox-decide-title" className="wc-card-title">
                Needs a decision · <span className="tabular-nums">{decisions.length}</span>
              </h2>
              {decisions.length > 1 && (
                <span className="text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
                  Sorted by time left
                </span>
              )}
            </div>
            {decisions.length === 0 ? (
              <p className="px-6 py-4 text-[14.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                {decidesAnyCase(currentUser)
                  ? `No case is waiting for ${firstName} to decide. Cases reach this list when they are sent to a role ${firstName} holds, in ${firstName}'s scope.`
                  : `${currentUser.name} holds no role that decides business cases, so none reach this list.`}
              </p>
            ) : (
              <>
                <ul>{decisions.map(renderDecision)}</ul>
                <p className="px-6 py-4 text-[13.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                  Each case was sent to a role, not to a person. Any holder of that role whose scope covers the case can take it,
                  and decides it on the case page.
                </p>
              </>
            )}
          </section>

          <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }} aria-labelledby="inbox-info-title">
            <div className="px-6 py-4">
              <h2 id="inbox-info-title" className="wc-card-title">
                For information · <span className="tabular-nums">{informed.length}</span>
              </h2>
            </div>
            {informed.length === 0 ? (
              <p className="px-6 py-4 text-[14.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                Cases you are told about but do not decide appear here. They do not count towards the Inbox number.
              </p>
            ) : (
              <ul>
                {informed.map((c) => (
                  <li key={c.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                    <button
                      type="button"
                      onClick={() => onOpenCase(c.id)}
                      className="w-full text-left px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-[var(--wc-hover)]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium wc-wrap-anywhere">{c.title}</span>
                        <span className="block text-[13.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
                          {raisedLine(c)}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-2 shrink-0">
                        {waitingOnLabel(c) && <span className="wc-chip wc-chip-neutral">{waitingOnLabel(c)}</span>}
                        <span className="wc-chip wc-chip-neutral">For information</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {informed.length > 0 && (
              <p className="px-6 py-3.5 text-[13.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                These do not count towards the Inbox number.
              </p>
            )}
          </section>
        </div>

        <aside className="space-y-5 min-w-0">
          <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-labelledby="inbox-access-title">
            <h2 id="inbox-access-title" className="wc-card-title">
              Your access
            </h2>
            {access.length === 0 ? (
              <p className="text-[14.5px]" style={{ color: 'var(--wc-muted)' }}>
                {currentUser.name} holds no role yet, so no case reaches this Inbox.
              </p>
            ) : (
              access.map((a) => (
                <div key={a.role} className="space-y-3">
                  <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2.5 text-[14px]">
                    <dt style={{ color: 'var(--wc-muted)' }}>Role</dt>
                    <dd className="font-semibold wc-wrap-anywhere">{a.role}</dd>
                    <dt style={{ color: 'var(--wc-muted)' }}>Scope</dt>
                    <dd className="wc-wrap-anywhere">{a.scope}</dd>
                    <dt style={{ color: 'var(--wc-muted)' }}>Approved by</dt>
                    <dd className="wc-wrap-anywhere">{a.approvedBy}</dd>
                    <dt style={{ color: 'var(--wc-muted)' }}>Source</dt>
                    <dd className="wc-wrap-anywhere">{a.source}</dd>
                  </dl>
                  <p className="pt-3 text-[13.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                    {a.sees}
                  </p>
                </div>
              ))
            )}
          </section>

          {nextStep && (
            <section className="wc-card wc-card-pad wc-card-next space-y-3 min-w-0" aria-labelledby="inbox-next-title">
              <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
                Suggested next step
              </div>
              <h2 id="inbox-next-title" className="text-[20px] font-semibold leading-snug wc-wrap-anywhere">
                {nextStep.title}
              </h2>
              <button
                type="button"
                onClick={nextStep.run}
                className="inline-flex items-center gap-2 px-4 py-2 text-[14px] font-semibold wc-btn-primary cursor-pointer"
              >
                {nextStep.label}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};
