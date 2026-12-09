import React, { useId, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { canAtAll } from '../../access/can';
import { joinOr } from '../../access/wording';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { ROLES } from '../../data/access/roles';
import {
  chooseSystemAccess,
  completeSystemsStage,
  CONNECTABLE_SYSTEMS,
  ConnectableSystemId,
  ConnectableSystemSpec,
  EMPTY_SYSTEM_FORM,
  erpTestResultFrom,
  ErpTestResult,
  leaveSystemOut,
  lateConnectionFor,
  personWithRole,
  sendSystemsForApproval,
  sendSystemsRefusal,
  SETUP_ERP_CONNECTION,
  SETUP_ERP_NO_GATEWAY,
  SETUP_ERP_SEEDED_COUNTS,
  SETUP_SYSTEMS,
  SETUP_TOUR_CAPTIONS,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  SetupSystem,
  SYSTEM_ACCESS_LEVELS,
  systemApprovalText,
  systemConnection,
  SystemConnectionForm,
  systemFormErrors,
  systemReady,
  personName,
  testSystemConnection,
} from '../../data/setupData';
import { fetchGatewayConnectors, gatewayConfigured } from '../../integrations/gatewayClient';
import { SetupCaseChip } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';
import { ConnectAnotherSystem, focusConnectAnotherSystem } from '../../components/setup/ConnectAnotherSystem';

interface SetupSystemsPageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
}

/** Roles that may test a connection: those holding integrations.manage (Admin, Platform engineer). */
const TESTER_ROLES = ROLES.filter((r) => r.permissions.includes('integrations.manage')).map((r) => r.name);

const INPUT =
  'mt-1.5 w-full wc-control px-3 py-2 text-[14px] bg-[var(--wc-card)] focus:outline-2 focus:outline-offset-1 focus:outline-[var(--wc-primary)] disabled:bg-[var(--wc-ground)] disabled:text-[var(--wc-muted)]';
const inputStyle = (invalid: boolean): React.CSSProperties => ({
  border: `1px solid ${invalid ? 'var(--wc-bad)' : 'var(--wc-line-strong)'}`,
  color: 'var(--wc-ink)',
});
const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

/** The ERP's counts: live from the gateway only when one is configured, otherwise seeded with the reason. */
async function erpCounts(): Promise<ErpTestResult> {
  if (!gatewayConfigured()) return { source: 'simulated', counts: SETUP_ERP_SEEDED_COUNTS, note: SETUP_ERP_NO_GATEWAY };
  return erpTestResultFrom(await fetchGatewayConnectors());
}

const SystemCard: React.FC<{
  spec: ConnectableSystemSpec;
  setup: SetupState;
  personId: string;
  mayEdit: boolean;
  onStep: (step: SetupStep) => void;
}> = ({ spec, setup, personId, mayEdit, onStep }) => {
  const uid = useId();
  const saved = systemConnection(setup, spec.id);
  const [form, setForm] = useState<SystemConnectionForm>(saved?.form ?? { ...EMPTY_SYSTEM_FORM });
  const [shown, setShown] = useState(false);
  const [testing, setTesting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [keyCleared, setKeyCleared] = useState(false);
  const errors = shown ? systemFormErrors(form) : {};
  if (keyCleared && !form.keyRef) errors.keyRef = 'Enter a vault reference (vault://...), never the key itself. Nothing was kept.';
  const test = saved?.test ?? null;
  const leftOut = saved?.leftOutReason ?? null;
  const ready = systemReady(setup, spec.id);
  const erpTest = spec.id === 'erp' ? setup.systems.erpTest : null;

  const runTest = async () => {
    setShown(true);
    if (Object.keys(systemFormErrors(form)).length) {
      // Never keep a key typed in place of a vault reference.
      if (form.keyRef.trim() && !form.keyRef.trim().startsWith('vault://')) {
        setForm({ ...form, keyRef: '' });
        setKeyCleared(true);
      }
      return;
    }
    setKeyCleared(false);
    setTesting(true);
    const result = spec.id === 'erp' ? await erpCounts() : null;
    setTesting(false);
    onStep(testSystemConnection(setup, personId, spec.id, form, result));
  };

  const leave = () => {
    const step = leaveSystemOut(setup, personId, spec.id, reason);
    if (!step.ok) {
      setReasonError(step.reason);
      return;
    }
    setReasonError(null);
    setLeaving(false);
    onStep(step);
  };

  const fields: { key: keyof SystemConnectionForm; label: string; placeholder: string }[] = [
    { key: 'address', label: spec.labels.address, placeholder: 'https://' },
    { key: 'account', label: spec.labels.account, placeholder: '' },
    { key: 'keyRef', label: 'Key, as a vault reference', placeholder: 'vault://' },
  ];

  const chip = leftOut ? (
    <span className="wc-chip wc-chip-neutral">Not connected</span>
  ) : ready ? (
    <span className="wc-chip wc-chip-ok">
      <ChipDot />
      Tested {test?.at}
    </span>
  ) : test && !test.ok ? (
    <span className="wc-chip wc-chip-bad">
      <ChipDot />
      Test failed
    </span>
  ) : (
    <span className="wc-chip wc-chip-neutral">Not connected</span>
  );

  return (
    <section
      className="wc-card wc-card-pad min-w-0"
      aria-labelledby={`${uid}-title`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`${uid}-title`} className="wc-card-title">
          {spec.system.name}
        </h3>
        {chip}
      </div>
      <p className="mt-1 text-[13px]" style={muted}>
        Reads {spec.system.reads.toLowerCase()}
      </p>

      {leftOut ? (
        <p className="mt-3 text-[13.5px]">
          Not connected. Reason: {leftOut}
        </p>
      ) : (
        <>
          {mayEdit && (
            <button
              type="button"
              onClick={() => {
                setForm({ ...spec.example });
                setShown(false);
              }}
              className="mt-2 text-[13.5px] font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--wc-primary)' }}
            >
              Fill example values
            </button>
          )}
          <div className="mt-2 grid gap-3">
            {fields.map((f) => {
              const error = errors[f.key] ?? null;
              const id = `${uid}-${f.key}`;
              return (
                <div key={f.key}>
                  <label htmlFor={id} className="block text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }}>
                    {f.label}
                  </label>
                  <input
                    id={id}
                    type="text"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={f.placeholder}
                    value={form[f.key]}
                    disabled={!mayEdit}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${id}-err` : undefined}
                    className={INPUT}
                    style={inputStyle(Boolean(error))}
                  />
                  {error && (
                    <p id={`${id}-err`} className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <div aria-live="polite" className="mt-3 text-[13.5px]">
            {test && !test.ok && (
              <p style={{ color: 'var(--wc-bad)' }}>
                <b className="font-semibold">Test failed at {test.at}.</b> {test.reason}
              </p>
            )}
            {test?.ok && (
              <p style={{ color: 'var(--wc-ok)' }}>
                <b className="font-semibold">Test passed at {test.at}.</b> {test.reason}
              </p>
            )}
            {erpTest && test?.ok && (
              <>
                {erpTest.source === 'simulated' ? (
                  <p className="mt-1.5 text-[13px]" style={muted}>
                    <span className="wc-chip wc-chip-neutral mr-1.5">Simulated</span>
                    {erpTest.note}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[13px]" style={muted}>
                    Live read from Norvik's ERP, through the integration gateway.
                  </p>
                )}
                <p className="mt-1.5 text-[13px]">
                  {erpTest.counts.suppliers} suppliers, {erpTest.counts.purchaseOrders} purchase orders, {erpTest.counts.receipts} receipts,{' '}
                  {erpTest.counts.bills} bills
                </p>
              </>
            )}
          </div>
          {mayEdit && (
            <button
              type="button"
              onClick={runTest}
              disabled={testing}
              className={`mt-3 wc-btn-secondary ${SETUP_BUTTON} ${testing ? '' : 'cursor-pointer'}`}
            >
              {testing ? 'Testing the connection' : test ? 'Test again' : 'Test the connection'}
            </button>
          )}
          {test?.ok && (
            <fieldset className="mt-3">
              <legend className="text-[13.5px] font-medium">Access</legend>
              <div className="mt-1 flex flex-wrap gap-4">
                {SYSTEM_ACCESS_LEVELS.map((a) => (
                  <label key={a.id} className="inline-flex items-center gap-2 text-[14px] cursor-pointer">
                    <input
                      type="radio"
                      name={`${uid}-access`}
                      checked={saved?.access === a.id}
                      disabled={!mayEdit}
                      onChange={() => onStep(chooseSystemAccess(setup, personId, spec.id, a.id))}
                    />
                    {a.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </>
      )}

      {mayEdit && spec.id !== 'erp' && !leftOut && !leaving && (
        <button
          type="button"
          onClick={() => setLeaving(true)}
          className="mt-3 block text-[13.5px] font-semibold cursor-pointer hover:underline"
          style={{ color: 'var(--wc-primary)' }}
        >
          Leave not connected
        </button>
      )}
      {mayEdit && leaving && (
        <div className="mt-3">
          <label htmlFor={`${uid}-reason`} className="block text-[13.5px] font-medium">
            Reason for leaving it not connected
          </label>
          <input
            id={`${uid}-reason`}
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? `${uid}-reason-err` : undefined}
            className={INPUT}
            style={inputStyle(Boolean(reasonError))}
          />
          {reasonError && (
            <p id={`${uid}-reason-err`} className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
              {reasonError}
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={leave} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Leave not connected
            </button>
            <button type="button" onClick={() => setLeaving(false)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {mayEdit && leftOut && (
        <button
          type="button"
          onClick={() => onStep(chooseSystemAccess(setup, personId, spec.id, 'read-only'))}
          className="mt-3 block text-[13.5px] font-semibold cursor-pointer hover:underline"
          style={{ color: 'var(--wc-primary)' }}
        >
          Connect it after all
        </button>
      )}
    </section>
  );
};

export const SetupSystemsPage: React.FC<SetupSystemsPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage }) => {
  const mayManage = canAtAll({ id: personId }, 'integrations.manage').allowed;
  const done = statusOf('systems') === 'done';
  const sent = Boolean(setup.systems.sentIds);
  const mayEdit = mayManage && !sent && !done;
  // IN-01: the owner approves read access on the case in their Inbox; this page links to it.
  const approvedById = setup.systems.erpApprovedById ?? null;
  const approvalCase = setupItemFor(setup, 'system-access');
  const ready = Boolean(sent && approvedById);
  const sendRefusal = sendSystemsRefusal(setup, personId);

  const openData = () => {
    if (!done) {
      const step = completeSystemsStage(setup);
      if (!step.ok) return;
      onStep(step);
    }
    onOpenStage('data-in-step');
  };

  const lateDecision = (id: ConnectableSystemId) => [...(setup.systems.late ?? [])].reverse().find((l) => l.systemId === id && l.status === 'approved');
  const idOf = (system: SetupSystem): ConnectableSystemId | null => CONNECTABLE_SYSTEMS.find((c) => c.system === system)?.id ?? null;

  const stateChip = (system: SetupSystem) => {
    const id = idOf(system);
    if (!id) return <span className="wc-chip wc-chip-neutral">{system.state === 'simulated' ? 'Chosen in stage 7, if needed' : 'Planned'}</span>;
    const c = systemConnection(setup, id);
    const late = lateDecision(id);
    if (late?.status === 'approved')
      return (
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Connected
        </span>
      );
    if (lateConnectionFor(setup, id))
      return (
        <span className="wc-chip wc-chip-amber">
          <ChipDot />
          Sent for approval
        </span>
      );
    if (c?.leftOutReason) return <span className="wc-chip wc-chip-neutral">Not connected</span>;
    if (sent && setup.systems.sentIds?.includes(id))
      return approvedById ? (
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Connected
        </span>
      ) : (
        <span className="wc-chip wc-chip-amber">
          <ChipDot />
          Sent for approval
        </span>
      );
    if (systemReady(setup, id)) return <span className="wc-chip wc-chip-primary">Tested</span>;
    return <span className="wc-chip wc-chip-neutral">Not connected</span>;
  };

  const accessText = (system: SetupSystem) => {
    const id = idOf(system);
    if (!id) return system.access;
    const c = systemConnection(setup, id);
    if (!c?.access || c.leftOutReason) return 'Not chosen';
    return SYSTEM_ACCESS_LEVELS.find((a) => a.id === c.access)?.label ?? '';
  };

  const approvalCell = (system: SetupSystem) => {
    const id = idOf(system);
    if (!id) return system.approverRoleId ? systemApprovalText({ ...system, approvedOn: null }) : '';
    const c = systemConnection(setup, id);
    const late = lateDecision(id);
    if (late?.status === 'approved' && late.decidedById) return `Approved by ${personWithRole(late.decidedById)} (${late.id})`;
    const open = lateConnectionFor(setup, id);
    const openItem = open ? setupItemFor(setup, 'late-system', { key: open.id }) : undefined;
    if (openItem) return <SetupCaseChip item={openItem} personId={personId} />;
    if (c?.leftOutReason) return <span style={muted}>Reason: {c.leftOutReason}</span>;
    if (sent && setup.systems.sentIds?.includes(id)) {
      if (approvedById) return `Approved by ${personWithRole(approvedById)}`;
      return approvalCase ? <SetupCaseChip item={approvalCase} personId={personId} /> : null;
    }
    return <span style={muted}>Asked once sent</span>;
  };

  const nextTitle = ready || done
    ? 'See what the console finds in the data'
    : sent
      ? `Read access waits for its owner's approval`
      : 'Connect each system, then send for approval';

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS.systems} statusOf={statusOf} title="Connect the systems">
        {sent && mayManage ? (
          <button type="button" onClick={focusConnectAnotherSystem} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
            Connect another system
          </button>
        ) : (
          <button type="button" disabled aria-describedby="setup-systems-add-why" className={`wc-btn-unavailable ${SETUP_BUTTON}`}>
            Connect another system
          </button>
        )}
      </SetupStageHeader>
      {!(sent && mayManage) && (
        <p id="setup-systems-add-why" className="mt-1.5 text-[13px] text-right" style={muted}>
          {mayManage ? 'Connect each system below; once sent, another system is connected here.' : `Only ${joinOr(TESTER_ROLES.map((n) => `the ${n}`))} connects a system.`}
        </p>
      )}

      <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_372px]">
        <section className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-systems-table-title">
          <h3 id="setup-systems-table-title" className="sr-only">
            Systems in connection order
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="wc-label text-left">
                  <th scope="col" className="font-semibold px-4 py-2.5">Order</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">System</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">What the console reads</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">Access</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">State</th>
                  <th scope="col" className="font-semibold px-4 py-2.5">Owner approval</th>
                </tr>
              </thead>
              <tbody>
                {SETUP_SYSTEMS.map((system) => (
                  <tr key={system.name} style={{ borderTop: '1px solid var(--wc-line)' }}>
                    <td className="px-4 py-2.5" style={muted}>
                      {system.order}
                    </td>
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold text-[14px]">
                      {system.name}
                    </th>
                    <td className="px-3 py-2.5">{system.reads}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="wc-chip wc-chip-neutral">{accessText(system)}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{stateChip(system)}</td>
                    <td className="px-4 py-2.5">{approvalCell(system)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
            Every system starts not connected. Write access is never given to a connection: "read and propose" lets a
            digital employee propose a change for a person to make. The console never releases a payment. Sanctions
            screening is connected in stage 7, only if the Admin chooses to.
          </p>
        </section>

        <div className="grid gap-4 min-w-0">
          <section className="wc-card-next wc-card-pad">
            <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
              Suggested next step
            </div>
            <p className="font-display text-[20px] leading-tight mt-2" style={{ color: 'var(--wc-ink)' }}>
              {nextTitle}
            </p>
            {!sent && !done && (
              <>
                <button
                  type="button"
                  onClick={() => onStep(sendSystemsForApproval(setup, personId))}
                  disabled={Boolean(sendRefusal)}
                  aria-describedby={sendRefusal ? 'setup-systems-send-why' : undefined}
                  className={`mt-3.5 ${sendRefusal ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
                >
                  Send for approval
                </button>
                {sendRefusal && (
                  <p id="setup-systems-send-why" className="mt-1.5 text-[13px]" style={muted}>
                    {mayManage ? sendRefusal : `Only ${joinOr(TESTER_ROLES.map((n) => `the ${n}`))} connects a system.`}
                  </p>
                )}
              </>
            )}
            {(sent || done) && (
              <>
                <p className="mt-2 text-[13px]" style={muted}>
                  {approvedById
                    ? `Read access approved by ${personName(approvedById)}. Keys: ${SETUP_ERP_CONNECTION.keys.charAt(0).toLowerCase()}${SETUP_ERP_CONNECTION.keys.slice(1)}.`
                    : `Sent ${setup.systems.sentAt ?? ''}. Waiting for the owner's approval. Keys: ${SETUP_ERP_CONNECTION.keys.charAt(0).toLowerCase()}${SETUP_ERP_CONNECTION.keys.slice(1)}.`}
                </p>
                <button
                  type="button"
                  onClick={openData}
                  disabled={!(ready || done)}
                  aria-describedby={ready || done ? undefined : 'setup-systems-next-why'}
                  className={`mt-3.5 ${ready || done ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} inline-flex items-center gap-1.5 ${SETUP_BUTTON}`}
                >
                  Open Data in step
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
                {!(ready || done) && (
                  <p id="setup-systems-next-why" className="mt-1.5 text-[13px]" style={muted}>
                    Opens when read access is approved.
                  </p>
                )}
                {!approvedById && approvalCase && (
                  <div className="mt-2">
                    <SetupCaseChip item={approvalCase} personId={personId} />
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {sent && (
        <div className="mt-5">
          <ConnectAnotherSystem setup={setup} personId={personId} onStep={onStep} />
        </div>
      )}

      <div className="mt-5 grid gap-4 items-start lg:grid-cols-3">
        {CONNECTABLE_SYSTEMS.map((spec) =>
          spec.id === 'erp' ? (
            <div key={spec.id} data-tour="tour-setup-erp-test" className="min-w-0 grid">
              <SystemCard spec={spec} setup={setup} personId={personId} mayEdit={mayEdit} onStep={onStep} />
            </div>
          ) : (
            <SystemCard key={spec.id} spec={spec} setup={setup} personId={personId} mayEdit={mayEdit} onStep={onStep} />
          ),
        )}
      </div>
    </div>
  );
};
