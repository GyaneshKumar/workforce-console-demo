import { SetupCaseChip } from '../../components/setup/SetupCaseLink';
import { setupItemFor } from '../../domain/setupInbox';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { ROLES_BY_ID } from '../../data/access/roles';
import { canAtAll } from '../../access/can';
import {
  acceptDataGap,
  connectableSystem,
  connectedSystemIds,
  DataCheckRow,
  dataChecksFor,
  dataGapCount,
  openDataGaps,
  requestDataFix,
  runDataCheck,
  sendDataReport,
  sendDataReportRefusal,
  personName,
  setupPersonWithRole,
  setupRoleHolderIds,
  SETUP_OPENING_SNAPSHOT,
  SETUP_SNAPSHOT_USE,
  SETUP_STAGES,
  SETUP_SYSTEMS,
  SETUP_TOUR_CAPTIONS,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
  SNAPSHOT_AGREED_ON,
  SNAPSHOT_AGREER_ROLE_ID,
} from '../../data/setupData';

interface SetupDataPageProps {
  setup: SetupState;
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
}

const formatCount = (n: number) => n.toLocaleString('en-US');

/** Explains "Fix in the ERP": the record owner fixes the records in the ERP. Changes nothing here. */
const FixInErpPanel: React.FC<{ setup: SetupState; row: DataCheckRow; onClose: () => void; onSend: (() => void) | null }> = ({ setup, row, onClose, onSend }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    (sendRef.current ?? closeRef.current)?.focus();
  }, []);
  const owner = ROLES_BY_ID[row.ownerRoleId];
  const holderId = setupRoleHolderIds(setup, row.ownerRoleId)[0];
  const erp = SETUP_SYSTEMS[0].name;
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
        aria-labelledby="setup-fix-title"
        aria-describedby="setup-fix-body"
        className="wc-card wc-card-pad w-full max-w-[520px]"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
          // Keep focus inside the panel.
          if (e.key === 'Tab') {
            e.preventDefault();
            const next = document.activeElement === closeRef.current ? sendRef.current ?? closeRef.current : closeRef.current;
            next?.focus();
          }
        }}
      >
        <div className="wc-label">Fix in the ERP</div>
        <h3 id="setup-fix-title" className="wc-card-title mt-1.5">
          {row.label}: {formatCount(row.count)} of {formatCount(row.total)}
        </h3>
        <div id="setup-fix-body" className="mt-2 grid gap-2 text-[13.5px]">
          <p>{row.why}.</p>
          <p>
            The list goes to the {owner.name}
            {holderId ? `, ${personName(holderId)},` : ''} who owns these records and fixes
            them in {erp}.
          </p>
          <p style={{ color: 'var(--wc-muted)' }}>
            The console never changes master data. Run the check again after the fixes to see the new count.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {onSend && (
            <button ref={sendRef} type="button" onClick={onSend} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
              Send the list to {holderId ? personName(holderId) : `the ${owner.name}`}
            </button>
          )}
          <button ref={closeRef} type="button" onClick={onClose} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const SetupDataPage: React.FC<SetupDataPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage }) => {
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rows = dataChecksFor(setup);
  const openRow = rows.find((r) => r.id === openRowId) ?? null;
  const agreedById = setup.data.snapshotAgreedById;
  const agreerId = setupRoleHolderIds(setup, SNAPSHOT_AGREER_ROLE_ID)[0];
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'data-in-step') + 1];
  const check = setup.data.check ?? null;
  const sentAt = setup.data.reportSentAt ?? null;
  const mayManage = canAtAll({ id: personId }, 'integrations.manage').allowed;
  const mayEdit = mayManage && !sentAt && !agreedById && statusOf('data-in-step') === 'current';
  const accepted = setup.data.accepted ?? {};
  const fixRequested = setup.data.fixRequested ?? [];
  const open = openDataGaps(setup);
  const sendRefusal = sendDataReportRefusal(setup, personId);
  const systemsRead = connectedSystemIds(setup).map((id) => connectableSystem(id).system.name);
  const waitingFix = fixRequested.filter((id) => !(setup.data.fixed ?? []).includes(id));

  const closePanel = () => {
    const id = openRowId;
    setOpenRowId(null);
    if (id) triggerRefs.current[id]?.focus();
  };

  const accept = (rowId: string) => {
    const step = acceptDataGap(setup, personId, rowId, reason);
    if (!step.ok) {
      setReasonError(step.reason);
      return;
    }
    onStep(step);
    setAcceptingId(null);
    setReason('');
    setReasonError(null);
  };

  const rowAction = (row: DataCheckRow) => {
    const count = dataGapCount(setup, row);
    if (count === 0)
      return (
        <span className="wc-chip wc-chip-ok">
          <ChipDot />
          Fixed in the ERP
        </span>
      );
    if (accepted[row.id])
      return (
        <span>
          <span className="wc-chip wc-chip-amber">
            <ChipDot />
            Accepted for now
          </span>
          <span className="block mt-1 text-[12.5px]" style={{ color: 'var(--wc-muted)' }}>
            Reason: {accepted[row.id].reason}
          </span>
        </span>
      );
    if (fixRequested.includes(row.id))
      return (
        <span className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
          With the {ROLES_BY_ID[row.ownerRoleId].name}. Run the check again.
        </span>
      );
    if (!mayEdit) return <span className="wc-chip wc-chip-neutral">Open</span>;
    if (acceptingId === row.id)
      return (
        <div className="min-w-[220px]">
          <label htmlFor={`accept-${row.id}`} className="block text-[13px] font-medium">
            Reason for accepting
          </label>
          <input
            id={`accept-${row.id}`}
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? `accept-${row.id}-err` : undefined}
            className="mt-1 w-full wc-control px-2.5 py-1.5 text-[13.5px] bg-[var(--wc-card)]"
            style={{ border: `1px solid ${reasonError ? 'var(--wc-bad)' : 'var(--wc-line-strong)'}`, color: 'var(--wc-ink)' }}
          />
          {reasonError && (
            <p id={`accept-${row.id}-err`} className="mt-1 text-[12.5px]" style={{ color: 'var(--wc-bad)' }}>
              {reasonError}
            </p>
          )}
          <div className="mt-1.5 flex gap-2">
            <button type="button" onClick={() => accept(row.id)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Accept
            </button>
            <button
              type="button"
              onClick={() => {
                setAcceptingId(null);
                setReasonError(null);
              }}
              className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}
            >
              Cancel
            </button>
          </div>
        </div>
      );
    return (
      <span className="inline-flex flex-col items-start gap-1 whitespace-nowrap">
        <button
          ref={(el) => {
            triggerRefs.current[row.id] = el;
          }}
          type="button"
          onClick={() => setOpenRowId(row.id)}
          aria-haspopup="dialog"
          // QA: one accessible name with no stray space before the colon.
          aria-label={`Fix in the ERP: ${row.label}`}
          className="text-[13px] font-semibold underline underline-offset-2 cursor-pointer"
          style={{ color: 'var(--wc-primary)' }}
        >
          Fix in the ERP <span aria-hidden="true">→</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAcceptingId(row.id);
            setReason('');
            setReasonError(null);
          }}
          aria-label={`Accept for now: ${row.label}`}
          className="text-[13px] font-semibold underline underline-offset-2 cursor-pointer"
          style={{ color: 'var(--wc-primary)' }}
        >
          Accept for now
        </button>
      </span>
    );
  };

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['data-in-step']} statusOf={statusOf} title="Data in step">
        {check ? (
          <>
            <span className="wc-chip wc-chip-neutral">Checked {check.at}</span>
            <span className={`wc-chip ${open.length ? 'wc-chip-amber' : 'wc-chip-ok'}`}>
              <ChipDot />
              {open.length ? `${open.length} gaps to fix or accept` : 'Every gap fixed or accepted'}
            </span>
          </>
        ) : (
          <span className="wc-chip wc-chip-neutral">Not checked yet</span>
        )}
      </SetupStageHeader>

      <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_372px]">
        <section data-tour="tour-setup-data-table" className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-data-table-title">
          <h3 id="setup-data-table-title" className="sr-only">
            What the console found in the connected systems
          </h3>
          {check ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="wc-label text-left">
                    <th scope="col" className="font-semibold px-4 py-2.5">What the console found</th>
                    <th scope="col" className="font-semibold px-3 py-2.5 text-right">Count</th>
                    <th scope="col" className="font-semibold px-3 py-2.5">
                      <span className="sr-only">Out of</span>
                    </th>
                    <th scope="col" className="font-semibold px-3 py-2.5">Why it matters</th>
                    <th scope="col" className="font-semibold px-4 py-2.5">
                      <span className="sr-only">Fix or accept</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                      <th scope="row" className="px-4 py-2.5 text-left font-semibold text-[14px]">
                        {row.label}
                      </th>
                      <td className="px-3 py-2.5 text-right">
                        <span className="wc-figure text-[20px]">{formatCount(dataGapCount(setup, row))}</span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--wc-muted)' }}>
                        of {formatCount(row.total)}
                      </td>
                      <td className="px-3 py-2.5">{row.why}</td>
                      <td className="px-4 py-2.5">{rowAction(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-4 py-6 text-[13.5px]">
              <p>
                The check compares the connected systems: {systemsRead.join(', ')}. Nothing is checked or sent until the Admin runs
                it.
              </p>
            </div>
          )}
          <div
            className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px]"
            style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}
          >
            <p className="min-w-0 flex-1">
              "Fix in the ERP" sends the list to the owner of the records. The console never changes master data. Run the
              check again after the fixes.
            </p>
            {mayEdit && (
              <button type="button" onClick={() => onStep(runDataCheck(setup, personId))} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                {check ? 'Run the check again' : 'Run the data check'}
              </button>
            )}
          </div>
        </section>

        <div className="grid gap-4 min-w-0">
          {!sentAt && !agreedById && (
            <section className="wc-card-next wc-card-pad">
              <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
                Suggested next step
              </div>
              <p className="font-display text-[20px] leading-tight mt-2" style={{ color: 'var(--wc-ink)' }}>
                {!check ? 'Run the data check' : waitingFix.length ? 'Run the check again to see the fixes' : open.length ? 'Fix or accept each gap' : 'Send the report'}
              </p>
              <button
                type="button"
                onClick={() => onStep(sendDataReport(setup, personId))}
                disabled={Boolean(sendRefusal)}
                aria-describedby={sendRefusal ? 'setup-data-send-why' : undefined}
                className={`mt-3.5 ${sendRefusal ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
              >
                Send the report
              </button>
              {sendRefusal && (
                <p id="setup-data-send-why" className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                  {sendRefusal}
                </p>
              )}
            </section>
          )}
          <section
            data-tour="tour-setup-snapshot"
            className={agreedById || !sentAt ? 'wc-card wc-card-pad' : 'wc-card-next wc-card-pad'}
            aria-labelledby="setup-snapshot-title"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="setup-snapshot-title" className="wc-card-title">
                Opening snapshot
              </h3>
              {agreedById ? (
                <span className="wc-chip wc-chip-ok">
                  <ChipDot />
                  Agreed {SNAPSHOT_AGREED_ON}
                </span>
              ) : sentAt ? (
                <span className="wc-chip wc-chip-amber">
                  <ChipDot />
                  Waiting on the {ROLES_BY_ID[SNAPSHOT_AGREER_ROLE_ID].name}
                </span>
              ) : (
                <span className="wc-chip wc-chip-neutral">Not sent</span>
              )}
            </div>
            <p className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              What is open on the day the console starts
            </p>
            {check ? (
              <dl className="mt-3 grid gap-2 text-[13px]">
                {SETUP_OPENING_SNAPSHOT.map((r) => (
                  <div key={r.label} className="flex items-center justify-between gap-3">
                    <dt>{r.label}</dt>
                    <dd className="wc-figure">{formatCount(r.value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-[13px]">Shown once the check has run.</p>
            )}
            <dl
              className="mt-3 pt-3 grid grid-cols-[110px_1fr] gap-x-2.5 gap-y-2 text-[13px]"
              style={{ borderTop: '1px solid var(--wc-line)' }}
            >
              <dt style={{ color: 'var(--wc-muted)' }}>{agreedById ? 'Agreed by' : 'To be agreed by'}</dt>
              <dd>
                {agreedById
                  ? setupPersonWithRole(setup, agreedById)
                  : agreerId
                    ? setupPersonWithRole(setup, agreerId)
                    : ROLES_BY_ID[SNAPSHOT_AGREER_ROLE_ID].name}
              </dd>
              <dt style={{ color: 'var(--wc-muted)' }}>Used for</dt>
              <dd>{SETUP_SNAPSHOT_USE}</dd>
              {sentAt && (
                <>
                  <dt style={{ color: 'var(--wc-muted)' }}>Report sent</dt>
                  <dd>{sentAt}</dd>
                </>
              )}
            </dl>
            {/* IN-01: the Controller accepts the data on the case in their Inbox; the chip opens it. */}
            {sentAt && !agreedById && (
              <div className="mt-3.5">
                <SetupCaseChip item={setupItemFor(setup, 'data-report')} personId={personId} />
              </div>
            )}
            {agreedById && nextStage && statusOf(nextStage.id) !== 'locked' && (
              <button
                type="button"
                onClick={() => onOpenStage(nextStage.id)}
                className={`mt-3.5 wc-btn-primary inline-flex items-center gap-1.5 ${SETUP_BUTTON} cursor-pointer`}
              >
                {nextStage.startAction}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
            {agreedById && nextStage && statusOf(nextStage.id) === 'locked' && (
              <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                {nextStage.name} is next. Its screen is not in this demo yet.
              </p>
            )}
          </section>

          <section className="wc-card wc-card-pad">
            <h3 className="wc-card-title">Gaps left open</h3>
            <p className="mt-2 text-[13px]">
              A gap can be accepted for now with a reason. It then shows on the go-live checks as accepted, not as fixed.
            </p>
            {Object.keys(accepted).length === 0 ? (
              <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                No gap is accepted yet.
              </p>
            ) : (
              <ul className="mt-2 grid gap-1.5 text-[13px]">
                {rows
                  .filter((r) => accepted[r.id])
                  .map((r) => (
                    <li key={r.id}>
                      <b className="font-semibold">{r.label}</b> ({r.count}). Reason: {accepted[r.id].reason}
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {openRow && (
        <FixInErpPanel
          setup={setup}
          row={openRow}
          onClose={closePanel}
          onSend={
            mayEdit
              ? () => {
                  onStep(requestDataFix(setup, personId, openRow.id));
                  setOpenRowId(null);
                }
              : null
          }
        />
      )}
    </div>
  );
};
