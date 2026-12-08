import React, { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { StageRibbon } from '../../components/setup/StageRibbon';
import { TourCaption } from '../../components/setup/TourCaption';
import { PEOPLE } from '../../data/mockData';
import {
  DIRECTORY_CONNECTION,
  DIRECTORY_SOURCES,
  DIRECTORY_SYNC_RESULT,
  directoryRepeatSyncNote,
  directorySyncTime,
  DirectorySourceId,
  SETUP_TOUR_CAPTIONS,
  SETUP_TOUR_STAGE_COUNT,
  SetupStageId,
  SetupStageStatus,
  SetupState,
} from '../../data/setupData';

interface SetupDirectoryPageProps {
  setup: SetupState;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onChooseSource: (source: DirectorySourceId) => void;
  onTestConnection: () => void;
  onSyncNow: () => void;
  /** "Map roles and scope": approves Directory after the first sync and opens Roles and scope. */
  onMapRoles: () => void;
}

export const SetupDirectoryPage: React.FC<SetupDirectoryPageProps> = ({
  setup,
  statusOf,
  onChooseSource,
  onTestConnection,
  onSyncNow,
  onMapRoles,
}) => {
  const { source, connectionTest, syncCount } = setup.directory;
  const chosen = DIRECTORY_SOURCES.find((s) => s.id === source) ?? DIRECTORY_SOURCES[0];
  const simulated = source === 'directory-groups';
  const synced = syncCount > 0;
  const testPassed = connectionTest === 'passed';
  const result = DIRECTORY_SYNC_RESULT;
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Opening the stage moves focus to its heading, so keyboard and screen-reader users land here.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const connectedBy = PEOPLE.find((p) => p.id === DIRECTORY_CONNECTION.connectedById);

  const figures = [
    { value: result.peopleFound, label: 'people found' },
    { value: result.groupsFound, label: 'groups found' },
    { value: result.peopleWithAccess, label: 'people with access' },
    { value: result.passwordsStored, label: 'passwords stored' },
  ];

  const facts: { label: string; value: string }[] = [
    { label: 'Sign-in', value: DIRECTORY_CONNECTION.signIn },
    { label: 'Passwords', value: DIRECTORY_CONNECTION.passwords },
    { label: 'Reads', value: DIRECTORY_CONNECTION.reads },
    { label: 'Sync', value: DIRECTORY_CONNECTION.sync },
    ...(!testPassed
      ? [{ label: 'Status', value: DIRECTORY_CONNECTION.notConnected }]
      : connectedBy
      ? [
          {
            label: 'Connected by',
            value: `${connectedBy.name} (${connectedBy.role}) · ${DIRECTORY_CONNECTION.connectedAt}`,
          },
        ]
      : []),
  ];

  const buttonBase = 'px-3.5 py-2 text-[13.5px] font-semibold whitespace-nowrap';

  return (
    <div className="max-w-[1180px]">
      <TourCaption
        stage={SETUP_TOUR_CAPTIONS.directory.stage}
        of={SETUP_TOUR_STAGE_COUNT}
        text={SETUP_TOUR_CAPTIONS.directory.text}
      />
      <StageRibbon statusOf={statusOf} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-[34px] leading-tight focus:outline-none"
          style={{ color: 'var(--wc-ink)' }}
        >
          Connect the directory
        </h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onTestConnection}
            disabled={!simulated}
            aria-describedby={simulated ? undefined : 'setup-directory-why'}
            className={`wc-btn-secondary ${buttonBase} ${simulated ? 'cursor-pointer' : ''}`}
          >
            Test connection
          </button>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={!simulated}
            aria-describedby={simulated ? undefined : 'setup-directory-why'}
            className={`wc-btn-primary ${buttonBase} ${simulated ? 'cursor-pointer' : ''}`}
          >
            Sync now
          </button>
        </div>
      </div>
      {!simulated && (
        <p id="setup-directory-why" className="mt-1.5 text-[13px] text-right" style={{ color: 'var(--wc-muted)' }}>
          This demo simulates Microsoft Entra ID only. Choose Directory groups to test or sync.
        </p>
      )}

      <div
        className={`mt-[18px] grid gap-5 items-start ${simulated ? 'xl:grid-cols-[minmax(0,1fr)_372px]' : ''}`}
      >
        <div className="grid gap-5 min-w-0">
          <section data-tour="tour-setup-directory-source" className="wc-card wc-card-pad">
            <fieldset>
              <legend className="wc-card-title">Where do roles come from at Norvik?</legend>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {DIRECTORY_SOURCES.map((option) => {
                  const selected = option.id === source;
                  return (
                    <label
                      key={option.id}
                      className="block rounded-[10px] px-3.5 py-3 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--wc-primary)]"
                      style={{
                        border: selected
                          ? '1.5px solid var(--wc-primary)'
                          : '1px solid var(--wc-line-strong)',
                        backgroundColor: selected ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
                      }}
                    >
                      <input
                        type="radio"
                        name="setup-directory-source"
                        value={option.id}
                        checked={selected}
                        onChange={() => onChooseSource(option.id)}
                        className="sr-only"
                      />
                      <span className="flex items-center justify-between gap-2">
                        <b className="font-semibold text-[14.5px]" style={{ color: 'var(--wc-ink)' }}>
                          {option.label}
                        </b>
                        {selected && <span className="wc-chip wc-chip-primary">Chosen</span>}
                      </span>
                      <span className="block mt-1 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                        {option.description}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <p className="mt-3 text-[13px]" aria-live="polite" style={{ color: 'var(--wc-ink)' }}>
              {chosen.explanation}
            </p>
          </section>

          {!simulated ? null : synced ? (
            <section data-tour="tour-setup-sync-result" className="wc-card wc-card-pad" style={{ borderColor: 'var(--wc-ok)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="wc-card-title">First sync finished at {result.finishedAt}</h3>
                <span className="wc-chip wc-chip-ok">
                  <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full bg-current" />
                  Connection test passed
                </span>
              </div>
              <div className="mt-3.5 grid gap-3.5 grid-cols-2 md:grid-cols-4">
                {figures.map((f) => (
                  <div
                    key={f.label}
                    className="rounded-[10px] px-3.5 py-3"
                    style={{ border: '1px solid var(--wc-line)' }}
                  >
                    <div className="wc-figure text-[28px] leading-none">{f.value}</div>
                    <div className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                      {f.label}
                    </div>
                  </div>
                ))}
              </div>
              {syncCount > 1 && (
                <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                  Synced again at {directorySyncTime(syncCount)}: {directoryRepeatSyncNote(syncCount)}.
                </p>
              )}
              <p
                className="mt-3.5 px-3 py-2.5 rounded-[9px] text-[13px]"
                style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
              >
                <b className="font-semibold">A sync gives nobody access.</b> The next stage matches
                groups to roles. Role owners then confirm the people.
              </p>
            </section>
          ) : (
            testPassed && (
              <section className="wc-card wc-card-pad" role="status">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="wc-card-title">{DIRECTORY_CONNECTION.name} answered</h3>
                  <span className="wc-chip wc-chip-ok">
                    <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full bg-current" />
                    Connection test passed
                  </span>
                </div>
                <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                  Nothing is read until the first sync.
                </p>
              </section>
            )
          )}
        </div>

        {simulated && (
          <div className="grid gap-4">
            <section className="wc-card wc-card-pad">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="wc-card-title">{DIRECTORY_CONNECTION.name}</h3>
                <span className="wc-chip wc-chip-neutral">Simulated for the demo</span>
              </div>
              <dl className="mt-3 grid grid-cols-[118px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
                {facts.map((f) => (
                  <React.Fragment key={f.label}>
                    <dt style={{ color: 'var(--wc-muted)' }}>{f.label}</dt>
                    <dd>{f.value}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </section>

            <section className="wc-card-next wc-card-pad">
              <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
                Suggested next step
              </div>
              <p className="font-display text-[20px] leading-tight mt-2" style={{ color: 'var(--wc-ink)' }}>
                {synced
                  ? `Match the ${result.groupsFound} groups to console roles`
                  : testPassed
                  ? 'Run the first sync'
                  : 'Test the connection, then run the first sync'}
              </p>
              {synced && (
                <button
                  type="button"
                  onClick={onMapRoles}
                  className="mt-3.5 wc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {statusOf('directory') === 'done' ? 'Open Roles and scope' : 'Map roles and scope'}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
