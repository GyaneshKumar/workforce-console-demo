import React from 'react';
import { EmployeeMode } from '../EmployeeMode';
import { holdersOf } from '../../access/can';
import { ACCEPTED_CONFLICT_PAIRS, CONFLICT_PAIRS } from '../../data/access/conflicts';
import { ROLES, ROLES_BY_ID } from '../../data/access/roles';
import { employeeListsFor } from '../../domain/switchOn';
import type { OperationalCase } from '../../types/console';
import type { ConflictPair } from '../../types/access';
import { personNameOf } from './usePeopleAccess';

const muted = { color: 'var(--wc-muted)' } as const;

const Th: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <th scope="col" className={`wc-label px-4 py-3 ${className}`}>
    {children}
  </th>
);

/**
 * Live and designed digital employees of Source to Pay, in that order. D3 (rohan-digital-employees.md
 * section 7, D3 item 5): after "Switch on three more digital employees" the three read live, in proposes only.
 */
export function sourceToPayEmployees(cases: readonly OperationalCase[]) {
  const lists = employeeListsFor(cases);
  return [...lists.live, ...lists.designed];
}

/** Digital employees: each runs under one role, with its mode (K3). */
export const DigitalEmployeesTab: React.FC<{ cases: readonly OperationalCase[]; onOpenEmployeeProfile: (id: string) => void }> = ({ cases, onOpenEmployeeProfile }) => (
  <section className="wc-card overflow-hidden" aria-label="Digital employees">
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[14px]">
        <thead>
          <tr style={{ borderBottom: '1px solid var(--wc-line)' }}>
            <Th className="pl-6">Digital employee</Th>
            <Th>Runs under</Th>
            <Th>Mode</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {sourceToPayEmployees(cases).map((e) => {
            const holders = holdersOf(e.runsUnderRoleId).map(personNameOf);
            return (
              <tr key={e.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                <td className="pl-6 pr-4 py-3 align-top">
                  {e.profileId ? (
                    <button type="button" onClick={() => onOpenEmployeeProfile(e.profileId ?? e.id)} className="font-semibold text-left cursor-pointer hover:underline" style={{ color: 'var(--wc-primary)' }}>
                      {e.name}
                    </button>
                  ) : (
                    <span className="font-semibold">{e.name}</span>
                  )}
                  <span className="block text-[13px]" style={muted}>
                    Identity: service account in the directory
                  </span>
                </td>
                <td className="px-4 py-3 align-top">
                  <span className="wc-chip wc-chip-primary">{ROLES_BY_ID[e.runsUnderRoleId].name}</span>
                  <span className="block text-[13px] mt-1" style={muted}>
                    {holders.length > 0 ? `Held by ${holders.join(', ')}` : 'No holder'}
                  </span>
                </td>
                <td className="px-4 py-3 align-top"><EmployeeMode employeeId={e.id} mode={e.mode} designed={e.catalogueStatus !== 'live'} /></td>
                <td className="px-4 py-3 align-top">
                  <span className={`wc-chip ${e.catalogueStatus === 'live' ? 'wc-chip-ok' : 'wc-chip-neutral'}`}>
                    {e.catalogueStatus === 'live' ? 'Live' : 'Designed, not live'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <p className="px-6 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
      A digital employee borrows the access of the role it runs under, to read and prepare. What it decides itself, and what always goes to a person, is on its row.
    </p>
  </section>
);

/** Roles: owner, role above, directory group and holders, read from the role data. */
export const RolesTab: React.FC = () => (
  <section className="wc-card overflow-hidden" aria-label="Roles">
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[14px]">
        <thead>
          <tr style={{ borderBottom: '1px solid var(--wc-line)' }}>
            <Th className="pl-6">Role</Th>
            <Th>Directory group</Th>
            <Th>Held by</Th>
            <Th>Owner</Th>
            <Th>Role above</Th>
          </tr>
        </thead>
        <tbody>
          {ROLES.map((r) => {
            const holders = holdersOf(r.id).map(personNameOf);
            return (
              <tr key={r.id} style={{ borderTop: '1px solid var(--wc-line)' }}>
                <td className="pl-6 pr-4 py-3 align-top">
                  <span className="font-semibold">{r.name}</span>
                  <span className="block text-[13px]" style={muted}>
                    {r.readOnly ? 'Reads, changes nothing' : r.decidesCases ? 'Decides cases' : 'Does not decide cases'}
                  </span>
                </td>
                <td className="px-4 py-3 align-top">
                  {r.directoryGroups.length > 0 ? r.directoryGroups.map((g) => <code key={g} className="block text-[12.5px]">{g}</code>) : <span className="wc-chip wc-chip-bad">No group</span>}
                </td>
                <td className="px-4 py-3 align-top">{holders.length > 0 ? holders.join(', ') : <span className="wc-chip wc-chip-bad">No holder</span>}</td>
                <td className="px-4 py-3 align-top">{ROLES_BY_ID[r.ownerRoleId].name}</td>
                <td className="px-4 py-3 align-top">{r.roleAboveId ? ROLES_BY_ID[r.roleAboveId].name : 'None'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <p className="px-6 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
      The owner of a role approves who holds it. A role with no group or no holder is a gap.
    </p>
  </section>
);

const side = (a: ConflictPair['a']) =>
  a === 'any-deciding-role' ? 'Any role that decides cases' : a === 'any-other-role' ? 'Any other role' : ROLES_BY_ID[a].name;

/** Conflict rules: the blocking pairs, numbered, and the accepted pair with its control (A5). */
export const ConflictRulesTab: React.FC = () => (
  <section className="wc-card wc-card-pad space-y-4" aria-label="Conflict rules">
    <ol className="space-y-3">
      {CONFLICT_PAIRS.map((p, i) => (
        <li key={`${p.a}-${p.b}`} className="grid grid-cols-[72px_1fr] gap-3">
          <span className="wc-label pt-0.5">Rule {i + 1}</span>
          <span>
            <span className="font-semibold">
              {side(p.a)} with {ROLES_BY_ID[p.b].name}
            </span>
            <span className="wc-chip wc-chip-bad ml-2">Blocks</span>
            <span className="block text-[13.5px]" style={muted}>
              {p.reason}
            </span>
          </span>
        </li>
      ))}
    </ol>
    {ACCEPTED_CONFLICT_PAIRS.map((p) => (
      <div key={`${p.a}-${p.b}`} className="rounded-[12px] px-4 py-3" style={{ backgroundColor: 'var(--wc-ground)', border: '1px solid var(--wc-line)' }}>
        <b className="font-semibold">
          {side(p.a)} with {ROLES_BY_ID[p.b].name}: accepted and flagged, not blocked.
        </b>{' '}
        {p.compensatingControl}
      </div>
    ))}
    <p className="text-[13px]" style={muted}>
      A blocked pair can be held only as an exception the owner of the role approves with a reason.
    </p>
  </section>
);
