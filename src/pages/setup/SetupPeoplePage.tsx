import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { CaseMeta, DecisionCard, muted } from '../../components/setup/SetupCaseParts';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  accessRequestDeciderRoleId,
  accessRequestId,
  accessRequestRefusal,
  accessRequestRoleIds,
  AccessRequestState,
  completePeopleRefusal,
  completePeopleStage,
  decideAccessRequest,
  groupMembers,
  memberConflictCheck,
  personName,
  personWithRole,
  POLICY_TIME_LIMIT_HOURS,
  requestTimerText,
  resendAccessRequest,
  roleAbilities,
  setupRoleHolderIds,
  roleScopeSource,
  sendAccessRequests,
  sendAccessRequestsRefusal,
  SETUP_STAGES,
  SETUP_TOUR_CAPTIONS,
  setupTourRequestRoleId,
  SetupTourView,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';

interface SetupPeoplePageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Onboarding tour: the request or list this screen opens on during the current step; null outside the tour. */
  tourView?: SetupTourView | null;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Plural of a role name for a question: "AP leads", "Supplier master leads". */
const rolePlural = (roleId: RoleId) => `${roleName(roleId)}s`;

const deciderName = (setup: SetupState, roleId: RoleId) => {
  const decider = accessRequestDeciderRoleId(roleId);
  const holder = setupRoleHolderIds(setup, decider)[0];
  return holder ? personName(holder) : `the ${roleName(decider)}`;
};

const deciderText = (setup: SetupState, roleId: RoleId) => {
  const decider = accessRequestDeciderRoleId(roleId);
  const holder = setupRoleHolderIds(setup, decider)[0];
  return holder ? `${personName(holder)} (${roleName(decider)})` : roleName(decider);
};

const StateChip: React.FC<{ setup: SetupState; request: AccessRequestState | undefined; forYou: boolean; roleId: RoleId }> = ({ setup, request, forYou, roleId }) => {
  if (!request) return <span className="wc-chip wc-chip-neutral">Not sent</span>;
  const map: Record<AccessRequestState['status'], { tone: string; text: string }> = {
    waiting: { tone: 'wc-chip-amber', text: forYou ? 'Waiting for you' : `Waiting for ${deciderName(setup, roleId)}` },
    confirmed: { tone: 'wc-chip-ok', text: 'Confirmed' },
    'sent-back': { tone: 'wc-chip-amber', text: 'Sent back to Admin' },
    rejected: { tone: 'wc-chip-bad', text: 'Rejected' },
  };
  const { tone, text } = map[request.status];
  return (
    <span className={`wc-chip ${tone} whitespace-nowrap`}>
      <ChipDot />
      {text}
    </span>
  );
};

/** One access request, on the case layout (o6): who would hold the role, what it lets them do, and the role owner's decision. */
const AccessRequestView: React.FC<{
  setup: SetupState;
  personId: string;
  roleId: RoleId;
  statusOf: SetupPeoplePageProps['statusOf'];
  onStep: (step: SetupStep) => void;
  onOpen: (roleId: RoleId | null) => void;
}> = ({ setup, personId, roleId, statusOf, onStep, onOpen }) => {
  const request = setup.people.requests[roleId];
  const members = groupMembers(setup, roleId);
  const [leftOut, setLeftOut] = useState<string[]>(request?.leftOut ?? []);
  const refusal = accessRequestRefusal(setup, personId, roleId);
  const canDecide = refusal === null;
  const decider = accessRequestDeciderRoleId(roleId);
  const kept = members.filter((m) => !leftOut.includes(m.key));
  const abilities = roleAbilities(setup, roleId);
  const ids = accessRequestRoleIds(setup);
  const index = ids.indexOf(roleId);
  const raisedBy = setup.people.sentById ? `Raised by ${personWithRole(setup.people.sentById)}` : '';
  const group = ROLES_BY_ID[roleId].directoryGroup;
  const others = ids.filter((id) => id !== roleId && accessRequestDeciderRoleId(id) === decider);
  const done = request && request.status !== 'waiting';
  const n = members.length;

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader
        key={roleId}
        caption={SETUP_TOUR_CAPTIONS.people}
        statusOf={statusOf}
        title={`Confirm ${n === 1 ? 'this person' : `these ${n} people`} as ${n === 1 ? roleName(roleId) : rolePlural(roleId)} for Source to Pay?`}
      >
        <button type="button" onClick={() => onOpen(null)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1`}>
          All role requests
        </button>
        <button
          type="button"
          disabled={index <= 0}
          onClick={() => onOpen(ids[index - 1])}
          className={`${index <= 0 ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON} inline-flex items-center gap-1`}
        >
          <ChevronLeft size={14} aria-hidden="true" /> Previous
        </button>
        <button
          type="button"
          disabled={index >= ids.length - 1}
          onClick={() => onOpen(ids[index + 1])}
          className={`${index >= ids.length - 1 ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON} inline-flex items-center gap-1`}
        >
          Next request <ChevronRight size={14} aria-hidden="true" />
        </button>
      </SetupStageHeader>
      <div className="mt-2.5">
        <CaseMeta kind={`Access request · ${accessRequestId(setup, roleId)}`} timer={request?.status === 'waiting' ? requestTimerText(decider) : null} raisedBy={raisedBy} />
      </div>

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5 min-w-0">
          <section className="wc-card overflow-hidden" aria-labelledby="holders-title">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
              <h2 id="holders-title" className="wc-card-title">
                Who would hold the role
              </h2>
              {group && <span className="text-[13px]" style={muted}>From group {group}</span>}
            </div>
            <div className="relative overflow-x-auto">
              <table className="w-full mt-2 text-[13px] border-collapse min-w-[560px]">
                <thead>
                  <tr className="wc-label text-left">
                    <th scope="col" className="w-10 px-5 py-2"><span className="sr-only">Included</span></th>
                    <th scope="col" className="font-semibold px-3 py-2 w-[30%]">Person</th>
                    <th scope="col" className="font-semibold px-3 py-2 w-[25%]">Scope</th>
                    <th scope="col" className="font-semibold px-3 py-2">Conflict check</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => {
                    const check = memberConflictCheck(setup, m);
                    const included = !leftOut.includes(m.key);
                    return (
                      <tr key={m.key} style={{ borderTop: '1px solid var(--wc-line)' }}>
                        <td className="px-5 py-3 align-top">
                          <input
                            type="checkbox"
                            checked={included}
                            disabled={!canDecide}
                            aria-label={`Include ${m.name}`}
                            onChange={() =>
                              setLeftOut((prev) => (prev.includes(m.key) ? prev.filter((k) => k !== m.key) : [...prev, m.key]))
                            }
                          />
                        </td>
                        <th scope="row" className="px-3 py-3 align-top text-left font-normal">
                          <div className="text-[14px] font-semibold">{m.name}</div>
                          <div style={muted}>{m.jobTitle}</div>
                        </th>
                        <td className="px-3 py-3 align-top">
                          <span className="wc-chip wc-chip-neutral whitespace-nowrap">{roleScopeSource(setup, roleId).split(' · ')[0]}</span>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <span className={`wc-chip ${check.tone === 'ok' ? 'wc-chip-ok' : 'wc-chip-amber'}`}>
                            <ChipDot />
                            {check.text}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-5 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              Untick a person to leave them out. They stay in the directory and get no access.
            </p>
          </section>

          <section className="wc-card wc-card-pad" aria-labelledby="abilities-title">
            <h2 id="abilities-title" className="wc-card-title">
              What {/^[AEIOU]/.test(roleName(roleId)) ? 'an' : 'a'} {roleName(roleId)} can do
            </h2>
            <div className="mt-3 grid gap-5 md:grid-cols-2 text-[13.5px]">
              <div>
                <h3 className="wc-label" style={{ color: 'var(--wc-ok)' }}>Will be able to</h3>
                <ul className="mt-2 grid gap-1.5 list-disc pl-5">
                  {abilities.will.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="wc-label" style={{ color: 'var(--wc-bad)' }}>Will not be able to</h3>
                <ul className="mt-2 grid gap-1.5 list-disc pl-5">
                  {abilities.wont.map((t) => <li key={t}>{t}</li>)}
                </ul>
              </div>
            </div>
          </section>
        </div>

        <div className="grid gap-5 min-w-0 order-first xl:order-none">
          <div data-tour="tour-setup-request-decision" className="grid min-w-0">
          {canDecide ? (
            <DecisionCard
              key={roleId}
              options={[
                {
                  id: 'confirm',
                  label: `Confirm the ${kept.length} ${plural(kept.length, 'person', 'people')}`,
                  effect: `They become Active as ${rolePlural(roleId)}. Nothing reaches them until go-live for Invoice.`,
                  reasonRequired: false,
                },
                {
                  id: 'send-back',
                  label: 'Send back to Admin',
                  effect: `${setup.people.sentById ? personName(setup.people.sentById) : 'The Admin'} changes the list or the scope and asks you again.`,
                  reasonRequired: true,
                },
                {
                  id: 'reject',
                  label: 'Reject',
                  effect: 'Nobody in this group gets the role. The request is returned with your reason.',
                  reasonRequired: true,
                },
              ]}
              reasonHint="required to send back or reject"
              recordedAs={`Recorded as ${personWithRole(personId)}.`}
              onDecide={(id, reason) => {
                const step = decideAccessRequest(setup, personId, roleId, id as 'confirm' | 'send-back' | 'reject', leftOut, reason);
                if (!step.ok) return step.reason;
                onStep(step);
                return null;
              }}
            />
          ) : (
            <section className="wc-card wc-card-pad" aria-labelledby="decision-state-title">
              <h2 id="decision-state-title" className="wc-label">Decision</h2>
              <div className="mt-2">
                <StateChip setup={setup} request={request} forYou={false} roleId={roleId} />
              </div>
              {done && request?.decidedById && (
                <p className="mt-2 text-[13px]">
                  By {personWithRole(request.decidedById)}
                  {request.reason ? `. Reason: ${request.reason}` : ''}
                </p>
              )}
              {!done && refusal && (
                <p className="mt-2 text-[13px]" style={muted}>
                  {refusal}
                </p>
              )}
            </section>
          )}
          </div>

          <section className="wc-card wc-card-pad" aria-labelledby="other-requests-title">
            <h2 id="other-requests-title" className="wc-card-title">
              {canDecide ? 'Your other role requests' : `Other requests for the ${roleName(decider)}`}
            </h2>
            <ul className="mt-3 grid gap-2.5">
              {others.map((id) => {
                const count = groupMembers(setup, id).length;
                return (
                  <li key={id} className="flex items-start justify-between gap-3">
                    <button type="button" onClick={() => onOpen(id)} className="text-left cursor-pointer">
                      <span className="block text-[14px] font-semibold" style={{ color: 'var(--wc-primary)' }}>
                        {roleName(id)}
                      </span>
                      <span className="block text-[13px]" style={muted}>
                        {count} {plural(count, 'person', 'people')}
                      </span>
                    </button>
                    <StateChip setup={setup} request={setup.people.requests[id]} forYou={canDecide} roleId={id} />
                  </li>
                );
              })}
              {others.length === 0 && <li className="text-[13px]" style={muted}>None.</li>}
            </ul>
            <p className="mt-3 pt-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              People are attached by the owner of the role, never by the Admin who set it up.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

/**
 * Set-up stage 6, People (Iris UI-12, o6). A thin list of the role requests and their state;
 * each request opens on the case layout, where only the owner of the role decides.
 */
export const SetupPeoplePage: React.FC<SetupPeoplePageProps> = ({ setup, personId, statusOf, onStep, onOpenStage, tourView = null }) => {
  const [openRoleId, setOpenRoleId] = useState<RoleId | null>(() => setupTourRequestRoleId(tourView));
  // The onboarding tour opens the AP lead's request (o6) or the list of requests.
  useEffect(() => {
    if (tourView) setOpenRoleId(setupTourRequestRoleId(tourView));
  }, [tourView]);
  const ids = accessRequestRoleIds(setup);
  const sent = !!setup.people.sentById;
  const sendRefusal = sendAccessRequestsRefusal(setup, personId);
  const completeRefusal = completePeopleRefusal(setup);
  const stageDone = statusOf('people') === 'done';
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'people') + 1];
  const confirmed = ids.filter((id) => setup.people.requests[id]?.status === 'confirmed').length;

  if (openRoleId && setup.people.requests[openRoleId]) {
    return (
      <AccessRequestView
        setup={setup}
        personId={personId}
        roleId={openRoleId}
        statusOf={statusOf}
        onStep={onStep}
        onOpen={setOpenRoleId}
      />
    );
  }

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS.people} statusOf={statusOf} title="Confirm who holds each role">
        <span className={`wc-chip ${confirmed === ids.length ? 'wc-chip-ok' : 'wc-chip-neutral'}`}>
          <ChipDot />
          {confirmed} of {ids.length} confirmed
        </span>
      </SetupStageHeader>
      <p className="mt-2 max-w-[760px] text-[14px]" style={muted}>
        Each group the sync matched becomes one access request for the owner of its role. The Admin sends the requests
        and cannot confirm them. Nobody has access until the owner of the role confirms.
      </p>

      <section data-tour="tour-setup-requests" className="wc-card overflow-hidden mt-5" aria-labelledby="requests-title">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          <h2 id="requests-title" className="wc-card-title">
            Role requests
          </h2>
          {!sent &&
            (sendRefusal ? (
              <span className="text-[13px]" style={muted}>{sendRefusal}</span>
            ) : (
              <button
                type="button"
                onClick={() => onStep(sendAccessRequests(setup, personId))}
                className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}
              >
                Send {ids.length} requests to the role owners
              </button>
            ))}
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full mt-2 text-[13px] border-collapse min-w-[680px]">
            <thead>
              <tr className="wc-label text-left">
                <th scope="col" className="font-semibold px-5 py-2">Request</th>
                <th scope="col" className="font-semibold px-3 py-2">Role</th>
                <th scope="col" className="font-semibold px-3 py-2">From group</th>
                <th scope="col" className="font-semibold px-3 py-2">People</th>
                <th scope="col" className="font-semibold px-3 py-2">Decides</th>
                <th scope="col" className="font-semibold px-3 py-2">State</th>
                <th scope="col" className="px-5 py-2"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {ids.map((id) => {
                const request = setup.people.requests[id];
                const forYou = !!request && accessRequestRefusal(setup, personId, id) === null;
                const count = groupMembers(setup, id).length;
                return (
                  <tr key={id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                    <td className="px-5 py-3 tabular-nums whitespace-nowrap" style={muted}>{accessRequestId(setup, id)}</td>
                    <th scope="row" className="px-3 py-3 text-left text-[14px] font-semibold">{roleName(id)}</th>
                    <td className="px-3 py-3">{ROLES_BY_ID[id].directoryGroup}</td>
                    <td className="px-3 py-3 tabular-nums">{count}</td>
                    <td className="px-3 py-3">{deciderText(setup, id)}</td>
                    <td className="px-3 py-3">
                      <StateChip setup={setup} request={request} forYou={forYou} roleId={id} />
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {request?.status === 'sent-back' && resendAccessRequest(setup, personId, id).ok && (
                        <button
                          type="button"
                          onClick={() => onStep(resendAccessRequest(setup, personId, id))}
                          className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer mr-2`}
                        >
                          Send again
                        </button>
                      )}
                      {request && (
                        <button
                          type="button"
                          onClick={() => setOpenRoleId(id)}
                          className={`${forYou ? 'wc-btn-primary' : 'wc-btn-secondary'} ${SETUP_BUTTON} cursor-pointer`}
                        >
                          Open<span className="sr-only"> {accessRequestId(setup, id)}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
          A request goes to the owner of the role. Where the owner is the role itself, as for the CFO, it goes to the next
          role in line. After {POLICY_TIME_LIMIT_HOURS} hours without an answer it goes to the role above.
        </p>
      </section>

      <section className={stageDone ? 'wc-card wc-card-pad mt-5' : 'wc-card-next wc-card-pad mt-5'} aria-labelledby="people-next-title">
        <h2 id="people-next-title" className="wc-card-title">
          Suggested next step
        </h2>
        {stageDone ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="text-[13.5px]">People is approved.</p>
            {nextStage && statusOf(nextStage.id) !== 'locked' && (
              <button type="button" onClick={() => onOpenStage(nextStage.id)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}>
                Open {nextStage.name} <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : completeRefusal ? (
          <p className="mt-2 text-[13.5px]" style={muted}>
            {completeRefusal}
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="text-[13.5px]">Every request is decided. Approve People to open {nextStage?.name}.</p>
            <button
              type="button"
              onClick={() => {
                const step = completePeopleStage(setup);
                onStep(step);
                if (step.ok && nextStage) onOpenStage(nextStage.id);
              }}
              className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
            >
              Open {nextStage?.name} <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
