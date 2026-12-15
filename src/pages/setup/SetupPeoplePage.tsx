import React, { useContext, useEffect, useId, useState } from 'react';
import { SetupCaseChip, SetupCaseOpener } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';
import { ArrowRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { muted } from '../../components/setup/SetupCaseParts';
import { CheckList, ownerText, PeopleRequestView } from '../../components/setup/PeopleRequestView';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  accessRequestRefusal,
  accessRequestRows,
  completePeopleRefusal,
  completePeopleStage,
  confirmedMembers,
  movableRoleIds,
  peopleBoardRoleIds,
  peopleBoardRows,
  type SetupRoleGap,
  peopleCloseChecks,
  peopleFigures,
  peopleRowState,
  peopleWithNoRole,
  personName,
  POLICY_TIME_LIMIT_HOURS,
  proposeMove,
  remindAccessRequest,
  sendableRoleIds,
  SETUP_STAGES,
  setupHolds,
  setupTourRequestRoleId,
  type PeopleRowState,
  type SetupChange,
  type SetupStageId,
  type SetupStageStatus,
  type SetupState,
  type SetupStep,
  type SetupTourView,
  sendAccessRequests,
  setupExceptionHoldingOf,
  sponsorHoldsTopByContract,
  SETUP_BOOTSTRAP,
  SETUP_SPONSOR_ROLE_ID,
} from '../../data/setupData';
import { ExceptionHoldersCard } from '../../components/setup/ExceptionHoldersCard';
import type { RoleId } from '../../types/access';

interface SetupPeoplePageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  /** A change with no log line of its own: a draft edit to a proposal or a request. */
  onUpdate: (next: SetupState) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Onboarding tour: the request or list this screen opens on during the current step; null outside the tour. */
  tourView?: SetupTourView | null;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const CONTROL =
  'wc-control px-2.5 py-1.5 text-[13px] bg-[var(--wc-card)] focus:outline-2 focus:outline-offset-1 focus:outline-[var(--wc-primary)]';
const ROW_BUTTON = 'px-2.5 py-1.5 text-[12.5px] font-semibold whitespace-nowrap';
const controlStyle: React.CSSProperties = { border: '1px solid var(--wc-line-strong)', color: 'var(--wc-ink)' };

/** The state chip of a role on the board (EO-01). */
function stateChip(setup: SetupState, roleId: RoleId, state: PeopleRowState, forYou: boolean, isAdmin: boolean, gap: SetupRoleGap | null): { tone: string; text: string; note?: string } {
  // Kiran section 13, amendment 2: the sponsor holds the top role as named in the contract.
  const byContract = (state === 'no-group' || state === 'no-people') && sponsorHoldsTopByContract(setup) && roleId === SETUP_SPONSOR_ROLE_ID ? setupExceptionHoldingOf(setup, roleId, SETUP_BOOTSTRAP.sponsorId) : null;
  if (byContract) return { tone: 'wc-chip-amber', text: `${byContract.name} · exception`, note: byContract.reason };
  if (gap && (state === 'no-group' || state === 'no-people')) return { tone: 'wc-chip-amber', text: 'Role gap', note: gap.reason };
  const request = setup.people.requests[roleId];
  switch (state) {
    case 'not-sent':
      return { tone: 'wc-chip-neutral', text: 'Not sent' };
    case 'waiting':
      return { tone: 'wc-chip-amber', text: forYou ? 'Waiting for you' : 'With owner', note: `asked ${request?.askedAt.split(',')[0] ?? ''}` };
    case 'approved': {
      const n = request?.changes.length ?? 0;
      return { tone: 'wc-chip-ok', text: n ? `Approved · ${n} ${n === 1 ? 'change' : 'changes'}` : 'Approved' };
    }
    case 'sent-back':
      return { tone: 'wc-chip-bad', text: isAdmin ? 'Back with you to change' : `Back with ${request ? personName(request.sentById) : 'the first administrator'} to change` };
    case 'no-group':
    case 'no-people':
      return { tone: 'wc-chip-neutral', text: 'No one proposed', note: 'not a gap: the process flow does not need it' };
  }
}

const Figure: React.FC<{ value: React.ReactNode; label: string; tone?: 'amber' | 'bad' }> = ({ value, label, tone }) => (
  <div className="wc-card wc-card-pad">
    <div className="wc-figure text-[26px] xl:text-[30px] leading-none" style={{ color: tone === 'bad' ? 'var(--wc-bad)' : tone === 'amber' ? 'var(--wc-accent-ink)' : 'var(--wc-ink)' }}>
      {value}
    </div>
    <div className="mt-2 text-[13.5px]" style={muted}>
      {label}
    </div>
  </div>
);

/** "Propose a move": the first administrator moves a person from one role's proposal to another's. */
const MovePanel: React.FC<{ setup: SetupState; personId: string; onChange: (c: SetupChange) => string | null; onClose: () => void }> = ({ setup, personId, onChange, onClose }) => {
  const roles = movableRoleIds(setup, personId);
  const people = roles.flatMap((roleId) => accessRequestRows(setup, roleId).map((r) => ({ roleId, key: r.key, name: r.name })));
  const [pick, setPick] = useState('');
  const [to, setTo] = useState<RoleId | ''>('');
  const [error, setError] = useState<string | null>(null);
  const ids = { who: useId(), to: useId() };
  const chosen = people.find((p) => `${p.roleId}|${p.key}` === pick);
  return (
    <form
      className="wc-card wc-card-pad mt-4 grid gap-3"
      aria-label="Propose a move"
      onSubmit={(e) => {
        e.preventDefault();
        if (!chosen || !to) return;
        const r = onChange(proposeMove(setup, personId, chosen.key, chosen.roleId, to));
        setError(r);
        if (r === null) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <h2 className="wc-card-title">Propose a move</h2>
      <p className="text-[13.5px]" style={muted}>
        Move a person from one role's proposal to another's. The owner of the new role decides. Only roles not with an owner can change.
      </p>
      {people.length === 0 ? (
        <p className="text-[13.5px]">No proposal can change now: every request is with its owner or approved.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <label htmlFor={ids.who} className="text-[13px] font-semibold">
              Person
            </label>
            <select id={ids.who} autoFocus value={pick} onChange={(e) => setPick(e.target.value)} className={`${CONTROL} max-w-[340px]`} style={controlStyle}>
              <option value="">Choose a person</option>
              {roles.map((roleId) => (
                <optgroup key={roleId} label={roleName(roleId)}>
                  {people
                    .filter((p) => p.roleId === roleId)
                    .map((p) => (
                      <option key={`${roleId}|${p.key}`} value={`${roleId}|${p.key}`}>
                        {p.name}, proposed as {roleName(roleId)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="grid gap-1">
            <label htmlFor={ids.to} className="text-[13px] font-semibold">
              To the role
            </label>
            <select id={ids.to} value={to} onChange={(e) => setTo(e.target.value as RoleId | '')} className={CONTROL} style={controlStyle}>
              <option value="">Choose a role</option>
              {roles
                .filter((id) => id !== chosen?.roleId)
                .map((id) => (
                  <option key={id} value={id}>
                    {roleName(id)}
                  </option>
                ))}
            </select>
          </div>
          <button type="submit" disabled={!chosen || !to} className={`${chosen && to ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}>
            Propose the move
          </button>
          <button type="button" onClick={onClose} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
            Cancel
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
    </form>
  );
};

/** The red band under a request sent back: the owner's own words, and the first administrator's two ways on. */
const SentBackBand: React.FC<{ setup: SetupState; personId: string; roleId: RoleId }> = ({ setup, personId, roleId}) => {
  const request = setup.people.requests[roleId];
  if (!request) return null;
  return (
    <div className="px-4 py-3 rounded-[8px] text-[13.5px]" style={{ backgroundColor: 'var(--wc-bad-soft)', border: '1px solid var(--wc-bad)' }}>
      <p>
        <b className="font-semibold">{request.decidedById ? personName(request.decidedById) : ownerText(setup, roleId)}:</b> “{request.reason}”
      </p>
      {/* IN-01: changing and proposing again is done on the request, from the first administrator's Inbox. */}
      <div className="mt-2.5">
        <SetupCaseChip item={setupItemFor(setup, 'sent-back', { roleId })} personId={personId} />
      </div>
    </div>
  );
};

/**
 * Set-up stage 6, People (K16, Iris EO-01). The role board: every role's request, its state and
 * one action. Each request opens on its own page (s6), where only the owner of the role decides.
 */
export const SetupPeoplePage: React.FC<SetupPeoplePageProps> = ({ setup, personId, statusOf, onStep, onUpdate, onOpenStage, tourView = null }) => {
  const [openRoleId, setOpenRoleId] = useState<RoleId | null>(() => setupTourRequestRoleId(tourView));
  const [moving, setMoving] = useState(false);
  const [showNoRole, setShowNoRole] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openCase = useContext(SetupCaseOpener);
  /** IN-01: a request with an owner, or sent back, opens as its case; others open on this page. */
  const caseFor = (roleId: RoleId) => setupItemFor(setup, 'people', { roleId }) ?? setupItemFor(setup, 'sent-back', { roleId });
  const openRole = (roleId: RoleId) => {
    const c = caseFor(roleId);
    if (c) openCase(c.id);
    else setOpenRoleId(roleId);
  };
  // The onboarding tour opens the AP lead's request (s6) or the board.
  useEffect(() => {
    if (tourView) setOpenRoleId(setupTourRequestRoleId(tourView));
  }, [tourView]);

  const applyChange = (c: SetupChange): string | null => {
    if (!c.ok) return c.reason;
    onUpdate(c.next);
    return null;
  };
  const applyStep = (s: SetupStep) => {
    if (!s.ok) {
      setError(s.reason);
      return;
    }
    setError(null);
    onStep(s);
  };

  if (openRoleId) {
    return (
      <PeopleRequestView
        key={openRoleId}
        setup={setup}
        personId={personId}
        roleId={openRoleId}
        statusOf={statusOf}
        onStep={onStep}
        onUpdate={onUpdate}
        onBack={() => setOpenRoleId(null)}
      />
    );
  }

  const ids = peopleBoardRoleIds();
  const boardRows = peopleBoardRows(setup);
  const isAdmin = setupHolds(setup, personId, 'admin');
  const stageCurrent = statusOf('people') === 'current';
  const figures = peopleFigures(setup);
  const sendable = stageCurrent && isAdmin ? sendableRoleIds(setup, personId) : [];
  const closeChecks = peopleCloseChecks(setup);
  const completeRefusal = completePeopleRefusal(setup);
  const stageDone = statusOf('people') === 'done';
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'people') + 1];
  const noRole = peopleWithNoRole(setup);
  const forYou = ids.filter((id) => accessRequestRefusal(setup, personId, id) === null);

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader statusOf={statusOf} title="Bring people into their roles">
        {forYou.length > 0 && (
          <span className="wc-chip wc-chip-amber">
            <ChipDot />
            {forYou.length} waiting for you
          </span>
        )}
        {isAdmin && stageCurrent && (
          <>
            <button type="button" aria-expanded={moving} onClick={() => setMoving((v) => !v)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Propose a move
            </button>
            {sendable.length > 0 && (
              <button type="button" onClick={() => applyStep(sendAccessRequests(setup, personId))} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
                Send the {sendable.length === 1 ? '1 unsent request' : `${sendable.length} unsent requests`}
              </button>
            )}
          </>
        )}
      </SetupStageHeader>
      <p className="mt-2 max-w-[820px] text-[14px]" style={muted}>
        Each role has a proposal from the groups you kept. You send it; the owner of the role changes it where needed and
        approves. A person can sign in only after that.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[13.5px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
      {moving && <MovePanel setup={setup} personId={personId} onChange={applyChange} onClose={() => setMoving(false)} />}

      <div className="mt-5 grid gap-3 grid-cols-2 md:grid-cols-5">
        <Figure value={`${figures.rolesApproved} of ${figures.roles}`} label="roles approved" />
        <Figure
          value={`${figures.canSignIn}`}
          label={figures.rolesApproved === 0 ? `with a set-up account can sign in; nobody approved yet (${figures.read} read)` : `people can sign in (${figures.read} read)`}
        />
        <Figure value={figures.waiting} label="requests waiting on an owner" tone={figures.waiting ? 'amber' : undefined} />
        <Figure value={figures.sentBack} label={isAdmin ? 'owners asked you to change' : 'asked to change'} tone={figures.sentBack ? 'bad' : undefined} />
        <Figure value={figures.noRole} label="people in kept groups with no role" />
      </div>

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_300px]">
        <section data-tour="tour-setup-requests" className="wc-card overflow-hidden min-w-0" aria-labelledby="roles-title">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
            <h2 id="roles-title" className="wc-card-title">
              Roles
            </h2>
            <span className="text-[13px]" style={muted}>
              {boardRows.length} roles · {boardRows.filter((r) => r.gap).length} gaps
            </span>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full mt-2 text-[13px] border-collapse">
              <thead>
                <tr className="wc-label text-left">
                  <th scope="col" className="font-semibold pl-5 pr-3 py-2">Role</th>
                  <th scope="col" className="font-semibold px-3 py-2">Owner who decides</th>
                  <th scope="col" className="font-semibold px-3 py-2 text-right">Proposed</th>
                  <th scope="col" className="font-semibold px-3 py-2 text-right">Approved</th>
                  <th scope="col" className="font-semibold px-3 py-2">State</th>
                  <th scope="col" className="px-5 py-2"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {boardRows.map(({ roleId: id, gap }) => {
                  const topByContract = sponsorHoldsTopByContract(setup) && peopleRowState(setup, SETUP_SPONSOR_ROLE_ID) !== 'approved';
                  const state = peopleRowState(setup, id);
                  const mine = forYou.includes(id);
                  const chip = stateChip(setup, id, state, mine, isAdmin, gap);
                  const proposed = accessRequestRows(setup, id).length;
                  const approved = state === 'approved' ? confirmedMembers(setup, id).length : null;
                  const open = (label: string, primary = false) => (
                    <button
                      type="button"
                      onClick={() => openRole(id)}
                      className={`${primary ? 'wc-btn-primary' : 'wc-btn-secondary'} ${ROW_BUTTON} cursor-pointer`}
                    >
                      {label}
                      <span className="sr-only"> · {roleName(id)}</span>
                    </button>
                  );
                  let action: React.ReactNode;
                  if (mine) action = open('Open the case', true);
                  else if (state === 'not-sent') action = open(isAdmin && stageCurrent ? 'Review and send' : 'Open');
                  else if (state === 'waiting')
                    action = isAdmin ? (
                      <button type="button" onClick={() => applyStep(remindAccessRequest(setup, personId, id))} className={`wc-btn-secondary ${ROW_BUTTON} cursor-pointer`}>
                        Remind<span className="sr-only"> the owner of {roleName(id)}</span>
                      </button>
                    ) : (
                      open('Open')
                    );
                  else if (state === 'approved') action = open(setup.people.requests[id]?.changes.length ? 'See changes' : 'Open');
                  else if (state === 'sent-back') action = open('Open');
                  else if (topByContract && id === SETUP_SPONSOR_ROLE_ID) action = null;
                  else if (isAdmin && stageCurrent && !setup.iam && ids.includes(id)) action = open('Propose by hand');
                  else if (isAdmin && stageCurrent && !setup.iam && gap)
                    // Requester and Budget owner: no directory group gives them, so stage 6 has no request to fill by hand.
                    action = (
                      <span className="block max-w-[220px] text-left text-[12px]" style={muted}>
                        Cannot be proposed by hand: no directory group gives this role. The sponsor can accept the gap in stage 8.
                      </span>
                    );
                  else action = null;
                  const reminders = setup.people.requests[id]?.reminders ?? 0;
                  return (
                    <React.Fragment key={id}>
                      <tr style={{ borderTop: '1px solid var(--wc-line)' }}>
                        <th scope="row" className="pl-5 pr-3 py-3 text-left text-[14px] font-semibold">
                          {ids.includes(id) ? (
                            <button type="button" onClick={() => openRole(id)} className="text-left cursor-pointer hover:underline">
                              {roleName(id)}
                            </button>
                          ) : (
                            roleName(id)
                          )}
                        </th>
                        <td className="px-3 py-3">{topByContract && id === SETUP_SPONSOR_ROLE_ID ? 'No second approver: named in the contract' : ownerText(setup, id)}</td>
                        <td className="px-3 py-3 tabular-nums text-right">{proposed}</td>
                        <td className="px-3 py-3 tabular-nums text-right">{approved ?? <span aria-label="none yet">-</span>}</td>
                        <td className="px-3 py-3">
                          {state === 'waiting' && caseFor(id) ? (
                            <SetupCaseChip item={caseFor(id)} personId={personId} className="whitespace-nowrap" />
                          ) : (
                            <span className={`wc-chip ${chip.tone} whitespace-nowrap`}>
                              <ChipDot />
                              {chip.text}
                            </span>
                          )}
                          {(chip.note || (reminders > 0 && state === 'waiting')) && (
                            <span className="block mt-1 text-[12px]" style={muted}>
                              {[chip.note, reminders > 0 && state === 'waiting' ? `reminded ${reminders === 1 ? 'once' : `${reminders} times`}` : null].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="pl-2 pr-4 py-3 text-right">{action}</td>
                      </tr>
                      {state === 'sent-back' && (
                        <tr>
                          <td colSpan={6} className="px-5 pb-3">
                            <SentBackBand setup={setup} personId={personId} roleId={id} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="px-5 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
            After {POLICY_TIME_LIMIT_HOURS} hours without an answer a request goes to the role above.
            {isAdmin ? ' You cannot approve any request yourself.' : ''}
          </p>
        </section>

        <div className="grid gap-5 min-w-0">
          <ExceptionHoldersCard setup={setup} />
          <section className="wc-card wc-card-pad" aria-labelledby="close-title">
            <h2 id="close-title" className="wc-card-title">
              Before stage 6 can close
            </h2>
            <CheckList checks={closeChecks} />
            <p className="mt-3 text-[13px]" style={muted}>
              A gap can be accepted by the sponsor in stage 8, with a reason. It is then shown on the go-live record.
            </p>
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="no-role-title">
            <h2 id="no-role-title" className="wc-card-title">
              People with no role
            </h2>
            <p className="mt-2 text-[13.5px]" style={muted}>
              {noRole.length === 0
                ? 'Everyone in a kept group is proposed for a role.'
                : `${noRole.length === 1 ? '1 person is' : `${noRole.length} people are`} in a kept group that gives no role. They cannot sign in. Propose one for a role with no group by hand, or leave them.`}
            </p>
            {noRole.length > 0 && (
              <>
                <button type="button" aria-expanded={showNoRole} onClick={() => setShowNoRole((v) => !v)} className={`mt-3 wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                  {showNoRole ? 'Hide the list' : `See the ${noRole.length === 1 ? 'person' : `${noRole.length} people`}`}
                </button>
                {showNoRole && (
                  <ul className="mt-3 grid gap-1.5 text-[13.5px]">
                    {noRole.map((p) => (
                      <li key={p.key}>
                        {p.name} <span style={muted}>· {p.jobTitle}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="gets-title">
            <h2 id="gets-title" className="wc-card-title">
              What each person gets
            </h2>
            <p className="mt-2 text-[13.5px]" style={muted}>
              When an owner approves, each person can sign in with that role and the scope the owner set, and sees what they
              can and cannot do. Their cover is the person the owner marked as cover.
            </p>
          </section>
        </div>
      </div>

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
            <p className="text-[13.5px]">Every role with people is approved by its owner. Close this stage to open {nextStage?.name}.</p>
            <button
              type="button"
              onClick={() => {
                const step = completePeopleStage(setup);
                applyStep(step);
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
