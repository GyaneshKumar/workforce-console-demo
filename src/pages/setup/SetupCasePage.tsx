import { GoLiveClosesCard } from '../../components/setup/GoLiveClosesCard';
import { EmployeeMode } from '../../components/EmployeeMode';
import React, { useContext, useId, useState } from 'react';
import { withVerb } from '../../access/wording';
import { SetupCaseOpener } from '../../components/setup/SetupCaseLink';
import { AssignmentCaseView, MoveUpCaseView } from './SetupDigitalEmployeesPage';
import { ChevronLeft } from 'lucide-react';
import { CaseMeta, DecisionCard, Facts, muted } from '../../components/setup/SetupCaseParts';
import { ChipDot, SETUP_BUTTON } from '../../components/setup/SetupStageHeader';
import { PeopleRequestView } from '../../components/setup/PeopleRequestView';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  acceptGap,
  acceptGapRefusal,
  agreeOpeningSnapshot,
  agreeSnapshotRefusal,
  approveScreening,
  approveScreeningRefusal,
  connectableSystem,
  decideLateConnection,
  decideLateConnectionRefusal,
  SYSTEM_ACCESS_LEVELS,
  carryOutGoLive,
  carryOutRefusal,
  catalogueEntry,
  dryRunRefusal,
  firstReviewRefusal,
  keepAfterFirstReview,
  moveUpCase,
  moveUpDeciderRoleId,
  observeGoLive,
  observeRefusal,
  proposeMoveUp,
  runDryRun,
  runStopTest,
  stopTestRefusal,
  approveErpAccess,
  approveErpAccessRefusal,
  approveMapping,
  approveMappingRefusal,
  approvePolicy,
  approvePolicyRefusal,
  conflictChoiceRefusal,
  conflictOutcomes,
  decideConflict,
  findSetupStage,
  GAP_REASON_SUGGESTION,
  GO_LIVE_SIGNERS,
  PEOPLE_ONLY_REASON,
  mappingSummary,
  personName,
  policyDifferenceCount,
  policyEditLines,
  reviewPolicy,
  reviewPolicyRefusal,
  dataChecksFor,
  dataGapCount,
  sentSystemLines,
  systemsSummary,
  SETUP_ERP_CONNECTION,
  SETUP_OPENING_SNAPSHOT,
  SETUP_SYSTEMS,
  setupMapping,
  setupOwnerRoleIds,
  setupRoleHolderIds,
  setupRolesWithoutGroup,
  signGoLive,
  signGoLiveRefusal,
  type ConflictOutcomeId,
  type LogChainCheck,
  type SetupStageId,
  type SetupStageStatus,
  type SetupState,
  type SetupStep,
  assignmentMode,
  byHandCandidates,
  proposalEditRefusal,
  proposeHolderByHand,
  setupRequestDecider,
} from '../../data/setupData';
import { findSetupInboxItem, setupItemWith, setupWhyLine, type SetupInboxItem } from '../../domain/setupInbox';
import type { RoleId } from '../../types/access';

interface SetupCasePageProps {
  setup: SetupState;
  personId: string;
  caseId: string;
  logCheck: LogChainCheck;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onUpdate: (next: SetupState) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Back to the Inbox: after a decision the row is gone and the badge is down by one. */
  onBackToInbox: () => void;
  /** K19: open rehearsal cases go-live will close (the "What go-live closes" card). */
  rehearsalCount?: number;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;

/**
 * IN-01: the case page of a set-up approval, reached from the Inbox row or from a "With <name>"
 * chip. The decision is made here and nowhere else; for anyone who may not decide it, it reads
 * only. Access requests (stage 6) open on their own request page (K16), which is this case page.
 */
export const SetupCasePage: React.FC<SetupCasePageProps> = ({ setup, personId, caseId, logCheck, statusOf, onStep, onUpdate, onOpenStage, onBackToInbox, rehearsalCount = 0 }) => {
  const item = findSetupInboxItem(setup, caseId, logCheck);
  const [error, setError] = useState<string | null>(null);
  const openCase = useContext(SetupCaseOpener);

  // K17 assignment and move-up cases keep their own case view, open or decided; the decision is made only here.
  const assignment = setup.digital.assignments.find((a) => a.id === caseId);
  const moveUpOf = moveUpCase(setup, caseId);
  if (assignment || moveUpOf) {
    const View = assignment ? AssignmentCaseView : MoveUpCaseView;
    return (
      <View
        setup={setup}
        personId={personId}
        assignment={(assignment ?? moveUpOf)!}
        statusOf={statusOf}
        onStep={onStep}
        onBack={onBackToInbox}
        onOpenCase={openCase}
        backLabel="Inbox"
      />
    );
  }

  if (!item) {
    return (
      <div className="max-w-[880px]">
        <BackToInbox onBack={onBackToInbox} />
        <h1 className="mt-3 font-display text-[30px] leading-tight">{caseId}</h1>
        <p className="mt-2 text-[14px]" style={muted}>
          Nothing waits on anyone in this case now: it is decided, or not sent yet. The set-up stages show what was decided and by whom.
        </p>
      </div>
    );
  }

  if ((item.kind === 'people' || item.kind === 'sent-back') && item.roleId) {
    return (
      <PeopleRequestView
        key={item.roleId}
        setup={setup}
        personId={personId}
        roleId={item.roleId}
        statusOf={statusOf}
        onStep={(s) => {
          onStep(s);
          // A decision or a new proposal takes the item out of this Inbox.
          if (s.ok && !findSetupInboxItem(s.next, caseId, logCheck)?.deciderIds.includes(personId)) onBackToInbox();
        }}
        onUpdate={onUpdate}
        onBack={onBackToInbox}
        backLabel="Inbox"
        asCase
      />
    );
  }

  // Rohan 14.2: no digital employee checks invoice exceptions. The request links to the recommended digital employees.
  if (item.kind === 'no-exceptions-check') {
    const stage = findSetupStage('digital-employees');
    return (
      <div className="max-w-[880px]">
        <BackToInbox onBack={onBackToInbox} />
        <div className="mt-3">
          <CaseMeta kind={`Request · ${item.id}`} timer={null} raisedBy={item.sentLine} />
        </div>
        <h1 className="mt-2 font-display text-[32px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
          {item.question}
        </h1>
        <p className="mt-2 text-[14px]">{item.why}</p>
        {stage && (
          <button type="button" onClick={() => onOpenStage(stage.id)} className="mt-4 wc-btn-primary px-4 py-2 text-[13.5px] font-semibold cursor-pointer">
            Open the recommended digital employees
          </button>
        )}
      </div>
    );
  }

  if (item.kind === 'role-gap' && item.roleId) {
    return <RoleGapView setup={setup} personId={personId} item={item} roleId={item.roleId} onStep={onStep} onBack={onBackToInbox} />;
  }

  const mayDecide = item.deciderIds.includes(personId);
  const decide = (step: SetupStep): string | null => {
    if (!step.ok) {
      setError(step.reason);
      return step.reason;
    }
    setError(null);
    onStep(step);
    onBackToInbox();
    return null;
  };
  const stage = findSetupStage(item.stageId);

  return (
    <div className="max-w-[1180px]">
      <BackToInbox onBack={onBackToInbox} />
      <div className="mt-3">
        <CaseMeta kind={`${item.record?.type ?? 'Set-up'} · ${item.id}`} timer={item.timer} raisedBy={`Sent by ${item.sentLine}`} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[32px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
          {item.question}
        </h1>
        <span className="wc-chip wc-chip-amber whitespace-nowrap">
          <ChipDot />
          {mayDecide ? 'Waiting for you' : `With ${setupItemWith(item)}`}
        </span>
      </div>
      <p className="mt-2 text-[14px]" style={muted}>
        {mayDecide ? setupWhyLine(item) : `Read only: ${withVerb(setupItemWith(item), 'decides', 'decide')} this case.`}
      </p>
      {item.record?.noHolderLine && !(mayDecide && item.why) && (
        <p className="mt-1 text-[14px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
          {item.record.noHolderLine}
        </p>
      )}

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="wc-card wc-card-pad min-w-0" aria-labelledby="setup-case-facts">
          <h2 id="setup-case-facts" className="wc-card-title">
            What is decided
          </h2>
          <CaseFacts setup={setup} item={item} />
          {stage && (
            <button type="button" onClick={() => onOpenStage(stage.id)} className="mt-4 text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
              See stage {stage.number}, {stage.name} →
            </button>
          )}
        </section>
        <div className="grid gap-4 min-w-0">
          {/* K19: the signers see how many rehearsal cases go-live closes before they sign. */}
          {item.kind === 'go-live' && <GoLiveClosesCard count={rehearsalCount} signed={false} />}
          {mayDecide ? (
            <Decision setup={setup} personId={personId} item={item} logCheck={logCheck} decide={decide} />
          ) : (
            <section className="wc-card wc-card-pad">
              <h2 className="wc-card-title">Who decides</h2>
              <p className="mt-2 text-[13.5px]">{refusalFor(setup, personId, item, logCheck) ?? `${withVerb(setupItemWith(item), 'decides', 'decide')}.`}</p>
            </section>
          )}
          {error && (
            <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * PR 17 item 1 b and d: the "Nobody holds the <role> role" request to the Admin. It says what
 * happened, why it matters and what to do, and offers "Propose a holder by hand", the stage 6
 * people request for this one role, at any stage. It closes itself once the role has a holder.
 */
const RoleGapView: React.FC<{ setup: SetupState; personId: string; item: SetupInboxItem; roleId: RoleId; onStep: (step: SetupStep) => void; onBack: () => void }> = ({
  setup,
  personId,
  item,
  roleId,
  onStep,
  onBack,
}) => {
  const [chosen, setChosen] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const searchId = useId();
  const mayAct = item.deciderIds.includes(personId);
  const request = setup.people.requests[roleId];
  const waiting = request?.status === 'waiting';
  const owner = setupRequestDecider(setup, roleId);
  const ownerText = `the ${roleName(owner.roleId)}${owner.names[0] ? `, ${owner.names[0]}` : ''}`;
  const refusal = mayAct ? (waiting ? null : proposalEditRefusal(setup, personId, roleId)) : `Read only: ${withVerb(setupItemWith(item), "acts", "act")} on this request.`;
  const q = query.trim().toLowerCase();
  const candidates = byHandCandidates(setup).filter((c) => chosen.includes(c.key) || !q || `${c.name} ${c.jobTitle}`.toLowerCase().includes(q));
  const send = () => {
    const step = proposeHolderByHand(setup, personId, roleId, chosen);
    if (!step.ok) {
      setError(step.reason);
      return;
    }
    setError(null);
    onStep(step);
  };
  return (
    <div className="max-w-[1180px]">
      <BackToInbox onBack={onBack} />
      <div className="mt-3">
        <CaseMeta kind={`Request · ${item.id}`} timer={null} raisedBy={item.sentLine} />
      </div>
      <h1 className="mt-2 font-display text-[32px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
        {item.question}
      </h1>
      <p className="mt-2 text-[14px] max-w-[880px]">{item.why}</p>
      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="wc-card wc-card-pad min-w-0" aria-labelledby="role-gap-propose">
          <h2 id="role-gap-propose" className="wc-card-title">
            Propose a holder by hand
          </h2>
          {waiting ? (
            <p className="mt-2 text-[13.5px]">
              {request.id} is with {ownerText}, to approve. Nobody holds the role until then.
            </p>
          ) : refusal ? (
            <p className="mt-2 text-[13.5px]" style={muted}>
              {refusal}
            </p>
          ) : (
            <>
              <p className="mt-2 text-[13.5px]" style={muted}>
                Choose who should hold the {roleName(roleId)} role. The request goes to {ownerText}, who approves it as in People. It is recorded as proposed by hand.
              </p>
              <label htmlFor={searchId} className="mt-3 block text-[13px] font-semibold">
                Search employees in the kept groups
              </label>
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name or job title"
                className="mt-1 w-full max-w-[360px] rounded-md border px-3 py-1.5 text-[13.5px]"
                style={{ borderColor: 'var(--wc-line)' }}
              />
              <fieldset className="mt-3 grid gap-1.5 max-h-[320px] overflow-y-auto">
                <legend className="sr-only">Employees read from the kept groups</legend>
                {candidates.length === 0 && (
                  <p className="text-[13px]" style={muted}>
                    Nobody matches this search.
                  </p>
                )}
                {candidates.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 text-[13.5px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={chosen.includes(c.key)}
                      onChange={(e) => setChosen((prev) => (e.target.checked ? [...prev, c.key] : prev.filter((k) => k !== c.key)))}
                    />
                    <span>
                      {c.name}
                      <span style={muted}> · {c.jobTitle}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <button
                type="button"
                onClick={send}
                disabled={chosen.length === 0}
                className={`mt-3 ${chosen.length === 0 ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
              >
                Send to {owner.names[0] ?? `the ${roleName(owner.roleId)}`} for approval
              </button>
              {chosen.length === 0 && (
                <p className="mt-1 text-[12.5px]" style={muted}>
                  Choose at least one person.
                </p>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="mt-2 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
              {error}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};

const BackToInbox: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <button type="button" onClick={onBack} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1`}>
    <ChevronLeft size={14} aria-hidden="true" /> Inbox
  </button>
);

/** Why this person may not decide the case, from the same refusal the decision calls. */
function refusalFor(setup: SetupState, personId: string, item: SetupInboxItem, log: LogChainCheck): string | null {
  switch (item.kind) {
    case 'mapping-conflict':
      return conflictChoiceRefusal(setup, personId, item.key ?? '');
    case 'role-mapping':
      return approveMappingRefusal(setup, personId);
    case 'system-access':
      return approveErpAccessRefusal(setup, personId);
    case 'data-report':
      return agreeSnapshotRefusal(setup, personId);
    case 'policy':
      return setup.policy.reviewedById ? approvePolicyRefusal(setup, personId) : reviewPolicyRefusal(setup, personId);
    case 'gap':
      return item.roleId ? acceptGapRefusal(setup, personId, item.roleId) : null;
    case 'go-live':
      return signGoLiveRefusal(setup, personId, log);
    case 'screening':
      return approveScreeningRefusal(setup, personId);
    case 'late-system':
      return decideLateConnectionRefusal(setup, personId, item.id);
    case 'dry-run':
      return dryRunRefusal(setup, personId);
    case 'stop-test':
      return stopTestRefusal(setup, personId);
    case 'carry-out':
      return carryOutRefusal(setup, personId);
    case 'observe':
      return observeRefusal(setup, personId);
    case 'first-review':
      return firstReviewRefusal(setup, personId, item.assignmentId ?? '');
    default:
      return null;
  }
}

const CaseFacts: React.FC<{ setup: SetupState; item: SetupInboxItem }> = ({ setup, item }) => {
  switch (item.kind) {
    case 'mapping-conflict': {
      const c = setupMapping(setup).conflicts.find((x) => x.key === item.key);
      if (!c) return null;
      return (
        <>
          <p className="mt-2 text-[14px]">
            <b className="font-semibold">{c.name}</b>, {c.jobTitle}, would hold {roleName(c.roleIds[0])} and {roleName(c.roleIds[1])} through {c.groupIds.join(' and ')}.
          </p>
          <p className="mt-1.5 text-[13.5px]" style={{ color: 'var(--wc-bad)' }}>
            Refused by conflict rule {c.rule}: {c.reason}
          </p>
        </>
      );
    }
    case 'role-mapping': {
      // The owners the mapping names: the people it gives the owning roles once approved.
      const named = { ...setup, stage: 2 };
      const gaps = setupRolesWithoutGroup(setup);
      return (
        <>
          <p className="mt-2 text-[14px]">{mappingSummary(setup)}.</p>
          <Facts
            rows={[
              ...setupOwnerRoleIds().map((r): [string, React.ReactNode] => [
                `Owner role · ${roleName(r)}`,
                setupRoleHolderIds(named, r).map(personName).join(', ') || <span style={muted}>Nobody mapped</span>,
              ]),
              ['No group gives', gaps.length ? gaps.map(roleName).join(', ') : 'Every role has a group'],
            ]}
          />
          <p className="mt-3 text-[13px]" style={muted}>
            The named owners can sign in once you approve, as role owners only. Everyone else is confirmed in stage 6.
          </p>
        </>
      );
    }
    case 'system-access': {
      const erp = SETUP_SYSTEMS[0];
      const t = setup.systems.erpTest;
      return (
        <Facts
          rows={[
            ['Systems', sentSystemLines(setup).join('; ') || erp.name],
            ...systemsSummary(setup).leftOut.map((line): [string, string] => ['Left out', line]),
            ['Keys', SETUP_ERP_CONNECTION.keys],
            ['Calls allowed', SETUP_ERP_CONNECTION.callsAllowed],
            ['Test', t ? `Passed${t.source === 'simulated' ? ', simulated' : ''}: ${t.counts.suppliers} suppliers, ${t.counts.purchaseOrders} purchase orders, ${t.counts.receipts} receipts, ${t.counts.bills} bills` : 'Not run'],
          ]}
        />
      );
    }
    case 'data-report':
      return (
        <>
          <ul className="mt-2 grid gap-1.5 text-[13.5px]">
            {dataChecksFor(setup).map((r) => {
              const accepted = setup.data.accepted?.[r.id];
              const fixed = dataGapCount(setup, r) === 0;
              return (
                <li key={r.id}>
                  {r.label}: <b className="font-semibold tabular-nums">{dataGapCount(setup, r)}</b> of {r.total}{' '}
                  <span style={muted}>
                    · {fixed ? `fixed in the ERP by the ${roleName(r.ownerRoleId)}` : accepted ? `accepted for now. Reason: ${accepted.reason}` : `open, with the ${roleName(r.ownerRoleId)}`}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[13.5px]">
            Opening snapshot: {SETUP_OPENING_SNAPSHOT.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(', ')}. Accepting it changes no number; the gaps stay open with their owners.
          </p>
        </>
      );
    case 'policy': {
      const { differs, total } = policyDifferenceCount(setup);
      const edits = policyEditLines(setup);
      return (
        <Facts
          rows={[
            ['Pre-filled from', "The ERP's approval set-up, by document type and amount band"],
            ['Differences', `${differs} of ${total} rows, each with a reason`],
            ['Edited by the Admin', edits.length ? edits.join('; ') : 'None: every row as suggested'],
            ['Loaded by', setup.policy.loadedById ? personName(setup.policy.loadedById) : 'Not loaded'],
            ['Reviewed by', setup.policy.reviewedById ? personName(setup.policy.reviewedById) : 'Not reviewed yet'],
            ['In force', 'From go-live, once approved'],
          ]}
        />
      );
    }
    case 'late-system': {
      const l = (setup.systems.late ?? []).find((x) => x.id === item.id);
      if (!l) return null;
      const sys = connectableSystem(l.systemId).system;
      return (
        <Facts
          rows={[
            ['System', sys.name],
            ['Reads', sys.reads],
            ['Access', SYSTEM_ACCESS_LEVELS.find((a) => a.id === l.access)?.label ?? ''],
            ['Address', l.form.address],
            ['Key', `Held at ${l.form.keyRef}, never shown`],
            ['Test', 'Passed when it was sent'],
            ['Effect', 'Connected in this organisation only. A digital employee that needed it becomes ready to propose; none is assigned by this.'],
          ]}
        />
      );
    }
    case 'screening': {
      const sys = SETUP_SYSTEMS[2];
      return (
        <Facts
          rows={[
            ['System', sys.name],
            ['Reads', sys.reads],
            ['Access', sys.access],
            ['Effect', 'Every recommendation that needs it is worked out again.'],
          ]}
        />
      );
    }
    case 'first-review': {
      const a = setup.digital.assignments.find((x) => x.id === item.assignmentId);
      if (!a) return null;
      return (
        <Facts
          rows={[
            ['Digital employee', catalogueEntry(a.employeeId)?.name ?? a.employeeId],
            ['Runs under', roleName(a.roleId)],
            ['Scope', a.scope.label],
            ['Mode since go-live', <EmployeeMode employeeId={a.employeeId} {...assignmentMode(a)} />],
            ['A move up is decided by', roleName(moveUpDeciderRoleId(a.roleId))],
          ]}
        />
      );
    }
    case 'dry-run-result':
      return (
        <p className="mt-2 text-[14px]">
          The dry run ran on May invoices. What the digital employees would have prepared is set beside what people did. Nothing was written to the ERP. Nothing to decide.
        </p>
      );
    default:
      return <p className="mt-2 text-[14px]">{item.record?.summary ?? item.question}</p>;
  }
};

const Decision: React.FC<{
  setup: SetupState;
  personId: string;
  item: SetupInboxItem;
  logCheck: LogChainCheck;
  decide: (step: SetupStep) => string | null;
}> = ({ setup, personId, item, logCheck, decide }) => {
  const recordedAs = `Recorded as ${personName(personId)}.`;
  switch (item.kind) {
    case 'mapping-conflict': {
      const c = setupMapping(setup).conflicts.find((x) => x.key === item.key);
      if (!c) return null;
      return (
        <DecisionCard
          options={conflictOutcomes(c, setup).map((o) => ({ id: o.id, label: o.label, effect: o.effect, reasonRequired: o.reasonRequired }))}
          reasonHint="required for an exception"
          recordedAs={recordedAs}
          onDecide={(id, reason) => decide(decideConflict(setup, personId, item.key ?? '', id as ConflictOutcomeId, reason))}
        />
      );
    }
    case 'role-mapping':
      return (
        <DecisionCard
          options={[{ id: 'approve', label: 'Approve the mapping', effect: 'Roles and scope is approved. The named owners can sign in and approve from then on.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(approveMapping(setup, personId))}
        />
      );
    case 'system-access':
      return (
        <DecisionCard
          options={[{ id: 'approve', label: 'Approve read access', effect: `The console reads ${SETUP_SYSTEMS[0].name}. Nothing is ever written to it.`, reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(approveErpAccess(setup, personId))}
        />
      );
    case 'data-report':
      return (
        <DecisionCard
          options={[{ id: 'approve', label: 'Accept the data and agree the snapshot', effect: 'Data in step is approved. The dry run and the first cycle start from this snapshot.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(agreeOpeningSnapshot(setup, personId))}
        />
      );
    case 'policy':
      return setup.policy.reviewedById ? (
        <DecisionCard
          options={[{ id: 'approve', label: 'Approve policy version 1', effect: 'Process and policy is approved. The policy is in force from go-live.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(approvePolicy(setup, personId))}
        />
      ) : (
        <DecisionCard
          options={[{ id: 'review', label: 'Mark as reviewed and send to the CFO', effect: 'The CFO receives it in their Inbox to approve.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(reviewPolicy(setup, personId))}
        />
      );
    case 'gap':
      return (
        <DecisionCard
          options={[{ id: 'accept', label: 'Accept the gap', effect: 'Go-live goes ahead without the role. The record shows the gap as accepted, never as passed.', reasonRequired: true }]}
          reasonHint={`required, for example "${GAP_REASON_SUGGESTION}"`}
          recordedAs={recordedAs}
          onDecide={(_, reason) => decide(acceptGap(setup, personId, item.roleId ?? 'ap-clerk', reason))}
        />
      );
    case 'go-live':
      return (
        <DecisionCard
          options={[{ id: 'sign', label: 'Sign go-live', effect: setup.goLive.controllerSignedById ? 'The second signature: the Admin can then carry out go-live.' : `The ${roleName(GO_LIVE_SIGNERS.second)} signs next, as second approver.`, reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(signGoLive(setup, personId, logCheck))}
        />
      );
    case 'late-system':
      return (
        <DecisionCard
          options={[
            { id: 'approve', label: 'Approve the connection', effect: 'The system is connected in this organisation. Nothing is ever written to it.', reasonRequired: false },
            { id: 'decline', label: 'Decline', effect: 'The system stays not connected. The Admin sees your reason.', reasonRequired: true },
          ]}
          reasonHint="required to decline"
          recordedAs={recordedAs}
          onDecide={(id, reason) => decide(decideLateConnection(setup, personId, item.id, id === 'approve' ? 'approved' : 'declined', reason))}
        />
      );
    case 'screening':
      return (
        <DecisionCard
          options={[{ id: 'approve', label: 'Approve read access', effect: `The console reads ${SETUP_SYSTEMS[2].name}, read only.`, reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(approveScreening(setup, personId))}
        />
      );
    case 'dry-run':
      return (
        <DecisionCard
          options={[{ id: 'run', label: 'Run the dry run on May invoices', effect: 'Proposals only, compared with what people did. Nothing is written to the ERP.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(runDryRun(setup, personId))}
        />
      );
    case 'stop-test':
      return (
        <DecisionCard
          options={[
            setup.goLive.stopTest.stoppedById
              ? { id: 'resume', label: 'Resume, as second person', effect: 'The stop control test passes.', reasonRequired: false }
              : { id: 'stop', label: 'Stop all digital employees, as a rehearsal', effect: 'A second person then resumes, from their Inbox.', reasonRequired: false },
          ]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(runStopTest(setup, personId))}
        />
      );
    case 'carry-out':
      return (
        <DecisionCard
          options={[{ id: 'carry-out', label: 'Carry out go-live', effect: 'Go-live is approved, signed by both. The first cycle runs at go-live.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(carryOutGoLive(setup, personId))}
        />
      );
    case 'observe':
      return (
        <DecisionCard
          options={[{ id: 'observe', label: 'Record the observation: no exceptions', effect: 'Your observation is on the go-live record.', reasonRequired: false }]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={() => decide(observeGoLive(setup, personId))}
        />
      );
    case 'first-review': {
      const a = setup.digital.assignments.find((x) => x.id === item.assignmentId);
      if (!a) return null;
      const peopleOnly = catalogueEntry(a.employeeId)?.maxMode === 'proposes-only';
      return (
        <DecisionCard
          options={[
            { id: 'keep', label: 'Keep in "proposes only"', effect: 'Nothing changes. People decide every case it prepares.', reasonRequired: false },
            peopleOnly
              ? { id: 'move-up', label: 'Propose a move up', effect: '', reasonRequired: false, unavailable: PEOPLE_ONLY_REASON }
              : { id: 'move-up', label: 'Propose a move up', effect: `A case goes to the ${roleName(moveUpDeciderRoleId(a.roleId))}'s Inbox.`, reasonRequired: false },
          ]}
          reasonHint="optional"
          recordedAs={recordedAs}
          onDecide={(id, reason) => decide(id === 'move-up' ? proposeMoveUp(setup, personId, a.id) : keepAfterFirstReview(setup, personId, a.id, reason))}
        />
      );
    }
    case 'dry-run-result':
      return (
        <section className="wc-card wc-card-pad">
          <h2 className="wc-card-title">For your information</h2>
          <p className="mt-2 text-[13.5px]">Nothing to decide. It does not count towards your Inbox number.</p>
        </section>
      );
    default:
      return null;
  }
};
