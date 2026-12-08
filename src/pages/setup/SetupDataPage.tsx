import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  agreeOpeningSnapshot,
  agreeSnapshotRefusal,
  DATA_CHECKED_AT,
  DataCheckRow,
  personName,
  personWithRole,
  setupRoleHolderIds,
  SETUP_DATA_CHECKS,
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
const FixInErpPanel: React.FC<{ setup: SetupState; row: DataCheckRow; onClose: () => void }> = ({ setup, row, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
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
          // One control in the panel: keep focus on it.
          if (e.key === 'Tab') {
            e.preventDefault();
            closeRef.current?.focus();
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
            The console never changes master data, so nothing changes here. The check runs again after the fixes, and a
            gap that stays open can be accepted for go-live with a reason and an owner.
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className={`mt-4 wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}
        >
          Close
        </button>
      </div>
    </div>
  );
};

export const SetupDataPage: React.FC<SetupDataPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage }) => {
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const openRow = SETUP_DATA_CHECKS.find((r) => r.id === openRowId) ?? null;
  const agreedById = setup.data.snapshotAgreedById;
  const refusal = agreeSnapshotRefusal(setup, personId);
  const agreerId = setupRoleHolderIds(setup, SNAPSHOT_AGREER_ROLE_ID)[0];
  const nextStage = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === 'data-in-step') + 1];

  const closePanel = () => {
    const id = openRowId;
    setOpenRowId(null);
    if (id) triggerRefs.current[id]?.focus();
  };

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader caption={SETUP_TOUR_CAPTIONS['data-in-step']} statusOf={statusOf} title="Data in step">
        <span className="wc-chip wc-chip-neutral">Checked {DATA_CHECKED_AT}</span>
        <span className="wc-chip wc-chip-amber">
          <ChipDot />
          {SETUP_DATA_CHECKS.length} gaps to fix or accept
        </span>
      </SetupStageHeader>

      <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_372px]">
        <section data-tour="tour-setup-data-table" className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-data-table-title">
          <h3 id="setup-data-table-title" className="sr-only">
            What the console found in the ERP data
          </h3>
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
                    <span className="sr-only">Fix</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {SETUP_DATA_CHECKS.map((row) => (
                  <tr key={row.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                    <th scope="row" className="px-4 py-2.5 text-left font-semibold text-[14px]">
                      {row.label}
                    </th>
                    <td className="px-3 py-2.5 text-right">
                      <span className="wc-figure text-[20px]">{formatCount(row.count)}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap" style={{ color: 'var(--wc-muted)' }}>
                      of {formatCount(row.total)}
                    </td>
                    <td className="px-3 py-2.5">{row.why}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-[13px]" style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}>
            "Fix in the ERP" explains where the list goes and who fixes it. The console never changes master data. Run the
            check again after the fixes.
          </p>
        </section>

        <div className="grid gap-4 min-w-0">
          <section
            data-tour="tour-setup-snapshot"
            className={agreedById ? 'wc-card wc-card-pad' : 'wc-card-next wc-card-pad'}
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
              ) : (
                <span className="wc-chip wc-chip-amber">
                  <ChipDot />
                  Waiting on the {ROLES_BY_ID[SNAPSHOT_AGREER_ROLE_ID].name}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              What is open on the day the console starts
            </p>
            <dl className="mt-3 grid gap-2 text-[13px]">
              {SETUP_OPENING_SNAPSHOT.map((r) => (
                <div key={r.label} className="flex items-center justify-between gap-3">
                  <dt>{r.label}</dt>
                  <dd className="wc-figure">{formatCount(r.value)}</dd>
                </div>
              ))}
            </dl>
            <dl
              className="mt-3 pt-3 grid grid-cols-[110px_1fr] gap-x-2.5 gap-y-2 text-[13px]"
              style={{ borderTop: '1px solid var(--wc-line)' }}
            >
              <dt style={{ color: 'var(--wc-muted)' }}>{agreedById ? 'Agreed by' : 'To be agreed by'}</dt>
              <dd>
                {agreedById
                  ? personWithRole(agreedById)
                  : agreerId
                    ? personWithRole(agreerId)
                    : ROLES_BY_ID[SNAPSHOT_AGREER_ROLE_ID].name}
              </dd>
              <dt style={{ color: 'var(--wc-muted)' }}>Used for</dt>
              <dd>{SETUP_SNAPSHOT_USE}</dd>
            </dl>
            {!agreedById &&
              (refusal ? (
                <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                  {refusal}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => onStep(agreeOpeningSnapshot(setup, personId))}
                  className={`mt-3.5 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}
                >
                  Agree the opening snapshot
                </button>
              ))}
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
              A gap can be accepted for go-live with a reason and an owner. It then shows on the readiness checklist as
              accepted, not as fixed.
            </p>
            <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              No gap is accepted yet.
            </p>
          </section>
        </div>
      </div>

      {openRow && <FixInErpPanel setup={setup} row={openRow} onClose={closePanel} />}
    </div>
  );
};
