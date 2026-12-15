import { focusConnectAnotherSystem } from '../../components/setup/ConnectAnotherSystem';
import React, { useContext, useEffect, useId, useState } from 'react';
import { withVerb } from '../../access/wording';
import { SetupCaseChip, SetupCaseOpener } from '../../components/setup/SetupCaseLink';
import { findSetupInboxItem, setupInboxFor, setupItemFor } from '../../domain/setupInbox';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { CaseMeta, CheckRow, DecisionCard, Facts, muted, StepBar, StepLine, UndoForTenSeconds } from '../../components/setup/SetupCaseParts';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  addMinutes,
  approveMoveUp,
  approveScreeningRefusal,
  sendScreeningRefusal,
  sendScreeningRequest,
  AssignmentCase,
  assignmentDeciderRoleId,
  setupRequestDecider,
  assignmentFor,
  catalogueEntry,
  completeDigitalRefusal,
  completeDigitalStage,
  DATA_CHECKED_AT,
  decideAssignment,
  decideAssignmentRefusal,
  declineMoveUp,
  declineRecommendation,
  declineRecommendationRefusal,
  decideMoveUpRefusal,
  digitalCounts,
  digitalRowState,
  DigitalRowState,
  evaluateUnderRole,
  FIRST_MONTH_END,
  GO_LIVE_STAGE_NAME as GO_LIVE_STAGE_LABEL,
  GO_LIVE_STARTS,
  MONTH_END_PASSED_DAY,
  MOVE_UP_APPROVE_OPENS,
  moveUpDeciderRoleId,
  PEOPLE_ONLY_REASON,
  STARTING_MODE,
  assignmentMode,
  personName,
  setupPersonWithRole,
  proposalDifferences,
  proposeAssignment,
  proposeMoveUpRefusal,
  proposeRefusal,
  PROPOSE_ADMIN_ONLY,
  notReadyHelp,
  RECOMMENDED_AT,
  RECOMMENDED_ON,
  recommendSystems,
  requestTimerText,
  roleCandidates,
  roleMapStages,
  roleAbilities,
  roleScopeOptions,
  rolesNoDigitalEmployeeFits,
  runUnderRoleOptions,
  SETUP_REQUEST_HOURS_LEFT,
  SETUP_STAGES,
  SETUP_SYSTEMS,
  SETUP_TOUR_CAPTIONS,
  setupHolderCount,
  setupRecommendations,
  setupRoleHolderIds,
  setupRoleHolderNames,
  setupRoleHolders,
  setupTourChooseRoleId,
  SetupTourView,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  toggleReminder,
  undoAssignmentDecision,
  withdrawAssignment,
  withdrawAssignmentRefusal,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';
import { EmployeeMode } from '../../components/EmployeeMode';
import type { Recommendation } from '../../utils/recommendDigitalEmployees';
import { demoNow } from '../../utils/demoClock';
import { isEnabledIn, notEnabledForLabel } from '../../data/setup/enablement';
import { enableEmployee, enableEmployeeRefusal } from '../../data/setupData';

interface SetupDigitalEmployeesPageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Onboarding tour: the case, choice or list this screen opens on during the current step; null outside the tour. */
  tourView?: SetupTourView | null;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const lowerFirst = (t: string) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const joinAnd = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
const article = (word: string) => (/^[AEIOU]/.test(word) ? 'An' : 'A');

const LINK = 'font-semibold cursor-pointer text-left';
const LINK_STYLE = { color: 'var(--wc-primary)' } as const;
const FIELD_STYLE = { border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' } as const;

/** The person who decides for a role's digital employee: the first holder of the role that owns it. */
const deciderPerson = (setup: SetupState, roleId: RoleId) => setupRequestDecider(setup, roleId).personIds[0];
/** "Claire Bennett", or "the Controller" when the owner's role has no holder yet. */
const deciderName = (setup: SetupState, roleId: RoleId) => {
  const holder = deciderPerson(setup, roleId);
  return holder ? personName(holder) : `the ${roleName(assignmentDeciderRoleId(roleId))}`;
};
const upperFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Prepares 4 of 6 steps of this role: a, b. Stays with people: c." */
const StepsSentence: React.FC<{ rec: Recommendation }> = ({ rec }) => {
  const prepares = rec.steps.filter((s) => s.prepares).map((s) => lowerFirst(s.text));
  const stays = rec.steps.filter((s) => !s.prepares).map((s) => lowerFirst(s.text));
  return (
    <p className="mt-2 text-[13.5px]">
      <StepBar n={rec.coversN} m={rec.ofM} />
      Prepares <b>{rec.coversN} of {rec.ofM}</b> steps of this role{prepares.length > 0 && <>: <b className="font-semibold">{joinAnd(prepares)}</b></>}.
      {stays.length > 0 && <span style={muted}> Stays with people: {joinAnd(stays)}.</span>}
    </p>
  );
};

const signalText = (rec: Recommendation) => `${rec.signal.source}, read ${rec.signal.date}: ${lowerFirst(rec.signal.text)}`;

/** QA: what the user did that makes this a recommendation, before any volume figure. */
const becauseText = (setup: SetupState, rec: Recommendation): string => {
  const holders = setupRoleHolderNames(setup, rec.roleId);
  const connected = rec.systems.filter((x) => x.connected).map((x) => x.name);
  const parts = [
    holders.length ? `${holders.length > 2 ? `${holders.slice(0, 2).join(', ')} and ${holders.length - 2} more` : joinAnd(holders)} ${holders.length === 1 ? 'holds' : 'hold'} ${rec.roleName}` : null,
    connected.length ? `${joinAnd(connected)} connected` : null,
    setup.policy.approvedById ? `policy approved by ${personName(setup.policy.approvedById)}` : null,
  ].filter((x): x is string => x !== null);
  return parts.length ? `Because ${parts.join('; ')}. ` : '';
};

/** Role chip, arrow, digital employee. */
const RoleToEmployee: React.FC<{ rec: Recommendation; large?: boolean }> = ({ rec, large }) => (
  <span className="inline-flex flex-wrap items-center gap-2">
    <span className="wc-chip wc-chip-primary">{rec.roleName}</span>
    <span aria-hidden="true" style={muted}>→</span>
    <span className="sr-only">runs</span>
    <span className={large ? 'text-[16px] font-semibold' : 'font-semibold'}>{rec.name}</span>
  </span>
);

/** The steps, data and checks behind a recommendation: the same block on the Admin's screen and in the role owner's case. */
const Evidence: React.FC<{ rec: Recommendation; withDryRun?: boolean }> = ({ rec, withDryRun }) => (
  <>
    <h3 className="wc-label mt-4">What the {rec.roleName} role does · from the role map</h3>
    <div className="mt-1.5">
      {rec.steps.map((s, i) => (
        <StepLine key={i} text={s.text} code={s.stepCode} prepares={s.prepares} roleName={rec.roleName} />
      ))}
    </div>
    <h3 className="wc-label mt-4">What Norvik's data says</h3>
    <p className="mt-1.5 text-[13.5px]">
      {rec.signal.source}, read {rec.signal.date}. {rec.signal.text}
      {withDryRun && ' The dry run in stage 8 will show what it would have done on May invoices.'}
    </p>
    <h3 className="wc-label mt-4">Checks</h3>
    <div className="mt-1">
      {rec.checks.map((c) => (
        <CheckRow key={c.id} label={c.label} value={c.value} passed={c.passed} />
      ))}
    </div>
  </>
);

/** The amber band the role owner sees when not every input was met (Kiran 9.6). */
const ShortfallBand: React.FC<{ shortfalls: string[]; who: string }> = ({ shortfalls, who }) =>
  shortfalls.length === 0 ? null : (
    <div className="mt-3 p-3 rounded-[10px] text-[13px]" style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}>
      <b className="font-semibold">{who}</b>
      <ul className="mt-1 list-disc pl-5">
        {shortfalls.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </div>
  );

const ASSIGNMENT_OUTCOMES = ['approve', 'send-back', 'decline'] as const;

/* ---------- The list (EO-03, e3) ---------- */

/** The state chip and the one main action on the right of a row. */
const RowState: React.FC<{
  rec: Recommendation;
  row: DigitalRowState;
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
  onChoose: (roleId: RoleId, employeeId: string) => void;
  onOpenCase: (id: string) => void;
  onOpenSystems: () => void;
}> = ({ rec, row, setup, personId, onStep, onChoose, onOpenCase, onOpenSystems }) => {
  const review = (label: string, primary: boolean) => (
    <button
      type="button"
      onClick={() => onChoose(rec.roleId, rec.employeeId)}
      className={primary ? `wc-btn-primary ${SETUP_BUTTON} cursor-pointer` : LINK}
      style={primary ? undefined : LINK_STYLE}
    >
      {label}
      <span className="sr-only">: {rec.name}</span>
    </button>
  );
  switch (row.kind) {
    case 'not-proposed':
      return (
        <>
          <span className="wc-chip wc-chip-neutral">Not proposed</span>
          {/* Access spec section 14.1: recommending never enables. */}
          {!isEnabledIn(setup, rec.employeeId) && (
            <span className="wc-chip wc-chip-amber" data-not-enabled>
              <ChipDot />
              {notEnabledForLabel()}
            </span>
          )}
          {review('Review and propose', true)}
          <span style={muted}>{withVerb(upperFirst(deciderName(setup, rec.roleId)), 'decides', 'decide')}</span>
        </>
      );
    case 'proposed': {
      const a = row.assignment;
      const withdrawBlock = withdrawAssignmentRefusal(setup, personId, a.id);
      const assignmentItem = findSetupInboxItem(setup, a.id);
      return (
        <>
          {/* IN-01: "With <name>" links to the case in the role owner's Inbox; the decision is made there. */}
          {assignmentItem ? (
            <SetupCaseChip item={assignmentItem} personId={personId} />
          ) : (
            <span className="wc-chip wc-chip-amber">
              <ChipDot />
              Proposed · with {deciderName(setup, a.roleId)}
            </span>
          )}
          <span className="flex flex-wrap gap-3 md:justify-end">
            {withdrawBlock === null && (
              <button type="button" onClick={() => onStep(withdrawAssignment(setup, personId, a.id))} className={LINK} style={LINK_STYLE}>
                Withdraw
              </button>
            )}
          </span>
          <span style={muted}>
            {a.id} sent {a.proposedAt} {a.changes.length ? `with changes: ${a.changes.map(lowerFirst).join('; ')}` : 'as recommended'}
            {a.roleId !== rec.roleId ? `, under ${roleName(a.roleId)}` : ''}
          </span>
        </>
      );
    }
    case 'assigned': {
      // INT-11, EO-03 and EO-04: an assigned digital employee links to its joining record; a paused one says so.
      const pause = (setup.joining?.pauses ?? []).find((p) => p.assignmentId === row.assignment.id);
      return (
        <>
          {pause ? (
            <span className="wc-chip wc-chip-bad">
              <ChipDot />
              Paused · joining stopped
            </span>
          ) : (
            <span className="inline-flex flex-col items-start gap-1">
              <span className="wc-chip wc-chip-ok">
                <ChipDot />
                Assigned
              </span>
              <EmployeeMode employeeId={row.assignment.employeeId} {...assignmentMode(row.assignment)} />
            </span>
          )}
          <span className="flex flex-wrap gap-3 md:justify-end">
            <a href={`#/setup/digital-employees/${encodeURIComponent(row.assignment.employeeId)}`} className={LINK} style={LINK_STYLE}>
              Open its record
            </a>
            <button type="button" onClick={() => onOpenCase(row.assignment.id)} className={LINK} style={LINK_STYLE}>
              Open the approved case
            </button>
          </span>
          <span style={muted}>
            {pause
              ? `Paused by ${personName(pause.byId)} · ${pause.reason}. It does not run in the dry run or at go-live.`
              : `Approved by ${personName(row.assignment.decidedById ?? '')} · ${row.assignment.scope.label}${row.assignment.roleId !== rec.roleId ? ` · under ${roleName(row.assignment.roleId)}` : ''}`}
          </span>
        </>
      );
    }
    case 'declined':
      return (
        <>
          <span className="wc-chip wc-chip-bad">
            <ChipDot />
            Declined by {personName(row.assignment.decidedById ?? '')}
          </span>
          <span>{row.assignment.reason}</span>
          <span style={muted}>Comes back when something it depends on changes</span>
        </>
      );
    case 'sent-back':
      return (
        <>
          <span className="wc-chip wc-chip-amber">
            <ChipDot />
            Asked to change by {personName(row.assignment.decidedById ?? '')}
          </span>
          {review('Change and propose again', true)}
          {withdrawAssignmentRefusal(setup, personId, row.assignment.id) === null && (
            <button type="button" onClick={() => onStep(withdrawAssignment(setup, personId, row.assignment.id))} className={LINK} style={LINK_STYLE}>
              Withdraw
            </button>
          )}
          <button type="button" onClick={() => onOpenCase(row.assignment.id)} className={LINK} style={LINK_STYLE}>
            Open {row.assignment.id}
          </button>
        </>
      );
    case 'needs-system': {
      const reminded = setup.digital.reminders.includes(rec.employeeId);
      return (
        <>
          {rec.missingSystems.map((s) => (
            <span key={s.id} className="wc-chip wc-chip-amber">
              <ChipDot />
              Needs {lowerFirst(s.name)}
            </span>
          ))}
          <span className="flex flex-wrap gap-3 md:justify-end">
            <button
              type="button"
              aria-pressed={reminded}
              onClick={() => onStep(toggleReminder(setup, personId, rec))}
              className={LINK}
              style={LINK_STYLE}
            >
              {reminded ? 'Reminder on · turn off' : 'Remind me when ready'}
            </button>
            {/* QA item 2: the way to connect what is missing. The owner cannot approve it until then. */}
            {rec.missingSystems.some((s) => s.id !== 'sanctions-screening') && (
              <button
                type="button"
                onClick={() => {
                  onOpenSystems();
                  if (setup.systems.sentIds) focusConnectAnotherSystem();
                }}
                className={LINK}
                style={LINK_STYLE}
              >
                {setup.systems.sentIds ? 'Propose connecting it in Systems' : 'Open Systems'}
              </button>
            )}
            {review('Propose anyway', false)}
          </span>
          <span style={muted}>
            {notReadyHelp(setup, rec.employeeId, rec.roleId)} {upperFirst(deciderName(setup, rec.roleId))} cannot approve it until then.
          </span>
        </>
      );
    }
    case 'not-now': {
      // QA PR18 item 2: a set-aside digital employee can be proposed at any later time, during
      // set-up and after go-live, by whoever may propose (an Admin); anyone else is told who can.
      const block = proposeRefusal(setup, personId, { employeeId: rec.employeeId, roleId: rec.roleId });
      const adminNames = setupRoleHolderIds(setup, 'admin').map(personName);
      return (
        <>
          <span className="wc-chip wc-chip-neutral">Not now · {row.reason}</span>
          {block === null ? (
            review('Propose it now', true)
          ) : (
            <span style={muted}>
              {block === PROPOSE_ADMIN_ONLY && adminNames.length > 0
                ? `${joinAnd(adminNames)} (${roleName('admin')}) can propose it now; ${deciderName(setup, rec.roleId)} then approves it.`
                : block}
            </span>
          )}
          <span style={muted}>Set aside by {personName(row.byId)}. Comes back when something it depends on changes, or when it is proposed</span>
        </>
      );
    }
    case 'not-yet':
      return (
        <>
          <span className="wc-chip wc-chip-neutral">Not recommended</span>
          {review('Review anyway', false)}
          {/* QA PR 17 (no holder, item 4): a role with no holder says how it gets one. */}
          {setup.running && setupRoleHolderIds(setup, rec.roleId).length === 0 && setupItemFor(setup, 'role-gap', { roleId: rec.roleId }) && (
            <>
              <span style={muted}>
                Nobody holds {roleName(rec.roleId)}. The first administrator proposes a holder by hand; once the owner approves, this becomes ready to propose.
              </span>
              <SetupCaseChip item={setupItemFor(setup, 'role-gap', { roleId: rec.roleId })} personId={personId} />
            </>
          )}
        </>
      );
    case 'designed':
      return null;
  }
};

/** One row of the list: role, arrow, digital employee, its share of the role's work, one line from Norvik's data, and its state. */
const RecommendationRow: React.FC<{
  rec: Recommendation;
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
  onChoose: (roleId: RoleId, employeeId: string) => void;
  onOpenCase: (id: string) => void;
  onOpenSystems: () => void;
}> = ({ rec, setup, personId, onStep, onChoose, onOpenCase, onOpenSystems }) => {
  const row = digitalRowState(setup, rec);
  const highlighted = row.kind === 'proposed';
  return (
    <li
      className="px-5 py-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(200px,260px)] [&+&]:border-t"
      style={{
        borderColor: 'var(--wc-line)',
        ...(highlighted ? { backgroundColor: 'var(--wc-primary-soft)', boxShadow: 'inset 3px 0 0 var(--wc-primary)' } : {}),
      }}
    >
      <div className="min-w-0">
        <RoleToEmployee rec={rec} large />
        <StepsSentence rec={rec} />
        <p className="mt-1.5 text-[13px]" style={muted}>
          {rec.group === 'not-yet' && rec.reason ? rec.reason : `${becauseText(setup, rec)}${signalText(rec)}`}
        </p>
        {row.kind === 'sent-back' && (
          <p className="mt-2 px-3 py-2 rounded-[8px] text-[13px]" style={{ backgroundColor: 'var(--wc-bad-soft)', color: 'var(--wc-bad)' }}>
            {personName(row.assignment.decidedById ?? '')}: “{row.assignment.reason}”
          </p>
        )}
      </div>
      <div className="flex flex-col items-start md:items-end gap-2 text-[13px] md:text-right">
        <RowState rec={rec} row={row} setup={setup} personId={personId} onStep={onStep} onChoose={onChoose} onOpenCase={onOpenCase} onOpenSystems={onOpenSystems} />
      </div>
    </li>
  );
};

const GroupHeading: React.FC<{ label: string; count: number }> = ({ label, count }) => (
  <h2
    className="flex items-center justify-between px-5 py-3 wc-label"
    style={{ backgroundColor: 'var(--wc-surface-subtle)', borderTop: '1px solid var(--wc-line)', borderBottom: '1px solid var(--wc-line)' }}
  >
    {label}
    <span className="tabular-nums">{count}</span>
  </h2>
);

/** "Roles nothing in the catalogue fits", with "Look at a role anyway". */
const NoFitRoles: React.FC<{ onChoose: (roleId: RoleId) => void }> = ({ onChoose }) => {
  const roles = rolesNoDigitalEmployeeFits();
  const [open, setOpen] = useState(false);
  const [roleId, setRoleId] = useState<RoleId | ''>('');
  const selectId = useId();
  const all = [...new Set(roleMapStages().flatMap((s) => s.roleIds))];
  return (
    <div>
      <GroupHeading label="Roles nothing in the catalogue fits" count={roles.length} />
      <div className="px-5 py-3.5 text-[13.5px]">
        {roles.length > 0 ? `${joinAnd(roles.map(roleName))}. Their steps stay with people. ` : 'Every role in the role map has a digital employee in the catalogue. '}
        {!open ? (
          <button type="button" onClick={() => setOpen(true)} className={LINK} style={LINK_STYLE}>
            Look at a role anyway
          </button>
        ) : (
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <label htmlFor={selectId} className="sr-only">
              Role
            </label>
            <select
              id={selectId}
              value={roleId}
              onChange={(e) => setRoleId(e.target.value as RoleId | '')}
              className="rounded-[8px] px-2.5 py-1.5 text-[13.5px]"
              style={FIELD_STYLE}
            >
              <option value="">Choose a role</option>
              {all.map((id) => (
                <option key={id} value={id}>
                  {roleName(id)}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!roleId}
              onClick={() => roleId && onChoose(roleId)}
              className={`${roleId ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
            >
              See what fits
            </button>
          </span>
        )}
      </div>
    </div>
  );
};

/* ---------- Choose a digital employee for a role, and propose (s7) ---------- */

const ChooseForRole: React.FC<{
  roleId: RoleId;
  initialEmployeeId: string | null;
  setup: SetupState;
  personId: string;
  statusOf: SetupDigitalEmployeesPageProps['statusOf'];
  onStep: (step: SetupStep) => void;
  onBack: () => void;
  onOpenCase: (id: string) => void;
}> = ({ roleId, initialEmployeeId, setup, personId, statusOf, onStep, onBack, onOpenCase }) => {
  const candidates = roleCandidates(setup, roleId);
  const first = candidates.find((c) => c.rec.status === 'live') ?? candidates[0];
  const [choice, setChoice] = useState<string>(() => initialEmployeeId ?? first?.rec.employeeId ?? 'not-now');
  const [runUnder, setRunUnder] = useState<RoleId>(roleId);
  const [scopeId, setScopeId] = useState('all');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const counts = digitalCounts(setup);
  const ids = { runUnder: useId(), scope: useId(), reason: useId(), group: useId() };
  const roleHolders = setupRoleHolders(setup, roleId);
  const stepsInMap = new Set(
    roleMapStages()
      .flatMap((st) => st.steps)
      .filter((st) => st.workRoleId === roleId || st.decisions.some((d) => d.roleId === roleId))
      .map((st) => st.code),
  ).size;
  // "Not now" sets aside the recommendation the catalogue makes for this role.
  const recommendedHere = candidates.find((c) => c.recommended && c.rec.status === 'live');
  const chosen = candidates.find((c) => c.rec.employeeId === choice);

  const pick = (employeeId: string) => {
    setChoice(employeeId);
    setRunUnder(roleId);
    setScopeId('all');
    setError(null);
  };

  const header = (
    <>
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['digital-employees']} statusOf={statusOf} title="Recommended for Norvik">
        <Counters counts={counts} />
      </SetupStageHeader>
      <p className="mt-2 max-w-[820px] text-[14px]" style={muted}>
        Worked out from the roles, people and systems set up in the earlier stages. These are suggestions. Nothing is assigned until you
        propose it and the owner of the role approves.
      </p>
    </>
  );

  const ownerOfRole = deciderName(setup, roleId);

  return (
    <div className="max-w-[1180px]">
      {header}
      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="wc-card wc-card-pad min-w-0" aria-labelledby={`${ids.group}-title`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id={`${ids.group}-title`} className="wc-label">
                Which digital employee for this role?
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px]" style={muted}>
                <span className="wc-chip wc-chip-primary">{roleName(roleId)}</span>
                {stepsInMap} {stepsInMap === 1 ? 'step' : 'steps'} in the role map · {roleHolders.length} {roleHolders.length === 1 ? 'holder' : 'holders'} approved · owner{' '}
                {ownerOfRole}
              </p>
            </div>
            <button type="button" onClick={onBack} className={`${LINK} inline-flex items-center gap-1.5`} style={LINK_STYLE}>
              <ArrowLeft size={14} aria-hidden="true" /> Back to all recommendations
            </button>
          </div>

          <fieldset className="mt-4 grid gap-3">
            <legend className="sr-only">Digital employee for the {roleName(roleId)} role</legend>
            {candidates.length === 0 && (
              <p className="p-4 rounded-[10px] text-[13.5px]" style={{ backgroundColor: 'var(--wc-surface-subtle)' }}>
                Nothing in the catalogue fits this role. Its steps stay with people.
              </p>
            )}
            {candidates.map((c, i) => {
              const r = c.rec;
              const designed = r.status === 'designed';
              const selected = choice === r.employeeId;
              const failing = r.checks.filter((x) => !x.passed);
              const tag = designed
                ? 'Designed, not live'
                : c.recommended && i === 0 && r.group === 'ready'
                  ? 'Recommended · covers the most steps'
                  : c.recommended && r.group === 'ready-when'
                    ? 'Recommended when ready'
                    : 'Not recommended';
              return (
                <label
                  key={r.employeeId}
                  className={`block p-4 rounded-[12px] ${designed ? '' : 'cursor-pointer'}`}
                  style={{
                    border: `1px solid ${selected ? 'var(--wc-primary)' : 'var(--wc-line)'}`,
                    backgroundColor: selected ? 'var(--wc-primary-soft)' : designed ? 'var(--wc-surface-subtle)' : undefined,
                  }}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2.5">
                      <input
                        type="radio"
                        name={ids.group}
                        value={r.employeeId}
                        checked={selected}
                        disabled={designed}
                        onChange={() => pick(r.employeeId)}
                      />
                      <span className="text-[15px] font-semibold">{r.name}</span>
                    </span>
                    <span
                      className={`text-[12.5px] font-semibold ${tag.startsWith('Recommended') ? '' : 'wc-chip wc-chip-neutral'}`}
                      style={tag.startsWith('Recommended') ? LINK_STYLE : undefined}
                    >
                      {tag}
                    </span>
                  </span>
                  <StepsSentence rec={r} />
                  {r.systems.length > 0 && (
                    <p className="mt-1.5 text-[13px]" style={muted}>
                      Needs {joinAnd(r.systems.map((x, k) => (k === 0 ? x.name : lowerFirst(x.name))))}
                      {' · '}
                      {r.missingSystems.length === 0 ? (
                        r.systems.length === 1 ? 'connected' : r.systems.length === 2 ? 'both connected' : 'all connected'
                      ) : (
                        <span style={{ color: 'var(--wc-accent-ink)' }}>{joinAnd(r.missingSystems.map((x) => lowerFirst(x.name)))} not connected</span>
                      )}
                    </p>
                  )}
                  {designed ? (
                    <p className="mt-1.5 text-[13px]" style={muted}>
                      Cannot be proposed until it is live.
                    </p>
                  ) : failing.length === 0 ? (
                    <p className="mt-1.5 text-[13px] inline-flex items-center gap-1.5" style={{ color: 'var(--wc-ok)' }}>
                      <Check size={14} aria-hidden="true" /> All {r.checks.length} checks pass
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-accent-ink)' }}>
                      {failing.map((x) => `${x.label}: ${lowerFirst(x.value)}`).join('. ')}.{' '}
                      {setupHolderCount(setup, roleId) > 0 ? `You can still propose it. ${upperFirst(ownerOfRole)} will see what falls short.` : ''}
                    </p>
                  )}
                  {c.whyNotFirst && !designed && (
                    <p className="mt-1 text-[12.5px]" style={muted}>
                      Why it is not the first recommendation: {lowerFirst(c.whyNotFirst)}
                    </p>
                  )}
                </label>
              );
            })}
            {recommendedHere && (
              <label
                className="block p-4 rounded-[12px] cursor-pointer"
                style={{ border: `1px dashed ${choice === 'not-now' ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}` }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <input type="radio" name={ids.group} value="not-now" checked={choice === 'not-now'} onChange={() => pick('not-now')} />
                  <span className="text-[15px] font-semibold">Not now</span>
                </span>
                <span className="block mt-1.5 text-[13px]" style={muted}>
                  The {roleName(roleId)}s keep all their steps. A reason is asked for. The recommendation comes back only when something it
                  depends on changes.
                </span>
              </label>
            )}
          </fieldset>
        </section>

        <section data-tour="tour-setup-why" className="wc-card-next wc-card-pad min-w-0" aria-labelledby="proposing-title">
          <div className="wc-label" style={LINK_STYLE}>
            What you are proposing
          </div>
          {choice === 'not-now' && recommendedHere ? (
            <>
              <h2 id="proposing-title" className="wc-card-title mt-1.5">
                Not now: the {recommendedHere.rec.name} for the {roleName(roleId)} role
              </h2>
              <label htmlFor={ids.reason} className="block mt-4 text-[13px]">
                <b className="font-semibold">Reason</b> <span style={muted}>· required</span>
              </label>
              <textarea
                id={ids.reason}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Say why, for the audit trail"
                className="mt-1.5 w-full rounded-[8px] px-3 py-2 text-[13.5px]"
                style={FIELD_STYLE}
              />
              {(() => {
                const block = declineRecommendationRefusal(setup, personId, recommendedHere.rec);
                const ready = !block && reason.trim().length > 0;
                return (
                  <>
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => {
                        const step = declineRecommendation(setup, personId, recommendedHere.rec, reason);
                        if (!step.ok) setError(step.reason);
                        else {
                          onStep(step);
                          onBack();
                        }
                      }}
                      className={`mt-3 ${ready ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
                    >
                      Not now, with this reason
                    </button>
                    {(block || error) && (
                      <p className="mt-2 text-[12.5px]" style={muted}>
                        {error ?? block}
                      </p>
                    )}
                  </>
                );
              })()}
            </>
          ) : chosen ? (
            <ProposalForm
              key={chosen.rec.employeeId}
              rec={chosen.rec}
              setup={setup}
              personId={personId}
              runUnder={runUnder}
              scopeId={scopeId}
              ids={ids}
              onRunUnder={(r) => {
                setRunUnder(r);
                setScopeId('all');
              }}
              onScope={setScopeId}
              onStep={onStep}
              onOpenCase={onOpenCase}
            />
          ) : (
            <p className="mt-2 text-[13.5px]" style={muted}>
              Nothing to propose for this role.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};

/** The right column of s7: runs under, scope, cases go to, starts in, then propose. */
const ProposalForm: React.FC<{
  rec: Recommendation;
  setup: SetupState;
  personId: string;
  runUnder: RoleId;
  scopeId: string;
  ids: { runUnder: string; scope: string };
  onRunUnder: (roleId: RoleId) => void;
  onScope: (id: string) => void;
  onStep: (step: SetupStep) => void;
  onOpenCase: (id: string) => void;
}> = ({ rec, setup, personId, runUnder, scopeId, ids, onRunUnder, onScope, onStep, onOpenCase }) => {
  const options = runUnderRoleOptions(rec.employeeId);
  const roleOptions = options.includes(runUnder) ? options : [runUnder, ...options];
  const scopes = roleScopeOptions(setup, runUnder);
  const proposal = { employeeId: rec.employeeId, roleId: runUnder, scopeId };
  const { changes, shortfalls } = proposalDifferences(setup, proposal);
  const block = proposeRefusal(setup, personId, proposal);
  const open = assignmentFor(setup, rec.employeeId);
  const holders = setupRoleHolderNames(setup, runUnder);
  const owner = deciderName(setup, runUnder);
  const entry = catalogueEntry(rec.employeeId);
  return (
    <>
      <h2 id="proposing-title" className="wc-card-title mt-1.5">
        {rec.name}, under the {roleName(runUnder)} role
      </h2>
      <label htmlFor={ids.runUnder} className="block mt-4 text-[13px] font-semibold">
        Runs under the role
      </label>
      <select
        id={ids.runUnder}
        value={runUnder}
        onChange={(e) => onRunUnder(e.target.value as RoleId)}
        disabled={rec.status === 'designed'}
        className="mt-1.5 w-full rounded-[8px] px-3 py-2 text-[14px]"
        style={FIELD_STYLE}
      >
        {roleOptions.map((id) => (
          <option key={id} value={id}>
            {roleName(id)}
            {entry && id === entry.runsUnderRoleId ? ' (recommended)' : ''}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[12.5px]" style={muted}>
        Only roles that own steps it prepares can be chosen.
      </p>

      <label htmlFor={ids.scope} className="block mt-4 text-[13px] font-semibold">
        Scope
      </label>
      <select
        id={ids.scope}
        value={scopeId}
        onChange={(e) => onScope(e.target.value)}
        disabled={rec.status === 'designed'}
        className="mt-1.5 w-full rounded-[8px] px-3 py-2 text-[14px]"
        style={FIELD_STYLE}
      >
        {scopes.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[12.5px]" style={scopeId === 'all' ? muted : { color: 'var(--wc-accent-ink)' }}>
        {scopeId === 'all' ? 'All of the role’s scope, or part of it. Never wider.' : `Changed by you. The role's full scope is ${lowerFirst(scopes[0].label)}.`}
      </p>

      <div className="mt-4 text-[13px] font-semibold">Its cases go to</div>
      <p className="mt-1.5 rounded-[8px] px-3 py-2 text-[13.5px]" style={{ backgroundColor: 'var(--wc-surface-subtle)', border: '1px solid var(--wc-line)' }}>
        {holders.length ? `The holders of ${roleName(runUnder)}: ${joinAnd(holders)}` : `Nobody holds ${roleName(runUnder)} yet`}
      </p>
      <p className="mt-1 text-[12.5px]" style={muted}>
        Always the role's holders. Not editable here.
      </p>

      <div className="mt-4 text-[13px] font-semibold">Starts in</div>
      <p className="mt-1.5 rounded-[8px] px-3 py-2 text-[13.5px]" style={{ backgroundColor: 'var(--wc-surface-subtle)', border: '1px solid var(--wc-line)' }}>
        <EmployeeMode employeeId={rec.employeeId} mode={STARTING_MODE} />
      </p>
      <p className="mt-1 text-[12.5px]" style={muted}>
        {rec.maxMode === 'proposes-only'
          ? `The only mode for it, now and later. ${PEOPLE_ONLY_REASON}`
          : 'The only choice before go-live. Moving up later is proposed by the role owner and approved by a second person.'}
      </p>

      {changes.length > 0 && (
        <ul className="mt-3 text-[13px] list-disc pl-5" style={{ color: 'var(--wc-accent-ink)' }}>
          {changes.map((c) => (
            <li key={c}>{c}.</li>
          ))}
        </ul>
      )}
      {!block && <ShortfallBand shortfalls={shortfalls} who={`Not every input is met. ${upperFirst(owner)} will see:`} />}

      {!open && !isEnabledIn(setup, rec.employeeId) && rec.status !== 'designed' && (
        <EnableBeforeProposing setup={setup} personId={personId} employeeId={rec.employeeId} name={rec.name} onStep={onStep} />
      )}

      {open ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[13px]">
          <span className={`wc-chip ${open.status === 'approved' ? 'wc-chip-ok' : 'wc-chip-amber'}`}>
            <ChipDot />
            {open.status === 'approved' ? 'Assigned' : `Proposed · with ${deciderName(setup, open.roleId)}`}
          </span>
          {open.status === 'approved' && <EmployeeMode employeeId={open.employeeId} {...assignmentMode(open)} />}
          <button type="button" onClick={() => onOpenCase(open.id)} className={LINK} style={LINK_STYLE}>
            {open.status === 'approved' ? 'Open the approved case' : 'See the proposal'}
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            disabled={!!block}
            onClick={() => onStep(proposeAssignment(setup, personId, proposal, demoNow()))}
            className={`mt-4 ${block ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
          >
            {changes.length ? 'Propose with these changes' : 'Propose as recommended'}
          </button>
          {block && (
            <p className="mt-2 text-[12.5px]" style={muted}>
              {block}
            </p>
          )}
        </>
      )}
      <p className="mt-3 text-[13px]" style={muted}>
        {personName(personId)} proposes. {withVerb(upperFirst(owner), 'decides', 'decide')}. Nothing runs until the owner of the role approves.
      </p>
    </>
  );
};

/**
 * Access spec section 14.1: a recommended digital employee that is not enabled reads "Not enabled
 * for Norvik"; the Admin enables it here, with a reason, after which "Propose" works. Enabling
 * grants nothing: the owner of the role still decides the proposal.
 */
const EnableBeforeProposing: React.FC<{
  setup: SetupState;
  personId: string;
  employeeId: string;
  name: string;
  onStep: (step: SetupStep) => void;
}> = ({ setup, personId, employeeId, name, onStep }) => {
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const reasonId = useId();
  const block = enableEmployeeRefusal(setup, personId, employeeId);
  return (
    <div className="mt-4 rounded-[8px] px-3 py-3" style={{ border: '1px solid var(--wc-line-strong)' }}>
      <span className="wc-chip wc-chip-amber">
        <ChipDot />
        {notEnabledForLabel()}
      </span>
      <p className="mt-1.5 text-[13px]" style={muted}>
        The {name} is recommended, and recommending never enables. Enable it for Norvik to propose it. Enabling grants no access and starts nothing.
      </p>
      {block ? (
        <p className="mt-1.5 text-[13px]" style={muted}>
          {block}
        </p>
      ) : (
        <>
          <label htmlFor={reasonId} className="block mt-2 text-[13px] font-semibold">
            Reason to enable
          </label>
          <input
            id={reasonId}
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Say why, for the audit trail"
            className="mt-1.5 w-full rounded-[8px] px-3 py-2 text-[14px]"
            style={FIELD_STYLE}
          />
          <button
            type="button"
            disabled={!reason.trim()}
            onClick={() => {
              const step = enableEmployee(setup, personId, employeeId, reason);
              if (!step.ok) setRefusal(step.reason);
              onStep(step);
            }}
            className={`mt-2 ${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
          >
            {reason.trim() ? 'Enable for Norvik' : 'Give a reason to enable it'}
          </button>
          {refusal && (
            <p role="alert" className="mt-1.5 text-[13px]">
              {refusal}
            </p>
          )}
        </>
      )}
    </div>
  );
};

/** "5 recommended · 0 proposed · 0 assigned" (e3). */
const Counters: React.FC<{ counts: { recommended: number; proposed: number; assigned: number } }> = ({ counts }) => (
  <p className="flex flex-wrap items-center gap-2 text-[13.5px]" aria-label="Where the digital employees stand">
    <span className="wc-chip wc-chip-neutral tabular-nums">{counts.recommended} recommended</span>
    <span className={`wc-chip ${counts.proposed ? 'wc-chip-amber' : 'wc-chip-neutral'} tabular-nums`}>{counts.proposed} proposed</span>
    <span className={`wc-chip ${counts.assigned ? 'wc-chip-ok' : 'wc-chip-neutral'} tabular-nums`}>{counts.assigned} assigned</span>
  </p>
);

/** The role owner's case (o7b): the same evidence, "Approve in proposes only" or "Decline" with a reason. */
export const AssignmentCaseView: React.FC<{
  setup: SetupState;
  personId: string;
  assignment: AssignmentCase;
  statusOf: SetupDigitalEmployeesPageProps['statusOf'];
  onStep: (step: SetupStep) => void;
  onBack: () => void;
  onOpenCase: (id: string) => void;
  backLabel?: string;
}> = ({ setup, personId, assignment, statusOf, onStep, onBack, onOpenCase, backLabel = 'Bring digital employees into roles' }) => {
  const rec = evaluateUnderRole(setup, assignment.employeeId, assignment.roleId);
  const entry = catalogueEntry(assignment.employeeId);
  const [undoable, setUndoable] = useState(false);
  if (!rec || !entry) return null;
  const decider = assignmentDeciderRoleId(assignment.roleId);
  const deciderHolder = setupRoleHolderIds(setup, decider)[0];
  const refusal = decideAssignmentRefusal(setup, personId, assignment.id);
  const isDecider = refusal === null || setupRoleHolderIds(setup, decider).includes(personId);
  const above = ROLES_BY_ID[decider].roleAboveId;
  const aboveHolder = above ? setupRoleHolderIds(setup, above)[0] : undefined;
  const moveUpDecider = moveUpDeciderRoleId(assignment.roleId);
  const owner = ROLES_BY_ID[assignment.roleId].ownerRoleId;
  const youOwn = setupRoleHolderIds(setup, owner).includes(personId);
  const moveUpBlock = proposeMoveUpRefusal(setup, personId, assignment.id);
  const informed = setupRoleHolders(setup, assignment.roleId).map((m) => m.name);
  const stageNames = [
    ...new Set(
      rec.steps
        .filter((s) => s.prepares)
        .map((s) => roleMapStages().find((st) => st.steps.some((x) => x.code === s.stepCode))?.name)
        .filter((n): n is string => !!n),
    ),
  ];
  const inputsChanged = rec.inputsKey !== assignment.inputsKey;
  const decided = assignment.status !== 'waiting';
  const statusWord: Record<AssignmentCase['status'], string> = {
    waiting: 'Waiting',
    approved: 'Approved',
    declined: 'Declined',
    'sent-back': 'Sent back',
    withdrawn: 'Withdrawn',
  };

  const timeline: { label: string; detail: string; state: 'done' | 'current' | 'later' }[] = [
    { label: 'Recommended', detail: `By the console · ${RECOMMENDED_ON}`, state: 'done' },
    { label: 'Proposed', detail: `${personName(assignment.proposedById)} · ${assignment.proposedAt}`, state: 'done' },
    {
      label: isDecider ? 'Your decision' : 'Decision',
      detail:
        assignment.status === 'withdrawn'
          ? `Withdrawn by ${personName(assignment.proposedById)}`
          : decided && assignment.decidedById
            ? `${statusWord[assignment.status]} by ${personName(assignment.decidedById)}`
            : `Owner of the ${rec.roleName} role${isDecider ? '' : ' decides'}`,
      state: decided ? 'done' : 'current',
    },
    // QA PR18 item 2: proposed after the first cycle, it starts at the next cycle.
    { label: 'Starts', detail: setup.goLive.firstCycleRan ? 'In "proposes only", from the next cycle' : 'In "proposes only", at go-live', state: 'later' },
    { label: 'Reviewed', detail: 'After one month-end', state: 'later' },
  ];

  const activity: { time: string; who: string; what: string }[] = [
    {
      time: RECOMMENDED_AT,
      who: 'Console (recommendation)',
      what: `recommended the ${rec.name} for ${rec.roleName}, from the role map, ${recommendSystems(setup).filter((s) => s.connected).length} connected systems and the data check of ${DATA_CHECKED_AT.split(',')[0]}.`,
    },
    {
      time: assignment.proposedAt,
      who: setupPersonWithRole(setup, assignment.proposedById),
      what: assignment.changes.length
        ? `proposed it with changes (${assignment.changes.map(lowerFirst).join('; ')}) and sent it to the role owner.`
        : 'proposed it as recommended and sent it to the role owner.',
    },
  ];
  if (assignment.status === 'withdrawn') {
    activity.push({ time: addMinutes(assignment.proposedAt, 2), who: setupPersonWithRole(setup, assignment.proposedById), what: 'withdrew the proposal.' });
  }
  if (decided && assignment.decidedById) {
    activity.push({
      time: addMinutes(assignment.proposedAt, 38),
      who: setupPersonWithRole(setup, assignment.decidedById),
      what:
        assignment.status === 'approved'
          ? 'approved it in "proposes only".'
          : assignment.status === 'sent-back'
            ? `asked for a change. Reason: ${assignment.reason}`
            : `declined it. Reason: ${assignment.reason}`,
    });
  }
  if (assignment.moveUp) {
    activity.push({
      time: addMinutes(assignment.proposedAt, 45),
      who: setupPersonWithRole(setup, assignment.moveUp.proposedById),
      what: `proposed moving it up (${assignment.moveUp.id}). It goes to the ${roleName(assignment.moveUp.decidingRoleId)} to decide.`,
    });
  }

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader
        key={assignment.id}
        caption={SETUP_TOUR_CAPTIONS['digital-employees-case']}
        statusOf={statusOf}
        title={`Let the ${rec.name} run under the ${rec.roleName} role?`}
      >
        <button type="button" onClick={onBack} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
          {backLabel}
        </button>
      </SetupStageHeader>
      <div className="mt-2.5">
        <CaseMeta
          kind={`Digital employee assignment · ${assignment.id}`}
          timer={decided ? null : (findSetupInboxItem(setup, assignment.id)?.timer ?? requestTimerText(decider))}
          raisedBy={`Proposed by ${setupPersonWithRole(setup, assignment.proposedById)}`}
        />
      </div>

      <ol className="wc-card mt-4 px-5 py-3.5 grid gap-3 sm:grid-cols-5" aria-label="Steps of this case">
        {timeline.map((t, i) => (
          <li key={t.label} className="flex items-start gap-2.5 text-[13px]" aria-current={t.state === 'current' ? 'step' : undefined}>
            <span
              className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full text-[12px] font-semibold"
              style={
                t.state === 'done'
                  ? { backgroundColor: 'var(--wc-primary)', color: 'var(--wc-card)' }
                  : t.state === 'current'
                    ? { backgroundColor: 'var(--wc-accent)', color: 'var(--wc-card)' }
                    : { border: '1px solid var(--wc-line-strong)', color: 'var(--wc-muted)' }
              }
            >
              {t.state === 'done' ? <Check size={13} aria-label="Done" /> : i + 1}
            </span>
            <span>
              <span className="block font-semibold text-[14px]">{t.label}</span>
              <span style={muted}>{t.detail}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5 min-w-0">
          <section className="wc-card wc-card-pad" aria-labelledby="case-why-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="case-why-title" className="wc-card-title">
                Why the console recommends it
              </h2>
              <span className="text-[13px]" style={muted}>The same inputs the Admin saw</span>
            </div>
            <h3 className="wc-label mt-3">What was proposed</h3>
            <p className="mt-1.5 text-[13.5px]">
              {assignment.changes.length === 0 ? (
                'As recommended.'
              ) : (
                <span style={{ color: 'var(--wc-accent-ink)' }}>Changed by {personName(assignment.proposedById)}: {assignment.changes.join('; ')}.</span>
              )}
            </p>
            <ShortfallBand shortfalls={assignment.shortfalls} who="Proposed although not every input was met:" />
            {inputsChanged && (
              <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-accent-ink)' }}>
                An input has changed since it was proposed. The checks below are worked out again from today's inputs.
              </p>
            )}
            <Evidence rec={rec} />
            <p className="mt-3 pt-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              Rules and counts, with no score. No language model chose this.
            </p>
          </section>

          <section className="wc-card wc-card-pad" aria-labelledby="case-activity-title">
            <h2 id="case-activity-title" className="wc-card-title">
              Activity · {activity.length}
            </h2>
            <ol className="mt-3 grid gap-2.5 text-[13.5px]">
              {[...activity].reverse().map((a, i) => (
                <li key={i} className="grid grid-cols-[52px_1fr] gap-3">
                  <span className="tabular-nums" style={muted}>{a.time}</span>
                  <span>
                    <b className="font-semibold">{a.who}</b> {a.what}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="grid gap-5 min-w-0 order-first xl:order-none">
          <div data-tour="tour-setup-assignment-decision" className="grid gap-5 min-w-0">
          {!decided && refusal === null ? (
            <DecisionCard
              key={assignment.id}
              options={[
                {
                  id: 'approve',
                  label: 'Approve in "proposes only"',
                  effect: `The ${rec.name} starts ${setup.goLive.firstCycleRan ? 'from the next cycle' : 'at go-live'}. It prepares and proposes. ${article(rec.roleName)} ${rec.roleName} decides every case.`,
                  reasonRequired: false,
                },
                {
                  id: 'send-back',
                  label: 'Send back to change',
                  effect: `It returns to ${personName(assignment.proposedById)} with your reason, to change the role, the scope or the choice and propose again.`,
                  reasonRequired: true,
                },
                {
                  id: 'decline',
                  label: 'Decline',
                  effect: 'It is not assigned. The recommendation returns only if its inputs change.',
                  reasonRequired: true,
                },
              ]}
              reasonHint="required to send back or decline"
              note="You can undo for 10 seconds."
              recordedAs={`Recorded as ${setupPersonWithRole(setup, personId)}.`}
              onDecide={(id, reason) => {
                const outcome = ASSIGNMENT_OUTCOMES.find((o) => o === id);
                if (!outcome) return 'Choose an outcome.';
                const step = decideAssignment(setup, personId, assignment.id, outcome, reason);
                if (!step.ok) return step.reason;
                onStep(step);
                setUndoable(true);
                return null;
              }}
            />
          ) : (
            <section className="wc-card wc-card-pad" aria-labelledby="case-state-title">
              <h2 id="case-state-title" className="wc-label">Decision</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`wc-chip ${
                    assignment.status === 'approved'
                      ? 'wc-chip-ok'
                      : assignment.status === 'declined'
                        ? 'wc-chip-bad'
                        : assignment.status === 'withdrawn'
                          ? 'wc-chip-neutral'
                          : 'wc-chip-amber'
                  }`}
                >
                  <ChipDot />
                  {assignment.status === 'approved'
                    ? 'Approved in "proposes only"'
                    : assignment.status === 'waiting'
                      ? `Waiting for ${deciderHolder ? personName(deciderHolder) : roleName(decider)}`
                      : assignment.status === 'withdrawn'
                        ? `Withdrawn by ${personName(assignment.proposedById)}`
                        : statusWord[assignment.status]}
                </span>
                {assignment.status === 'approved' && <EmployeeMode employeeId={assignment.employeeId} {...assignmentMode(assignment)} />}
                {undoable && decided && assignment.decidedById === personId && !assignment.moveUp && (
                  <UndoForTenSeconds
                    onUndo={() => {
                      onStep(undoAssignmentDecision(setup, personId, assignment.id));
                      setUndoable(false);
                    }}
                  />
                )}
              </div>
              {assignment.decidedById && (
                <p className="mt-2 text-[13px]">
                  By {setupPersonWithRole(setup, assignment.decidedById)}
                  {assignment.reason ? `. Reason: ${assignment.reason}` : ''}
                </p>
              )}
              {!decided && refusal && (
                <p className="mt-2 text-[13px]" style={muted}>
                  {refusal}
                </p>
              )}
            </section>
          )}
          </div>

          <section data-tour="tour-setup-move-up" className="wc-card wc-card-pad" aria-labelledby="agreeing-title">
            <h2 id="agreeing-title" className="wc-card-title">
              What you are agreeing to
            </h2>
            <Facts
              rows={[
                ['Runs under', <b className="font-semibold">{rec.roleName}</b>],
                ['Scope', `${joinAnd(stageNames)} ${stageNames.length === 1 ? 'stage' : 'stages'} · ${assignment.scope.label}`],
                ['Cases go to', informed.length ? `The holders of ${rec.roleName}: ${joinAnd(informed)}` : `The holders of ${rec.roleName}`],
                [
                  'Mode',
                  <EmployeeMode employeeId={assignment.employeeId} {...assignmentMode(assignment)} />,
                ],
                ['Never', joinAnd(['Approve a case', ...roleAbilities(setup, assignment.roleId).wont.map(lowerFirst)])],
                [
                  'To move it up',
                  // Access spec section 12: a holder of the role or of its owner role proposes.
                  `${youOwn ? 'You propose, or' : `The ${roleName(owner)} or`} a holder of ${rec.roleName} proposes. The ${roleName(owner)} decides, or the ${roleName(moveUpDecider)} when the ${roleName(owner)} proposed. After a full month-end close and four to eight weeks in "proposes only"`,
                ],
              ]}
            />
            {assignment.moveUp ? (
              <p className="mt-3 text-[13px] flex flex-wrap items-center gap-2">
                <span
                  className={`wc-chip ${assignment.moveUp.status === 'declined' ? 'wc-chip-neutral' : assignment.moveUp.status === 'approved' ? 'wc-chip-ok' : 'wc-chip-amber'}`}
                >
                  <ChipDot />
                  {assignment.moveUp.id} ·{' '}
                  {assignment.moveUp.status === 'declined'
                    ? `declined by ${personName(assignment.moveUp.decidedById ?? '')}`
                    : assignment.moveUp.status === 'approved'
                      ? `approved by ${personName(assignment.moveUp.decidedById ?? '')}`
                      : `waiting for the ${roleName(assignment.moveUp.decidingRoleId)}`}
                </span>
                <button type="button" onClick={() => assignment.moveUp && onOpenCase(assignment.moveUp.id)} className="font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                  Open {assignment.moveUp.id} →
                </button>
              </p>
            ) : (
              assignment.status === 'approved' && (
                // IN-01: a move-up is proposed from the first review in the role owner's Inbox, after one month-end.
                <p className="mt-3 text-[12.5px]" style={muted}>
                  {rec.maxMode === 'proposes-only' || moveUpBlock === PEOPLE_ONLY_REASON
                    ? PEOPLE_ONLY_REASON
                    : `After the first month-end, the first review arrives in the ${roleName(owner)}'s Inbox: keep it in "proposes only" or propose a move up.`}
                </p>
              )
            )}
          </section>

          <section className="wc-card wc-card-pad" aria-labelledby="involved-title">
            <h2 id="involved-title" className="wc-card-title">
              Who is involved
            </h2>
            <Facts
              rows={[
                [
                  'Decides',
                  <b className="font-semibold">
                    Owner of the {rec.roleName} role · {setupRoleHolderIds(setup, decider).includes(personId) ? 'you' : deciderHolder ? personName(deciderHolder) : roleName(decider)}
                  </b>,
                ],
                ['Proposed by', `${setupPersonWithRole(setup, assignment.proposedById)}, who cannot approve`],
                ['Informed', informed.length ? `${rec.roleName}s · ${joinAnd(informed)}` : `${rec.roleName}s`],
                ...(above
                  ? ([['If no decision', `${roleName(above)}${aboveHolder ? ` · ${personName(aboveHolder)}` : ''}, in ${SETUP_REQUEST_HOURS_LEFT}h`]] as [string, React.ReactNode][])
                  : []),
              ]}
            />
          </section>
        </div>
      </div>
    </div>
  );
};

/** The move-up case (MUP): proposed by the role owner, decided by the owner's role above, after one month-end. */
export const MoveUpCaseView: React.FC<{
  setup: SetupState;
  personId: string;
  assignment: AssignmentCase;
  statusOf: SetupDigitalEmployeesPageProps['statusOf'];
  onStep: (step: SetupStep) => void;
  onBack: () => void;
  onOpenCase: (id: string) => void;
  backLabel?: string;
}> = ({ setup, personId, assignment, statusOf, onStep, onBack, onOpenCase, backLabel }) => {
  const moveUp = assignment.moveUp;
  const entry = catalogueEntry(assignment.employeeId);
  if (!moveUp || !entry) return null;
  const refusal = decideMoveUpRefusal(setup, personId, moveUp.id);
  const decider = moveUp.decidingRoleId;
  const deciderHolder = setupRoleHolderIds(setup, decider)[0];
  const youDecide = setupRoleHolderIds(setup, decider).includes(personId);
  const decided = moveUp.status !== 'waiting';
  const approved = moveUp.status === 'approved';
  const monthEndPassed = setup.goLive.monthEndPassed;
  const proposedAt = addMinutes(assignment.proposedAt, 45);
  const activity: { time: string; who: string; what: string }[] = [
    { time: addMinutes(assignment.proposedAt, 38), who: setupPersonWithRole(setup, assignment.decidedById ?? ''), what: `approved the ${entry.name} in "proposes only" (${assignment.id}).` },
    { time: proposedAt, who: setupPersonWithRole(setup, moveUp.proposedById), what: 'proposed moving it up from "proposes only".' },
  ];
  if (decided && moveUp.decidedById) {
    activity.push(
      approved
        ? { time: `${MONTH_END_PASSED_DAY} 09:10`, who: setupPersonWithRole(setup, moveUp.decidedById), what: `approved the move-up. The ${entry.name} acts within the ${roleName(assignment.roleId)} role's limits.` }
        : { time: addMinutes(assignment.proposedAt, 52), who: setupPersonWithRole(setup, moveUp.decidedById), what: `declined the move-up. Reason: ${moveUp.reason}` },
    );
  }
  const never = roleAbilities(setup, assignment.roleId).wont.map(lowerFirst);

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader
        key={moveUp.id}
        caption={monthEndPassed ? SETUP_TOUR_CAPTIONS['after-go-live'] : SETUP_TOUR_CAPTIONS['move-up-case']}
        statusOf={statusOf}
        title={`Move the ${entry.name} up from "proposes only"?`}
      >
        <button type="button" onClick={onBack} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
          {backLabel ?? 'Bring digital employees into roles'}
        </button>
      </SetupStageHeader>
      <div className="mt-2.5">
        <CaseMeta
          kind={`Move-up · ${moveUp.id}`}
          timer={decided || monthEndPassed ? null : (findSetupInboxItem(setup, moveUp.id)?.timer ?? requestTimerText(decider))}
          raisedBy={`Proposed by ${setupPersonWithRole(setup, moveUp.proposedById)}, owner of the ${roleName(assignment.roleId)} role`}
        />
      </div>

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5 min-w-0">
          <section className="wc-card wc-card-pad" aria-labelledby="mup-what-title">
            <h2 id="mup-what-title" className="wc-card-title">
              What a move-up changes
            </h2>
            <Facts
              rows={[
                ['Today', `"Proposes only": the ${entry.name} prepares and proposes. ${article(roleName(assignment.roleId))} ${roleName(assignment.roleId)} decides every case.`],
                ['If moved up', `It acts alone within the limits the authority table gives the ${roleName(assignment.roleId)} role, and raises a case above them.`],
                ['Never', joinAnd(['Approve a case', ...never])],
              ]}
            />
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="mup-evidence-title">
            <h2 id="mup-evidence-title" className="wc-card-title">
              Evidence so far
            </h2>
            {monthEndPassed ? (
              <p className="mt-2 text-[13.5px]">
                {GO_LIVE_STAGE_LABEL} went live {GO_LIVE_STARTS}, and the first month-end in "proposes only" closed on {FIRST_MONTH_END}.
                What the {entry.name} proposed and what people decided is on record in Logs.
              </p>
            ) : (
              <p className="mt-2 text-[13.5px]">
                Nothing has run yet. {GO_LIVE_STAGE_LABEL} starts {GO_LIVE_STARTS}, and the first month-end in "proposes only" is {FIRST_MONTH_END}.
                Until then there is no record of what the {entry.name} proposed and what people decided.
              </p>
            )}
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="mup-activity-title">
            <h2 id="mup-activity-title" className="wc-card-title">
              Activity · {activity.length}
            </h2>
            <ol className="mt-3 grid gap-2.5 text-[13.5px]">
              {[...activity].reverse().map((a, i) => (
                <li key={i} className="grid grid-cols-[52px_1fr] gap-3">
                  <span className="tabular-nums" style={muted}>{a.time}</span>
                  <span>
                    <b className="font-semibold">{a.who}</b> {a.what}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="grid gap-5 min-w-0 order-first xl:order-none">
          <div data-tour="tour-setup-move-up-decision" className="grid gap-5 min-w-0">
          {!decided && refusal === null ? (
            <DecisionCard
              key={moveUp.id}
              options={[
                {
                  id: 'approve',
                  label: 'Approve the move-up',
                  effect: `The ${entry.name} acts within the ${roleName(assignment.roleId)} role's limits.`,
                  reasonRequired: false,
                  ...(monthEndPassed ? {} : { unavailable: MOVE_UP_APPROVE_OPENS }),
                },
                {
                  id: 'decline',
                  label: 'Decline',
                  effect: `It stays in "proposes only". The role owner can propose again after a month-end.`,
                  reasonRequired: true,
                },
              ]}
              reasonHint="required to decline"
              recordedAs={`Recorded as ${setupPersonWithRole(setup, personId)}.`}
              onDecide={(id, reason) => {
                const step = id === 'approve' ? approveMoveUp(setup, personId, moveUp.id) : declineMoveUp(setup, personId, moveUp.id, reason);
                if (!step.ok) return step.reason;
                onStep(step);
                return null;
              }}
            />
          ) : (
            <section className="wc-card wc-card-pad" aria-labelledby="mup-state-title">
              <h2 id="mup-state-title" className="wc-label">Decision</h2>
              <div className="mt-2">
                <span className={`wc-chip ${approved ? 'wc-chip-ok' : decided ? 'wc-chip-neutral' : 'wc-chip-amber'}`}>
                  <ChipDot />
                  {approved
                    ? `Approved, acts within the ${roleName(assignment.roleId)} role's limits`
                    : decided
                      ? 'Declined, stays in "proposes only"'
                      : `Waiting for ${deciderHolder ? personName(deciderHolder) : roleName(decider)}`}
                </span>
              </div>
              {moveUp.decidedById && (
                <p className="mt-2 text-[13px]">
                  By {setupPersonWithRole(setup, moveUp.decidedById)}
                  {moveUp.reason ? `. Reason: ${moveUp.reason}` : '.'}
                </p>
              )}
              {!decided && refusal && (
                <p className="mt-2 text-[13px]" style={muted}>
                  {refusal}
                </p>
              )}
            </section>
          )}
          </div>
          <section className="wc-card wc-card-pad" aria-labelledby="mup-involved-title">
            <h2 id="mup-involved-title" className="wc-card-title">
              Who is involved
            </h2>
            <Facts
              rows={[
                ['Decides', <b className="font-semibold">{roleName(decider)} · {youDecide ? 'you' : deciderHolder ? personName(deciderHolder) : roleName(decider)}</b>],
                ['Proposed by', `${setupPersonWithRole(setup, moveUp.proposedById)}, who cannot decide it`],
                [
                  'Related',
                  <button type="button" onClick={() => onOpenCase(assignment.id)} className="font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                    {assignment.id} · the approved assignment →
                  </button>,
                ],
              ]}
            />
          </section>
        </div>
      </div>
    </div>
  );
};

/**
 * Set-up stage 7 (K17, Iris EO-03 and s7): digital employees by role, from "Not proposed" to
 * "Assigned". Recommendations are worked out from the set-up's real state; nothing is assigned
 * until the Admin proposes and the owner of the role approves. The role owner's case (o7b) and
 * the move-up case open from here.
 */
export const SetupDigitalEmployeesPage: React.FC<SetupDigitalEmployeesPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage, tourView = null }) => {
  // IN-01: cases (assignments, move-ups) open on the set-up case page, reached from the Inbox or a chip.
  const openSetupCase = useContext(SetupCaseOpener);
  const [choosing, setChoosing] = useState<{ roleId: RoleId; employeeId: string | null } | null>(() => {
    const roleId = setupTourChooseRoleId(tourView);
    return roleId ? { roleId, employeeId: null } : null;
  });
  // The onboarding tour opens the choice for a role, or the list.
  const tourRoleId = setupTourChooseRoleId(tourView);
  useEffect(() => {
    if (!tourView) return;
    setChoosing(tourRoleId ? { roleId: tourRoleId, employeeId: null } : null);
  }, [tourView, tourRoleId]);

  const recs = setupRecommendations(setup);
  const live = recs.filter((r) => r.status === 'live');
  const designed = recs.filter((r) => r.status === 'designed');
  const counts = digitalCounts(setup);
  const screeningCase = setupItemFor(setup, 'screening');
  const completeBlock = completeDigitalRefusal(setup);
  const stageDone = statusOf('digital-employees') === 'done';
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'digital-employees') + 1];
  const openFromCase = (id: string) => {
    setChoosing(null);
    openSetupCase(id);
  };

  if (choosing) {
    return (
      <ChooseForRole
        key={`${choosing.roleId}:${choosing.employeeId ?? ''}`}
        roleId={choosing.roleId}
        initialEmployeeId={choosing.employeeId}
        setup={setup}
        personId={personId}
        statusOf={statusOf}
        onStep={onStep}
        onBack={() => setChoosing(null)}
        onOpenCase={openFromCase}
      />
    );
  }

  // IN-01: what waits for this person in this stage, each a chip to the case in their Inbox.
  const casesForYou = setupInboxFor(setup, personId).filter((i) => i.stageId === 'digital-employees');
  const choose = (roleId: RoleId, employeeId: string | null = null) => setChoosing({ roleId, employeeId });
  const groups: { id: Recommendation['group']; label: string }[] = [
    { id: 'ready', label: 'Ready now' },
    { id: 'ready-when', label: 'Ready when a system is connected' },
    { id: 'not-yet', label: 'Not recommended yet' },
  ];

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['digital-employees']} statusOf={statusOf} title="Bring digital employees into roles">
        <Counters counts={counts} />
      </SetupStageHeader>
      <p className="mt-2 max-w-[820px] text-[14px]" style={muted}>
        A digital employee joins the way a person does: it works under one role, inside that role's scope, and the owner of the role
        approves it. These suggestions come from the roles, people and systems set up in the earlier stages.
      </p>

      {casesForYou.length > 0 && (
        <section className="wc-card-next wc-card-pad mt-4" aria-labelledby="for-you-title">
          <h2 id="for-you-title" className="wc-card-title">
            Waiting for you
          </h2>
          <ul className="mt-2 grid gap-2">
            {casesForYou.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 text-[13.5px]">
                <span>{a.question}</span>
                <SetupCaseChip item={a} personId={personId} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5 min-w-0">
          <section data-tour="tour-setup-recommendations" className="wc-card overflow-hidden" aria-label="Digital employees by role">
            {groups.map((g) => {
              const items = live.filter((r) => r.group === g.id);
              return (
                <div key={g.id}>
                  <GroupHeading label={g.label} count={items.length} />
                  {items.length === 0 ? (
                    <p className="px-5 py-3 text-[13px]" style={muted}>
                      None.
                    </p>
                  ) : (
                    <ul>
                      {items.map((r) => (
                        <RecommendationRow
                          key={r.employeeId}
                          rec={r}
                          setup={setup}
                          personId={personId}
                          onStep={onStep}
                          onChoose={choose}
                          onOpenCase={openFromCase}
                          onOpenSystems={() => onOpenStage('systems')}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {designed.length > 0 && (
              <ul aria-label="Designed, not live">
                {designed.map((r) => (
                  <li
                    key={r.employeeId}
                    className="px-5 py-3 text-[13.5px] flex flex-wrap items-center gap-x-2 gap-y-1"
                    style={{ borderTop: '1px solid var(--wc-line)' }}
                  >
                    <span className="wc-chip wc-chip-primary">{r.roleName}</span>
                    <span aria-hidden="true" style={muted}>→</span>
                    <b className="font-semibold">{r.name}</b>
                    <span style={muted}>Designed, not live. Cannot be proposed.</span>
                  </li>
                ))}
              </ul>
            )}
            <NoFitRoles onChoose={(roleId) => choose(roleId)} />
          </section>

          {!setup.digital.screeningApprovedById && (
            <section className="wc-card wc-card-pad" aria-labelledby="screening-title">
              <h2 id="screening-title" className="wc-card-title">
                {setup.digital.screeningSentAt ? `${SETUP_SYSTEMS[2].name} waits for approval` : `${SETUP_SYSTEMS[2].name} is not connected`}
              </h2>
              <p className="mt-2 text-[13.5px]">
                {setup.digital.screeningSentAt
                  ? `The connection is sent, read only. Once the ${roleName(SETUP_SYSTEMS[2].approverRoleId ?? 'controller')} approves it, every recommendation that needs it is worked out again.`
                  : `Connect it only if a digital employee you want needs it. The connection is read only and goes to the ${roleName(SETUP_SYSTEMS[2].approverRoleId ?? 'controller')} to approve.`}
              </p>
              {screeningCase ? (
                <div className="mt-3">
                  <SetupCaseChip item={screeningCase} personId={personId} />
                </div>
              ) : sendScreeningRefusal(setup, personId) === null ? (
                <button
                  type="button"
                  onClick={() => onStep(sendScreeningRequest(setup, personId))}
                  className={`wc-btn-secondary ${SETUP_BUTTON} mt-3 cursor-pointer`}
                >
                  Connect {SETUP_SYSTEMS[2].name} and send for approval
                </button>
              ) : (
                <p className="mt-2 text-[13px]" style={muted}>
                  {setup.digital.screeningSentAt ? approveScreeningRefusal(setup, personId) : sendScreeningRefusal(setup, personId)}
                </p>
              )}
            </section>
          )}

          <section data-tour="tour-setup-digital-next" className={stageDone ? 'wc-card wc-card-pad' : 'wc-card-next wc-card-pad'} aria-labelledby="de-next-title">
            <h2 id="de-next-title" className="wc-card-title">
              Suggested next step
            </h2>
            {stageDone ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <p className="text-[13.5px]">Digital employees is approved.</p>
                {nextStage && statusOf(nextStage.id) !== 'locked' && (
                  <button
                    type="button"
                    onClick={() => onOpenStage(nextStage.id)}
                    className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
                  >
                    Open {nextStage.name} <ArrowRight size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : completeBlock ? (
              <p className="mt-2 text-[13.5px]" style={muted}>
                {completeBlock}
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <p className="text-[13.5px]">
                  The role owners have decided: {counts.assigned} assigned. Close this stage to go on to {nextStage?.name}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const step = completeDigitalStage(setup);
                    onStep(step);
                    if (step.ok && nextStage && statusOf(nextStage.id) !== 'locked') onOpenStage(nextStage.id);
                  }}
                  className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
                >
                  Close this stage <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="grid gap-5 min-w-0">
          <section className="wc-card wc-card-pad" aria-labelledby="how-joins-title">
            <h2 id="how-joins-title" className="wc-card-title">
              How a digital employee joins
            </h2>
            <ol className="mt-3 grid gap-3 text-[13.5px]">
              {[
                ['You propose', 'The recommended one, a different one, a narrower scope, or not now'],
                ['The owner of the role approves', 'As proposed, sends it back to change, or declines with a reason'],
                ['It is given read access', 'Only what the role itself may read'],
                [`Dry run in stage ${SETUP_STAGES.length}`, "On last month's work, changing nothing"],
                ['Starts in "proposes only"', 'A person decides every case. Review with the owner after a month-end'],
              ].map(([title, text], i) => (
                <li key={title}>
                  <b className="font-semibold">
                    {i + 1} · {title}
                  </b>
                  <span className="block" style={muted}>
                    {text}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="wc-card wc-card-pad" aria-labelledby="why-change-title">
            <h2 id="why-change-title" className="wc-card-title">
              Why this list can change
            </h2>
            <p className="mt-2 text-[13.5px]" style={muted}>
              It is worked out again whenever a role gets or loses a holder, a system is connected or the data is read again. A role with
              no approved holder gets no recommendation. Rules and counts, with no score: no language model chooses for you.
            </p>
            <p className="mt-2 pt-2 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              {PEOPLE_ONLY_REASON}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

