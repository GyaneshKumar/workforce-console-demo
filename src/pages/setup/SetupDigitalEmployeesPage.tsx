import React, { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { CaseMeta, CheckRow, DecisionCard, Facts, muted, StepBar, StepLine, UndoForTenSeconds } from '../../components/setup/SetupCaseParts';
import { NORVIK_US } from '../../data/access/assignments';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  addMinutes,
  approveMoveUp,
  approveScreening,
  approveScreeningRefusal,
  AssignmentCase,
  assignmentDeciderRoleId,
  assignmentFor,
  catalogueEntry,
  completeDigitalRefusal,
  completeDigitalStage,
  confirmedMembers,
  DATA_CHECKED_AT,
  decideAssignment,
  decideAssignmentRefusal,
  declineMoveUp,
  declineRecommendation,
  declineRecommendationRefusal,
  decideMoveUpRefusal,
  FIRST_MONTH_END,
  GO_LIVE_STAGE_NAME as GO_LIVE_STAGE_LABEL,
  GO_LIVE_STARTS,
  MONTH_END_PASSED_DAY,
  MOVE_UP_APPROVE_OPENS,
  moveUpCase,
  moveUpDeciderRoleId,
  personName,
  personWithRole,
  proposeAssignment,
  proposeMoveUp,
  proposeMoveUpRefusal,
  proposeRefusal,
  RECOMMENDED_AT,
  RECOMMENDED_ON,
  recommendSystems,
  requestTimerText,
  setupRoleHolderIds,
  roleMapStages,
  roleAbilities,
  rolesNoDigitalEmployeeFits,
  SETUP_REQUEST_HOURS_LEFT,
  SETUP_STAGES,
  SETUP_SYSTEMS,
  SETUP_TOUR_CAPTIONS,
  setupRecommendations,
  setupTourCaseId,
  SetupTourView,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  toggleReminder,
  undoAssignmentDecision,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';
import type { Recommendation, RecommendationGroup } from '../../utils/recommendDigitalEmployees';

interface SetupDigitalEmployeesPageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Onboarding tour: the case or list this screen opens on during the current step; null outside the tour. */
  tourView?: SetupTourView | null;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const lowerFirst = (t: string) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const joinAnd = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const GROUPS: { id: RecommendationGroup; label: string; tone: string }[] = [
  { id: 'ready', label: 'Ready now', tone: 'wc-chip-ok' },
  { id: 'ready-when', label: 'Ready when a system is connected', tone: 'wc-chip-amber' },
  { id: 'not-yet', label: 'Not recommended yet', tone: 'wc-chip-neutral' },
];

const deciderPerson = (setup: SetupState, roleId: RoleId) => setupRoleHolderIds(setup, assignmentDeciderRoleId(roleId))[0];

/** "Prepares 4 of 6 steps of this role: a, b. Stays with people: c." */
const StepsSentence: React.FC<{ rec: Recommendation }> = ({ rec }) => {
  const prepares = rec.steps.filter((s) => s.prepares).map((s) => lowerFirst(s.text));
  const stays = rec.steps.filter((s) => !s.prepares).map((s) => lowerFirst(s.text));
  return (
    <p className="mt-2 text-[13.5px]">
      <StepBar n={rec.coversN} m={rec.ofM} />
      Prepares <b>{rec.coversN} of {rec.ofM}</b> steps of this role: <b className="font-semibold">{joinAnd(prepares)}</b>.
      {stays.length > 0 && <span style={muted}> Stays with people: {joinAnd(stays)}.</span>}
    </p>
  );
};

const signalText = (rec: Recommendation) => `${rec.signal.source}, read ${rec.signal.date}: ${lowerFirst(rec.signal.text)}`;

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

const ownerSentence = (setup: SetupState, rec: Recommendation) => {
  const decider = assignmentDeciderRoleId(rec.roleId);
  const holder = deciderPerson(setup, rec.roleId);
  return `${holder ? personName(holder) : `The ${roleName(decider)}`} approves. Starts in "proposes only"`;
};

/** One recommendation in a group list. */
const RecommendationItem: React.FC<{
  rec: Recommendation;
  setup: SetupState;
  personId: string;
  selected: boolean;
  onSelect: () => void;
  onStep: (step: SetupStep) => void;
  onOpenCase: (id: string) => void;
}> = ({ rec, setup, personId, selected, onSelect, onStep, onOpenCase }) => {
  const assignment = assignmentFor(setup, rec.employeeId);
  const refusal = proposeRefusal(setup, personId, rec);
  const reminded = setup.digital.reminders.includes(rec.employeeId);
  if (rec.group === 'not-yet') {
    return (
      <li className="px-5 py-3 text-[13.5px] grid grid-cols-[auto_auto_minmax(0,1fr)] items-baseline gap-x-2">
        <span className="wc-chip wc-chip-neutral whitespace-nowrap">{rec.roleName}</span>
        <span aria-hidden="true" style={muted}>→</span>
        <span>
          <b className="font-semibold">{rec.name}</b> <span style={muted}>· {rec.reason}</span>
        </span>
      </li>
    );
  }
  return (
    <li
      className="px-5 py-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]"
      style={selected ? { backgroundColor: 'var(--wc-primary-soft)', boxShadow: 'inset 3px 0 0 var(--wc-primary)' } : undefined}
    >
      <div className="min-w-0">
        <div className="text-[13px]" style={muted}>For the role</div>
        <button type="button" onClick={onSelect} aria-pressed={selected} className="mt-1 text-left cursor-pointer">
          <RoleToEmployee rec={rec} large />
          <span className="sr-only">{selected ? ', shown in Why this recommendation' : ', show why'}</span>
        </button>
        <StepsSentence rec={rec} />
        <p className="mt-1.5 text-[13px]" style={muted}>
          {signalText(rec)}{' '}
          {rec.missingSystems.length === 0
            ? `${rec.systems.length === 2 ? 'Both systems' : 'The systems'} it needs are connected.`
            : `Waits for ${joinAnd(rec.missingSystems.map((s) => lowerFirst(s.name)))}.`}
        </p>
      </div>
      <div className="flex flex-col items-start md:items-end gap-2 text-[13px] md:max-w-[240px] md:text-right">
        {rec.group === 'ready' ? (
          assignment ? (
            <>
              <span className={`wc-chip ${assignment.status === 'approved' ? 'wc-chip-ok' : 'wc-chip-amber'}`}>
                <ChipDot />
                {assignment.status === 'approved' ? 'Approved in "proposes only"' : `Waiting for ${personName(deciderPerson(setup, rec.roleId) ?? '')}`}
              </span>
              <button type="button" onClick={() => onOpenCase(assignment.id)} className="font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                Open {assignment.id} →
              </button>
            </>
          ) : (
            <>
              {refusal ? (
                <span className="wc-btn-unavailable px-3.5 py-2 text-[13.5px] font-semibold" title={refusal}>
                  Propose to role owner
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onStep(proposeAssignment(setup, personId, rec))}
                  className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}
                >
                  Propose to role owner
                </button>
              )}
              <span style={muted}>{refusal && refusal.startsWith('Only') ? refusal : ownerSentence(setup, rec)}</span>
            </>
          )
        ) : (
          <>
            {rec.missingSystems.map((s) => (
              <span key={s.id} className="wc-chip wc-chip-amber">
                <ChipDot />
                Needs {lowerFirst(s.name)}
              </span>
            ))}
            <button
              type="button"
              aria-pressed={reminded}
              onClick={() => onStep(toggleReminder(setup, personId, rec))}
              className="font-semibold cursor-pointer"
              style={{ color: 'var(--wc-primary)' }}
            >
              {reminded ? 'Reminder on · turn off' : 'Remind me when ready'}
            </button>
          </>
        )}
        {rec.group === 'ready' && reminded && !assignment && <span style={{ color: 'var(--wc-ok)' }}>Ready now, as you asked to be reminded.</span>}
      </div>
    </li>
  );
};

/** "Why this recommendation" for the selected one, with Propose and Decline. */
const WhyPanel: React.FC<{
  rec: Recommendation;
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
}> = ({ rec, setup, personId, onStep }) => {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const proposeBlock = proposeRefusal(setup, personId, rec);
  const declineBlock = declineRecommendationRefusal(setup, personId, rec);
  const decider = assignmentDeciderRoleId(rec.roleId);
  const holder = deciderPerson(setup, rec.roleId);
  return (
    <section data-tour="tour-setup-why" className="wc-card-next wc-card-pad" aria-labelledby="why-title">
      <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>Why this recommendation</div>
      <h2 id="why-title" className="wc-card-title mt-1.5">
        {rec.name} for the {rec.roleName} role
      </h2>
      <Evidence rec={rec} withDryRun={rec.group === 'ready'} />
      {rec.reason && (
        <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-accent-ink)' }}>
          {rec.reason}
        </p>
      )}
      <div className="mt-4 p-3.5 rounded-[10px] text-[13px]" style={{ backgroundColor: 'var(--wc-surface-subtle)' }}>
        <b className="font-semibold">If you propose it</b>
        <p className="mt-1">
          A case goes to the owner of the {rec.roleName} role{holder ? `, ${personName(holder)},` : ` (${roleName(decider)})`} with these same
          inputs. Nothing runs until {holder ? 'they approve' : 'the owner approves'}. It then starts in "proposes only", and a person decides every case.
        </p>
      </div>
      {declining ? (
        <div className="mt-3">
          <label htmlFor="decline-reason" className="block text-[13px]">
            <b className="font-semibold">Reason</b> <span style={muted}>· required to decline</span>
          </label>
          <textarea
            id="decline-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Say why, for the audit trail"
            className="mt-1.5 w-full rounded-[8px] px-3 py-2 text-[13.5px]"
            style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!reason.trim()}
              onClick={() => {
                const step = declineRecommendation(setup, personId, rec, reason);
                if (!step.ok) setError(step.reason);
                else onStep(step);
              }}
              className={`${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
            >
              Decline the recommendation
            </button>
            <button type="button" onClick={() => setDeclining(false)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!!proposeBlock}
            title={proposeBlock ?? undefined}
            onClick={() => onStep(proposeAssignment(setup, personId, rec))}
            className={`${proposeBlock ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
          >
            Propose to role owner
          </button>
          <button
            type="button"
            disabled={!!declineBlock}
            title={declineBlock ?? undefined}
            onClick={() => setDeclining(true)}
            className={`${declineBlock ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON}`}
          >
            Decline, with a reason
          </button>
        </div>
      )}
      {(proposeBlock || error) && (
        <p className="mt-2 text-[12.5px]" style={muted}>
          {error ?? proposeBlock}
        </p>
      )}
    </section>
  );
};

/** The role owner's case (o7b): the same evidence, "Approve in proposes only" or "Decline" with a reason. */
const AssignmentCaseView: React.FC<{
  setup: SetupState;
  personId: string;
  assignment: AssignmentCase;
  statusOf: SetupDigitalEmployeesPageProps['statusOf'];
  onStep: (step: SetupStep) => void;
  onBack: () => void;
  onOpenCase: (id: string) => void;
}> = ({ setup, personId, assignment, statusOf, onStep, onBack, onOpenCase }) => {
  const recs = setupRecommendations(setup);
  const rec = recs.find((r) => r.employeeId === assignment.employeeId);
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
  const informed = confirmedMembers(setup, assignment.roleId).map((m) => m.name);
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

  const timeline: { label: string; detail: string; state: 'done' | 'current' | 'later' }[] = [
    { label: 'Recommended', detail: `By the console · ${RECOMMENDED_ON}`, state: 'done' },
    { label: 'Proposed', detail: `${personName(assignment.proposedById)} · ${assignment.proposedAt}`, state: 'done' },
    {
      label: isDecider ? 'Your decision' : 'Decision',
      detail: decided && assignment.decidedById
        ? `${assignment.status === 'approved' ? 'Approved' : 'Declined'} by ${personName(assignment.decidedById)}`
        : `Owner of the ${rec.roleName} role`,
      state: decided ? 'done' : 'current',
    },
    { label: 'Starts', detail: 'In "proposes only", at go-live', state: 'later' },
    { label: 'Reviewed', detail: 'After one month-end', state: 'later' },
  ];

  const activity: { time: string; who: string; what: string }[] = [
    {
      time: RECOMMENDED_AT,
      who: 'Console (recommendation)',
      what: `recommended the ${rec.name} for ${rec.roleName}, from the role map, ${recommendSystems(setup).filter((s) => s.connected).length} connected systems and the data check of ${DATA_CHECKED_AT.split(',')[0]}.`,
    },
    { time: assignment.proposedAt, who: personWithRole(assignment.proposedById), what: 'proposed the recommended assignment and sent it to the role owner.' },
  ];
  if (decided && assignment.decidedById) {
    activity.push({
      time: addMinutes(assignment.proposedAt, 38),
      who: personWithRole(assignment.decidedById),
      what: assignment.status === 'approved' ? 'approved it in "proposes only".' : `declined it. Reason: ${assignment.reason}`,
    });
  }
  if (assignment.moveUp) {
    activity.push({
      time: addMinutes(assignment.proposedAt, 45),
      who: personWithRole(assignment.moveUp.proposedById),
      what: `proposed moving it up (${assignment.moveUp.id}), for the ${roleName(assignment.moveUp.decidingRoleId)} to decide after one month-end.`,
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
          Recommended for Norvik
        </button>
      </SetupStageHeader>
      <div className="mt-2.5">
        <CaseMeta
          kind={`Digital employee assignment · ${assignment.id}`}
          timer={decided ? null : requestTimerText(decider)}
          raisedBy={`Proposed by ${personWithRole(assignment.proposedById)}`}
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
                  effect: `The ${rec.name} starts at go-live. It prepares and proposes. ${/^[AEIOU]/.test(rec.roleName) ? 'An' : 'A'} ${rec.roleName} decides every case.`,
                  reasonRequired: false,
                },
                {
                  id: 'decline',
                  label: 'Decline',
                  effect: 'It is not assigned. The recommendation returns only if its inputs change.',
                  reasonRequired: true,
                },
              ]}
              reasonHint="required to decline"
              note="You can undo for 10 seconds."
              recordedAs={`Recorded as ${personWithRole(personId)}.`}
              onDecide={(id, reason) => {
                const step = decideAssignment(setup, personId, assignment.id, id as 'approve' | 'decline', reason);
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
                <span className={`wc-chip ${assignment.status === 'approved' ? 'wc-chip-ok' : assignment.status === 'declined' ? 'wc-chip-bad' : 'wc-chip-amber'}`}>
                  <ChipDot />
                  {assignment.status === 'approved'
                    ? 'Approved in "proposes only"'
                    : assignment.status === 'declined'
                      ? 'Declined'
                      : `Waiting for ${deciderHolder ? personName(deciderHolder) : roleName(decider)}`}
                </span>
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
                  By {personWithRole(assignment.decidedById)}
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
                ['Scope', `${joinAnd(stageNames)} ${stageNames.length === 1 ? 'stage' : 'stages'} · ${NORVIK_US}`],
                ['Mode', 'Proposes only'],
                ['Never', joinAnd(['Approve a case', ...roleAbilities(setup, assignment.roleId).wont.map(lowerFirst)])],
                [
                  'To move it up',
                  `${youOwn ? 'You propose' : `The ${roleName(owner)} proposes`}, the ${roleName(moveUpDecider)} approves, after one month-end`,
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
              assignment.status === 'approved' &&
              (moveUpBlock === null ? (
                <button
                  type="button"
                  onClick={() => onStep(proposeMoveUp(setup, personId, assignment.id))}
                  className={`mt-3 wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}
                >
                  Propose a move-up to the {roleName(moveUpDecider)}
                </button>
              ) : (
                <p className="mt-3 text-[12.5px]" style={muted}>{moveUpBlock}</p>
              ))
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
                ['Proposed by', `${personWithRole(assignment.proposedById)}, who cannot approve`],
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
const MoveUpCaseView: React.FC<{
  setup: SetupState;
  personId: string;
  assignment: AssignmentCase;
  statusOf: SetupDigitalEmployeesPageProps['statusOf'];
  onStep: (step: SetupStep) => void;
  onBack: () => void;
  onOpenCase: (id: string) => void;
}> = ({ setup, personId, assignment, statusOf, onStep, onBack, onOpenCase }) => {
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
    { time: addMinutes(assignment.proposedAt, 38), who: personWithRole(assignment.decidedById ?? ''), what: `approved the ${entry.name} in "proposes only" (${assignment.id}).` },
    { time: proposedAt, who: personWithRole(moveUp.proposedById), what: 'proposed moving it up from "proposes only".' },
  ];
  if (decided && moveUp.decidedById) {
    activity.push(
      approved
        ? { time: `${MONTH_END_PASSED_DAY} 09:10`, who: personWithRole(moveUp.decidedById), what: `approved the move-up. The ${entry.name} acts within the ${roleName(assignment.roleId)} role's limits.` }
        : { time: addMinutes(assignment.proposedAt, 52), who: personWithRole(moveUp.decidedById), what: `declined the move-up. Reason: ${moveUp.reason}` },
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
          Recommended for Norvik
        </button>
      </SetupStageHeader>
      <div className="mt-2.5">
        <CaseMeta
          kind={`Move-up · ${moveUp.id}`}
          timer={decided || monthEndPassed ? null : requestTimerText(decider)}
          raisedBy={`Proposed by ${personWithRole(moveUp.proposedById)}, owner of the ${roleName(assignment.roleId)} role`}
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
                ['Today', `"Proposes only": the ${entry.name} prepares and proposes. ${/^[AEIOU]/.test(roleName(assignment.roleId)) ? 'An' : 'A'} ${roleName(assignment.roleId)} decides every case.`],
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
              recordedAs={`Recorded as ${personWithRole(personId)}.`}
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
                  By {personWithRole(moveUp.decidedById)}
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
                ['Proposed by', `${personWithRole(moveUp.proposedById)}, who cannot decide it`],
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
 * Set-up stage 7, Recommended for Norvik (Iris UI-12, o7) and the role owner's case (o7b).
 * The recommendation is worked out by recommendDigitalEmployees from the set-up's inputs.
 */
export const SetupDigitalEmployeesPage: React.FC<SetupDigitalEmployeesPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage, tourView = null }) => {
  const [openCaseId, setOpenCaseId] = useState<string | null>(() => setupTourCaseId(setup, tourView));
  // The onboarding tour opens the case its step shows (the role owner's case, the move-up) or the list.
  const tourCaseId = setupTourCaseId(setup, tourView);
  useEffect(() => {
    if (tourView) setOpenCaseId(tourCaseId);
  }, [tourView, tourCaseId]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const recs = setupRecommendations(setup);
  const shown = recs.filter((r) => !r.declined);
  const declined = recs.filter((r) => r.declined);
  const firstReady = shown.find((r) => r.group === 'ready') ?? shown.find((r) => r.group === 'ready-when') ?? shown[0];
  const selected = shown.find((r) => r.employeeId === selectedId && r.group !== 'not-yet') ?? firstReady;
  const systems = recommendSystems(setup);
  const connected = systems.filter((s) => s.connected).length;
  const screeningBlock = approveScreeningRefusal(setup, personId);
  const completeBlock = completeDigitalRefusal(setup);
  const stageDone = statusOf('digital-employees') === 'done';
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'digital-employees') + 1];
  const noFit = rolesNoDigitalEmployeeFits().map(roleName);
  const openCase = setup.digital.assignments.find((a) => a.id === openCaseId);

  if (openCase) {
    return (
      <AssignmentCaseView
        setup={setup}
        personId={personId}
        assignment={openCase}
        statusOf={statusOf}
        onStep={onStep}
        onBack={() => setOpenCaseId(null)}
        onOpenCase={setOpenCaseId}
      />
    );
  }
  const openMoveUp = openCaseId ? moveUpCase(setup, openCaseId) : undefined;
  if (openMoveUp?.moveUp) {
    return (
      <MoveUpCaseView
        setup={setup}
        personId={personId}
        assignment={openMoveUp}
        statusOf={statusOf}
        onStep={onStep}
        onBack={() => setOpenCaseId(null)}
        onOpenCase={setOpenCaseId}
      />
    );
  }

  const casesForYou: { id: string; title: string }[] = [
    ...setup.digital.assignments
      .filter((a) => decideAssignmentRefusal(setup, personId, a.id) === null)
      .map((a) => ({ id: a.id, title: `Let the ${catalogueEntry(a.employeeId)?.name} run under the ${roleName(a.roleId)} role?` })),
    ...setup.digital.assignments.flatMap((a) =>
      a.moveUp && decideMoveUpRefusal(setup, personId, a.moveUp.id) === null
        ? [{ id: a.moveUp.id, title: `Move the ${catalogueEntry(a.employeeId)?.name} up from "proposes only"?` }]
        : [],
    ),
  ];

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['digital-employees']} statusOf={statusOf} title="Recommended for Norvik">
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Role map · {roleMapStages().length} stages
        </span>
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Systems · {connected} connected
        </span>
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Data · checked {DATA_CHECKED_AT.split(',')[0]}
        </span>
      </SetupStageHeader>
      <p className="mt-2 max-w-[760px] text-[14px]" style={muted}>
        Worked out from three things set up in the earlier stages. The console matches what each role does to what each
        digital employee can do.
      </p>

      {casesForYou.length > 0 && (
        <section className="wc-card-next wc-card-pad mt-4" aria-labelledby="for-you-title">
          <h2 id="for-you-title" className="wc-card-title">
            Waiting for you
          </h2>
          <ul className="mt-2 grid gap-2">
            {casesForYou.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 text-[13.5px]">
                <span>
                  <span className="tabular-nums" style={muted}>{a.id}</span> {a.title}
                </span>
                <button type="button" onClick={() => setOpenCaseId(a.id)} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
                  Open<span className="sr-only"> {a.id}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-5 min-w-0">
          <section data-tour="tour-setup-recommendations" className="wc-card overflow-hidden" aria-label="Recommendations">
            {GROUPS.map((g) => {
              const items = shown.filter((r) => r.group === g.id);
              return (
                <div key={g.id}>
                  <h2
                    className="flex items-center justify-between px-5 py-3 wc-label"
                    style={{ backgroundColor: 'var(--wc-surface-subtle)', borderTop: '1px solid var(--wc-line)', borderBottom: '1px solid var(--wc-line)' }}
                  >
                    {g.label}
                    <span className={`wc-chip ${items.length ? g.tone : 'wc-chip-neutral'} tabular-nums`}>{items.length}</span>
                  </h2>
                  {items.length === 0 ? (
                    <p className="px-5 py-3 text-[13px]" style={muted}>None.</p>
                  ) : (
                    <ul className="divide-y" style={{ borderColor: 'var(--wc-line)' }}>
                      {items.map((r) => (
                        <RecommendationItem
                          key={r.employeeId}
                          rec={r}
                          setup={setup}
                          personId={personId}
                          selected={selected?.employeeId === r.employeeId}
                          onSelect={() => setSelectedId(r.employeeId)}
                          onStep={onStep}
                          onOpenCase={setOpenCaseId}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            <p className="px-5 py-3.5 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
              {noFit.length > 0 && `No digital employee fits ${joinAnd(noFit).replace(/ and ([^,]+)$/, ' or $1')}. Those roles stay fully with people. `}
              Recommended order: one at a time, each for at least one month-end.
              {declined.length > 0 &&
                ` Declined: ${joinAnd(declined.map((r) => r.name))}. ${declined.length === 1 ? 'It returns' : 'They return'} only when ${declined.length === 1 ? 'its' : 'their'} inputs change.`}
            </p>
          </section>

          {!setup.digital.screeningApprovedById && (
            <section className="wc-card wc-card-pad" aria-labelledby="screening-title">
              <h2 id="screening-title" className="wc-card-title">
                {SETUP_SYSTEMS[2].name} waits for approval
              </h2>
              <p className="mt-2 text-[13.5px]">
                The connection is proposed, read only. Once the {roleName(SETUP_SYSTEMS[2].approverRoleId ?? 'controller')} approves it, every
                recommendation that needs it is worked out again.
              </p>
              {screeningBlock ? (
                <p className="mt-2 text-[13px]" style={muted}>{screeningBlock}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => onStep(approveScreening(setup, personId))}
                  className={`mt-3 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}
                >
                  Approve {lowerFirst(SETUP_SYSTEMS[2].name)}, read only
                </button>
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
                <p className="text-[13.5px]">The role owners have decided. Approve the stage to go on to {nextStage?.name}.</p>
                <button
                  type="button"
                  onClick={() => {
                    const step = completeDigitalStage(setup);
                    onStep(step);
                    if (step.ok && nextStage && statusOf(nextStage.id) !== 'locked') onOpenStage(nextStage.id);
                  }}
                  className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
                >
                  Approve Digital employees <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="grid gap-5 min-w-0">
          {selected && selected.group !== 'not-yet' && (
            <WhyPanel key={selected.employeeId} rec={selected} setup={setup} personId={personId} onStep={onStep} />
          )}
          <section className="wc-card wc-card-pad" aria-labelledby="how-title">
            <h2 id="how-title" className="wc-card-title">
              How the console works this out
            </h2>
            <div className="mt-2 grid gap-2.5 text-[13.5px]">
              <p>
                It compares each role's steps with each digital employee's job card, then checks systems, data and conflicting
                duties. These are rules and counts, with no score. No language model chooses for you.
              </p>
              <p>
                It follows the role map. If Norvik had no {roleName('trade-compliance-lead')}, the Trade compliance analyst would show "No role
                to run under" and move to Not recommended. A declined recommendation returns only when its inputs change.
              </p>
              <p className="pt-2.5" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
                Moving up from "proposes only" is proposed by the role owner and approved by a second person: the role above
                the owner, the {roleName('cfo')} where the {roleName('controller')} is the role owner. Payment release, bank detail changes and
                supplier activation always stay with people.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
