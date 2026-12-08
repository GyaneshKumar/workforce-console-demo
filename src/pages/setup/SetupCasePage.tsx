import React, { useState } from 'react';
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
  mappingSummary,
  personName,
  policyDifferenceCount,
  reviewPolicy,
  reviewPolicyRefusal,
  SETUP_DATA_CHECKS,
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
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;

/**
 * IN-01: the case page of a set-up approval, reached from the Inbox row or from a "With <name>"
 * chip. The decision is made here and nowhere else; for anyone who may not decide it, it reads
 * only. Access requests (stage 6) open on their own request page (K16), which is this case page.
 */
export const SetupCasePage: React.FC<SetupCasePageProps> = ({ setup, personId, caseId, logCheck, statusOf, onStep, onUpdate, onOpenStage, onBackToInbox }) => {
  const item = findSetupInboxItem(setup, caseId, logCheck);
  const [error, setError] = useState<string | null>(null);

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
      />
    );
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
        {mayDecide ? setupWhyLine(item) : `Read only: ${setupItemWith(item)} decides this case.`}
      </p>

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
          {mayDecide ? (
            <Decision setup={setup} personId={personId} item={item} logCheck={logCheck} decide={decide} />
          ) : (
            <section className="wc-card wc-card-pad">
              <h2 className="wc-card-title">Who decides</h2>
              <p className="mt-2 text-[13.5px]">{refusalFor(setup, personId, item, logCheck) ?? `${setupItemWith(item)} decides.`}</p>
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
            ['System', erp.name],
            ['Reads', erp.reads],
            ['Access', erp.access],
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
            {SETUP_DATA_CHECKS.map((r) => (
              <li key={r.id}>
                {r.label}: <b className="font-semibold tabular-nums">{r.count}</b> of {r.total} <span style={muted}>· {r.why} · fixed in the ERP by the {roleName(r.ownerRoleId)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13.5px]">
            Opening snapshot: {SETUP_OPENING_SNAPSHOT.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(', ')}. Accepting it changes no number; the gaps stay open with their owners.
          </p>
        </>
      );
    case 'policy': {
      const { differs, total } = policyDifferenceCount();
      return (
        <Facts
          rows={[
            ['Pre-filled from', "The ERP's approval set-up, by document type and amount band"],
            ['Differences', `${differs} of ${total} rows, each with a reason`],
            ['Loaded by', setup.policy.loadedById ? personName(setup.policy.loadedById) : 'Not loaded'],
            ['Reviewed by', setup.policy.reviewedById ? personName(setup.policy.reviewedById) : 'Not reviewed yet'],
            ['In force', 'From go-live, once approved'],
          ]}
        />
      );
    }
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
    default:
      return null;
  }
};
