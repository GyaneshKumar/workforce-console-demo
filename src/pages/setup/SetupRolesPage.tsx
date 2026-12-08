import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { ROLES_BY_ID } from '../../data/access/roles';
import { joinAnd } from '../../access/wording';
import {
  choiceOf,
  GROUP_ROLE_IDS,
  SCOPE_FROM_OPTIONS,
  scopeFromLabel,
  suggestedScopeFrom,
  type MappingConflict,
  type ReadPerson,
} from '../../access/groupMapping';
import { NORVIK_DIRECTORY, type DirectoryGroupKind } from '../../data/setup/norvikDirectory';
import {
  applySuggestedRoles,
  approveMapping,
  approveMappingRefusal,
  conflictChoiceRefusal,
  conflictDeciderId,
  conflictOutcomes,
  ConflictOutcomeId,
  decideConflict,
  foundGroups,
  keepSuggestedGroups,
  keptGroups,
  leaveOutPerson,
  mappingApproverId,
  mappingEditRefusal,
  mappingSummary,
  onIamPath,
  ownerAndCoverText,
  personName,
  readChosenGroups,
  readPeopleRefusal,
  restorePerson,
  ROLES_STEP_LABELS,
  RolesStep,
  roleOwnerAndCover,
  sendConflictToDecider,
  sendMappingForApproval,
  sendMappingRefusal,
  setGroupKeep,
  setGroupScope,
  setRolesStep,
  settledConflicts,
  SETUP_GROUP_SUGGESTIONS,
  setupMapping,
  setupMappedRoleIds,
  setupOwnerRoleIds,
  setupPersonWithLabel,
  suggestedGroupIds,
  translateGroup,
  type GroupRoleChoice,
  type ScopeFrom,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
} from '../../data/setupData';
import type { RoleId } from '../../types/access';

interface SetupRolesPageProps {
  setup: SetupState;
  /** The person signed in. */
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
  /** A draft change that writes nothing to the log: keep or leave out, a translation, the step on screen. */
  onUpdate: (change: (s: SetupState) => SetupState) => void;
}

const SELECT =
  'wc-control px-2.5 py-1.5 text-[13px] bg-[var(--wc-card)] focus:outline-2 focus:outline-offset-1 focus:outline-[var(--wc-primary)] disabled:bg-[var(--wc-ground)] disabled:text-[var(--wc-muted)]';
const selectStyle = (highlight: boolean): React.CSSProperties => ({
  border: `1px solid ${highlight ? 'var(--wc-accent)' : 'var(--wc-line-strong)'}`,
  color: 'var(--wc-ink)',
});

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
const PAGE = 40;

/* ---------- Shared pieces ---------- */

const StepDot: React.FC<{ state: 'done' | 'current' | 'later'; n: number }> = ({ state, n }) => (
  <span
    aria-hidden="true"
    className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[12px] font-semibold shrink-0"
    style={
      state === 'done'
        ? {
            backgroundColor: 'var(--wc-primary)',
            color: 'var(--wc-on-primary, #fff)',
          }
        : state === 'current'
          ? {
              backgroundColor: 'var(--wc-accent)',
              color: 'var(--wc-on-primary, #fff)',
            }
          : {
              border: '2px solid var(--wc-line-strong)',
              color: 'var(--wc-muted)',
            }
    }
  >
    {state === 'done' ? <Check size={13} /> : n}
  </span>
);

/** The three steps of stage 2; a step opens once the one before it has a result. */
const StepStrip: React.FC<{
  step: RolesStep;
  reachable: (s: RolesStep) => boolean;
  onGo: (s: RolesStep) => void;
}> = ({ step, reachable, onGo }) => {
  const order: RolesStep[] = ['choose', 'people', 'translate'];
  const at = order.indexOf(step);
  return (
    <nav aria-label="Steps of Roles and scope" className="mt-3.5 flex flex-wrap items-center gap-x-6 gap-y-2">
      {order.map((s, i) => {
        const state = i < at ? 'done' : i === at ? 'current' : 'later';
        const can = reachable(s) && s !== step;
        return (
          <button
            key={s}
            type="button"
            onClick={() => can && onGo(s)}
            disabled={!can}
            aria-current={s === step ? 'step' : undefined}
            className={`inline-flex items-center gap-2 text-[14px] font-semibold rounded-[8px] ${can ? 'cursor-pointer hover:underline' : ''}`}
            style={{
              color: state === 'later' ? 'var(--wc-muted)' : 'var(--wc-ink)',
            }}
          >
            <StepDot state={state} n={i + 1} />
            {ROLES_STEP_LABELS[s]}
          </button>
        );
      })}
    </nav>
  );
};

/** Keep or Leave out, as two pressed buttons. */
const KeepToggle: React.FC<{
  name: string;
  keep: boolean;
  disabled: boolean;
  onChange: (keep: boolean) => void;
}> = ({ name, keep, disabled, onChange }) => {
  const seg = (on: boolean, pressedStyle: React.CSSProperties) => (on ? pressedStyle : { color: 'var(--wc-muted)' });
  return (
    <span
      role="group"
      aria-label={`${name}: keep or leave out`}
      className="inline-flex whitespace-nowrap overflow-hidden rounded-[8px] text-[12.5px] font-semibold"
      style={{ border: '1px solid var(--wc-line-strong)' }}
    >
      <button
        type="button"
        aria-pressed={keep}
        disabled={disabled}
        onClick={() => onChange(true)}
        className={`px-2.5 py-1 ${disabled ? '' : 'cursor-pointer'}`}
        style={seg(keep, {
          backgroundColor: 'var(--wc-primary)',
          color: 'var(--wc-on-primary, #fff)',
        })}
      >
        Keep
      </button>
      <button
        type="button"
        aria-pressed={!keep}
        disabled={disabled}
        onClick={() => onChange(false)}
        className={`px-2.5 py-1 ${disabled ? '' : 'cursor-pointer'}`}
        style={seg(!keep, {
          backgroundColor: 'var(--wc-ink)',
          color: 'var(--wc-card)',
        })}
      >
        Leave out
      </button>
    </span>
  );
};

const Card: React.FC<{
  title: string;
  count?: number;
  tone?: 'amber' | 'bad' | 'neutral';
  children: React.ReactNode;
  next?: boolean;
}> = ({ title, count, tone = 'neutral', children, next }) => (
  <section className={next ? 'wc-card-next wc-card-pad' : 'wc-card wc-card-pad'}>
    <div className="flex items-start justify-between gap-2">
      <h3 className="wc-card-title">{title}</h3>
      {count !== undefined && (
        <span className={`wc-chip ${count === 0 ? 'wc-chip-ok' : tone === 'bad' ? 'wc-chip-bad' : tone === 'amber' ? 'wc-chip-amber' : 'wc-chip-neutral'}`}>
          {count}
        </span>
      )}
    </div>
    <div className="mt-2 text-[13px]">{children}</div>
  </section>
);

/* ---------- Step 1: choose groups ---------- */

type GroupFilter = 'suggested-kept' | 'all' | 'kept' | 'left-out' | DirectoryGroupKind;
const FILTERS: { id: GroupFilter; label: string }[] = [
  { id: 'suggested-kept', label: 'Suggested and kept' },
  { id: 'all', label: 'All groups' },
  { id: 'kept', label: 'Kept' },
  { id: 'left-out', label: 'Left out' },
  { id: 'security', label: 'Security groups' },
  { id: 'mail', label: 'Mail lists' },
  { id: 'door', label: 'Door access' },
  { id: 'licence', label: 'Licences' },
  { id: 'project', label: 'Project teams' },
  { id: 'external', label: 'Not Norvik staff' },
];

const ChooseGroups: React.FC<{
  setup: SetupState;
  personId: string;
  editRefusal: string | null;
  onStep: (s: SetupStep) => void;
  onUpdate: SetupRolesPageProps['onUpdate'];
}> = ({ setup, personId, editRefusal, onStep, onUpdate }) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<GroupFilter>('suggested-kept');
  const [shown, setShown] = useState(PAGE);
  const groups = foundGroups(setup);
  const kept = keptGroups(setup);
  const suggested = suggestedGroupIds(setup);
  const q = search.trim().toLowerCase();
  const rows = groups.filter((g) => {
    const c = choiceOf(setup.groups, g.id);
    // A search reaches every group, so a group the console does not suggest can be found.
    const passes =
      filter === 'suggested-kept'
        ? q !== '' || c.keep || Boolean(SETUP_GROUP_SUGGESTIONS[g.id])
        : filter === 'all'
          ? true
          : filter === 'kept'
            ? c.keep
            : filter === 'left-out'
              ? !c.keep
              : g.kind === filter;
    return passes && (q === '' || g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q));
  });
  const readWhy = readPeopleRefusal(setup, personId);
  const alreadyRead = setup.roles.readGroupIds !== null;
  const unsuggestedKept = suggested.filter((id) => !choiceOf(setup.groups, id).keep).length;

  return (
    <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
      <section data-tour="tour-setup-groups" className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-groups-title">
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="setup-groups-title" className="wc-card-title">
              {groups.length} groups in Norvik's directory
            </h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              Only names and member counts have been read. Every group starts as "Leave out".
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="setup-group-search">
              Search groups
            </label>
            <input
              id="setup-group-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShown(PAGE);
              }}
              placeholder="Search groups"
              className={`${SELECT} w-[180px]`}
              style={selectStyle(false)}
            />
            <label className="sr-only" htmlFor="setup-group-filter">
              Show
            </label>
            <select
              id="setup-group-filter"
              value={filter}
              onChange={(e) => {
                setFilter(FILTERS.find((f) => f.id === e.target.value)?.id ?? 'suggested-kept');
                setShown(PAGE);
              }}
              className={SELECT}
              style={selectStyle(false)}
            >
              {FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {q && filter === 'suggested-kept' && (
          <p className="px-5 pb-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            Searching all {groups.length} groups.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="wc-label text-left" style={{ borderBottom: '1px solid var(--wc-line)' }}>
                <th scope="col" className="font-semibold px-5 py-2.5">
                  Group
                </th>
                <th scope="col" className="font-semibold px-3 py-2.5 text-right">
                  Members
                </th>
                <th scope="col" className="font-semibold px-3 py-2.5">
                  Why
                </th>
                <th scope="col" className="px-5 py-2.5">
                  <span className="sr-only">Keep or leave out</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((g) => {
                const c = setup.groups[g.id];
                const keep = Boolean(c?.keep);
                const s = SETUP_GROUP_SUGGESTIONS[g.id];
                const why = s
                  ? keep
                    ? s.caution
                      ? {
                          tone: 'accent',
                          text: `Suggested as ${roleName(s.roleId)} · ${s.caution}`,
                        }
                      : { tone: 'plain', text: `Suggested · ${s.why}` }
                    : c
                      ? {
                          tone: 'accent',
                          text: `Was suggested · you left it out${s.caution ? `: ${s.caution.replace(/^check: /, '')}` : ''}`,
                        }
                      : {
                          tone: 'plain',
                          text: `Suggested as ${roleName(s.roleId)} · ${s.why}${s.caution ? ` · ${s.caution}` : ''}`,
                        }
                  : keep
                    ? { tone: 'primary', text: 'Not suggested · kept by you' }
                    : null;
                return (
                  <tr
                    key={g.id}
                    style={{
                      borderTop: '1px solid var(--wc-line)',
                      color: keep ? undefined : 'var(--wc-muted)',
                    }}
                  >
                    <th scope="row" className="px-5 py-2.5 text-left align-top">
                      <span className={`block ${keep ? 'font-semibold' : 'font-medium'}`} style={{ color: keep ? 'var(--wc-ink)' : undefined }}>
                        {g.name}
                      </span>
                      <span className="block font-normal text-[12.5px]" style={{ color: 'var(--wc-muted)' }}>
                        {g.description}
                      </span>
                    </th>
                    <td className="px-3 py-2.5 text-right align-top tabular-nums">{g.memberCount.toLocaleString('en-US')}</td>
                    <td className="px-3 py-2.5 align-top">
                      {why && (
                        <span
                          style={{
                            color: why.tone === 'accent' ? 'var(--wc-accent-ink)' : why.tone === 'primary' ? 'var(--wc-primary)' : 'var(--wc-ink)',
                          }}
                        >
                          {why.text}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-right align-top">
                      <KeepToggle name={g.name} keep={keep} disabled={Boolean(editRefusal)} onChange={(k) => onUpdate((st) => setGroupKeep(st, g.id, k))} />
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-4" style={{ color: 'var(--wc-muted)' }}>
                    No group matches.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {rows.length > shown && (
          <div className="px-5 py-2.5" style={{ borderTop: '1px solid var(--wc-line)' }}>
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
              Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
            </button>
          </div>
        )}
        <div
          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{
            borderTop: '1px solid var(--wc-line)',
            backgroundColor: 'var(--wc-ground)',
          }}
        >
          <p className="text-[13px]">
            <b className="font-semibold">
              {kept.length} kept, {groups.length - kept.length} left out.
            </b>{' '}
            <span style={{ color: 'var(--wc-muted)' }}>The console never reads the members of a group you leave out.</span>
          </p>
          <button
            type="button"
            data-tour="tour-setup-read-people"
            disabled={Boolean(readWhy)}
            aria-describedby={readWhy ? 'setup-read-why' : undefined}
            onClick={() => onStep(readChosenGroups(setup, personId))}
            className={`${readWhy ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
          >
            {alreadyRead ? `Read the people again, ${kept.length} groups` : `Read the people in ${kept.length} ${kept.length === 1 ? 'group' : 'groups'}`}
          </button>
        </div>
        {readWhy && (
          <p
            id="setup-read-why"
            className="px-5 pb-3 text-[13px] text-right"
            style={{
              color: 'var(--wc-muted)',
              backgroundColor: 'var(--wc-ground)',
            }}
          >
            {readWhy}
          </p>
        )}
      </section>

      <div className="grid gap-4 min-w-0">
        <Card title="How suggestions are made">
          <p style={{ color: 'var(--wc-muted)' }}>
            From the group's name and its members' job titles. A suggestion can be wrong: a mail list or a supplier group can carry a finance name. You decide
            each one.
          </p>
          <button
            type="button"
            disabled={Boolean(editRefusal) || unsuggestedKept === 0}
            onClick={() => onUpdate(keepSuggestedGroups)}
            className={`mt-3 ${editRefusal || unsuggestedKept === 0 ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON}`}
          >
            {unsuggestedKept === 0 ? 'Every suggested group is kept' : `Keep the ${suggested.length} suggested groups`}
          </button>
        </Card>
        <Card title="Changing this later">
          <p style={{ color: 'var(--wc-muted)' }}>
            A kept group can be dropped and a left-out group added at any time. Before go-live the sponsor approves the change; after go-live the owner of the
            affected role does.
          </p>
        </Card>
      </div>
    </div>
  );
};

/* ---------- Step 2: see the people ---------- */

const SeePeople: React.FC<{
  setup: SetupState;
  personId: string;
  editRefusal: string | null;
  onStep: (s: SetupStep) => void;
  onUpdate: SetupRolesPageProps['onUpdate'];
}> = ({ setup, personId, editRefusal, onStep, onUpdate }) => {
  const mapping = setupMapping(setup);
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const q = search.trim().toLowerCase();
  const rows = mapping.people.filter((p) => q === '' || `${p.name} ${p.jobTitle} ${p.department}`.toLowerCase().includes(q));
  const managerName = (p: ReadPerson) => (p.managerKey ? (NORVIK_DIRECTORY.person(p.managerKey)?.name ?? '') : '');
  const left = mapping.leftOutPeople.length;
  return (
    <section data-tour="tour-setup-people" className="mt-[18px] wc-card overflow-hidden min-w-0" aria-labelledby="setup-people-title">
      <div className="px-5 pt-4 pb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="setup-people-title" className="wc-card-title">
            {mapping.people.length} people in {mapping.groupIds.length} kept groups
          </h2>
          <p className="mt-0.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            Read for the kept groups only. A person in several kept groups is listed once. Leaving a person out keeps them out of every later stage; they stay
            in the directory.
          </p>
        </div>
        <div>
          <label className="sr-only" htmlFor="setup-people-search">
            Search people
          </label>
          <input
            id="setup-people-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search people"
            className={`${SELECT} w-[200px]`}
            style={selectStyle(false)}
          />
        </div>
      </div>
      {mapping.unreadGroupIds.length > 0 && (
        <p
          className="mx-5 mb-3 px-3 py-2.5 rounded-[9px] text-[13px]"
          style={{
            backgroundColor: 'var(--wc-accent-soft)',
            color: 'var(--wc-accent-ink)',
          }}
        >
          {joinAnd(mapping.unreadGroupIds)} {mapping.unreadGroupIds.length === 1 ? 'was' : 'were'} kept after the people were read. Read the people again in
          Choose groups to include {mapping.unreadGroupIds.length === 1 ? 'it' : 'them'}.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="wc-label text-left" style={{ borderBottom: '1px solid var(--wc-line)' }}>
              <th scope="col" className="font-semibold px-5 py-2.5">
                Name
              </th>
              <th scope="col" className="font-semibold px-3 py-2.5">
                Job title
              </th>
              <th scope="col" className="font-semibold px-3 py-2.5">
                Manager
              </th>
              <th scope="col" className="font-semibold px-3 py-2.5">
                Category · entity
              </th>
              <th scope="col" className="font-semibold px-3 py-2.5">
                Kept groups
              </th>
              <th scope="col" className="px-5 py-2.5">
                <span className="sr-only">Leave out</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((p) => {
              const out = setup.roles.leftOut[p.key];
              return (
                <tr
                  key={p.key}
                  style={{
                    borderTop: '1px solid var(--wc-line)',
                    color: out !== undefined ? 'var(--wc-muted)' : undefined,
                  }}
                >
                  <th scope="row" className="px-5 py-2.5 text-left font-semibold align-top">
                    {p.name}
                    {out !== undefined && (
                      <span className="block font-normal text-[12.5px]" style={{ color: 'var(--wc-accent-ink)' }}>
                        Left out: {out}
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2.5 align-top">{p.jobTitle}</td>
                  <td className="px-3 py-2.5 align-top">{managerName(p)}</td>
                  <td className="px-3 py-2.5 align-top">{[p.category, p.entity].filter(Boolean).join(' · ')}</td>
                  <td className="px-3 py-2.5 align-top">{p.groupIds.join(', ')}</td>
                  <td className="px-5 py-2.5 align-top text-right">
                    {out !== undefined ? (
                      <button
                        type="button"
                        disabled={Boolean(editRefusal)}
                        onClick={() => onUpdate((st) => restorePerson(st, p.key))}
                        className={`${editRefusal ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap`}
                      >
                        Put back
                      </button>
                    ) : leaving === p.key ? (
                      <form
                        className="flex flex-wrap justify-end items-center gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const step = leaveOutPerson(setup, personId, p.key, reason);
                          if (step.ok) {
                            onStep(step);
                            setLeaving(null);
                            setReason('');
                          }
                        }}
                      >
                        <label className="sr-only" htmlFor={`leave-${p.key}`}>
                          Reason to leave {p.name} out
                        </label>
                        <input
                          id={`leave-${p.key}`}
                          autoFocus
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setLeaving(null);
                            }
                          }}
                          placeholder="Reason"
                          className={`${SELECT} w-[160px]`}
                          style={selectStyle(false)}
                        />
                        <button
                          type="submit"
                          disabled={!reason.trim()}
                          className={`${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap`}
                        >
                          Leave out
                        </button>
                        <button
                          type="button"
                          onClick={() => setLeaving(null)}
                          className="wc-btn-secondary px-2.5 py-1 text-[12.5px] font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(editRefusal)}
                        onClick={() => {
                          setLeaving(p.key);
                          setReason('');
                        }}
                        className={`${editRefusal ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap`}
                      >
                        Leave out of the console
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <div className="px-5 py-2.5" style={{ borderTop: '1px solid var(--wc-line)' }}>
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
            Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
          </button>
        </div>
      )}
      <div
        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          borderTop: '1px solid var(--wc-line)',
          backgroundColor: 'var(--wc-ground)',
        }}
      >
        <p className="text-[13px]">
          <b className="font-semibold">
            {mapping.people.length} people read, {left} left out.
          </b>{' '}
          <span style={{ color: 'var(--wc-muted)' }}>Nobody has access yet.</span>
        </p>
        <button
          type="button"
          onClick={() => onUpdate((st) => setRolesStep(st, 'translate'))}
          className={`wc-btn-primary cursor-pointer ${SETUP_BUTTON} inline-flex items-center gap-1.5`}
        >
          Translate to roles
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};

/* ---------- Step 3: translate to roles ---------- */

const ConflictCard: React.FC<{
  setup: SetupState;
  personId: string;
  conflict: MappingConflict;
  onStep: (s: SetupStep) => void;
}> = ({ setup, personId, conflict, onStep }) => {
  const [choice, setChoice] = useState<ConflictOutcomeId | null>(null);
  const [reason, setReason] = useState('');
  const outcomes = conflictOutcomes(conflict, setup);
  const decider = conflictDeciderId();
  const sent = Boolean(setup.roles.conflicts[conflict.key]?.sentToDecider);
  const choiceRefusal = conflictChoiceRefusal(setup, personId, conflict.key);
  const chosen = outcomes.find((o) => o.id === choice) ?? null;
  const reasonMissing = Boolean(chosen?.reasonRequired && !reason.trim());
  const canSend = mappingEditRefusal(setup, personId) === null;
  const [a, b] = conflict.roleIds;
  return (
    <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--wc-line)' }}>
      <p>
        <b className="font-semibold">{conflict.name}</b>, {conflict.jobTitle}, would hold {roleName(a)} and {roleName(b)} through {joinAnd(conflict.groupIds)}.
      </p>
      <p className="mt-1" style={{ color: 'var(--wc-bad)' }}>
        Refused by conflict rule {conflict.rule}: {conflict.reason}
      </p>
      <p className="mt-1" style={{ color: 'var(--wc-muted)' }}>
        Settle it by changing the mapping, by leaving the person out in See the people, or by sending the choice to the sponsor.
      </p>
      {!choiceRefusal ? (
        <fieldset className="mt-2.5">
          <legend className="sr-only">Outcome for {conflict.name}</legend>
          <div className="grid gap-2">
            {outcomes.map((o) => {
              const selected = choice === o.id;
              return (
                <label
                  key={o.id}
                  className="block rounded-[10px] px-3 py-2.5 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--wc-primary)]"
                  style={{
                    border: selected ? '1.5px solid var(--wc-primary)' : '1px solid var(--wc-line-strong)',
                    backgroundColor: selected ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
                  }}
                >
                  <input type="radio" name={`conflict-${conflict.key}`} value={o.id} checked={selected} onChange={() => setChoice(o.id)} className="sr-only" />
                  <b className="font-semibold block">{o.label}</b>
                  <span className="block mt-0.5" style={{ color: 'var(--wc-muted)' }}>
                    {o.effect}
                  </span>
                </label>
              );
            })}
          </div>
          <label htmlFor={`conflict-reason-${conflict.key}`} className="block mt-2.5 font-semibold">
            Reason {chosen?.reasonRequired ? '(required for the exception)' : '(optional)'}
          </label>
          <textarea
            id={`conflict-reason-${conflict.key}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-[8px] px-2.5 py-2 text-[13px]"
            style={{ border: '1px solid var(--wc-line-strong)' }}
          />
          <button
            type="button"
            disabled={!chosen || reasonMissing}
            onClick={() => chosen && onStep(decideConflict(setup, personId, conflict.key, chosen.id, reason))}
            className={`mt-2 ${chosen && !reasonMissing ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
          >
            {!chosen ? 'Choose an outcome to continue' : reasonMissing ? 'Give a reason to continue' : chosen.label}
          </button>
        </fieldset>
      ) : sent ? (
        <span className="mt-2 inline-flex wc-chip wc-chip-amber">
          <ChipDot />
          Waiting on {setupPersonWithLabel(setup, decider)}
        </span>
      ) : (
        canSend && (
          <button
            type="button"
            onClick={() => onStep(sendConflictToDecider(setup, personId, conflict.key))}
            className={`mt-2 wc-btn-secondary cursor-pointer ${SETUP_BUTTON}`}
          >
            Send the choice to {personName(decider)}
          </button>
        )
      )}
    </div>
  );
};

const RoleSelect: React.FC<{
  id: string;
  value: GroupRoleChoice;
  disabled: boolean;
  highlight: boolean;
  onChange: (v: GroupRoleChoice) => void;
  label: string;
}> = ({ id, value, disabled, highlight, onChange, label }) => (
  <>
    <label htmlFor={id} className="sr-only">
      {label}
    </label>
    <select
      id={id}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === 'people-only' ? 'people-only' : (GROUP_ROLE_IDS.find((r) => r === e.target.value) ?? null))}
      className={`${SELECT} w-full min-w-[170px]`}
      style={selectStyle(highlight)}
    >
      <option value="">Choose a role</option>
      {GROUP_ROLE_IDS.map((r) => (
        <option key={r} value={r}>
          {roleName(r)}
        </option>
      ))}
      <option value="people-only">People only, no role</option>
    </select>
  </>
);

const Translate: React.FC<{
  setup: SetupState;
  personId: string;
  editRefusal: string | null;
  onStep: (s: SetupStep) => void;
  onUpdate: SetupRolesPageProps['onUpdate'];
}> = ({ setup, personId, editRefusal, onStep, onUpdate }) => {
  const mapping = setupMapping(setup);
  const untranslatedWithSuggestion = mapping.untranslatedGroupIds.filter((id) => SETUP_GROUP_SUGGESTIONS[id]).length;
  const approverName = personName(mappingApproverId());
  const owners = setupOwnerRoleIds().filter((r) => mapping.proposals.some((h) => h.roleId === r && !h.dropped));
  const settled = settledConflicts(setup);
  return (
    <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_360px]">
      <section data-tour="tour-setup-roles-table" className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-translate-title">
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="setup-translate-title" className="wc-card-title">
              {mapping.groupIds.length} kept groups · {mapping.people.length - mapping.leftOutPeople.length} people
            </h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              A group gives one role, or none. Several groups can give the same role. Nothing is assigned yet: this is the proposal {approverName} approves.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(editRefusal) || untranslatedWithSuggestion === 0}
            onClick={() => onUpdate(applySuggestedRoles)}
            className={`${editRefusal || untranslatedWithSuggestion === 0 ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON}`}
          >
            {untranslatedWithSuggestion === 0 ? 'No suggestion left to use' : `Use the ${untranslatedWithSuggestion} suggestions`}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="wc-label text-left" style={{ borderBottom: '1px solid var(--wc-line)' }}>
                <th scope="col" className="font-semibold px-5 py-2.5">
                  Kept group
                </th>
                <th scope="col" className="font-semibold px-3 py-2.5 text-right">
                  People
                </th>
                <th scope="col" className="font-semibold px-3 py-2.5">
                  Gives the role
                </th>
                <th scope="col" className="font-semibold px-3 py-2.5">
                  Scope comes from
                </th>
                <th scope="col" className="font-semibold px-5 py-2.5">
                  <span className="sr-only">Suggestion</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {mapping.groupIds.map((groupId) => {
                const c = choiceOf(setup.groups, groupId);
                const s = SETUP_GROUP_SUGGESTIONS[groupId];
                const people = mapping.people.filter((p) => p.groupIds.includes(groupId) && setup.roles.leftOut[p.key] === undefined).length;
                const conflicts = mapping.conflicts.filter((x) => x.groupIds.includes(groupId));
                const roleId = c.roleId && c.roleId !== 'people-only' ? c.roleId : null;
                const note = !c.roleId
                  ? s
                    ? {
                        tone: 'muted',
                        text: `Suggested: ${roleName(s.roleId)}`,
                      }
                    : { tone: 'muted', text: 'Not translated yet' }
                  : s && c.roleId === s.roleId
                    ? { tone: 'muted', text: 'Suggested' }
                    : s
                      ? {
                          tone: 'accent',
                          text: `Changed by you · was ${roleName(s.roleId)}`,
                        }
                      : { tone: 'muted', text: 'Chosen by you' };
                return (
                  <tr key={groupId} style={{ borderTop: '1px solid var(--wc-line)' }}>
                    <th scope="row" className="px-5 py-2.5 text-left font-semibold align-top">
                      {groupId}
                    </th>
                    <td className="px-3 py-2.5 text-right align-top tabular-nums">{people}</td>
                    <td className="px-3 py-2.5 align-top">
                      <RoleSelect
                        id={`role-${groupId}`}
                        label={`Role given by ${groupId}`}
                        value={c.roleId}
                        disabled={Boolean(editRefusal)}
                        highlight={Boolean(s && c.roleId && c.roleId !== s.roleId)}
                        onChange={(v) => onUpdate((st) => translateGroup(st, groupId, v))}
                      />
                      {conflicts.map((x) => (
                        <p key={x.key} className="mt-1 text-[12.5px]" style={{ color: 'var(--wc-bad)' }}>
                          Conflict: {x.name} would hold {joinAnd(x.roleIds.map(roleName))}. Rule {x.rule}: {x.reason}
                        </p>
                      ))}
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      {roleId ? (
                        <>
                          <label htmlFor={`scope-${groupId}`} className="sr-only">
                            Where the scope given by {groupId} comes from
                          </label>
                          <select
                            id={`scope-${groupId}`}
                            value={c.scopeFrom ?? suggestedScopeFrom(roleId)}
                            disabled={Boolean(editRefusal)}
                            onChange={(e) => onUpdate((st) => setGroupScope(st, groupId, SCOPE_FROM_OPTIONS.find((o) => o === e.target.value) ?? suggestedScopeFrom(roleId)))}
                            className={`${SELECT} w-full min-w-[190px]`}
                            style={selectStyle(false)}
                          >
                            {SCOPE_FROM_OPTIONS.map((o) => (
                              <option key={o} value={o}>
                                {scopeFromLabel(roleId, o)}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <span style={{ color: 'var(--wc-muted)' }}>{c.roleId === 'people-only' ? 'Not needed' : ''}</span>
                      )}
                    </td>
                    <td
                      className="px-5 py-2.5 align-top text-[12.5px]"
                      style={{
                        color: note.tone === 'accent' ? 'var(--wc-accent-ink)' : 'var(--wc-muted)',
                      }}
                    >
                      {note.text}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <MappingFooter setup={setup} personId={personId} onStep={onStep} />
      </section>

      <div className="grid gap-3 min-w-0">
        <h3 className="wc-label px-0.5">What this mapping gives, updated as you change it</h3>
        <Card title="Roles with no group" count={mapping.gaps.length} tone="amber">
          <p style={{ color: 'var(--wc-muted)' }}>
            {mapping.gaps.length === 0
              ? 'Every role has a group.'
              : `${joinAnd(mapping.gaps.map(roleName))}. Keep a group for each, or accept the gap in stage 8.`}
          </p>
        </Card>
        <div data-tour="tour-setup-conflict">
          <Card title="People who would hold conflicting roles" count={mapping.conflicts.length} tone="bad" next={mapping.conflicts.length > 0}>
            {mapping.conflicts.length === 0 ? (
              <p style={{ color: 'var(--wc-muted)' }}>None. Every person holds roles that may be held together.</p>
            ) : (
              <>
                <p style={{ color: 'var(--wc-muted)' }}>
                  Blocks sending. The sponsor, {personName(conflictDeciderId())}, decides; the first administrator cannot choose.
                </p>
                {mapping.conflicts.map((x) => (
                  <ConflictCard key={x.key} setup={setup} personId={personId} conflict={x} onStep={onStep} />
                ))}
              </>
            )}
            {settled.length > 0 && (
              <ul className="mt-3 grid gap-1.5" aria-label="Conflicts settled">
                {settled.map(({ decision, conflict }) => (
                  <li
                    key={`${decision.personKey}-${decision.roleIds.join('+')}`}
                    className="px-3 py-2 rounded-[9px]"
                    style={{
                      backgroundColor: 'var(--wc-ok-soft)',
                      color: 'var(--wc-ok)',
                    }}
                  >
                    <b className="font-semibold">
                      {conflict.name}: {conflictOutcomes(conflict, setup).find((o) => o.id === decision.outcome)?.label}
                    </b>
                    {decision.decidedById && `, decided by ${personName(decision.decidedById)}`}
                    {decision.reason && `. Reason: ${decision.reason}`}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card title="People in kept groups with no role" count={mapping.unassignedPeople.length}>
          <p style={{ color: 'var(--wc-muted)' }}>
            {mapping.unassignedPeople.length === 0
              ? 'Everyone read gets a role.'
              : `${mapping.unassignedPeople
                  .slice(0, 6)
                  .map((p) => p.name)
                  .join(
                    ', ',
                  )}${mapping.unassignedPeople.length > 6 ? ` and ${mapping.unassignedPeople.length - 6} more` : ''}. They stay visible for a role later.`}
          </p>
        </Card>
        <Card title="Roles with a holder but no cover" count={mapping.noCover.length} tone="amber">
          <p style={{ color: 'var(--wc-muted)' }}>
            {mapping.noCover.length === 0
              ? 'Every role with a holder has a cover.'
              : mapping.noCover
                  .map((r) => {
                    const cover = roleOwnerAndCover(r).coverRoleId;
                    return cover ? `${roleName(r)} (cover: ${roleName(cover)})` : roleName(r);
                  })
                  .join(', ')}
          </p>
        </Card>
        <Card title="Role owners this names">
          {owners.length === 0 ? (
            <p style={{ color: 'var(--wc-muted)' }}>No owner yet: the roles that own other roles have no group.</p>
          ) : (
            <ul className="grid gap-1">
              {owners.map((r) => (
                <li key={r}>
                  <b className="font-semibold">{roleName(r)}:</b> {joinAnd(mapping.proposals.filter((h) => h.roleId === r && !h.dropped).map((h) => h.name))}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2" style={{ color: 'var(--wc-muted)' }}>
            Owner and cover are always two different people. Each role's owner approves its people in stage 6.
          </p>
        </Card>
      </div>
    </div>
  );
};

/** "Cannot be sent yet…" and Send for approval; then the sponsor's approval. */
const MappingFooter: React.FC<{
  setup: SetupState;
  personId: string;
  onStep: (s: SetupStep) => void;
}> = ({ setup, personId, onStep }) => {
  const sendRefusal = sendMappingRefusal(setup, personId);
  const { mapping } = setup.roles;
  return (
    <div
      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
      style={{
        borderTop: '1px solid var(--wc-line)',
        backgroundColor: 'var(--wc-ground)',
      }}
    >
      <p id="setup-roles-send-why" className="text-[13px] min-w-0">
        {mapping === 'draft' ? (
          sendRefusal ? (
            <>
              <b className="font-semibold">Cannot be sent yet.</b>{' '}
              <span style={{ color: 'var(--wc-muted)' }}>{sendRefusal.replace(/^Cannot be sent yet\. /, '')}</span>
            </>
          ) : (
            <>
              <b className="font-semibold">Ready to send.</b> <span style={{ color: 'var(--wc-muted)' }}>{mappingSummary(setup)}.</span>
            </>
          )
        ) : (
          <span style={{ color: 'var(--wc-muted)' }}>{mappingSummary(setup)}.</span>
        )}
      </p>
      {mapping === 'draft' ? (
        <button
          type="button"
          data-tour="tour-setup-send-mapping"
          onClick={() => onStep(sendMappingForApproval(setup, personId))}
          disabled={Boolean(sendRefusal)}
          aria-describedby="setup-roles-send-why"
          className={`${sendRefusal ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
        >
          Send for approval
        </button>
      ) : (
        <span data-tour="tour-setup-send-mapping" className="wc-chip wc-chip-primary">
          {mapping === 'approved' ? 'Mapping approved' : 'Mapping sent for approval'}
        </span>
      )}
    </div>
  );
};

const MappingApproval: React.FC<{
  setup: SetupState;
  personId: string;
  onStep: (s: SetupStep) => void;
  onOpenStage: (id: SetupStageId) => void;
}> = ({ setup, personId, onStep, onOpenStage }) => {
  const { mapping } = setup.roles;
  if (mapping === 'draft') return null;
  const approveRefusal = approveMappingRefusal(setup, personId);
  const approverId = mappingApproverId();
  return (
    <section data-tour="tour-setup-mapping" className="mt-4 wc-card-next wc-card-pad" aria-labelledby="setup-mapping-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="setup-mapping-title" className="wc-card-title">
          Mapping approval
        </h3>
        {mapping === 'approved' ? (
          <span className="wc-chip wc-chip-ok">Approved by {setup.roles.mappingApprovedById ? personName(setup.roles.mappingApprovedById) : ''}</span>
        ) : (
          <span className="wc-chip wc-chip-amber">
            <ChipDot />
            Waiting on {setupPersonWithLabel(setup, approverId)}
          </span>
        )}
      </div>
      {mapping === 'sent' ? (
        <>
          <p className="mt-2 text-[13px]">
            A case for the sponsor: approve the proposal ({mappingSummary(setup)}) and the role owners it names. Role owners can approve from then on.
          </p>
          {approveRefusal ? (
            <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {approveRefusal}
            </p>
          ) : (
            <button type="button" onClick={() => onStep(approveMapping(setup, personId))} className={`mt-3 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
              Approve the mapping
            </button>
          )}
        </>
      ) : (
        <>
          <div className="wc-label mt-3" style={{ color: 'var(--wc-primary)' }}>
            Suggested next step
          </div>
          <p className="font-display text-[20px] leading-tight mt-1.5">Connect the ERP first, read-only</p>
          <button
            type="button"
            onClick={() => onOpenStage('systems')}
            className={`mt-3 wc-btn-primary inline-flex items-center gap-1.5 ${SETUP_BUTTON} cursor-pointer`}
          >
            Connect the systems
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </>
      )}
    </section>
  );
};

/* ---------- Path B: the IAM tool's roles ---------- */

const IamRoles: React.FC<{
  setup: SetupState;
  personId: string;
  onStep: (s: SetupStep) => void;
}> = ({ setup, personId, onStep }) => {
  const mapping = setupMapping(setup);
  const roleIds = setupMappedRoleIds(setup);
  const tool = setup.iam?.tool ?? 'the IAM tool';
  return (
    <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
      <section data-tour="tour-setup-roles-table" className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-iam-roles-title">
        <div className="px-5 pt-4 pb-3">
          <h2 id="setup-iam-roles-title" className="wc-card-title">
            Role catalogue matched: {roleIds.length} of {setup.iam?.publishedRoleIds.length ?? 0} published roles in use
          </h2>
          <p className="mt-0.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            Roles and scope were approved in {tool} and accepted in stage 1. There are no groups to choose and nothing to translate. The sponsor approves the
            owners this names.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="wc-label text-left" style={{ borderBottom: '1px solid var(--wc-line)' }}>
                <th scope="col" className="font-semibold px-5 py-2.5">
                  Console role
                </th>
                <th scope="col" className="font-semibold px-3 py-2.5">
                  Held by
                </th>
                <th scope="col" className="font-semibold px-5 py-2.5">
                  Owner and cover
                </th>
              </tr>
            </thead>
            <tbody>
              {roleIds.map((r) => (
                <tr key={r} style={{ borderTop: '1px solid var(--wc-line)' }}>
                  <th scope="row" className="px-5 py-2.5 text-left font-semibold">
                    {roleName(r)}
                  </th>
                  <td className="px-3 py-2.5">{joinAnd(mapping.proposals.filter((h) => h.roleId === r).map((h) => h.name))}</td>
                  <td className="px-5 py-2.5">{ownerAndCoverText(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <MappingFooter setup={setup} personId={personId} onStep={onStep} />
      </section>
      <div className="grid gap-3 min-w-0">
        <Card title="Roles with no holder" count={mapping.gaps.length} tone="amber">
          <p style={{ color: 'var(--wc-muted)' }}>
            {mapping.gaps.length === 0
              ? 'Every role has a holder.'
              : `${joinAnd(mapping.gaps.map(roleName))}. Request them in ${tool}, or accept the gap in stage 8.`}
          </p>
        </Card>
        <Card title="Roles with a holder but no cover" count={mapping.noCover.length} tone="amber">
          <p style={{ color: 'var(--wc-muted)' }}>
            {mapping.noCover.length === 0 ? 'Every role with a holder has a cover.' : joinAnd(mapping.noCover.map(roleName))}
          </p>
        </Card>
        <Card title="Conflicts" count={0}>
          <p style={{ color: 'var(--wc-muted)' }}>Conflicting assignments were refused in stage 1 and reported back to {tool}.</p>
        </Card>
      </div>
    </div>
  );
};

/* ---------- Page ---------- */

export const SetupRolesPage: React.FC<SetupRolesPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage, onUpdate }) => {
  const editRefusal = mappingEditRefusal(setup, personId);
  const mapping = setupMapping(setup);
  const iam = onIamPath(setup);
  const read = setup.roles.readGroupIds !== null;
  // The step on screen follows the state; a step opens once the one before it has a result.
  const step: RolesStep = !read ? 'choose' : setup.roles.step;
  const reachable = (s: RolesStep) => s === 'choose' || read;
  const titles: Record<RolesStep, string> = {
    choose: 'Choose the groups the console reads',
    people: 'See the people in the kept groups',
    translate: 'Translate groups into roles',
  };
  const chips = { conflicts: mapping.conflicts.length };

  return (
    <div className="max-w-[1240px]">
      <SetupStageHeader statusOf={statusOf} title={iam ? 'Map roles and scope' : titles[step]}>
        {!iam && step === 'translate' && setup.roles.mapping === 'draft' && (
          <button type="button" onClick={() => onUpdate((st) => setRolesStep(st, 'choose'))} className={`wc-btn-secondary cursor-pointer ${SETUP_BUTTON}`}>
            Change groups
          </button>
        )}
        {chips.conflicts > 0 && (
          <span className="wc-chip wc-chip-bad">
            <ChipDot />
            {chips.conflicts} {chips.conflicts === 1 ? 'conflict' : 'conflicts'} to settle
          </span>
        )}
      </SetupStageHeader>
      {!iam && <StepStrip step={step} reachable={reachable} onGo={(s) => onUpdate((st) => setRolesStep(st, s))} />}
      {editRefusal && setup.roles.mapping === 'draft' && (
        <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
          {editRefusal}
        </p>
      )}

      {iam ? (
        <IamRoles setup={setup} personId={personId} onStep={onStep} />
      ) : step === 'choose' ? (
        <ChooseGroups setup={setup} personId={personId} editRefusal={editRefusal} onStep={onStep} onUpdate={onUpdate} />
      ) : step === 'people' ? (
        <SeePeople setup={setup} personId={personId} editRefusal={editRefusal} onStep={onStep} onUpdate={onUpdate} />
      ) : (
        <Translate setup={setup} personId={personId} editRefusal={editRefusal} onStep={onStep} onUpdate={onUpdate} />
      )}
      <MappingApproval setup={setup} personId={personId} onStep={onStep} onOpenStage={onOpenStage} />
    </div>
  );
};
