import React from 'react';
import { can } from '../../access/can';
import { recordPersonId } from '../../access/directorySync';
import {
  DIRECTORY_LAST_SYNC_AT,
  DIRECTORY_READS,
  DIRECTORY_SOURCE_NAME,
  DIRECTORY_SYNC_SCHEDULE,
  NORVIK_DIRECTORY,
  NORVIK_GROUP_MAPPING,
} from '../../data/access/directory';
import { ROLES, ROLES_BY_ID } from '../../data/access/roles';
import { ROLE_ASSIGNMENTS } from '../../data/access/assignments';
import { DIRECTORY_SOURCES } from '../../data/setupData';
import { logDateLabel } from '../../audit/ledger';
import type { PersonProfile } from '../../types/console';
import { clockTime } from '../../utils/caseView';
import { personNameOf, type PeopleAccess, type RoleSource } from './usePeopleAccess';

const muted = { color: 'var(--wc-muted)' } as const;

interface Props {
  viewer: PersonProfile;
  access: PeopleAccess;
  onSelectPerson: (personId: string) => void;
}

/**
 * K10 Identity card: the simulated Microsoft Entra ID connection, "Sync now", and the "Source of
 * roles" choice. IAM roles shows the IAM variant as read-only text (K10 acceptance).
 */
export const IdentityCard: React.FC<Props> = ({ viewer, access, onSelectPerson }) => {
  const { state } = access;
  const lastSync = state.syncs[state.syncs.length - 1];
  const propose = can(viewer, 'people.propose');
  const iam = state.source === 'iam-roles';
  const syncReason = !propose.allowed ? propose.reason : iam ? 'This demo simulates Microsoft Entra ID only. Choose Directory groups to test or sync.' : null;
  const [message, setMessage] = React.useState<string | null>(null);
  const source = DIRECTORY_SOURCES.find((s) => s.id === state.source) ?? DIRECTORY_SOURCES[0];
  const groupsRoles = ROLES.filter((r) => r.directoryGroups.length > 0);

  const press = () => setMessage(access.syncNow(viewer));

  const statusOf = (personId: string, kind: 'joiner' | 'mover' | 'leaver') => {
    if (kind === 'leaver') return { text: 'Access ended', tone: 'neutral' };
    const req = [...state.requests].reverse().find((r) => r.personId === personId);
    if (!req) return { text: 'Blocked by a conflict rule', tone: 'bad' };
    if (req.status === 'waiting') return { text: 'Waiting for approval', tone: 'amber' };
    return req.status === 'approved' ? { text: 'Approved', tone: 'ok' } : { text: 'Rejected', tone: 'neutral' };
  };

  return (
    <section className="wc-card wc-card-pad space-y-4" aria-labelledby="identity-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[420px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="wc-chip wc-chip-neutral">Simulated for the demo</span>
            <span className="wc-chip wc-chip-ok">
              <span className="wc-dot wc-dot-ok" aria-hidden="true" />
              Connected
            </span>
          </div>
          <h2 id="identity-title" className="mt-2 text-[20px] font-semibold" style={{ color: 'var(--wc-ink)' }}>
            Identity · {DIRECTORY_SOURCE_NAME}
          </h2>
          <p className="text-[13.5px]" style={muted}>
            Reads {DIRECTORY_READS.toLowerCase()}. Sync: {DIRECTORY_SYNC_SCHEDULE.toLowerCase()}. Last sync{' '}
            {lastSync ? `${logDateLabel(lastSync.at)} · ${personNameOf(lastSync.byId)}` : `${logDateLabel(DIRECTORY_LAST_SYNC_AT)} · scheduled`}.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div role="radiogroup" aria-label="Source of roles" className="inline-flex rounded-[10px] overflow-hidden" style={{ border: '1px solid var(--wc-line-strong)' }}>
            {DIRECTORY_SOURCES.map((s) => {
              const on = state.source === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => access.setSource(s.id as RoleSource)}
                  className="px-3.5 py-2 text-[13.5px] font-medium cursor-pointer"
                  style={on ? { backgroundColor: 'var(--wc-primary)', color: 'var(--wc-card)' } : { backgroundColor: 'var(--wc-card)', color: 'var(--wc-ink)' }}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-tour="tour-people-sync"
            onClick={press}
            disabled={Boolean(syncReason)}
            aria-describedby={syncReason ? 'sync-unavailable' : undefined}
            className={`px-4 py-2 text-[13.5px] font-semibold ${syncReason ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'}`}
          >
            Sync now
          </button>
        </div>
      </div>
      {syncReason && (
        <p id="sync-unavailable" className="text-[13px] text-right" style={muted}>
          {syncReason}
        </p>
      )}
      {message && (
        <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {message}
        </p>
      )}

      <p className="text-[13.5px]">{source.explanation}</p>

      {iam && (
        <div className="rounded-[12px] px-4 py-3 space-y-1.5" style={{ border: '1px dashed var(--wc-line-strong)' }}>
          <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
            If the source is IAM roles
          </div>
          <p className="text-[13.5px]">
            The same role arrives already approved, so the console shows it and offers no edit controls. In both cases the console still owns the
            authority table, the routing table and the log.
          </p>
          <p className="text-[13px] tabular-nums" style={muted}>
            Would publish {groupsRoles.length} roles · would receive {ROLE_ASSIGNMENTS.length} assignments
          </p>
        </div>
      )}

      {lastSync && !iam && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { n: lastSync.result.groupsFound, label: 'groups found' },
              { n: lastSync.result.peopleFound, label: 'people found' },
              { n: lastSync.result.joiners.length, label: lastSync.result.joiners.length === 1 ? 'joiner' : 'joiners' },
              { n: lastSync.result.movers.length + lastSync.result.leavers.length, label: 'movers or leavers' },
            ].map((f) => (
              <div key={f.label} className="rounded-[12px] px-4 py-3" style={{ border: '1px solid var(--wc-line)' }}>
                <div className="wc-figure text-[26px]">{f.n}</div>
                <div className="text-[13px]" style={muted}>
                  {f.label}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[13.5px] rounded-[10px] px-3.5 py-2.5" style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}>
            <b className="font-semibold">A sync gives nobody access.</b> It proposes a role. The owner of that role approves it.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <caption className="text-left wc-card-title pb-2">What changed in the sync at {clockTime(lastSync.at)}</caption>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--wc-line)' }}>
                  <th scope="col" className="wc-label py-2 pr-3">Change</th>
                  <th scope="col" className="wc-label py-2 pr-3">Person</th>
                  <th scope="col" className="wc-label py-2 pr-3">Directory group</th>
                  <th scope="col" className="wc-label py-2 pr-3">Role</th>
                  <th scope="col" className="wc-label py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {[...lastSync.result.joiners, ...lastSync.result.movers, ...lastSync.result.leavers].map((c) => {
                  const record = NORVIK_DIRECTORY.find((r) => recordPersonId(r) === c.personId);
                  const status = statusOf(c.personId, c.kind);
                  const roleText =
                    c.kind === 'leaver'
                      ? `${c.remove.map((id) => ROLES_BY_ID[id].name).join(', ')} ends`
                      : [
                          ...c.add.map((a) => `${ROLES_BY_ID[a.roleId].name} proposed`),
                          ...c.remove.map((id) => `${ROLES_BY_ID[id].name} ends on approval`),
                        ].join(' · ');
                  return (
                    <tr key={`${c.kind}-${c.personId}`} style={{ borderTop: '1px solid var(--wc-line)' }}>
                      <td className="py-2.5 pr-3 align-top">
                        <span className="wc-chip wc-chip-primary">{c.kind === 'joiner' ? 'Joiner' : c.kind === 'mover' ? 'Mover' : 'Leaver'}</span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <button type="button" onClick={() => onSelectPerson(c.personId)} className="font-semibold underline-offset-2 hover:underline cursor-pointer text-left" style={{ color: 'var(--wc-primary)' }}>
                          {personNameOf(c.personId)}
                        </button>
                        <span className="block text-[12.5px]" style={muted}>
                          {record ? `${record.jobTitle} · ${record.department}${record.changedOn ? ` · changed ${record.changedOn}` : ''}` : 'No longer in the directory'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 align-top">
                        <code className="text-[12.5px]">{c.kind === 'leaver' ? 'Account disabled' : c.add.map((a) => a.group).join(', ')}</code>
                      </td>
                      <td className="py-2.5 pr-3 align-top">{roleText}</td>
                      <td className="py-2.5 align-top">
                        <span className={`wc-chip wc-chip-${status.tone}`}>
                          {status.tone === 'amber' && <span className="wc-dot wc-dot-amber" aria-hidden="true" />}
                          {status.text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[13px]" style={muted}>
            {lastSync.result.unchanged} people with access match the directory. {NORVIK_GROUP_MAPPING.length} groups give a console role.
          </p>
        </div>
      )}
    </section>
  );
};
