import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { can, rolesOf } from '../../access/can';
import { describeAccess } from '../../access/describe';
import { accessRequestDecider, type ConflictHit } from '../../access/directorySync';
import { ROLES, ROLES_BY_ID } from '../../data/access/roles';
import type { RoleId } from '../../types/access';
import type { OperationalCase, PersonProfile } from '../../types/console';
import { clockTime } from '../../utils/caseView';
import { demoNow } from '../../utils/demoClock';
import { AccessRequestCard } from './AccessRequestCard';
import { scopeChips } from './peopleFormat';
import { directoryRecordOf, personNameOf, type PeopleAccess } from './usePeopleAccess';

const muted = { color: 'var(--wc-muted)' } as const;

interface Props {
  personId: string;
  viewer: PersonProfile;
  access: PeopleAccess;
  onClose: () => void;
  cases: readonly OperationalCase[];
  onOpenCase: (caseId: string) => void;
}

/**
 * The selected person (t3): roles and scope with their source, the requests about them, and for
 * an Admin "+ Add a role" (conflict-checked, proposed to the role owner) and "Remove access".
 */
export const PersonPanel: React.FC<Props> = ({ personId, viewer, access, onClose, cases, onOpenCase }) => {
  const { state } = access;
  const record = directoryRecordOf(personId);
  const name = personNameOf(personId);
  const described = describeAccess({ id: personId, name });
  const requests = state.requests.filter((r) => r.personId === personId);
  const waitingRoles = requests.filter((r) => r.status === 'waiting').map((r) => r.roleId);
  const propose = can(viewer, 'people.propose');
  const removal = [...state.removals].reverse().find((r) => r.personId === personId);
  const blockedHere = state.blocked.filter((b) => b.personId === personId);

  const [adding, setAdding] = useState(false);
  const [roleToAdd, setRoleToAdd] = useState<RoleId | ''>('');
  const [refusal, setRefusal] = useState<{ roleId: RoleId; why: string; conflict?: ConflictHit; at: string } | null>(null);
  const [exceptionReason, setExceptionReason] = useState('');
  const [askingException, setAskingException] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeReason, setRemoveReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ids = { role: useId(), exception: useId(), remove: useId() };

  const panelRef = useRef<HTMLElement>(null);
  // A new selection starts clean, and the panel comes into view (above the table below 1280px).
  useEffect(() => {
    panelRef.current?.scrollIntoView({ block: 'nearest' });
    panelRef.current?.focus({ preventScroll: true });
    setAdding(false);
    setRoleToAdd('');
    setRefusal(null);
    setAskingException(false);
    setExceptionReason('');
    setRemoving(false);
    setRemoveReason('');
    setError(null);
  }, [personId]);

  const held = rolesOf({ id: personId });
  const addable = ROLES.filter((r) => !held.includes(r.id) && !waitingRoles.includes(r.id));

  const submitRole = () => {
    if (!roleToAdd) return;
    const result = access.proposeRole(viewer, personId, roleToAdd);
    if (result.ok) {
      setAdding(false);
      setRoleToAdd('');
      setRefusal(null);
      return;
    }
    setRefusal({ roleId: roleToAdd, why: result.why, ...(result.conflict ? { conflict: result.conflict } : {}), at: clockTime(demoNow()) });
  };

  const sendException = () => {
    if (!refusal) return;
    const why = access.requestException(viewer, personId, refusal.roleId, exceptionReason);
    if (why) {
      setError(why);
      return;
    }
    setRefusal(null);
    setAskingException(false);
    setExceptionReason('');
    setAdding(false);
    setError(null);
  };

  const confirmRemove = () => {
    const why = access.removeAccessFor(viewer, personId, removeReason);
    if (why) {
      setError(why);
      return;
    }
    setRemoving(false);
    setRemoveReason('');
    setError(null);
  };

  const status = held.length > 0 ? 'Active' : waitingRoles.length > 0 ? 'Waiting for approval' : removal ? 'Access ended' : 'No console access';

  return (
    <aside data-tour="tour-people-person" ref={panelRef} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} className="wc-card wc-card-pad space-y-5 self-start order-first xl:order-none xl:sticky xl:top-4 focus:outline-none" aria-label={`${name}, access`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[20px] font-semibold leading-snug" style={{ color: 'var(--wc-ink)' }}>
            {name}
          </h2>
          <p className="text-[13.5px]" style={muted}>
            {record ? `${record.jobTitle} · ${record.department}` : 'Not in the directory'}
            {record?.status === 'disabled' ? ' · account disabled' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`wc-chip ${status === 'Active' ? 'wc-chip-ok' : status === 'Waiting for approval' ? 'wc-chip-amber' : 'wc-chip-neutral'}`}>
            {status === 'Waiting for approval' && <span className="wc-dot wc-dot-amber" aria-hidden="true" />}
            {status}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded-md cursor-pointer" style={muted}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <section className="space-y-2">
        <h3 className="wc-label">Role</h3>
        <div className="flex flex-wrap items-center gap-2">
          {described.assignments.length === 0 && waitingRoles.length === 0 && <span className="text-[13.5px]" style={muted}>No role</span>}
          {described.assignments.map((a) => (
            <span key={a.roleId} className="wc-chip wc-chip-primary">
              {a.roleName}
            </span>
          ))}
          {waitingRoles.map((id) => (
            <span key={id} className="wc-chip wc-chip-amber">
              {ROLES_BY_ID[id].name} · waiting
            </span>
          ))}
          {propose.allowed && record?.status !== 'disabled' && viewer.id !== personId && !adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="px-2.5 py-1 text-[13px] font-medium rounded-[6px] cursor-pointer"
              style={{ border: '1px dashed var(--wc-line-strong)', color: 'var(--wc-ink)' }}
            >
              + Add a role
            </button>
          )}
        </div>
        {adding && (
          <div className="flex flex-wrap items-end gap-2 pt-1">
            <label htmlFor={ids.role} className="sr-only">
              Role to add
            </label>
            <select
              id={ids.role}
              value={roleToAdd}
              onChange={(e) => {
                setRoleToAdd(addable.find((r) => r.id === e.target.value)?.id ?? '');
                setRefusal(null);
              }}
              className="rounded-[10px] px-3 py-2 text-[13.5px]"
              style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
            >
              <option value="">Choose a role</option>
              {addable.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={submitRole}
              disabled={!roleToAdd}
              className={`px-3.5 py-2 text-[13.5px] font-semibold ${roleToAdd ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
            >
              {roleToAdd ? 'Check and propose' : 'Choose a role to continue'}
            </button>
            <button type="button" onClick={() => setAdding(false)} className="wc-btn-secondary px-3.5 py-2 text-[13.5px] font-medium cursor-pointer">
              Cancel
            </button>
          </div>
        )}
        {!propose.allowed && (
          <p className="text-[12.5px]" style={muted}>
            {propose.reason}
          </p>
        )}
      </section>

      {/* Blocked attempts stay on the person (logged), also when the attempt was made from the tour. */}
      {!refusal && blockedHere.length > 0 && (
        <div data-tour="tour-people-blocked" className="rounded-[12px] px-4 py-3 space-y-1.5" style={{ backgroundColor: 'var(--wc-bad-soft)', border: '1px solid var(--wc-bad)' }}>
          {blockedHere.map((b) => (
            <div key={`${b.roleId}-${b.at}`}>
              <p className="text-[14px]" style={{ color: 'var(--wc-bad)' }}>
                <b className="font-semibold">{ROLES_BY_ID[b.roleId].name} cannot be added.</b> {b.conflict.reason}
              </p>
              <p className="text-[12.5px]" style={{ color: 'var(--wc-bad)' }}>
                Conflict rule {b.conflict.rule} · attempt by {personNameOf(b.byId)} logged at {clockTime(b.at)}
              </p>
            </div>
          ))}
        </div>
      )}

      {refusal && (
        <div role="alert" className="rounded-[12px] px-4 py-3 space-y-2" style={{ backgroundColor: 'var(--wc-bad-soft)', border: '1px solid var(--wc-bad)' }}>
          <p className="text-[14px]" style={{ color: 'var(--wc-bad)' }}>
            <b className="font-semibold">{ROLES_BY_ID[refusal.roleId].name} cannot be added.</b> {refusal.conflict?.reason ?? refusal.why}
          </p>
          {refusal.conflict && (
            <p className="text-[12.5px]" style={{ color: 'var(--wc-bad)' }}>
              Conflict rule {refusal.conflict.rule} · attempt logged at {refusal.at}
            </p>
          )}
          {refusal.conflict && !askingException && (
            <button type="button" onClick={() => setAskingException(true)} className="wc-btn-secondary px-3 py-1.5 text-[13px] font-medium cursor-pointer">
              Ask the {ROLES_BY_ID[accessRequestDecider('exception', refusal.roleId, rolesOf(viewer))].name} for an exception
            </button>
          )}
          {askingException && (
            <div className="space-y-2">
              <label htmlFor={ids.exception} className="block text-[13px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
                Reason <span className="font-normal" style={muted}>· required</span>
              </label>
              <textarea
                id={ids.exception}
                rows={2}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                className="w-full rounded-[10px] px-3 py-2 text-[14px]"
                style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
              />
              <button
                type="button"
                onClick={sendException}
                disabled={!exceptionReason.trim()}
                className={`px-3.5 py-2 text-[13.5px] font-semibold ${exceptionReason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
              >
                {exceptionReason.trim() ? 'Send for an exception' : 'Give a reason to continue'}
              </button>
            </div>
          )}
        </div>
      )}

      {described.assignments.length > 0 && (
        <section className="space-y-2">
          <h3 className="wc-label">Scope</h3>
          {described.assignments.map((a) => (
            <div key={a.roleId} className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {scopeChips(a.scope).map((c) => (
                  <span key={c} className="wc-chip wc-chip-neutral">
                    {c}
                  </span>
                ))}
              </div>
              <p className="text-[13px]" style={muted}>
                {a.sourceSentence}
              </p>
            </div>
          ))}
        </section>
      )}

      {removal && held.length === 0 && (
        <p className="text-[13.5px]">
          Access ended {clockTime(removal.at)}
          {removal.byId ? ` by ${personNameOf(removal.byId)}` : ' by the directory sync'}: {removal.reason}.
          {removal.released.length > 0 ? ` ${removal.released.join(', ')} returned to the role queue.` : ''}
        </p>
      )}

      {requests.length > 0 && (
        <section className="space-y-4 pt-1" style={{ borderTop: '1px solid var(--wc-line)' }}>
          {[...requests].reverse().map((r) => (
            <div key={r.id} className="pt-4">
              <AccessRequestCard request={r} viewer={viewer} cases={cases} onOpenCase={onOpenCase} />
            </div>
          ))}
        </section>
      )}

      {propose.allowed && held.length > 0 && viewer.id !== personId && (
        <section className="space-y-2 pt-4" style={{ borderTop: '1px solid var(--wc-line)' }}>
          {!removing ? (
            <button type="button" onClick={() => setRemoving(true)} className="wc-btn-secondary px-3.5 py-2 text-[13.5px] font-medium cursor-pointer">
              Remove access
            </button>
          ) : (
            <div className="space-y-2">
              <label htmlFor={ids.remove} className="block text-[13.5px] font-semibold">
                Why does access end? <span className="font-normal" style={muted}>· required</span>
              </label>
              <textarea
                id={ids.remove}
                rows={2}
                value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                className="w-full rounded-[10px] px-3 py-2 text-[14px]"
                style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
              />
              <p className="text-[13px]" style={muted}>
                Every role {name} holds ends now. Cases {name} has taken return to the role queue.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={confirmRemove}
                  disabled={!removeReason.trim()}
                  className={`px-3.5 py-2 text-[13.5px] font-semibold ${removeReason.trim() ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
                >
                  {removeReason.trim() ? 'Confirm: remove access' : 'Give a reason to continue'}
                </button>
                <button type="button" onClick={() => setRemoving(false)} className="wc-btn-secondary px-3.5 py-2 text-[13.5px] font-medium cursor-pointer">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}

      <p className="text-[13px] pt-3" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
        An Admin proposes access and can never approve it.
      </p>
    </aside>
  );
};
