import React, { useId, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from './SetupStageHeader';
import { CaseMeta, muted } from './SetupCaseParts';
import { ROLES_BY_ID } from '../../data/access/roles';
import { joinAnd, stageLabel, withVerb } from '../../access/wording';
import { SCOPE_FROM_OPTIONS, scopeFromLabel, type ScopeFrom } from '../../access/groupMapping';
import {
  accessRequestChecks,
  accessRequestDeciderNames,
  accessRequestDeciderRoleId,
  accessRequestDifferences,
  accessRequestRefusal,
  accessRequestRows,
  approveAccessRequestRefusal,
  changeRoleScopeSource,
  decideAccessRequest,
  editAccessRequest,
  exceptionCandidates,
  movableRoleIds,
  ownRequestProgress,
  onIamPath,
  type OwnerEdit,
  byHandCandidates as byHandCandidatesOf,
  peopleRowState,
  peopleWithNoRole,
  personName,
  setupPersonWithRole,
  proposalChanges,
  proposalEditRefusal,
  proposeByHand,
  proposeMove,
  type RequestCheck,
  type RequestRow,
  reportWrongAssignment,
  requestTimerText,
  resendAccessRequest,
  roleAbilities,
  roleAllowedStages,
  roleScopeFrom,
  roleSourceText,
  scopeChips,
  scopeRefusal,
  sendAccessRequest,
  sendAccessRequestRefusal,
  SETUP_CATEGORIES,
  SETUP_ENTITIES,
  type SetupChange,
  type SetupStageId,
  type SetupStageStatus,
  type SetupState,
  type SetupStep,
  addPersonToRequest,
  removePersonFromRequest,
  peopleBoardRoleIds,
  proposedPeople,
  byHandReason,
  SETUP_BOOTSTRAP,
} from '../../data/setupData';
import { routedUpLine } from '../../domain/setupInbox';
import type { RoleId, Scope } from '../../types/access';

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const article = (word: string) => (/^[AEIOU]/.test(word) ? 'an' : 'a');
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const SMALL_BUTTON = 'px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap';
const CONTROL =
  'wc-control px-2.5 py-1.5 text-[13px] bg-[var(--wc-card)] focus:outline-2 focus:outline-offset-1 focus:outline-[var(--wc-primary)]';
const controlStyle: React.CSSProperties = { border: '1px solid var(--wc-line-strong)', color: 'var(--wc-ink)' };

/** "Claire Bennett", or "the Controller" when the owning role has no holder. */
export function ownerText(setup: SetupState, roleId: RoleId): string {
  const names = accessRequestDeciderNames(setup, roleId);
  return names.length ? names.join(' and ') : `the ${roleName(accessRequestDeciderRoleId(roleId))}`;
}

export const CheckList: React.FC<{ checks: RequestCheck[] }> = ({ checks }) => (
  <ul className="mt-3 grid gap-2 text-[13.5px]">
    {checks.map((c) => (
      <li key={c.text} className="flex gap-2" style={{ color: c.tone === 'ok' ? 'var(--wc-ok)' : c.tone === 'bad' ? 'var(--wc-bad)' : 'var(--wc-accent-ink)' }}>
        <span aria-hidden="true" className="font-bold shrink-0 w-3">{c.tone === 'ok' ? '✓' : '!'}</span>
        <span>
          <span className="sr-only">{c.tone === 'ok' ? 'Passed: ' : c.blocks ? 'Blocks: ' : 'Note: '}</span>
          {c.text}
        </span>
      </li>
    ))}
  </ul>
);

const ScopeChips: React.FC<{ scope: Scope; changed?: boolean }> = ({ scope, changed }) => (
  <span className="flex flex-wrap gap-1.5">
    {scopeChips(scope).map((c) => (
      <span key={c} className="wc-chip wc-chip-primary">{c}</span>
    ))}
    {changed && <span className="wc-chip wc-chip-amber">Changed</span>}
  </span>
);

/** The owner changes one person's scope, within the role's own stages. */
const ScopeEditor: React.FC<{
  roleId: RoleId;
  row: RequestRow;
  onSave: (scope: Scope) => string | null;
  onCancel: () => void;
}> = ({ roleId, row, onSave, onCancel }) => {
  const allowed = roleAllowedStages(roleId);
  const [stages, setStages] = useState<string[]>(row.scope.stages === 'all' ? [...allowed] : [...row.scope.stages]);
  const [allCategories, setAllCategories] = useState(row.scope.categories === 'all');
  const [categories, setCategories] = useState<string[]>(row.scope.categories === 'all' ? [] : [...row.scope.categories]);
  const [entities, setEntities] = useState<string[]>(row.scope.entities === 'all' ? [...SETUP_ENTITIES] : [...row.scope.entities]);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const scope = (): Scope => ({
    stages: row.scope.stages === 'all' && stages.length === allowed.length ? 'all' : allowed.filter((s) => stages.includes(s)),
    categories: allCategories ? 'all' : categories,
    entities: row.scope.entities === 'all' && entities.length === SETUP_ENTITIES.length ? 'all' : entities,
  });
  const box = 'inline-flex items-center gap-1.5 text-[13px] mr-3';
  return (
    <form
      className="grid gap-3 p-3 rounded-[10px]"
      style={{ border: '1px solid var(--wc-line)', backgroundColor: 'var(--wc-surface-subtle)' }}
      onSubmit={(e) => {
        e.preventDefault();
        const s = scope();
        const why = scopeRefusal(roleId, s);
        setError(why ?? onSave(s));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
      aria-label={`Scope of ${row.name}`}
    >
      <fieldset>
        <legend className="wc-label">Stages this role works in</legend>
        <div className="mt-1.5 flex flex-wrap">
          {allowed.map((s, i) => (
            <label key={s} className={box}>
              <input type="checkbox" autoFocus={i === 0} checked={stages.includes(s)} onChange={() => toggle(stages, setStages, s)} />
              {stageLabel(s)}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="wc-label">Purchasing categories</legend>
        <div className="mt-1.5 flex flex-wrap">
          <label className={box}>
            <input type="checkbox" checked={allCategories} onChange={() => setAllCategories((v) => !v)} />
            All categories
          </label>
          {SETUP_CATEGORIES.map((c) => (
            <label key={c} className={box}>
              <input type="checkbox" disabled={allCategories} checked={!allCategories && categories.includes(c)} onChange={() => toggle(categories, setCategories, c)} />
              {c}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="wc-label">Legal entities</legend>
        <div className="mt-1.5 flex flex-wrap">
          {SETUP_ENTITIES.map((en) => (
            <label key={en} className={box}>
              <input type="checkbox" checked={entities.includes(en)} onChange={() => toggle(entities, setEntities, en)} />
              {en}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={`wc-btn-primary ${SMALL_BUTTON} cursor-pointer`}>
          Save scope
        </button>
        <button type="button" onClick={onCancel} className={`wc-btn-secondary ${SMALL_BUTTON} cursor-pointer`}>
          Cancel
        </button>
        {error && (
          <span id={`${id}-err`} role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
            {error}
          </span>
        )}
      </div>
    </form>
  );
};

/** An inline "reason" form: one field, a submit button and Cancel; Escape cancels. */
const ReasonForm: React.FC<{
  label: string;
  submit: string;
  onSubmit: (reason: string) => string | null;
  onCancel: () => void;
  wide?: boolean;
}> = ({ label, submit, onSubmit, onCancel, wide }) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  return (
    <form
      className="grid gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(onSubmit(reason));
      }}
    >
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label} <span className="font-normal" style={muted}>(required)</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onCancel();
            }
          }}
          className={`${CONTROL} ${wide ? 'flex-1 min-w-[240px]' : 'w-[260px]'}`}
          style={controlStyle}
        />
        <button
          type="submit"
          disabled={!reason.trim()}
          className={`${reason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SMALL_BUTTON}`}
        >
          {submit}
        </button>
        <button type="button" onClick={onCancel} className={`wc-btn-secondary ${SMALL_BUTTON} cursor-pointer`}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
    </form>
  );
};

/** Where a person in the request came from, in words. */
function originText(setup: SetupState, row: RequestRow, forOwner: boolean): React.ReactNode {
  switch (row.origin) {
    case 'group':
      return row.groupIds.join(', ');
    case 'iam':
      return `Managed in ${setup.iam?.tool ?? 'the IAM tool'}`;
    case 'move':
      return `Moved from ${row.movedFromRoleId ? roleName(row.movedFromRoleId) : 'another role'}${row.addedById ? ` by ${personName(row.addedById)}` : ''}`;
    case 'by-hand':
      return 'Proposed by hand by the first administrator';
    case 'exception':
      return (
        <>
          <span className="wc-chip wc-chip-amber">Exception · added {forOwner ? 'by you' : 'by the owner'}</span>
          <span className="block mt-1" style={muted}>Not proposed. Reason: {row.addedReason}</span>
        </>
      );
  }
}

type DisplayRow = Pick<RequestRow, 'key' | 'name' | 'jobTitle' | 'scope' | 'cover' | 'included' | 'leftOutReason' | 'scopeChanged'>;

interface PeopleRequestViewProps {
  setup: SetupState;
  personId: string;
  roleId: RoleId;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onUpdate: (next: SetupState) => void;
  onBack: () => void;
  /** Label of the back button: "All roles" on the board, "Inbox" when opened as the case from the Inbox (IN-01). */
  backLabel?: string;
  /** IN-01: true only on the set-up case page opened from the Inbox. Elsewhere the owner's decision is not offered. */
  asCase?: boolean;
}

/**
 * One role's request (Kiran 9.5, Iris s6). The owner of the role edits and decides; the first
 * administrator prepares, sends and, after a send-back, changes and proposes again. Everyone else
 * reads it.
 */
export const PeopleRequestView: React.FC<PeopleRequestViewProps> = ({ setup, personId, roleId, statusOf, onStep, onUpdate, onBack, backLabel = 'All roles', asCase = false }) => {
  const request = setup.people.requests[roleId];
  const rowState = peopleRowState(setup, roleId);
  const rows = accessRequestRows(setup, roleId);
  const iam = onIamPath(setup);
  const owner = asCase && accessRequestRefusal(setup, personId, roleId) === null;
  const adminEdit = proposalEditRefusal(setup, personId, roleId) === null;
  // On the owner's case page: which of their requests this is, so approving each one shows progress.
  const progress = owner ? ownRequestProgress(setup, personId, roleId) : null;
  const sendRefusal = sendAccessRequestRefusal(setup, personId, roleId);
  const [error, setError] = useState<string | null>(null);
  const [scopeOf, setScopeOf] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState<RoleId | ''>('');
  const [sendingBack, setSendingBack] = useState(false);
  const [exceptionKey, setExceptionKey] = useState('');
  const [byHandKey, setByHandKey] = useState('');
  const [scopeFrom, setScopeFrom] = useState<ScopeFrom>(roleScopeFrom(setup, roleId));
  const ids = { exception: useId(), byHand: useId(), move: useId(), scopeFrom: useId(), add: useId() };
  const [addKey, setAddKey] = useState('');

  const apply = (change: SetupChange): string | null => {
    if (!change.ok) {
      setError(change.reason);
      return change.reason;
    }
    setError(null);
    onUpdate(change.next);
    return null;
  };
  const step = (s: SetupStep): string | null => {
    if (!s.ok) {
      setError(s.reason);
      return s.reason;
    }
    setError(null);
    onStep(s);
    return null;
  };
  const edit = (e: OwnerEdit) => apply(editAccessRequest(setup, request?.id ?? '', personId, e));

  const included = rows.filter((r) => r.included);
  const differences = accessRequestDifferences(setup, roleId);
  const checks = accessRequestChecks(setup, roleId);
  const approveRefusal = approveAccessRequestRefusal(setup, personId, roleId);
  const abilities = roleAbilities(setup, roleId);
  const display: DisplayRow[] =
    request?.status === 'approved'
      ? request.holders.map((h) => ({ key: h.key, name: h.name, jobTitle: h.jobTitle, scope: h.scope, cover: h.cover, included: true, leftOutReason: null, scopeChanged: false }))
      : rows;
  const firstHolder = display.find((r) => r.included && !r.cover);
  const sender = request?.sentById ?? null;
  const ownerName = ownerText(setup, roleId);
  const candidates = owner && !iam ? exceptionCandidates(setup, roleId) : [];
  const byHandKeys = setup.people.byHand[roleId] ?? [];
  const byHandCandidates = byHandCandidatesOf(setup).filter((p) => !rows.some((r) => r.key === p.key));
  const noRoleKeys = new Set(peopleWithNoRole(setup).map((p) => p.key));
  const heldElsewhere = (key: string): RoleId | null =>
    peopleBoardRoleIds().find((id) => id !== roleId && (setup.people.requests[id]?.status === 'approved' ? setup.people.requests[id]?.holders.some((h) => h.key === key) : proposedPeople(setup, id).some((p) => p.key === key))) ?? null;
  const moveTargets = movableRoleIds(setup, personId).filter((id) => id !== roleId);
  const role = roleName(roleId);
  const approved = request?.status === 'approved';

  const title =
    rowState === 'not-sent' || rowState === 'no-group' || rowState === 'no-people'
      ? `Propose people for the ${role} role`
      : `Who holds the ${role} role?`;
  const chip = owner ? (
    <span className="wc-chip wc-chip-amber whitespace-nowrap">
      <ChipDot />
      Waiting for you · asked {request?.askedAt}
    </span>
  ) : request?.status === 'waiting' ? (
    <span className="wc-chip wc-chip-amber whitespace-nowrap">
      <ChipDot />
      With {ownerName} · asked {request.askedAt}
    </span>
  ) : approved ? (
    <span className="wc-chip wc-chip-ok whitespace-nowrap">
      <ChipDot />
      Approved{request.changes.length ? ` · ${plural(request.changes.length, 'change', 'changes')}` : ''}
    </span>
  ) : request?.status === 'sent-back' ? (
    <span className="wc-chip wc-chip-bad whitespace-nowrap">
      <ChipDot />
      Asked to change by {request.decidedById ? personName(request.decidedById) : ownerName}
    </span>
  ) : (
    <span className="wc-chip wc-chip-neutral whitespace-nowrap">Not sent</span>
  );

  const byHandRows = rows.filter((r) => r.origin === 'by-hand');
  const routedUp = routedUpLine(setup, accessRequestDeciderRoleId(roleId));
  const intro = owner
    ? iam
      ? `${setup.iam?.tool ?? 'The IAM tool'} sent ${plural(rows.length, 'person', 'people')} with this role, approved there. You own this role: acknowledge them, or report a wrong assignment. Nobody below has access until you acknowledge.`
      : `${
          byHandRows.length > 0
            ? `${byHandRows.length === rows.length ? '' : `The groups give a first proposal of ${plural(rows.length - byHandRows.length, 'person', 'people')}. `}${request ? personName(request.sentById) : 'The first administrator'} proposed ${joinAnd(byHandRows.map((r) => r.name))} by hand: ${byHandReason(setup, roleId, request?.sentById ?? SETUP_BOOTSTRAP.firstAdminId).replace(/^Proposed by hand by [^:]+: /, '')}. Once approved, it is held as an exception, labelled on People and access.`
            : `The groups give a first proposal of ${plural(rows.filter((r) => r.origin !== 'exception').length, 'person', 'people')}.`
        } ${routedUp ?? 'You own this role, so you decide.'} ${byHandRows.length === rows.length ? '' : 'Change it where the groups are wrong. '}Nobody below has access until you approve.`
    : approved
      ? `Approved by ${request.decidedById ? setupPersonWithRole(setup, request.decidedById) : ownerName}. These people can sign in, with the scope below.`
      : `Proposed from ${roleSourceText(setup, roleId)}. The first administrator sends it; ${withVerb(ownerName, 'decides', 'decide')}. Nobody has access until then.`;

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader key={roleId} statusOf={statusOf} title={title}>
        {chip}
      </SetupStageHeader>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onBack} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer inline-flex items-center gap-1`}>
          <ChevronLeft size={14} aria-hidden="true" /> {backLabel}
        </button>
        {request && (
          <CaseMeta
            kind={`Access request · ${request.id}${request.round > 1 ? ` · round ${request.round}` : ''}`}
            timer={request.status === 'waiting' ? requestTimerText(accessRequestDeciderRoleId(roleId), { state: setup, concernedRoleId: roleId }) : null}
            raisedBy={`Raised by ${setupPersonWithRole(setup, request.sentById)}`}
          />
        )}
      </div>
      <p className="mt-3 max-w-[780px] text-[14px]" style={muted}>
        {intro}
      </p>

      {request?.status === 'waiting' && request.reopenedReason && (
        <p className="mt-4 p-4 rounded-[10px] text-[13.5px]" style={{ backgroundColor: 'var(--wc-accent-soft)', border: '1px solid var(--wc-line)' }} role="note">
          <b className="font-semibold">Reopened:</b> {request.reopenedReason}. Decide it again.
        </p>
      )}

      {request?.status === 'sent-back' && (
        <div className="mt-4 p-4 rounded-[10px] text-[13.5px]" style={{ backgroundColor: 'var(--wc-bad-soft)', border: '1px solid var(--wc-bad)' }} role="note">
          <p>
            <b className="font-semibold">{request.decidedById ? personName(request.decidedById) : ownerName} asked for a change:</b> “{request.reason}”
          </p>
          {adminEdit && (
            <div className="mt-3 flex flex-wrap items-end gap-2.5">
              <div className="grid gap-1">
                <label htmlFor={ids.scopeFrom} className="text-[13px] font-semibold">
                  Change the scope source for this role
                </label>
                <select id={ids.scopeFrom} value={scopeFrom} onChange={(e) => setScopeFrom(e.target.value as ScopeFrom)} className={CONTROL} style={controlStyle}>
                  {SCOPE_FROM_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {scopeFromLabel(roleId, o)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={scopeFrom === roleScopeFrom(setup, roleId)}
                onClick={() => apply(changeRoleScopeSource(setup, personId, roleId, scopeFrom))}
                className={`${scopeFrom === roleScopeFrom(setup, roleId) ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${SETUP_BUTTON}`}
              >
                Apply the scope source
              </button>
              <div className="grid gap-1">
                <label htmlFor={ids.add} className="text-[13px] font-semibold">
                  Add a person from the kept groups
                </label>
                <select id={ids.add} value={addKey} onChange={(e) => setAddKey(e.target.value)} className={`${CONTROL} max-w-[300px]`} style={controlStyle}>
                  <option value="">Choose a person</option>
                  {byHandCandidates.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name}
                      {heldElsewhere(p.key) ? ` · now ${roleName(heldElsewhere(p.key) as RoleId)}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!addKey}
                onClick={() => {
                  if (step(addPersonToRequest(setup, personId, roleId, addKey)) === null) setAddKey('');
                }}
                className={`${addKey ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-unavailable'} ${SETUP_BUTTON}`}
              >
                Add to this request
              </button>
              <button type="button" onClick={() => step(resendAccessRequest(setup, personId, roleId))} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
                Propose again
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[13.5px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}

      <div className="mt-5 grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_300px]">
        <section data-tour="tour-setup-request-decision" className="wc-card overflow-hidden min-w-0" aria-labelledby="proposed-title">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
            <div>
              <h2 id="proposed-title" className="wc-card-title">
                {approved ? 'Approved people' : 'Proposed people'}
              </h2>
              {progress && (
                <p className="mt-0.5 text-[12.5px]" style={muted} data-request-progress>
                  {progress.text}
                </p>
              )}
            </div>
            {candidates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={ids.exception} className="sr-only">
                  Add a person from a kept group, as an exception
                </label>
                <select id={ids.exception} value={exceptionKey} onChange={(e) => setExceptionKey(e.target.value)} className={`${CONTROL} max-w-[300px]`} style={controlStyle}>
                  <option value="">Add a person from a kept group, as an exception</option>
                  {candidates.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name} · {p.jobTitle}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {adminEdit && (rowState === 'no-group' || rowState === 'no-people' || byHandKeys.length > 0) && (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!byHandKey) return;
                  if (apply(proposeByHand(setup, personId, roleId, [...byHandKeys, byHandKey])) === null) setByHandKey('');
                }}
              >
                <label htmlFor={ids.byHand} className="sr-only">
                  Propose a person read in stage 2
                </label>
                <select id={ids.byHand} value={byHandKey} onChange={(e) => setByHandKey(e.target.value)} className={`${CONTROL} max-w-[280px]`} style={controlStyle}>
                  <option value="">Choose a person read in stage 2</option>
                  {[
                    { label: 'In a kept group, with no role', people: byHandCandidates.filter((p) => noRoleKeys.has(p.key)) },
                    { label: 'Proposed for another role', people: byHandCandidates.filter((p) => !noRoleKeys.has(p.key)) },
                  ]
                    .filter((g) => g.people.length > 0)
                    .map((g) => (
                      <optgroup key={g.label} label={g.label}>
                        {g.people.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.name} · {p.jobTitle}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                </select>
                <button type="submit" disabled={!byHandKey} className={`${byHandKey ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-unavailable'} ${SMALL_BUTTON}`}>
                  Propose by hand
                </button>
              </form>
            )}
          </div>
          {exceptionKey && (
            <div className="px-5 pt-3">
              <ReasonForm
                key={exceptionKey}
                wide
                label={`Reason for adding ${candidates.find((p) => p.key === exceptionKey)?.name ?? ''} as an exception`}
                submit="Add as an exception"
                onSubmit={(reason) => {
                  const r = edit({ kind: 'add-exception', key: exceptionKey, reason });
                  if (r === null) setExceptionKey('');
                  return r;
                }}
                onCancel={() => setExceptionKey('')}
              />
            </div>
          )}

          {rows.length === 0 ? (
            <p className="px-5 py-4 text-[13.5px]" style={muted}>
              {rowState === 'no-group'
                ? 'No group gives this role. Propose people by hand from the people read in stage 2, or leave the role as a gap for the sponsor in stage 8.'
                : 'Nobody is proposed for this role.'}
            </p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full mt-2 text-[13px] border-collapse min-w-[600px]">
                <thead>
                  <tr className="wc-label text-left">
                    {owner && !iam && (
                      <th scope="col" className="w-10 pl-5 py-2">
                        <span className="sr-only">Included</span>
                      </th>
                    )}
                    <th scope="col" className={`font-semibold py-2 ${owner && !iam ? 'px-3' : 'px-5'}`}>Person</th>
                    <th scope="col" className="font-semibold px-3 py-2">Proposed from</th>
                    <th scope="col" className="font-semibold px-3 py-2">Scope</th>
                    <th scope="col" className="px-5 py-2"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {display.map((r) => {
                    const row = rows.find((x) => x.key === r.key);
                    const cols = owner && !iam ? 5 : 4;
                    const wrong = request?.wrongAssignments.filter((w) => w.key === r.key) ?? [];
                    return (
                      <React.Fragment key={r.key}>
                        <tr style={{ borderTop: '1px solid var(--wc-line)' }}>
                          {owner && !iam && (
                            <td className="pl-5 py-3 align-top">
                              <input
                                type="checkbox"
                                checked={r.included}
                                aria-label={`${r.name} holds the role`}
                                onChange={() => {
                                  if (r.included) {
                                    setLeaving(r.key);
                                  } else {
                                    edit({ kind: 'put-back', key: r.key });
                                  }
                                }}
                              />
                            </td>
                          )}
                          <th scope="row" className={`py-3 align-top text-left font-normal min-w-[150px] ${owner && !iam ? 'px-3' : 'px-5'}`} style={r.included ? undefined : muted}>
                            <div className="text-[14px] font-semibold">{r.name}</div>
                            <div style={muted}>{r.jobTitle}</div>
                            <span className={`mt-1.5 wc-chip ${r.included && r.cover ? 'wc-chip-primary' : 'wc-chip-neutral'}`}>
                              {!r.included ? 'Left out' : r.cover ? `Cover${firstHolder && firstHolder.key !== r.key ? ` for ${firstHolder.name}` : ''}` : 'Holder'}
                            </span>
                          </th>
                          <td className="px-3 py-3 align-top">
                            {r.included ? (
                              row ? originText(setup, row, owner) : <span className="wc-chip wc-chip-amber">Exception, approved by the owner</span>
                            ) : (
                              <span style={{ color: 'var(--wc-accent-ink)' }}>
                                Left out by {owner ? 'you' : 'the owner'}: {r.leftOutReason}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top">
                            <ScopeChips scope={r.scope} changed={r.scopeChanged} />
                          </td>
                          <td className="px-5 py-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex flex-col items-end gap-1.5">
                              {owner && !iam && r.included && (
                                <>
                                  <button type="button" onClick={() => setScopeOf(scopeOf === r.key ? null : r.key)} className="text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                                    Change scope<span className="sr-only"> of {r.name}</span>
                                  </button>
                                  <button type="button" onClick={() => edit({ kind: 'cover', key: r.key, cover: !r.cover })} className="text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                                    {r.cover ? 'Not cover' : 'Mark as cover'}
                                    <span className="sr-only"> {r.name}</span>
                                  </button>
                                </>
                              )}
                              {owner && !iam && !r.included && (
                                <button type="button" onClick={() => edit({ kind: 'put-back', key: r.key })} className="text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                                  Put back<span className="sr-only"> {r.name}</span>
                                </button>
                              )}
                              {owner && !iam && row?.origin === 'exception' && (
                                <button type="button" onClick={() => edit({ kind: 'remove-exception', key: r.key })} className="text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                                  Remove<span className="sr-only"> {r.name}</span>
                                </button>
                              )}
                              {owner && iam && (
                                wrong.length > 0 ? (
                                  <span className="text-[12.5px]" style={muted}>Reported as wrong</span>
                                ) : (
                                  <button type="button" onClick={() => setReporting(r.key)} className="text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                                    Report a wrong assignment<span className="sr-only"> for {r.name}</span>
                                  </button>
                                )
                              )}
                              {adminEdit && row?.origin === 'by-hand' && (
                                <button
                                  type="button"
                                  onClick={() => apply(proposeByHand(setup, personId, roleId, byHandKeys.filter((k) => k !== r.key)))}
                                  className="text-[13px] font-semibold cursor-pointer"
                                  style={{ color: 'var(--wc-primary)' }}
                                >
                                  Remove<span className="sr-only"> {r.name}</span>
                                </button>
                              )}
                              {adminEdit && request?.status === 'sent-back' && row && row.origin !== 'by-hand' && (
                                <button type="button" onClick={() => step(removePersonFromRequest(setup, personId, roleId, r.key))} className="text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                                  Take out<span className="sr-only"> {r.name}</span>
                                </button>
                              )}
                              {adminEdit && row && row.origin !== 'by-hand' && moveTargets.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMoving(moving === r.key ? null : r.key);
                                    setMoveTo('');
                                  }}
                                  className="text-[13px] font-semibold cursor-pointer whitespace-nowrap"
                                  style={{ color: 'var(--wc-primary)' }}
                                >
                                  Propose a move<span className="sr-only"> for {r.name}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {scopeOf === r.key && row && (
                          <tr>
                            <td colSpan={cols} className="px-5 pb-3">
                              <ScopeEditor
                                roleId={roleId}
                                row={row}
                                onCancel={() => setScopeOf(null)}
                                onSave={(scope) => {
                                  const res = edit({ kind: 'scope', key: r.key, scope });
                                  if (res === null) setScopeOf(null);
                                  return res;
                                }}
                              />
                            </td>
                          </tr>
                        )}
                        {leaving === r.key && (
                          <tr>
                            <td colSpan={cols} className="px-5 pb-3">
                              <ReasonForm
                                wide
                                label={`Reason for leaving ${r.name} out`}
                                submit="Leave out"
                                onCancel={() => setLeaving(null)}
                                onSubmit={(reason) => {
                                  const res = edit({ kind: 'leave-out', key: r.key, reason });
                                  if (res === null) setLeaving(null);
                                  return res;
                                }}
                              />
                            </td>
                          </tr>
                        )}
                        {reporting === r.key && request && (
                          <tr>
                            <td colSpan={cols} className="px-5 pb-3">
                              <ReasonForm
                                wide
                                label={`What is wrong with ${r.name}'s assignment`}
                                submit={`Report to ${setup.iam?.tool ?? 'the IAM tool'}`}
                                onCancel={() => setReporting(null)}
                                onSubmit={(reason) => {
                                  const res = step(reportWrongAssignment(setup, request.id, personId, r.key, reason));
                                  if (res === null) setReporting(null);
                                  return res;
                                }}
                              />
                            </td>
                          </tr>
                        )}
                        {moving === r.key && (
                          <tr>
                            <td colSpan={cols} className="px-5 pb-3">
                              <form
                                className="flex flex-wrap items-center gap-2"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (!moveTo) return;
                                  if (apply(proposeMove(setup, personId, r.key, roleId, moveTo)) === null) setMoving(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setMoving(null);
                                  }
                                }}
                              >
                                <label htmlFor={ids.move} className="text-[13px] font-semibold">
                                  Move {r.name} to
                                </label>
                                <select id={ids.move} autoFocus value={moveTo} onChange={(e) => setMoveTo(e.target.value as RoleId | '')} className={CONTROL} style={controlStyle}>
                                  <option value="">Choose a role</option>
                                  {moveTargets.map((id) => (
                                    <option key={id} value={id}>
                                      {roleName(id)}
                                    </option>
                                  ))}
                                </select>
                                <button type="submit" disabled={!moveTo} className={`${moveTo ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'} ${SMALL_BUTTON}`}>
                                  Propose the move
                                </button>
                                <button type="button" onClick={() => setMoving(null)} className={`wc-btn-secondary ${SMALL_BUTTON} cursor-pointer`}>
                                  Cancel
                                </button>
                                <span className="text-[12.5px]" style={muted}>
                                  The owner of the new role decides.
                                </span>
                              </form>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {owner && (
            <div className="px-5 py-4 grid gap-3" style={{ borderTop: '1px solid var(--wc-line)' }}>
              {sendingBack ? (
                <ReasonForm
                  wide
                  label={`Reason for sending this back to ${sender ? personName(sender) : 'the first administrator'}`}
                  submit="Send back"
                  onCancel={() => setSendingBack(false)}
                  onSubmit={(reason) => step(decideAccessRequest(setup, request?.id ?? '', personId, 'send-back', reason))}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13.5px]">
                    <b className="font-semibold">
                      {plural(included.length, 'person', 'people')}, {plural(differences.length, 'difference', 'differences')} from the proposal.
                    </b>{' '}
                    <span style={muted}>Each difference is written to the log.</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!iam && (
                      <button type="button" onClick={() => setSendingBack(true)} className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}>
                        Send back to {sender ? personName(sender) : 'the first administrator'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={approveRefusal !== null}
                      title={approveRefusal ?? undefined}
                      onClick={() => step(decideAccessRequest(setup, request?.id ?? '', personId, 'approve', ''))}
                      className={`${approveRefusal ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${SETUP_BUTTON}`}
                    >
                      {iam ? 'Acknowledge' : 'Approve'} {included.length === 1 ? 'this person' : `these ${included.length} people`}
                    </button>
                  </div>
                </div>
              )}
              {approveRefusal && !sendingBack && (
                <p className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
                  {approveRefusal}
                </p>
              )}
            </div>
          )}

          {!owner && (rowState === 'not-sent' || ((rowState === 'no-group' || rowState === 'no-people') && rows.length > 0)) && (
            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3" style={{ borderTop: '1px solid var(--wc-line)' }}>
              <p className="text-[13.5px]" style={muted}>
                {sendRefusal ?? `${withVerb(ownerName, 'decides', 'decide')}. You cannot approve a request yourself.`}
              </p>
              {!sendRefusal && (
                <button type="button" onClick={() => step(sendAccessRequest(setup, personId, roleId))} className={`wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}>
                  Send to {ownerName}
                </button>
              )}
            </div>
          )}
        </section>

        <div className="grid gap-5 min-w-0">
          {owner && !iam && (
            <section className="wc-card wc-card-pad" aria-labelledby="checks-title">
              <h2 id="checks-title" className="wc-card-title">
                Check on your changes
              </h2>
              <CheckList checks={checks} />
              <p className="mt-3 text-[13px]" style={muted}>
                Checked again after every change.
              </p>
            </section>
          )}
          {(owner || approved) && !iam && (
            <section className="wc-card wc-card-pad" aria-labelledby="differences-title">
              <h2 id="differences-title" className="wc-card-title">
                Differences from the proposal
              </h2>
              {differences.length ? (
                <ul className="mt-3 grid gap-2 text-[13.5px]">
                  {differences.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13.5px]" style={muted}>
                  None. {approved ? 'Approved as proposed.' : 'The request is as proposed.'}
                </p>
              )}
            </section>
          )}
          {!owner && !approved && (
            <section className="wc-card wc-card-pad" aria-labelledby="proposal-changes-title">
              <h2 id="proposal-changes-title" className="wc-card-title">
                Changed from the mapping
              </h2>
              {proposalChanges(setup, roleId).length ? (
                <ul className="mt-3 grid gap-2 text-[13.5px]">
                  {proposalChanges(setup, roleId).map((c, i) => {
                    // proposalChanges lists this role's moves first, one line each, in the order of the moves.
                    const move = setup.people.moves.filter((m) => m.toRoleId === roleId || m.fromRoleId === roleId)[i];
                    const name = move ? (c.split(' moved ')[0] ?? '') : '';
                    return (
                      <li key={c} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span>{c}</span>
                        {move && adminEdit && (
                          <button
                            type="button"
                            onClick={() => step(addPersonToRequest(setup, personId, move.fromRoleId, move.key))}
                            className="text-[13px] font-semibold cursor-pointer"
                            style={{ color: 'var(--wc-primary)' }}
                          >
                            Put back<span className="sr-only"> {name} in {roleName(move.fromRoleId)}</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-[13.5px]" style={muted}>
                  Nothing. The proposal is what stage 2 gives.
                </p>
              )}
              {request && request.history.length > 0 && (
                <>
                  <h3 className="wc-label mt-4">Asked to change before</h3>
                  <ul className="mt-2 grid gap-2 text-[13px]">
                    {request.history.map((h) => (
                      <li key={h.round}>
                        Round {h.round}, {personName(h.byId)}: “{h.reason}”
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
          {iam && request && request.wrongAssignments.length > 0 && (
            <section className="wc-card wc-card-pad" aria-labelledby="wrong-title">
              <h2 id="wrong-title" className="wc-card-title">
                Reported to {setup.iam?.tool ?? 'the IAM tool'}
              </h2>
              <ul className="mt-3 grid gap-2 text-[13.5px]">
                {request.wrongAssignments.map((w) => (
                  <li key={w.key}>
                    {rows.find((r) => r.key === w.key)?.name ?? w.key}: {w.reason}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="wc-card wc-card-pad" aria-labelledby="abilities-title">
            <h2 id="abilities-title" className="wc-card-title">
              What {article(role)} {role} can do
            </h2>
            <ul className="mt-3 grid gap-1.5 text-[13.5px]">
              {abilities.will.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px]" style={muted}>
              Not: {abilities.wont.map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join('; ')}.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
