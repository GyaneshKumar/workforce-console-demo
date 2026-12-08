import { SetupCaseChip } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { RoleMap } from '../../components/setup/RoleMap';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  approvalPolicyRows,
  loadPolicy,
  loadPolicyRefusal,
  personName,
  personWithRole,
  POLICY_APPROVED_AT,
  POLICY_CHAIN,
  POLICY_LOADED_AT,
  POLICY_REVIEWED_AT,
  POLICY_TIME_LIMIT_HOURS,
  policyDifferenceCount,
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
const th = 'font-semibold px-4 py-2.5 align-bottom';
const td = 'px-4 py-3 align-top';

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

const PolicyTable: React.FC = () => {
  const rows = approvalPolicyRows();
  return (
    <section className="wc-card overflow-hidden min-w-0" aria-label="Approval policy, version 1">
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse min-w-[720px]">
          <thead>
            <tr className="wc-label text-left">
              <th scope="col" className={th}>Kind of decision</th>
              <th scope="col" className={th}>In the ERP today</th>
              <th scope="col" className={th}>Policy version 1</th>
              <th scope="col" className={th}>Who decides</th>
              <th scope="col" className={th}>If no answer in {POLICY_TIME_LIMIT_HOURS}h</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.caseType} style={{ borderTop: '1px solid var(--wc-line)' }}>
                <th scope="row" className={`${td} text-left font-semibold text-[14px]`}>
                  {row.kind}
                </th>
                <td className={td} style={muted}>
                  {row.erpToday}
                </td>
                <td className={td}>
                  {row.differs ? (
                    <>
                      <span
                        className="px-1.5 py-0.5 rounded-[4px] font-semibold"
                        style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
                      >
                        {row.policy}
                      </span>
                      <span className="sr-only">, differs from the ERP</span>
                      {row.reason && (
                        <div className="mt-1 text-[12px]" style={muted}>
                          {row.reason}
                        </div>
                      )}
                    </>
                  ) : (
                    row.policy
                  )}
                </td>
                <td className={td}>
                  <Lines lines={row.whoDecides} />
                </td>
                <td className={td}>
                  <Lines lines={row.ifNoAnswer} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
        Amber marks where the policy differs from the ERP's own approval set-up, each with its reason. Every row names a
        role, never a person.
      </p>
    </section>
  );
};

const RoutingTable: React.FC = () => {
  const rows = routingTableRows();
  return (
    <section className="wc-card overflow-hidden min-w-0" aria-label="Routing table">
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse min-w-[720px]">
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

/** The request RUL-0001: approval policy version 1 on its way from the Admin to the CFO, step by step. */
const PolicyRequestDialog: React.FC<{ setup: SetupState; onClose: () => void }> = ({ setup, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  const { loadedById, reviewedById, approvedById } = setup.policy;
  const approverId = setupRoleHolderIds(setup, POLICY_CHAIN.approves)[0];
  const steps: { label: string; done: string | null; waiting: string }[] = [
    { label: 'Loaded', done: loadedById ? `${personWithRole(loadedById)} · ${POLICY_LOADED_AT}` : null, waiting: `Waiting for the ${roleName(POLICY_CHAIN.loads)}` },
    { label: 'Reviewed', done: reviewedById ? `${personWithRole(reviewedById)} · ${POLICY_REVIEWED_AT}` : null, waiting: `Waiting for the ${roleName(POLICY_CHAIN.reviews)}` },
    {
      label: 'Approved',
      done: approvedById ? `${personWithRole(approvedById)} · ${POLICY_APPROVED_AT}` : null,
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
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ 'role-map': null, policy: null, routing: null });
  const { loadedById, reviewedById, approvedById } = setup.policy;
  const { differs, total } = policyDifferenceCount();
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
  if (!loadedById) {
    refusal = loadPolicyRefusal(setup, personId);
    if (!refusal) action = { label: 'Load policy version 1', run: () => loadPolicy(setup, personId) };
  }
  // IN-01: the review and the approval are made on the case RUL-0001, from the Controller's and then
  // the CFO's Inbox; the page links to it.
  const policyCase = loadedById && !approvedById ? setupItemFor(setup, 'policy') : undefined;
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
          waitingText={`Waiting for the ${roleName(POLICY_CHAIN.reviews)}`}
          laterText={`Review by the ${roleName(POLICY_CHAIN.reviews)}`}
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
          <RoleMap setup={setup} />
        ) : (
          <div className="grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
            {tab === 'policy' ? <PolicyTable /> : <RoutingTable />}

            {/* Below xl the version card and its action come first, so the next step is not under the long table. */}
            <div className="grid gap-4 min-w-0 order-first xl:order-none">
              <section data-tour="tour-setup-policy-version" className={approvedById ? 'wc-card wc-card-pad' : 'wc-card-next wc-card-pad'} aria-labelledby="policy-version-title">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="policy-version-title" className="wc-card-title">
                    Version 1
                  </h3>
                  {waitingOn && (
                    <span className="wc-chip wc-chip-amber">
                      <ChipDot />
                      Waiting on the {roleName(waitingOn)}
                    </span>
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-[100px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
                  <dt style={muted}>Pre-filled from</dt>
                  <dd>The ERP's approval set-up, by document type and amount band</dd>
                  <dt style={muted}>Differences</dt>
                  <dd>
                    {differs} of {total} rows, each with a reason
                  </dd>
                  <dt style={muted}>Loaded by</dt>
                  <dd>{loadedById ? `${personWithRole(loadedById)} · ${POLICY_LOADED_AT}` : <span style={muted}>Not loaded yet</span>}</dd>
                  <dt style={muted}>Reviewed by</dt>
                  <dd>
                    {reviewedById ? `${personWithRole(reviewedById)} · ${POLICY_REVIEWED_AT}` : <span style={muted}>Not reviewed yet</span>}
                  </dd>
                  <dt style={muted}>{approvedById ? 'Approved by' : 'Approves'}</dt>
                  <dd>
                    {approvedById
                      ? `${personWithRole(approvedById)} · ${POLICY_APPROVED_AT}`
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
                ) : policyCase ? (
                  <div className="mt-3.5">
                    <SetupCaseChip item={policyCase} personId={personId} />
                  </div>
                ) : (
                  refusal && (
                    <p className="mt-3 text-[13px]" style={muted}>
                      {refusal}
                    </p>
                  )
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
