import React, { createContext, useContext, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { describeAccess } from '../../access/describe';
import { joinAnd } from '../../access/wording';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  decisionText,
  findSetupStage,
  isRoleGap,
  personName,
  setupRoleHolders,
  setupExceptionHoldingOf,
  roleMapColumns,
  roleMapColumnShown,
  roleMapGaps,
  setupRoleGapText,
  roleMapStages,
  RoleMapColumn,
  RoleMapStage,
  RoleMapStep,
  SETUP_FIRST_LIVE_STAGE_NAME,
  SetupState,
  catalogueIdNamed,
  workspaceEmployeeState,
  catalogueEntry,
  lateConnectionRefusal,
  setupRoleHolderIds,
  systemsLeftOut,
  SYSTEMS_LEFT_OUT_TITLE,
  connectableSystem,
} from '../../data/setupData';
import { ROUTE_PATHS } from '../../data/mockData';
import { focusConnectAnotherSystem } from './ConnectAnotherSystem';
import { sampleSetupReplay } from '../../workspace/replay';
import type { RoleId } from '../../types/access';
import { ChipDot } from './SetupStageHeader';

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ color: 'var(--wc-muted)' }}>{children}</span>
);

const NoHolderChip: React.FC = () => (
  <span className="wc-chip wc-chip-bad whitespace-nowrap">
    <ChipDot />
    No holder
  </span>
);

const NoRoleChip: React.FC = () => (
  <span className="wc-chip wc-chip-bad whitespace-nowrap">
    <ChipDot />
    No role
  </span>
);

function stageNumberOf(column: RoleMapColumn): number {
  return findSetupStage(column.stageId)?.number ?? 0;
}

/** "Filled after stage 6" for a column that is not filled yet. */
function laterText(column: RoleMapColumn): string {
  const stage = findSetupStage(column.stageId);
  return stage ? `Filled in ${stage.name}, stage ${stage.number}` : 'Filled later';
}

const ColumnChip: React.FC<{ column: RoleMapColumn }> = ({ column }) => {
  const tone = column.state === 'filled' ? 'wc-chip-ok' : column.state === 'in-progress' ? 'wc-chip-amber' : 'wc-chip-neutral';
  const suffix = column.state === 'in-progress' ? ', in progress' : column.state === 'later' ? ', not yet' : '';
  return (
    <span className={`wc-chip ${tone}`}>
      <ChipDot />
      {column.label} · stage {stageNumberOf(column)}
      {suffix}
    </span>
  );
};

/** Holders of a role, by name: a person appears only as the holder of a role. */
const RoleHolders: React.FC<{ setup: SetupState; roleId: RoleId; peopleShown: boolean }> = ({ setup, roleId, peopleShown }) => {
  if (isRoleGap(setup, roleId)) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <NoHolderChip />
        <span>{roleName(roleId)}</span>
      </div>
    );
  }
  if (!peopleShown) {
    return (
      <div>
        <Muted>{roleName(roleId)}</Muted>
      </div>
    );
  }
  // K15: the holders the mapping and the role owners gave the role, personas or not.
  const holders = setupRoleHolders(setup, roleId);
  const exceptionOf = (key: string, personId: string | null) => setupExceptionHoldingOf(setup, roleId, key) ?? (personId ? setupExceptionHoldingOf(setup, roleId, personId) : null);
  return (
    <div>
      <Muted>{roleName(roleId)}: </Muted>
      {holders.map((h, i) => {
        const assignment = h.personId && !setup.running ? describeAccess({ id: h.personId }).assignments.find((a) => a.roleId === roleId) : undefined;
        return (
          <React.Fragment key={h.key}>
            {i > 0 && ', '}
            <span title={assignment?.scopeSentence}>{h.personId ? personName(h.personId) : h.name}</span>
            {exceptionOf(h.key, h.personId) && ' '}
            {exceptionOf(h.key, h.personId) && (
              <span className="wc-chip wc-chip-amber" title={exceptionOf(h.key, h.personId)?.line}>
                exception · {exceptionOf(h.key, h.personId)?.reason}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

/** QA connectors-fix2 item 1: the chip reads the active workspace's assignments and readiness, never the seeded roster. */
const DigitalEmployeeChip: React.FC<{ de: NonNullable<RoleMapStep['digitalEmployee']>; setup: SetupState }> = ({ de, setup }) => {
  const viewerId = useContext(RoleMapViewer);
  const id = catalogueIdNamed(de.name);
  // The sample is the default set-up replayed (Kiran 11.3); a new organisation reads its own set-up.
  const ws = setup.running ? setup : sampleSetupReplay().state;
  const state = id ? workspaceEmployeeState(ws, id) : { live: false, label: 'Designed, not assigned' };
  const chip = (
    <span className={`wc-chip ${state.live ? 'wc-chip-primary' : 'wc-chip-neutral'}`}>
      {de.name}, under {de.roleId ? roleName(de.roleId) : 'no role'} · {state.live ? 'live' : lowerFirst(state.label)}
    </span>
  );
  // QA PR16 2d, Iris 9 Dec point 7: not ready for a system left out at set-up: a link to "Systems
  // left out at set-up" for a person who may use it, and who can for everyone else.
  const later = setup.running && setup.systems.sentIds && id ? systemsLeftOut(setup).map((r) => r.id) : [];
  const needed = id ? later.filter((sys) => (catalogueEntry(id)?.needsSystemIds ?? []).some((n) => n === sys)) : [];
  if (state.live || needed.length === 0) return chip;
  const mayConnect = viewerId !== null && needed.every((sys) => lateConnectionRefusal(setup, viewerId, sys) === null);
  const names = joinAnd(needed.map((sys) => connectableSystem(sys).system.name));
  if (mayConnect) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {chip}
        <a href={ROUTE_PATHS.integrations} onClick={() => focusConnectAnotherSystem()} className="text-[13px] font-semibold underline" style={{ color: 'var(--wc-primary)' }}>
          Propose connecting {names} in Integrations
        </a>
      </span>
    );
  }
  const admins = setupRoleHolderIds(setup, 'admin').map(personName);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {chip}
      <span className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
        {admins.length ? `${joinAnd(admins)} (Admin) can propose connecting ${names}` : `The Admin can propose connecting ${names}`} in Integrations, under &quot;{SYSTEMS_LEFT_OUT_TITLE}&quot;.
      </span>
    </span>
  );
};

/** The person looking at the role map, for links only they may use. */
const RoleMapViewer = createContext<string | null>(null);

const cell = 'px-3 xl:px-4 py-3 align-top text-[13px]';

const StepRows: React.FC<{ stage: RoleMapStage; processShown: boolean; desShown: boolean; setup: SetupState }> = ({
  stage,
  processShown,
  desShown,
  setup,
}) => {
  let ongoingHeadingShown = false;
  return (
    <>
      {stage.steps.map((step) => {
        const heading = step.ongoing && !ongoingHeadingShown;
        if (heading) ongoingHeadingShown = true;
        return (
          <React.Fragment key={step.id}>
            {heading && (
              <tr style={{ backgroundColor: 'var(--wc-surface-subtle)' }}>
                <td colSpan={5} className="px-4 pl-8 pt-2.5 pb-1 wc-label">
                  Ongoing: upkeep of active suppliers, not on the path of a purchase
                </td>
              </tr>
            )}
            <tr style={{ backgroundColor: 'var(--wc-surface-subtle)', borderTop: '1px solid var(--wc-line)' }}>
              <th scope="row" className={`${cell} pl-8 text-left font-normal`}>
                <span className="tabular-nums font-semibold">{step.code}</span> {step.title}
              </th>
              <td className={cell}>
                {!processShown ? null : step.workRoleId ? roleName(step.workRoleId) : <Muted>{step.workLabel}, not a role</Muted>}
              </td>
              <td className={cell}>
                {processShown &&
                  step.decisions.map((d, i) => (
                    <div key={i}>
                      {roleName(d.roleId)}: {decisionText(d)}
                    </div>
                  ))}
              </td>
              <td className={cell} />
              <td className={cell}>{desShown && step.digitalEmployee && <DigitalEmployeeChip de={step.digitalEmployee} setup={setup} />}</td>
            </tr>
          </React.Fragment>
        );
      })}
    </>
  );
};

/**
 * The role map (Iris UI-11, orm): one row per stage of the process flow, expandable to steps.
 * Every column is read from data: stages and steps from the flow data, roles and authority from
 * the access data, holders from the role assignments. Rows name roles, never people.
 */
export const RoleMap: React.FC<{ setup: SetupState; personId?: string }> = ({ setup, personId }) => {
  const [open, setOpen] = useState<number[]>([]);
  const stages = roleMapStages();
  const columns = roleMapColumns(setup);
  const column = (id: RoleMapColumn['id']) => columns.find((c) => c.id === id)!;
  const processShown = roleMapColumnShown(setup, 'process');
  const peopleShown = roleMapColumnShown(setup, 'people');
  const desShown = roleMapColumnShown(setup, 'digital-employees');
  const gaps = roleMapGaps(setup);

  const toggle = (index: number) =>
    setOpen((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]));

  return (
    <RoleMapViewer.Provider value={personId ?? null}>
    <section aria-labelledby="role-map-title">
      {/* The onboarding tour returns here after stages 2, 5, 6 and 7: the chips say which columns are filled. */}
      <div data-tour="tour-setup-role-map" className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="role-map-title" className="wc-card-title">
          Role map
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {columns.map((c) => (
            <ColumnChip key={c.id} column={c} />
          ))}
          {gaps.length > 0 && (
            <span className="wc-chip wc-chip-bad">
              <ChipDot />
              {gaps.length} {gaps.length === 1 ? 'gap' : 'gaps'}
            </span>
          )}
          {gaps.length > 0 && setup.running && (
            <span className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {setupRoleGapText(setup)}
            </span>
          )}
        </div>
      </div>

      <div className="wc-card overflow-hidden mt-3">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[700px]">
            <thead>
              <tr className="wc-label text-left">
                <th scope="col" className="font-semibold px-4 py-2.5 w-[19%]">Stage</th>
                <th scope="col" className="font-semibold px-4 py-2.5 w-[18%]">Role that does the work</th>
                <th scope="col" className="font-semibold px-4 py-2.5 w-[24%]">Role that decides</th>
                <th scope="col" className="font-semibold px-4 py-2.5 w-[20%]">People holding the role</th>
                <th scope="col" className="font-semibold px-4 py-2.5">Digital employee, under that role</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((stage) => {
                const expanded = open.includes(stage.index);
                const goesLiveFirst = stage.name === SETUP_FIRST_LIVE_STAGE_NAME;
                return (
                  <React.Fragment key={stage.index}>
                    <tr
                      style={
                        goesLiveFirst
                          ? { borderTop: '1px solid var(--wc-line)', backgroundColor: 'var(--wc-primary-soft)', boxShadow: 'inset 3px 0 0 var(--wc-primary)' }
                          : { borderTop: '1px solid var(--wc-line)' }
                      }
                    >
                      <th scope="row" className={`${cell} text-left`}>
                        <div className="text-[14px] font-semibold">
                          {stage.index} {stage.name}
                        </div>
                        {goesLiveFirst && (
                          <div className="mt-1">
                            <span className="wc-chip wc-chip-primary">Goes live first</span>
                          </div>
                        )}
                        {stage.branchNote && (
                          <div className="mt-1 text-[12px]" style={{ color: 'var(--wc-muted)' }}>
                            Branch: {stage.branchNote.charAt(0).toLowerCase() + stage.branchNote.slice(1)}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => toggle(stage.index)}
                          aria-expanded={expanded}
                          className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold cursor-pointer"
                          style={{ color: 'var(--wc-primary)' }}
                        >
                          {expanded ? 'Hide steps' : 'Show steps'}
                          <span className="sr-only"> of {stage.name}</span>
                          {expanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                        </button>
                      </th>
                      <td className={cell}>
                        {!processShown ? (
                          <Muted>{laterText(column('process'))}</Muted>
                        ) : stage.workRoleIds.length === 0 ? (
                          <NoRoleChip />
                        ) : (
                          stage.workRoleIds.map((id) => <div key={id}>{roleName(id)}</div>)
                        )}
                      </td>
                      <td className={cell}>
                        {!processShown ? (
                          <Muted>{laterText(column('process'))}</Muted>
                        ) : stage.deciders.length === 0 ? (
                          <Muted>No decision in this stage</Muted>
                        ) : (
                          stage.deciders.map((d) => (
                            <div key={d.roleId}>
                              {roleName(d.roleId)}: {joinAnd(d.what)}
                            </div>
                          ))
                        )}
                      </td>
                      <td className={cell}>
                        <div className="grid gap-1.5">
                          {stage.roleIds.map((id) => (
                            <RoleHolders setup={setup} key={id} roleId={id} peopleShown={peopleShown} />
                          ))}
                          {!peopleShown && stage.roleIds.some((id) => !isRoleGap(setup, id)) && (
                            <div className="text-[12px]" style={{ color: 'var(--wc-muted)' }}>
                              Holders: {lowerFirst(laterText(column('people')))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className={cell}>
                        {!desShown ? (
                          <Muted>{laterText(column('digital-employees'))}</Muted>
                        ) : stage.digitalEmployees.length === 0 ? (
                          <Muted>None</Muted>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {stage.digitalEmployees.map((de) => (
                              <DigitalEmployeeChip key={de.name} de={de} setup={setup} />
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                    {expanded && <StepRows stage={stage} processShown={processShown} desShown={desShown} setup={setup} />}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-3 text-[13px]" style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}>
          {gaps.length > 0 &&
            `${gaps.length === 1 ? 'One role has' : `${gaps.length} roles have`} no holder yet: ${joinAnd(gaps.map(roleName))}. `}
          A person appears only as the holder of a role, and every step and digital employee maps to a role, never to a
          person. {SETUP_FIRST_LIVE_STAGE_NAME} is highlighted because it goes live first.
        </p>
      </div>
    </section>
    </RoleMapViewer.Provider>
  );
};
