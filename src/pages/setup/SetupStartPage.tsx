import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SetupWaitingList } from '../../components/setup/SetupWaitingList';
import { StageCircle } from '../../components/setup/StageRibbon';
import { StageWhoActs } from '../../components/setup/StageWhoActs';
import { RoleMap } from '../../components/setup/RoleMap';
import { ExceptionHoldersCard } from '../../components/setup/ExceptionHoldersCard';
import {
  GO_LIVE_STARTS,
  OWNERS_NAMED_IN_STAGE,
  PEOPLE_CONFIRMED_IN_STAGE,
  personName,
  SETUP_ACCOUNT_DUTIES,
  setupClockLabel,
  setupSignInCount,
  SETUP_ORGANISATION_NAME,
  SETUP_SIGN_IN_INTRO,
  SETUP_SIGN_IN_NOTE_BEFORE_OWNERS,
  SETUP_SIGN_IN_NOTE_BEFORE_PEOPLE,
  SETUP_STAGES,
  setupInProgress,
  setupPersonLabel,
  setupStanding,
  SETUP_START_INTRO,
  SETUP_START_INTRO_UNDER_WAY,
  SetupStageId,
  SetupStage,
  SetupStageStatus,
  SetupState,
  setupWaitingFor,
} from '../../data/setupData';
import { joinAnd } from '../../access/wording';

interface SetupStartPageProps {
  setup: SetupState;
  /** The signed-in person: the set-up decisions waiting for them are listed. */
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onOpenStage: (stageId: SetupStageId) => void;
  /** Label of the button on the current stage's row ("Open Directory" once Directory has started). */
  actionLabelOf: (stage: SetupStage) => string;
}

const ACCOUNT_KIND_LABEL = {
  'first-admin': 'First administrator',
  sponsor: 'Sponsor',
  'role-owner': 'Role owner',
  member: 'Confirmed',
} as const;

/** K13, SU-02: who can sign in at this point of set-up, read from the accounts, never typed. */
const WhoCanSignIn: React.FC<{ setup: SetupState }> = ({ setup }) => {
  const beforeOwners = setup.stage < OWNERS_NAMED_IN_STAGE;
  const rows = setup.accounts.filter((a) => a.kind !== 'member');
  const members = setup.accounts.filter((a) => a.kind === 'member');
  const note = !setupInProgress(setup)
    ? null
    : beforeOwners
      ? SETUP_SIGN_IN_NOTE_BEFORE_OWNERS
      : setup.stage < PEOPLE_CONFIRMED_IN_STAGE
        ? SETUP_SIGN_IN_NOTE_BEFORE_PEOPLE
        : null;
  return (
    <section className="wc-card wc-card-pad" aria-labelledby="setup-sign-in-title">
      <h3 id="setup-sign-in-title" className="wc-card-title">
        {setupInProgress(setup) ? 'Who can sign in today' : 'Who could sign in during set-up'}
      </h3>
      <p className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
        {beforeOwners
          ? SETUP_SIGN_IN_INTRO
          : `${setupSignInCount(setup)} people: the two invitation accounts and the role owners named in stage ${OWNERS_NAMED_IN_STAGE}${members.length ? `, and the people confirmed in stage ${PEOPLE_CONFIRMED_IN_STAGE}` : ''}.`}
      </p>
      <dl className="mt-3 grid grid-cols-[118px_1fr] gap-x-2.5 gap-y-2.5 text-[13px]">
        {rows.map((account) => (
          <React.Fragment key={account.personId}>
            <dt style={{ color: 'var(--wc-muted)' }}>{ACCOUNT_KIND_LABEL[account.kind]}</dt>
            <dd>
              <span className="font-semibold" style={{ color: 'var(--wc-ink)' }}>
                {personName(account.personId)}
              </span>
              <span className="block" style={{ color: 'var(--wc-muted)' }}>
                {account.kind === 'first-admin' || (account.kind === 'sponsor' && beforeOwners)
                  ? SETUP_ACCOUNT_DUTIES[account.kind]
                  : setupPersonLabel(setup, account.personId)}
              </span>
            </dd>
          </React.Fragment>
        ))}
        {members.length > 0 && (
          <>
            <dt style={{ color: 'var(--wc-muted)' }}>Confirmed</dt>
            <dd>{joinAnd(members.map((m) => personName(m.personId)))}</dd>
          </>
        )}
      </dl>
      {note && (
        <p
          className="mt-3 px-3 py-2.5 rounded-[9px] text-[13px]"
          style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
        >
          {note}
        </p>
      )}
    </section>
  );
};

export const SetupStartPage: React.FC<SetupStartPageProps> = ({ setup, personId, statusOf, onOpenStage, actionLabelOf }) => {
  const standingNow = setupStanding(setup);
  const live = setup.running && !setupInProgress(setup);
  const standing: { label: string; value: string }[] = [
    { label: 'Roles with an owner', value: `${standingNow.rolesWithOwner} of ${standingNow.rolesTotal}` },
    { label: 'People with access', value: String(setup.accounts.length) },
    { label: 'Systems connected', value: String(standingNow.systemsConnected) },
    { label: 'Rules approved', value: standingNow.rulesApproved },
    {
      label: 'Digital employees running',
      value: String(standingNow.digitalEmployeesRunning),
    },
  ];

  return (
    <div className="max-w-[1180px]">
      <div className="wc-label">{setupClockLabel(setup)} · Source to Pay</div>
      <h1 className="font-display text-[34px] leading-tight mt-1.5" style={{ color: 'var(--wc-ink)' }}>
        {live ? 'Organisation set-up' : `Set up ${SETUP_ORGANISATION_NAME}`}
      </h1>
      <p className="mt-1.5 max-w-[760px] text-[14.5px]" style={{ color: 'var(--wc-muted)' }}>
        {live
          ? `${SETUP_ORGANISATION_NAME} went live on ${GO_LIVE_STARTS}. Every stage and the signed go-live record stay open here.`
          : setup.stage === 0
            ? SETUP_START_INTRO
            : SETUP_START_INTRO_UNDER_WAY}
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
                    <StageWhoActs setup={setup} stageId={stage.id} />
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
          <WhoCanSignIn setup={setup} />
          <ExceptionHoldersCard setup={setup} />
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
        </div>
      </div>

      {/* The role map, filled as the stages are approved. The onboarding tour returns to it after stages 2, 5, 6 and 7. */}
      <div className="mt-6">
        <RoleMap setup={setup} personId={personId} />
      </div>
    </div>
  );
};
