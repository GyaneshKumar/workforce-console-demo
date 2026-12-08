import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SetupWaitingList } from '../../components/setup/SetupWaitingList';
import { StageCircle } from '../../components/setup/StageRibbon';
import { TourCaption } from '../../components/setup/TourCaption';
import { RoleMap } from '../../components/setup/RoleMap';
import { PEOPLE } from '../../data/mockData';
import {
  setupAdminNote,
  SETUP_DATE_LABEL,
  SETUP_ORGANISATION_NAME,
  SETUP_SPONSOR,
  SETUP_STAGES,
  setupStanding,
  SETUP_START_INTRO,
  SETUP_TOUR_CAPTIONS,
  SETUP_TOUR_STAGE_COUNT,
  SetupStageId,
  SetupStage,
  SetupStageStatus,
  SetupState,
  setupWaitingFor,
} from '../../data/setupData';
import { PersonProfile } from '../../types/console';

interface SetupStartPageProps {
  setup: SetupState;
  /** The signed-in person: the set-up decisions waiting for them are listed. */
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Label of the button on the current stage's row ("Open Directory" once Directory has started). */
  actionLabelOf: (stage: SetupStage) => string;
}

const personById = (id: string): PersonProfile | undefined => PEOPLE.find((p) => p.id === id);

export const SetupStartPage: React.FC<SetupStartPageProps> = ({ setup, personId, statusOf, onOpenStage, actionLabelOf }) => {
  const standingNow = setupStanding(setup);
  const admins = SETUP_SPONSOR.adminIds
    .map(personById)
    .filter((p): p is PersonProfile => Boolean(p));
  const sponsor = personById(SETUP_SPONSOR.sponsorId);
  const standing: { label: string; value: string }[] = [
    {
      label: 'People with access',
      value: `${admins.length} ${admins.length === 1 ? 'Admin' : 'Admins'}`,
    },
    {
      label: 'Roles with an owner',
      value: `${standingNow.rolesWithOwner} of ${standingNow.rolesTotal}`,
    },
    { label: 'Systems connected', value: String(standingNow.systemsConnected) },
    { label: 'Rules approved', value: standingNow.rulesApproved },
    {
      label: 'Digital employees running',
      value: String(standingNow.digitalEmployeesRunning),
    },
  ];

  return (
    <div className="max-w-[1180px]">
      <TourCaption
        stage={SETUP_TOUR_CAPTIONS.start.stage}
        of={SETUP_TOUR_STAGE_COUNT}
        text={SETUP_TOUR_CAPTIONS.start.text}
      />

      <div className="wc-label">{SETUP_DATE_LABEL} · Source to Pay</div>
      <h1 className="font-display text-[34px] leading-tight mt-1.5" style={{ color: 'var(--wc-ink)' }}>
        Set up {SETUP_ORGANISATION_NAME}
      </h1>
      <p className="mt-1.5 max-w-[760px] text-[14.5px]" style={{ color: 'var(--wc-muted)' }}>
        {SETUP_START_INTRO}
      </p>

      <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_372px]">
        <ol data-tour="tour-setup-stages" className="wc-card overflow-hidden" aria-label="Set-up stages">
          {SETUP_STAGES.map((stage, i) => {
            const status = statusOf(stage.id);
            const current = status === 'current';
            return (
              <li
                key={stage.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-[22px] py-3"
                style={{
                  borderTop: i === 0 ? undefined : '1px solid var(--wc-line)',
                  backgroundColor: current ? 'var(--wc-primary-soft)' : undefined,
                  boxShadow: current ? 'inset 3px 0 0 var(--wc-primary)' : undefined,
                }}
                aria-current={current ? 'step' : undefined}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1 basis-[300px]">
                  <StageCircle number={stage.number} status={status} size={26} />
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
                      {stage.name}
                    </h3>
                    <p className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                      {stage.what}
                    </p>
                    <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-muted)' }}>
                      Done by: {stage.doneBy}
                    </p>
                  </div>
                </div>
                {status === 'current' && (
                  <button
                    type="button"
                    onClick={() => onOpenStage(stage.id)}
                    className="wc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {actionLabelOf(stage)}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                )}
                {status === 'done' && (
                  <span className="flex items-center gap-2">
                    <span className="wc-chip wc-chip-ok">Done</span>
                    <button
                      type="button"
                      onClick={() => onOpenStage(stage.id)}
                      className="wc-btn-secondary px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Open {stage.name}
                    </button>
                  </span>
                )}
                {status === 'locked' && <span className="wc-chip wc-chip-neutral">Locked</span>}
              </li>
            );
          })}
        </ol>

        <div className="grid gap-4">
          <SetupWaitingList items={setupWaitingFor(setup, personId)} onOpenStage={onOpenStage} />
          <section className="wc-card wc-card-pad">
            <h3 className="wc-card-title">Where Norvik stands</h3>
            <dl className="mt-3 grid gap-2.5 text-[13px]">
              {standing.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3">
                  <dt>{row.label}</dt>
                  <dd className="wc-figure">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="wc-card wc-card-pad">
            <h3 className="wc-card-title">Admins named by the sponsor</h3>
            <dl className="mt-3 grid grid-cols-[118px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
              {admins.map((admin, i) => (
                <React.Fragment key={admin.id}>
                  <dt style={{ color: 'var(--wc-muted)' }}>{i === 0 ? 'Admin' : 'Second Admin'}</dt>
                  <dd>{admin.name}</dd>
                </React.Fragment>
              ))}
              {sponsor && (
                <>
                  <dt style={{ color: 'var(--wc-muted)' }}>Named by</dt>
                  <dd>
                    {sponsor.name} ({sponsor.role})
                  </dd>
                </>
              )}
            </dl>
            <p
              className="mt-3 pt-3 text-[13px]"
              style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}
            >
              {setupAdminNote(admins.length)}
            </p>
          </section>
        </div>
      </div>

      {/* The role map, filled as the stages are approved. The onboarding tour returns to it after stages 2, 5, 6 and 7. */}
      <div className="mt-6">
        <RoleMap setup={setup} />
      </div>
    </div>
  );
};
