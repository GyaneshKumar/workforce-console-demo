import { SetupCaseChip, SetupCaseOpener } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { RoleMap } from '../../components/setup/RoleMap';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  approvalPolicyRows,
  confirmSuggestedPolicyRows,
  loadPolicy,
  loadPolicyRefusal,
  policySendRefusal,
  policyEditLines,
  policyLimitBounds,
  policyLimitRangeText,
  POLICY_TIME_LIMIT_CHOICES,
  PolicyRow,
  PolicyRowValues,
  setPolicyRow,
  setupHolds,
  startSuggestedPolicy,
  suggestedPolicyRowCount,
  personName,
  setupPersonWithRole,
  POLICY_APPROVED_AT,
  POLICY_CHAIN,
  POLICY_LOADED_AT,
  POLICY_REVIEWED_AT,
  policyDifferenceCount,
  policyChainBlock,
  PolicyLine,
  setupRoleHolderIds,
  roleMapStages,
  routingTableRows,
  SETUP_POLICY_REQUEST,
  SETUP_STAGES,
  SETUP_TOUR_CAPTIONS,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';
import { money } from '../../data/s2pStory';

interface SetupPolicyPageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
}

type TabId = 'role-map' | 'policy' | 'routing';

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const muted = { color: 'var(--wc-muted)' } as const;
const th = 'font-semibold px-3 py-2.5 align-bottom';
const td = 'px-3 py-3 align-top break-words';

const Lines: React.FC<{ lines: PolicyLine[] }> = ({ lines }) => (
  <div className="grid gap-1.5">
    {lines.map((line, i) => (
      <div key={i}>
        {line.band && <span style={muted}>{line.band}: </span>}
        {line.text}
        {line.note && (
          <div className="text-[12px]" style={muted}>
            {line.note}
          </div>
        )}
      </div>
    ))}
  </div>
);

/** One link of the approval chain as a chip: done, waiting, or later. */
const ChainChip: React.FC<{ done: boolean; waiting: boolean; doneText: string; waitingText: string; laterText: string }> = ({
  done,
  waiting,
  doneText,
  waitingText,
  laterText,
}) => (
  <span className={`wc-chip ${done ? 'wc-chip-ok' : waiting ? 'wc-chip-amber' : 'wc-chip-neutral'}`}>
    <ChipDot />
    {done ? doneText : waiting ? waitingText : laterText}
  </span>
);

const statusChip = (status: NonNullable<PolicyRow['status']>) => (
  <span className={`wc-chip ${status === 'suggested' ? 'wc-chip-amber' : status === 'edited' ? 'wc-chip-primary' : 'wc-chip-ok'}`}>
    <ChipDot />
    {status === 'suggested' ? 'Suggested' : status === 'edited' ? 'Edited' : 'Confirmed'}
  </span>
);

/** One row of the Admin's draft: kind of decision with its status and actions, then the amount and time limit inputs. */
const PolicyRowView: React.FC<{
  row: PolicyRow;
  setup: SetupState;
  personId: string;
  editable: boolean;
  onStep: (step: SetupStep) => void;
  onDirty: (caseType: PolicyRow['caseType'], dirty: boolean) => void;
}> = ({ row, setup, personId, editable, onStep, onDirty }) => {
  const bounds = policyLimitBounds(row.caseType);
  const range = policyLimitRangeText(row.caseType);
  const [limit, setLimit] = useState(row.limit === null ? '' : String(row.limit));
  const [hours, setHours] = useState(row.hoursAllowed);
  const [error, setError] = useState<string | null>(null);
  const values: PolicyRowValues = { limit: bounds ? (limit.trim() === '' ? NaN : Number(limit)) : null, hoursAllowed: hours };
  const dirty = (bounds ? values.limit !== row.limit : false) || hours !== row.hoursAllowed;
  const errorId = `policy-error-${row.caseType}`;
  // The page blocks sending while a row holds a change that is not saved.
  const unsaved = editable && dirty;
  useEffect(() => {
    onDirty(row.caseType, unsaved);
    return () => onDirty(row.caseType, false);
  }, [onDirty, row.caseType, unsaved]);
  const run = (v: PolicyRowValues | 'confirm') => {
    const step = setPolicyRow(setup, personId, row.caseType, v);
    setError(step.ok ? null : step.reason);
    onStep(step);
  };
  const label = row.kind;
  return (
    <tr style={{ borderTop: '1px solid var(--wc-line)' }}>
      <th scope="row" className={`${td} text-left text-[14px]`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{row.kind}</span>
          {row.status && statusChip(row.status)}
        </div>
        <div className="mt-1 text-[12px] font-normal" style={muted}>
          ERP today: {row.erpToday}
        </div>
        {row.differs && (
          <div className="mt-1 text-[12px] font-normal">
            <span className="px-1.5 py-0.5 rounded-[4px]" style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}>
              Differs from the ERP
            </span>
            {row.reason && <div className="mt-1" style={muted}>{row.reason}</div>}
          </div>
        )}
        {editable && (dirty || row.status === 'suggested') && (
          <div className="mt-2 font-normal">
            {dirty ? (
              <button type="button" onClick={() => run(values)} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
                Save<span className="sr-only"> {label}</span>
              </button>
            ) : (
              <button type="button" onClick={() => run('confirm')} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                Confirm<span className="sr-only"> {label}</span>
              </button>
            )}
            {dirty && (
              <p className="mt-1 text-[12px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
                Not saved: sending for review waits for this row.
              </p>
            )}
          </div>
        )}
        {error && (
          <p id={errorId} role="alert" className="mt-1 text-[12px] font-normal" style={{ color: 'var(--wc-bad)' }}>
            {error}
          </p>
        )}
      </th>
      <td className={td}>
        <Lines lines={row.whoDecides} />
      </td>
      <td className={td}>
        {bounds && editable ? (
          <label className="grid gap-1">
            <span className="sr-only">Amount limit for {label}, above which a person decides</span>
            <span className="text-[12px]" style={muted}>Above</span>
            <input
              type="number"
              inputMode="numeric"
              min={bounds.min}
              max={bounds.max}
              step={1}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
              className="w-full max-w-[110px] rounded-[6px] px-2 py-1 tabular-nums"
              style={{ border: `1px solid ${error ? 'var(--wc-bad)' : 'var(--wc-line)'}`, backgroundColor: 'var(--wc-surface)' }}
            />
            <span className="text-[12px]" style={muted}>{range}</span>
          </label>
        ) : (
          <>
            {row.differs ? (
              <span className="px-1.5 py-0.5 rounded-[4px] font-semibold" style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}>
                {row.policy}
              </span>
            ) : (
              row.policy
            )}
            {!bounds && editable && (
              <div className="mt-1 text-[12px]" style={muted}>
                {row.caseType === 'invoice-match-exception' || row.caseType === 'agent-incident' ? 'Not set by amount' : 'Always needs a person'}
              </div>
            )}
          </>
        )}
      </td>
      <td className={td}>{row.secondApprover}</td>
      <td className={td}>
        {editable ? (
          <label>
            <span className="sr-only">Time limit for {label}</span>
            <select
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="rounded-[6px] px-2 py-1"
              style={{ border: '1px solid var(--wc-line)', backgroundColor: 'var(--wc-surface)' }}
            >
              {POLICY_TIME_LIMIT_CHOICES.map((h) => (
                <option key={h} value={h}>
                  {h}h
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="tabular-nums">{row.hoursAllowed}h</span>
        )}
        <div className="mt-1 text-[12px]" style={muted}>
          Then: <Lines lines={row.ifNoAnswer} />
        </div>
      </td>
    </tr>
  );
};

/** Before the Admin starts: what the ERP holds today, read only. No console policy exists yet. */
const ErpTodayTable: React.FC = () => {
  const rows = approvalPolicyRows(null);
  return (
    <section className="wc-card overflow-hidden min-w-0" aria-labelledby="erp-today-title" data-tour="tour-setup-policy-table">
      <div className="px-4 pt-4">
        <h3 id="erp-today-title" className="wc-card-title">
          What the ERP holds today
        </h3>
        <p className="mt-1 text-[13px]" style={muted}>
          Read only, from the ERP's approval set-up. No console policy exists yet: nothing is decided until the{' '}
          {roleName(POLICY_CHAIN.loads)} starts from the suggested policy.
        </p>
      </div>
      <table className="mt-3 w-full text-[13px] border-collapse">
        <thead>
          <tr className="wc-label text-left">
            <th scope="col" className={th}>Kind of decision</th>
            <th scope="col" className={th}>ERP rule</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.caseType} style={{ borderTop: '1px solid var(--wc-line)' }}>
              <th scope="row" className={`${td} text-left font-semibold text-[14px]`}>
                {row.kind}
              </th>
              <td className={td}>{row.erpToday}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

const PolicyTable: React.FC<{
  setup: SetupState;
  personId: string;
  onStep: (step: SetupStep) => void;
  onDirty: (caseType: PolicyRow['caseType'], dirty: boolean) => void;
}> = ({ setup, personId, onStep, onDirty }) => {
  if (!setup.policy.draft) return <ErpTodayTable />;
  const rows = approvalPolicyRows(setup);
  const editable = !setup.policy.loadedById && setupHolds(setup, personId, POLICY_CHAIN.loads);
  return (
    <section className="wc-card overflow-hidden min-w-0" aria-label="Approval policy, version 1" data-tour="tour-setup-policy-table">
      <table className="w-full text-[13px] border-collapse">
        <colgroup>
          <col style={{ width: '30%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '18%' }} />
        </colgroup>
        <thead>
          <tr className="wc-label text-left">
            <th scope="col" className={th}>Kind of decision</th>
            <th scope="col" className={th}>Who decides</th>
            <th scope="col" className={th}>Amount limit</th>
            <th scope="col" className={th}>Second approver</th>
            <th scope="col" className={th}>Time limit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <PolicyRowView
              key={`${row.caseType}-${row.limit}-${row.hoursAllowed}-${editable}`}
              row={row}
              setup={setup}
              personId={personId}
              editable={editable}
              onStep={onStep}
              onDirty={onDirty}
            />
          ))}
        </tbody>
      </table>
      <p className="px-4 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
        Marked rows differ from the ERP, each with its reason. Who decides comes from the role mapping and names a role, never a
        person. The {roleName(POLICY_CHAIN.loads)} may move the amount limit within its allowed range and choose the time limit.
      </p>
    </section>
  );
};

const RoutingTable: React.FC<{ setup: SetupState }> = ({ setup }) => {
  const rows = routingTableRows(setup);
  return (
    <section className="wc-card overflow-hidden min-w-0" aria-label="Routing table">
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="wc-label text-left">
              <th scope="col" className={th}>Kind of decision</th>
              <th scope="col" className={th}>Goes to</th>
              <th scope="col" className={th}>Scope from</th>
              <th scope="col" className={th}>Informed</th>
              <th scope="col" className={th}>Time limit</th>
              <th scope="col" className={th}>Outcomes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.caseType} style={{ borderTop: '1px solid var(--wc-line)' }}>
                <th scope="row" className={`${td} text-left font-semibold text-[14px]`}>
                  {row.kind}
                </th>
                <td className={td}>{row.decidingRoles}</td>
                <td className={td}>{row.scopeFrom}</td>
                <td className={td}>{row.informed}</td>
                <td className={`${td} tabular-nums`}>{row.timeLimit}</td>
                <td className={td}>{row.outcomes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
        After the time limit a case goes to the role above the role that decides. A case goes to a role's queue, never
        to a person.
      </p>
    </section>
  );
};

/**
 * Kiran 14.7: the review and the approval would fall to one person (nobody holds Controller), so
 * the stage stops here. The gap reads "Must be filled", names the role, and offers the two actions
 * of section 13: propose a holder by hand (the request in the first administrator's Inbox) and
 * change the groups for this role (not built in this demo, shown with the reason).
 */
const PolicyGapCard: React.FC<{ setup: SetupState; personId: string }> = ({ setup, personId }) => {
  const open = useContext(SetupCaseOpener);
  const block = policyChainBlock(setup);
  if (!block) return null;
  const gapItem = setupItemFor(setup, 'role-gap', { roleId: block.roleId });
  const proposal = setupItemFor(setup, 'people', { roleId: block.roleId });
  const mayPropose = Boolean(gapItem?.deciderIds.includes(personId)) && !proposal;
  const name = roleName(block.roleId);
  return (
    <section data-policy-gap className="wc-card-next wc-card-pad" aria-labelledby="policy-gap-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="policy-gap-title" className="wc-card-title">
          {name}
        </h3>
        <span className="wc-chip wc-chip-bad">
          <ChipDot />
          Must be filled
        </span>
      </div>
      <p className="mt-2 text-[13.5px] font-semibold">{block.line}</p>
      <p className="mt-2 text-[13px]">
        {proposal ? `A holder is proposed and waits for the owner of the ${name} role. The review goes to them once approved.` : block.next}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {mayPropose && gapItem ? (
          <button type="button" onClick={() => open(gapItem.id)} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
            Propose a holder by hand
          </button>
        ) : (
          <SetupCaseChip item={proposal ?? gapItem} personId={personId} />
        )}
      </div>
      <button type="button" disabled aria-describedby="policy-gap-groups-why" className={`mt-3 wc-btn-unavailable ${SETUP_BUTTON}`}>
        Change the groups for this role
      </button>
      <p id="policy-gap-groups-why" className="mt-1 text-[12.5px]" style={muted}>
        Not in this demo yet: reopening one row of the role mapping is not built. Propose a holder by hand instead.
      </p>
    </section>
  );
};

/** The request RUL-0001: approval policy version 1 on its way from the Admin to the CFO, step by step. */
const PolicyRequestDialog: React.FC<{ setup: SetupState; onClose: () => void }> = ({ setup, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  const { loadedById, reviewedById, approvedById } = setup.policy;
  const approverId = setupRoleHolderIds(setup, POLICY_CHAIN.approves)[0];
  const steps: { label: string; done: string | null; waiting: string }[] = [
    { label: 'Loaded', done: loadedById ? `${setupPersonWithRole(setup, loadedById)} · ${POLICY_LOADED_AT}` : null, waiting: `Waiting for the ${roleName(POLICY_CHAIN.loads)}` },
    { label: 'Reviewed', done: reviewedById ? `${setupPersonWithRole(setup, reviewedById)} · ${POLICY_REVIEWED_AT}` : null, waiting: policyChainBlock(setup)?.line ?? `Waiting for the ${roleName(POLICY_CHAIN.reviews)}` },
    {
      label: 'Approved',
      done: approvedById ? `${setupPersonWithRole(setup, approvedById)} · ${POLICY_APPROVED_AT}` : null,
      waiting: `Waiting for the ${roleName(POLICY_CHAIN.approves)}${approverId ? `, ${personName(approverId)}` : ''}`,
    },
  ];
  const state = approvedById ? 'Approved' : reviewedById ? `With the ${roleName(POLICY_CHAIN.approves)}` : `With the ${roleName(POLICY_CHAIN.reviews)}`;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-request-title"
        className="wc-card wc-card-pad w-full max-w-[540px]"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
          if (e.key === 'Tab') {
            e.preventDefault();
            closeRef.current?.focus();
          }
        }}
      >
        <div className="wc-label">
          {SETUP_POLICY_REQUEST.kind} · {SETUP_POLICY_REQUEST.id}
        </div>
        <h3 id="policy-request-title" className="wc-card-title mt-1.5">
          {SETUP_POLICY_REQUEST.title}
        </h3>
        <p className="mt-1 text-[13px]" style={muted}>
          {state}. Decided by the {roleName(POLICY_CHAIN.approves)}; the person who loaded it cannot approve it.
        </p>
        <ol className="mt-3 grid gap-2 text-[13.5px]">
          {steps.map((st) => (
            <li key={st.label} className="grid grid-cols-[90px_1fr] gap-3">
              <span className="font-semibold">{st.label}</span>
              <span style={st.done ? undefined : muted}>{st.done ?? st.waiting}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex justify-end">
          <button ref={closeRef} type="button" onClick={onClose} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const SetupPolicyPage: React.FC<SetupPolicyPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage }) => {
  const [requestOpen, setRequestOpen] = useState(false);
  const requestLinkRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<TabId>('policy');
  const [unsavedRows, setUnsavedRows] = useState<PolicyRow['caseType'][]>([]);
  const onDirty = useCallback((caseType: PolicyRow['caseType'], dirty: boolean) => {
    setUnsavedRows((rows) => (dirty === rows.includes(caseType) ? rows : dirty ? [...rows, caseType] : rows.filter((c) => c !== caseType)));
  }, []);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ 'role-map': null, policy: null, routing: null });
  const { loadedById, reviewedById, approvedById } = setup.policy;
  const { differs, total } = policyDifferenceCount(setup);
  const stillSuggested = setup.policy.draft ? suggestedPolicyRowCount(setup) : 0;
  const edits = policyEditLines(setup);
  const approverId = setupRoleHolderIds(setup, POLICY_CHAIN.approves)[0];
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'process-and-policy') + 1];

  const tabs: { id: TabId; label: string }[] = [
    { id: 'role-map', label: `Role map · ${roleMapStages().length} stages` },
    { id: 'policy', label: `Approval policy · ${total} rows` },
    { id: 'routing', label: `Routing table · ${routingTableRows().length} rows` },
  ];

  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = tabs[(index + delta + tabs.length) % tabs.length].id;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  // The next action in the chain, for whoever is signed in.
  let action: { label: string; run: () => SetupStep } | null = null;
  let refusal: string | null = null;
  let confirmRest: (() => SetupStep) | null = null;
  if (!loadedById) {
    if (!setup.policy.draft) {
      refusal = setupHolds(setup, personId, POLICY_CHAIN.loads) ? null : loadPolicyRefusal(setup, personId);
      if (!refusal) action = { label: 'Start from the suggested policy', run: () => startSuggestedPolicy(setup, personId) };
    } else {
      refusal = policySendRefusal(setup, personId, unsavedRows);
      if (!refusal) action = { label: `Send to the ${roleName(POLICY_CHAIN.reviews)} for review`, run: () => loadPolicy(setup, personId, unsavedRows) };
      else if (stillSuggested > 0 && unsavedRows.length === 0 && setupHolds(setup, personId, POLICY_CHAIN.loads)) confirmRest = () => confirmSuggestedPolicyRows(setup, personId);
    }
  }
  // IN-01: the review and the approval are made on the case RUL-0001, from the Controller's and then
  // the CFO's Inbox; the page links to it.
  const policyCase = loadedById && !approvedById ? setupItemFor(setup, 'policy') : undefined;
  const chainBlock = policyChainBlock(setup);
  const waitingOn: RoleId | null = !loadedById
    ? POLICY_CHAIN.loads
    : !reviewedById
      ? POLICY_CHAIN.reviews
      : !approvedById
        ? POLICY_CHAIN.approves
        : null;

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader
        caption={SETUP_TOUR_CAPTIONS['process-and-policy']}
        statusOf={statusOf}
        title="Map the process and load the policy"
      >
        <ChainChip
          done={!!loadedById}
          waiting={!loadedById}
          doneText={`Loaded by ${roleName(POLICY_CHAIN.loads)}`}
          waitingText={`Waiting for the ${roleName(POLICY_CHAIN.loads)}`}
          laterText=""
        />
        <ChainChip
          done={!!reviewedById}
          waiting={!!loadedById && !reviewedById}
          doneText={`Reviewed by ${roleName(POLICY_CHAIN.reviews)}`}
          waitingText={chainBlock ? `Must be filled: ${roleName(chainBlock.roleId)}` : `Waiting for the ${roleName(POLICY_CHAIN.reviews)}`}
          laterText={chainBlock ? `Must be filled: ${roleName(chainBlock.roleId)}` : `Review by the ${roleName(POLICY_CHAIN.reviews)}`}
        />
        <ChainChip
          done={!!approvedById}
          waiting={!!reviewedById && !approvedById}
          doneText={`Approved by the ${roleName(POLICY_CHAIN.approves)}`}
          waitingText={`Waiting for the ${roleName(POLICY_CHAIN.approves)}`}
          laterText={`Approval by the ${roleName(POLICY_CHAIN.approves)}`}
        />
      </SetupStageHeader>

      <div role="tablist" aria-label="Process and policy" className="mt-5 flex flex-wrap gap-6" style={{ borderBottom: '1px solid var(--wc-line)' }}>
        {tabs.map((t, i) => {
          const selected = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`policy-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`policy-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
              className="pb-2.5 -mb-px text-[14.5px] cursor-pointer"
              style={
                selected
                  ? { color: 'var(--wc-primary)', borderBottom: '2px solid var(--wc-primary)', fontWeight: 600 }
                  : { color: 'var(--wc-muted)', borderBottom: '2px solid transparent' }
              }
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`policy-panel-${tab}`}
        aria-labelledby={`policy-tab-${tab}`}
        className="mt-[18px]"
      >
        {tab === 'role-map' ? (
          <RoleMap setup={setup} personId={personId} />
        ) : (
          <div className="grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
            {tab === 'policy' ? <PolicyTable setup={setup} personId={personId} onStep={onStep} onDirty={onDirty} /> : <RoutingTable setup={setup} />}

            {/* Below xl the version card and its action come first, so the next step is not under the long table. */}
            <div className="grid gap-4 min-w-0 order-first xl:order-none">
              <PolicyGapCard setup={setup} personId={personId} />
              <section data-tour="tour-setup-policy-version" className={approvedById ? 'wc-card wc-card-pad' : 'wc-card-next wc-card-pad'} aria-labelledby="policy-version-title">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="policy-version-title" className="wc-card-title">
                    Version 1
                  </h3>
                  {waitingOn && (
                    <span className={`wc-chip ${chainBlock && waitingOn === POLICY_CHAIN.reviews ? 'wc-chip-bad' : 'wc-chip-amber'}`}>
                      <ChipDot />
                      {chainBlock && waitingOn === POLICY_CHAIN.reviews ? `Must be filled: ${roleName(chainBlock.roleId)}` : `Waiting on the ${roleName(waitingOn)}`}
                    </span>
                  )}
                </div>
                {/* QA noor2 item 3: from the start of the stage, before any row is confirmed, the version card says sending is blocked and where the gap is. */}
                {chainBlock && !loadedById && (
                  <p data-policy-gap-note className="mt-2.5 text-[13px] font-semibold" style={{ color: 'var(--wc-bad)' }}>
                    Must be filled first: {roleName(chainBlock.roleId)}. Version 1 cannot be sent for review until the {roleName(chainBlock.roleId)} role has a holder.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        const card = document.querySelector<HTMLElement>('[data-policy-gap]');
                        card?.scrollIntoView({ block: 'start', behavior: 'smooth' });
                        card?.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
                      }}
                      className="underline underline-offset-4 cursor-pointer"
                      style={{ color: 'var(--wc-primary)' }}
                    >
                      Show the gap
                    </button>
                  </p>
                )}
                <dl className="mt-3 grid grid-cols-[100px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
                  <dt style={muted}>Pre-filled from</dt>
                  <dd>The ERP's approval set-up, by document type and amount band</dd>
                  <dt style={muted}>Differences</dt>
                  <dd>
                    {setup.policy.draft ? `${differs} of ${total} rows, each with a reason` : <span style={muted}>No console policy yet</span>}
                  </dd>
                  <dt style={muted}>Edited</dt>
                  <dd>
                    {!setup.policy.draft ? (
                      <span style={muted}>Not started</span>
                    ) : edits.length ? (
                      <ul className="grid gap-0.5">
                        {edits.map((e) => (
                          <li key={e}>{e}</li>
                        ))}
                      </ul>
                    ) : (
                      'None yet'
                    )}
                    {stillSuggested > 0 && !loadedById && (
                      <div className="text-[12px]" style={muted}>
                        {stillSuggested} {stillSuggested === 1 ? 'row' : 'rows'} still suggested
                      </div>
                    )}
                  </dd>
                  <dt style={muted}>Sent by</dt>
                  <dd>{loadedById ? `${setupPersonWithRole(setup, loadedById)} · ${POLICY_LOADED_AT}` : <span style={muted}>Not loaded yet</span>}</dd>
                  <dt style={muted}>Reviewed by</dt>
                  <dd>
                    {reviewedById ? `${setupPersonWithRole(setup, reviewedById)} · ${POLICY_REVIEWED_AT}` : <span style={muted}>Not reviewed yet</span>}
                  </dd>
                  <dt style={muted}>{approvedById ? 'Approved by' : 'Approves'}</dt>
                  <dd>
                    {approvedById
                      ? `${setupPersonWithRole(setup, approvedById)} · ${POLICY_APPROVED_AT}`
                      : `${roleName(POLICY_CHAIN.approves)}${approverId ? ` · ${personName(approverId)}` : ''}`}
                  </dd>
                  <dt style={muted}>In force</dt>
                  <dd>From go-live, once approved</dd>
                </dl>
                {reviewedById && !approvedById && (
                  <p className="mt-3 text-[13px]">
                    A case for the {roleName(POLICY_CHAIN.approves)}: approve policy version 1 and the role map.
                  </p>
                )}
                {action ? (
                  <button
                    type="button"
                    onClick={() => action && onStep(action.run())}
                    className={`mt-3.5 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}
                  >
                    {action.label}
                  </button>
                ) : null}
                {action && !setup.policy.draft && (
                  <p className="mt-2 text-[13px]" style={muted}>
                    Fills version 1 from the ERP and the authority table. Each row is marked suggested until you confirm or edit it;
                    nothing is sent until you send it for review.
                  </p>
                )}
                {action ? null : policyCase ? (
                  <div className="mt-3.5">
                    <SetupCaseChip item={policyCase} personId={personId} />
                  </div>
                ) : (
                  refusal && (
                    <p role="status" data-policy-refusal className="mt-3 text-[13px]" style={unsavedRows.length > 0 ? { color: 'var(--wc-ink)', fontWeight: 600 } : muted}>
                      {refusal}
                    </p>
                  )
                )}
                {confirmRest && (
                  <button
                    type="button"
                    onClick={() => confirmRest && onStep(confirmRest())}
                    className={`mt-3 wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}
                  >
                    Confirm the {stillSuggested} suggested {stillSuggested === 1 ? 'row' : 'rows'} as they are
                  </button>
                )}
                {loadedById && (
                  <button
                    ref={requestLinkRef}
                    type="button"
                    onClick={() => setRequestOpen(true)}
                    className="mt-3 block text-[13px] font-semibold cursor-pointer"
                    style={{ color: 'var(--wc-primary)' }}
                  >
                    Open the request {SETUP_POLICY_REQUEST.id} →
                  </button>
                )}
                {approvedById && nextStage && statusOf(nextStage.id) === 'locked' && (
                  <p className="mt-3 text-[13px]" style={muted}>
                    {nextStage.name} is next. Its screen is not in this demo yet.
                  </p>
                )}
                {approvedById && nextStage && statusOf(nextStage.id) !== 'locked' && (
                  <button
                    type="button"
                    onClick={() => onOpenStage(nextStage.id)}
                    className={`mt-3 wc-btn-secondary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1.5`}
                  >
                    Open {nextStage.name} <ArrowRight size={14} aria-hidden="true" />
                  </button>
                )}
              </section>

              <section className="wc-card wc-card-pad">
                <h3 className="wc-card-title">Whose policy it is</h3>
                <p className="mt-2 text-[13px]">
                  The approval policy is the {roleName(POLICY_CHAIN.approves)}'s, written as data. The person who loads it
                  cannot approve it, and every later change is a new version with its own approver.
                </p>
              </section>
            </div>
          </div>
        )}
      </div>
      {requestOpen && (
        <PolicyRequestDialog
          setup={setup}
          onClose={() => {
            setRequestOpen(false);
            requestLinkRef.current?.focus();
          }}
        />
      )}
    </div>
  );
};
