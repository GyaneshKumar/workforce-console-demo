import { CoverRequestForm } from '../components/people/CoverRequestForm';
import { findPerson } from '../data/workspacePeople';
import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { can, canAtAll } from '../access/can';
import { caseResource } from '../access/caseResource';
import { canOpenRoute } from '../access/screens';
import type { InboxRequest } from '../access/requests';
import type { RequestOutcome } from '../domain/caseRequests';
import { PEOPLE } from '../data/mockData';
import { timeLeftLine } from '../data/s2pCases';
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
  requestSentLine,
  requestsForUser,
  requestTimeLeftLine,
  requestWhyLine,
  waitingOnLabel,
} from '../utils/inboxDecisions';

// Inbox (iris-ui-ux.md UI-07 and IN-01; access spec section 10, R14). Three kinds of item:
// "Needs a decision" and "Requests" are exactly what the Inbox badge counts (`queueFor`, Kiran's
// routing through `can`). "For your information" lists cases the person is told about and does
// not decide; they never count in the badge.

interface InboxPageProps {
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
  tourTargetId?: string;
  onNavigate: (route: RouteId) => void;
  onOpenCase: (caseId: string) => void;
  /** "Take this case": claims the case for the signed-in person and opens the case page. */
  onTakeCase: (caseId: string) => void;
  /** Section 10, R14: "Done" or "Cannot do" on a request. Returns true when it was written. */
  onCompleteRequest: (caseId: string, requestId: string, outcome: RequestOutcome, reason: string) => boolean;
  /** IN-01, one Inbox: the set-up items waiting for this person, shown above the daily items. */
  setupSection?: React.ReactNode;
  /** How many set-up items count for this person (the set-up part of the badge). */
  setupCount?: number;
  /** During set-up, what the signed-in person holds by the set-up state ("Sponsor · ..."), which replaces the directory's roles. */
  setupAccessLine?: string | null;
  /** Access spec 14.4 "Ask to enable": the request's row opens the digital employee, where the switch is. */
  onOpenEmployeeProfile?: (employeeId: string) => void;
}

const DUTY_TOUR_TARGET = 'tour-inbox-duty-decision';
const DUTY_CASE_ID = 'S2P-6105';

const nameOf = (id: string) => findPerson(id)?.name ?? id;
/** A sentence with one full stop at the end, never two ("… is disabled." stays as it is). */
const withStop = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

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
  onCompleteRequest,
  setupSection = null,
  setupCount = 0,
  onOpenEmployeeProfile,
  setupAccessLine = null,
}) => {
  const decisions = getDecisionsForUser({ currentUser, cycleRan, cases });
  const requests = requestsForUser(currentUser, cases);
  const informed = informedCasesFor(currentUser, cases);
  const access = accessRowsFor(currentUser);
  const dailyHeadline = inboxHeadline(decisions, requests);
  const dailyEmpty = decisions.length === 0 && requests.length === 0;
  const headline =
    setupCount === 0
      ? dailyHeadline
      : dailyEmpty
        ? `${setupCount === 1 ? 'One set-up item waits' : `${setupCount} set-up items wait`} for you.`
        : `${dailyHeadline.replace(/\.$/, '')}, and ${setupCount} set-up ${setupCount === 1 ? 'item' : 'items'}.`;
  // IN-01 "Mark as read": kept while the Inbox is open; read items stay listed, marked read.
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(() => new Set());
  const unread = informed.filter((c) => !readIds.has(c.id));
  // The request whose "Record the receipt" or "Cannot do" form is open.
  const [openRequest, setOpenRequest] = useState<{ id: string; mode: 'done' | 'cannot' } | null>(null);
  const [cannotReason, setCannotReason] = useState('');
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
    const timeLeft = timeLeftLine(c);
    const waitingOn = waitingOnLabel(c);
    const mayClaim = !claimer && can(currentUser, 'case.claim', caseResource(c)).allowed;
    return (
      <li
        key={c.id}
        data-inbox-row={c.id}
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
                {timeLeft}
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

  const renderRequest = (r: InboxRequest) => {
    const timeLeft = requestTimeLeftLine(r);
    const open = openRequest?.id === r.id ? openRequest.mode : null;
    const caseId = r.caseId;
    const close = () => {
      setOpenRequest(null);
      setCannotReason('');
    };
    const submit = (outcome: RequestOutcome) => {
      if (!caseId) return;
      if (onCompleteRequest(caseId, r.id, outcome, outcome === 'cannot' ? cannotReason : '')) close();
    };
    const sourceCase = caseId ? cases.find((c) => c.id === caseId) : undefined;
    const askEmployeeId = sourceCase?.enablement?.kind === 'ask' ? sourceCase.enablement.employeeId : null;
    return (
      <li
        key={r.id}
        data-inbox-row={r.caseId ?? r.id}
        className="px-6 py-5 space-y-2.5"
        style={{ borderTop: '1px solid var(--wc-line)', boxShadow: 'inset 3px 0 0 var(--wc-accent)' }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) close();
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[17px] font-semibold wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
              {r.text}
            </div>
            <div className="text-[13.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
              {requestSentLine(r)}
              {caseId && (
                <>
                  {' · on '}
                  <a
                    href={`#/cases/${encodeURIComponent(caseId)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenCase(caseId);
                    }}
                    className="underline underline-offset-4"
                    style={{ color: 'var(--wc-ink)' }}
                  >
                    {caseId}
                  </a>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {timeLeft && (
              <span className="wc-chip wc-chip-amber">
                <span className="wc-dot wc-dot-amber" aria-hidden="true" />
                {timeLeft}
              </span>
            )}
          </div>
        </div>
        <p className="text-[14.5px] wc-wrap-anywhere">{requestWhyLine(r)}</p>
        {r.mayComplete && caseId && r.coverForRoleId ? (
          <CoverRequestForm roleId={r.coverForRoleId} onSubmit={(outcome, reason) => onCompleteRequest(caseId, r.id, outcome, reason)} />
        ) : r.mayComplete && caseId ? (
          open === null ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setOpenRequest({ id: r.id, mode: 'done' })}
                className="px-4 py-2 text-[14px] font-semibold wc-btn-primary cursor-pointer"
              >
                {r.actionLabel}
              </button>
              <button
                type="button"
                onClick={() => setOpenRequest({ id: r.id, mode: 'cannot' })}
                className="px-4 py-2 text-[14px] font-semibold wc-btn-secondary cursor-pointer"
              >
                Cannot do
              </button>
            </div>
          ) : open === 'done' ? (
            <div className="wc-card-pad space-y-3" style={{ border: '1px solid var(--wc-line)', borderRadius: 8 }}>
              <div className="wc-label" style={{ color: 'var(--wc-muted)' }}>
                {r.actionLabel}
              </div>
              <p className="text-[14.5px] wc-wrap-anywhere">
                {withStop(r.text)}{sourceCase ? ` ${withStop(sourceCase.title)}` : ''}{' '}
                {r.raisedBy.kind === 'digital' ? 'When you mark it done, the digital employee that asked is told and carries on.' : 'When you mark it done, it is recorded on the case.'}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  autoFocus
                  onClick={() => submit('done')}
                  className="px-4 py-2 text-[14px] font-semibold wc-btn-primary cursor-pointer"
                >
                  Mark as done
                </button>
                <button type="button" onClick={close} className="px-4 py-2 text-[14px] font-semibold wc-btn-secondary cursor-pointer">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="wc-card-pad space-y-3" style={{ border: '1px solid var(--wc-line)', borderRadius: 8 }}>
              <label className="block space-y-1.5">
                <span className="wc-label" style={{ color: 'var(--wc-muted)' }}>
                  Why can it not be done?
                </span>
                <textarea
                  autoFocus
                  value={cannotReason}
                  onChange={(e) => setCannotReason(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-[14.5px] wc-control"
                  style={{ border: '1px solid var(--wc-line)' }}
                />
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={cannotReason.trim().length === 0}
                  title={cannotReason.trim().length === 0 ? 'Give a reason first.' : undefined}
                  onClick={() => submit('cannot')}
                  className={`px-4 py-2 text-[14px] font-semibold ${cannotReason.trim().length === 0 ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'}`}
                >
                  Send the reason
                </button>
                <button type="button" onClick={close} className="px-4 py-2 text-[14px] font-semibold wc-btn-secondary cursor-pointer">
                  Cancel
                </button>
              </div>
            </div>
          )
        ) : askEmployeeId && onOpenEmployeeProfile ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenEmployeeProfile(askEmployeeId)}
              className="px-4 py-2 text-[14px] font-semibold wc-btn-secondary cursor-pointer"
            >
              Open the digital employee
            </button>
            <span className="text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
              Closes when an Admin enables it, or declines with a reason.
            </span>
          </div>
        ) : r.gapRoleId ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {canOpenRoute(currentUser, 'directory').allowed && (
              <button
                type="button"
                onClick={() => onNavigate('directory')}
                className="px-4 py-2 text-[14px] font-semibold wc-btn-secondary cursor-pointer"
              >
                Open People and access
              </button>
            )}
            <span className="text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
              Closes when someone is approved for the role.
            </span>
          </div>
        ) : null}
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

      {setupSection}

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

          <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }} aria-labelledby="inbox-requests-title">
            <div className="px-6 py-4">
              <h2 id="inbox-requests-title" className="wc-card-title">
                Requests · <span className="tabular-nums">{requests.length}</span>
              </h2>
            </div>
            {requests.length === 0 ? (
              <p className="px-6 py-4 text-[14.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                Tasks a digital employee or a person asks of a role you hold appear here. They count towards the Inbox number.
              </p>
            ) : (
              <ul>{requests.map(renderRequest)}</ul>
            )}
          </section>

          <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }} aria-labelledby="inbox-info-title">
            <div className="px-6 py-4">
              <h2 id="inbox-info-title" className="wc-card-title">
                For your information · <span className="tabular-nums">{unread.length}</span>
              </h2>
            </div>
            {informed.length === 0 ? (
              <p className="px-6 py-4 text-[14.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                Cases you are told about but do not decide appear here. They never count towards the Inbox number.
              </p>
            ) : (
              <ul>
                {informed.map((c) => {
                  const read = readIds.has(c.id);
                  return (
                    <li
                      key={c.id}
                      data-inbox-row={c.id}
                      className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3"
                      style={{ borderTop: '1px solid var(--wc-line)' }}
                    >
                      <span className="min-w-0 flex-1">
                        <a
                          href={`#/cases/${encodeURIComponent(c.id)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onOpenCase(c.id);
                          }}
                          className={`block wc-wrap-anywhere hover:underline underline-offset-4 ${read ? '' : 'font-medium'}`}
                          style={{ color: read ? 'var(--wc-muted)' : 'var(--wc-ink)' }}
                        >
                          {c.title}
                        </a>
                        <span className="block text-[13.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-muted)' }}>
                          {raisedLine(c)}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-2 shrink-0">
                        {waitingOnLabel(c) && <span className="wc-chip wc-chip-neutral">{waitingOnLabel(c)}</span>}
                        {read ? (
                          <span className="wc-chip wc-chip-neutral">Read</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReadIds((prev) => new Set([...prev, c.id]))}
                            className="px-3 py-1.5 text-[13.5px] font-semibold wc-btn-secondary cursor-pointer"
                          >
                            Mark as read
                          </button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {informed.length > 0 && (
              <p className="px-6 py-3.5 text-[13.5px]" style={{ borderTop: '1px solid var(--wc-line)', color: 'var(--wc-muted)' }}>
                These never count towards the Inbox number.
              </p>
            )}
          </section>
        </div>

        <aside className="space-y-5 min-w-0">
          <section className="wc-card wc-card-pad space-y-3 min-w-0" aria-labelledby="inbox-access-title">
            <h2 id="inbox-access-title" className="wc-card-title">
              Your access
            </h2>
            {setupAccessLine ? (
              <p className="text-[14.5px]">
                {currentUser.name}: {setupAccessLine}. Only set-up items reach this Inbox until set-up gives a role.
              </p>
            ) : access.length === 0 ? (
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
