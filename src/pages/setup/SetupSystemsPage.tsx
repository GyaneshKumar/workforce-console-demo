import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { canAtAll } from '../../access/can';
import { joinOr } from '../../access/wording';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { ROLES } from '../../data/access/roles';
import {
  completeSystemsStage,
  erpTestResultFrom,
  personWithRole,
  recordErpTest,
  SETUP_ERP_CONNECTION,
  SETUP_SYSTEMS,
  SETUP_TOUR_CAPTIONS,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  SetupSystem,
  systemApprovalText,
} from '../../data/setupData';
import { fetchGatewayConnectors } from '../../integrations/gatewayClient';
import { SetupCaseChip } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';

interface SetupSystemsPageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
}

/** Roles that may test a connection: those holding integrations.manage (Admin, Platform engineer). */
const TESTER_ROLES = ROLES.filter((r) => r.permissions.includes('integrations.manage')).map((r) => r.name);

export const SetupSystemsPage: React.FC<SetupSystemsPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage }) => {
  const [testing, setTesting] = useState(false);
  const test = setup.systems.erpTest;
  const mayTest = canAtAll({ id: personId }, 'integrations.manage').allowed;
  const done = statusOf('systems') === 'done';
  const erp = SETUP_SYSTEMS[0];
  // IN-01: the owner approves read access on the case in their Inbox; this page links to it.
  const approvedById = setup.systems.erpApprovedById ?? null;
  const approvalCase = setupItemFor(setup, 'system-access');
  const ready = Boolean(test && approvedById);

  const runTest = async () => {
    setTesting(true);
    const gateway = await fetchGatewayConnectors();
    setTesting(false);
    onStep(recordErpTest(setup, erpTestResultFrom(gateway)));
  };

  const openData = () => {
    if (!done) {
      const step = completeSystemsStage(setup);
      if (!step.ok) return;
      onStep(step);
    }
    onOpenStage('data-in-step');
  };

  const stateChip = (system: SetupSystem) => {
    if (system.state === 'erp') {
      if (test?.source === 'simulated') return <span className="wc-chip wc-chip-neutral">Simulated</span>;
      return test ? (
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Connected
        </span>
      ) : (
        <span className="wc-chip wc-chip-neutral">Not tested yet</span>
      );
    }
    return <span className="wc-chip wc-chip-neutral">{system.state === 'simulated' ? 'Simulated' : 'Planned'}</span>;
  };

  const figures = test
    ? [
        { value: test.counts.suppliers, label: 'suppliers' },
        { value: test.counts.purchaseOrders, label: 'purchase orders' },
        { value: test.counts.receipts, label: 'receipts' },
        { value: test.counts.bills, label: 'bills' },
      ]
    : [];

  const facts = [
    { label: 'Keys', value: SETUP_ERP_CONNECTION.keys },
    { label: 'Calls allowed', value: SETUP_ERP_CONNECTION.callsAllowed },
    {
      label: 'Proposed by',
      value: `${personWithRole(SETUP_ERP_CONNECTION.proposedById)} · ${SETUP_ERP_CONNECTION.proposedAt}`,
    },
    {
      label: 'Approved by',
      value: approvedById ? (
        `${personWithRole(approvedById)} · ${SETUP_ERP_CONNECTION.approvedAt}`
      ) : approvalCase ? (
        <SetupCaseChip item={approvalCase} personId={personId} />
      ) : (
        <span style={{ color: 'var(--wc-muted)' }}>Asked once the test passes</span>
      ),
    },
  ];

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS.systems} statusOf={statusOf} title="Connect the systems">
        <button
          type="button"
          disabled
          aria-describedby="setup-systems-add-why"
          className={`wc-btn-primary ${SETUP_BUTTON}`}
        >
          Add a connection
        </button>
      </SetupStageHeader>
      <p id="setup-systems-add-why" className="mt-1.5 text-[13px] text-right" style={{ color: 'var(--wc-muted)' }}>
        Not in this demo: every system Norvik needs is listed below.
      </p>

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
                    <td className="px-4 py-2.5" style={{ color: 'var(--wc-muted)' }}>
                      {system.order}
                    </td>
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold text-[14px]">
                      {system.name}
                    </th>
                    <td className="px-3 py-2.5">{system.reads}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="wc-chip wc-chip-neutral">{system.access}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{stateChip(system)}</td>
                    <td className="px-4 py-2.5">
                      {system.state === 'erp' && !approvedById ? systemApprovalText({ ...system, approvedOn: null }) : systemApprovalText(system)}
                      {system.state === 'erp' && !approvedById && approvalCase && (
                        <span className="block mt-1">
                          <SetupCaseChip item={approvalCase} personId={personId} />
                        </span>
                      )}
                      {system.state !== 'erp' && system.approverRoleId && !system.approvedOn && (
                        <span className="block mt-1">
                          <span className="wc-chip wc-chip-amber">
                            <ChipDot />
                            Waiting
                          </span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-[13px]" style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}>
            Every system starts read-only. Write access is never given to a connection. The console never releases a
            payment, so the bank is never written to.
          </p>
        </section>

        <div className="grid gap-4 min-w-0">
          <section data-tour="tour-setup-erp-test" className="wc-card wc-card-pad" aria-labelledby="setup-erp-test-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="setup-erp-test-title" className="wc-card-title">
                {erp.name} · test
              </h3>
              {test ? (
                <span className="wc-chip wc-chip-ok">
                  <ChipDot />
                  Passed {SETUP_ERP_CONNECTION.testedAt}
                </span>
              ) : (
                <span className="wc-chip wc-chip-neutral">Not run</span>
              )}
            </div>
            <div aria-live="polite">
              {test &&
                (test.source === 'live' ? (
                  <p className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                    Live read from Norvik's ERP, through the integration gateway.
                  </p>
                ) : (
                  <p className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                    <span className="wc-chip wc-chip-neutral mr-1.5">Simulated</span>
                    {test.note}
                  </p>
                ))}
              {test && (
                <div className="mt-3 grid gap-2.5 grid-cols-2">
                  {figures.map((f) => (
                    <div key={f.label} className="rounded-[10px] px-3 py-2.5" style={{ border: '1px solid var(--wc-line)' }}>
                      <div className="wc-figure text-[24px] leading-none">{f.value}</div>
                      <div className="mt-1 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                        {f.label}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-[104px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
              {facts.map((f) => (
                <React.Fragment key={f.label}>
                  <dt style={{ color: 'var(--wc-muted)' }}>{f.label}</dt>
                  <dd>{f.value}</dd>
                </React.Fragment>
              ))}
            </dl>
            <button
              type="button"
              onClick={runTest}
              disabled={!mayTest || testing}
              aria-describedby={mayTest ? undefined : 'setup-erp-test-why'}
              className={`mt-3.5 wc-btn-secondary ${SETUP_BUTTON} ${mayTest && !testing ? 'cursor-pointer' : ''}`}
            >
              {testing ? 'Testing the connection' : test ? 'Test again' : 'Test the ERP connection'}
            </button>
            {!mayTest && (
              <p id="setup-erp-test-why" className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                Only {joinOr(TESTER_ROLES.map((n) => `the ${n}`))} tests a connection.
              </p>
            )}
          </section>

          <section className="wc-card-next wc-card-pad">
            <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
              Suggested next step
            </div>
            <p className="font-display text-[20px] leading-tight mt-2" style={{ color: 'var(--wc-ink)' }}>
              {ready || done ? 'See what the console found in the ERP data' : test ? `Read access waits for its owner's approval` : `Test the ${erp.name} connection`}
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
              <p id="setup-systems-next-why" className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                {test ? 'Opens when read access is approved.' : 'Test the ERP connection to continue.'}
              </p>
            )}
            {test && !approvedById && approvalCase && (
              <div className="mt-2">
                <SetupCaseChip item={approvalCase} personId={personId} />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
