import { IdentityPanel } from '../components/people/IdentityPanel';
import type { OperationalCase } from '../types/console';
import React, { useEffect, useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { rolesOf } from '../access/can';
import { canDecideAccessRequest, recordPersonId } from '../access/directorySync';
import { NORVIK_DIRECTORY } from '../data/access/directory';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import { CONFLICT_PAIRS } from '../data/access/conflicts';
import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { JOINER_TOUR_PERSON_ID, PEOPLE, ROUTE_TITLES } from '../data/mockData';
import type { PersonProfile } from '../types/console';
import { AccessRequestCard } from '../components/people/AccessRequestCard';
import { IdentityCard } from '../components/people/IdentityCard';
import { PersonPanel } from '../components/people/PersonPanel';
import { ConflictRulesTab, DigitalEmployeesTab, RolesTab, sourceToPayEmployees } from '../components/people/ReferenceTabs';
import { scopeChips } from '../components/people/peopleFormat';
import { directoryRecordOf, personNameOf, type PeopleAccess } from '../components/people/usePeopleAccess';
import { handleTabListKeyDown } from '../utils/tabListKeys';
import { ExceptionHoldersCard } from '../components/setup/ExceptionHoldersCard';
import { setupExceptionHoldingOf, type SetupState } from '../data/setupData';

const muted = { color: 'var(--wc-muted)' } as const;

type TabId = 'people' | 'digital' | 'roles' | 'conflicts';

interface Props {
  viewer: PersonProfile;
  access: PeopleAccess;
  initialPersonId?: string | null;
  onClearInitialPersonId?: () => void;
  onOpenEmployeeProfile: (employeeId: string) => void;
  /** D3: the cases, so the Digital employees tab reads the three switched on as live (`employeeListsFor`). */
  cases: readonly OperationalCase[];
  /** A waiting request is decided on its case in the approver's Inbox. */
  onOpenCase: (caseId: string) => void;
  /** A new organisation's set-up: its exception holdings are listed and labelled (Kiran section 13). */
  setup?: SetupState | null;
}

/** Everyone People and access lists: the directory first, then any console person not in it. */
function listedPersonIds(): string[] {
  const fromDirectory = NORVIK_DIRECTORY.map(recordPersonId);
  const others = PEOPLE.map((p) => p.id).filter((id) => !fromDirectory.includes(id));
  return [...fromDirectory, ...others];
}

/**
 * People and access (K10, Iris UI-14 t3): who holds which role and scope, from the simulated
 * directory, with the access requests role owners decide. Tabs: People, Digital employees,
 * Roles, Conflict rules. Nothing here edits access directly: every change is a request.
 */
export const PeopleAccessPage: React.FC<Props> = ({ viewer, access, initialPersonId, onClearInitialPersonId, onOpenEmployeeProfile, cases, onOpenCase, setup = null }) => {
  const { state } = access;
  const [tab, setTab] = useState<TabId>('people');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchId = useId();

  useEffect(() => {
    if (!initialPersonId) return;
    setTab('people');
    setSelectedId(initialPersonId);
  }, [initialPersonId]);

  const select = (personId: string | null) => {
    setSelectedId(personId);
    setTab('people');
    if (!personId) onClearInitialPersonId?.();
  };

  const mine = state.requests.filter((r) => r.status === 'waiting' && canDecideAccessRequest(viewer, r).allowed);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listedPersonIds()
      .map((id) => {
        const record = directoryRecordOf(id);
        const assignments = ROLE_ASSIGNMENTS.filter((a) => a.personId === id);
        const waiting = state.requests.filter((r) => r.personId === id && r.status === 'waiting');
        const ended = state.removals.some((r) => r.personId === id);
        const held = rolesOf({ id });
        const status =
          held.length > 0
            ? waiting.length > 0
              ? { text: 'Change waiting', tone: 'amber' }
              : { text: 'Active', tone: 'ok' }
            : waiting.length > 0
              ? { text: 'Waiting for approval', tone: 'amber' }
              : ended
                ? { text: 'Access ended', tone: 'neutral' }
                : { text: 'No console access', tone: 'neutral' };
        return { id, name: personNameOf(id), record, assignments, waiting, status };
      })
      .filter((r) => {
        if (!q) return true;
        const text = [r.name, r.record?.jobTitle ?? '', ...r.assignments.map((a) => ROLES_BY_ID[a.roleId].name), ...r.waiting.map((w) => ROLES_BY_ID[w.roleId].name)]
          .join(' ')
          .toLowerCase();
        return text.includes(q);
      });
    // `state` covers every change to assignments and requests.
  }, [query, state]);

  const withAccess = listedPersonIds().filter((id) => rolesOf({ id }).length > 0).length;
  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'people', label: 'People', count: withAccess },
    { id: 'digital', label: 'Digital employees', count: sourceToPayEmployees(cases).length },
    { id: 'roles', label: 'Roles', count: ROLES.length },
    { id: 'conflicts', label: 'Conflict rules', count: CONFLICT_PAIRS.length },
  ];

  return (
    <div className="max-w-[1320px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[34px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
          {ROUTE_TITLES.directory}
        </h1>
        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            Search people and roles
          </label>
          <Search size={15} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2" style={muted} />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setTab('people');
            }}
            placeholder="Search people and roles"
            className="rounded-full pl-9 pr-4 py-2 text-[14px] w-[260px]"
            style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
          />
        </div>
      </div>

      {mine.length > 0 && (
        <section data-tour="tour-people-waiting" className="wc-card-next wc-card-pad space-y-5" aria-labelledby="waiting-title">
          <h2 id="waiting-title" className="wc-card-title">
            Waiting for your approval · {mine.length}
          </h2>
          {mine.map((r) => (
            <div key={r.id} className="pt-4" style={{ borderTop: '1px solid var(--wc-line)' }}>
              {r.personId === JOINER_TOUR_PERSON_ID ? (
                <div data-tour="tour-people-joiner-request">
                  <AccessRequestCard request={r} viewer={viewer} cases={cases} onOpenCase={onOpenCase} />
                </div>
              ) : (
                <AccessRequestCard request={r} viewer={viewer} cases={cases} onOpenCase={onOpenCase} />
              )}
            </div>
          ))}
        </section>
      )}

      <IdentityCard viewer={viewer} access={access} onSelectPerson={(id) => select(id)} />

      {setup && <ExceptionHoldersCard setup={setup} />}

      <div role="tablist" onKeyDown={handleTabListKeyDown} aria-label="People and access" className="flex flex-wrap gap-6" style={{ borderBottom: '1px solid var(--wc-line)' }}>
        {tabs.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`people-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`people-panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className="pb-2.5 text-[15px] font-medium cursor-pointer tabular-nums"
              style={{ color: on ? 'var(--wc-primary)' : 'var(--wc-muted)', borderBottom: on ? '2px solid var(--wc-primary)' : '2px solid transparent', marginBottom: -1 }}
            >
              {t.label} · {t.count}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`people-panel-${tab}`} aria-labelledby={`people-tab-${tab}`}>
        {tab === 'people' && (
          <div className={`grid gap-5 ${selectedId ? 'xl:grid-cols-[minmax(0,1fr)_420px]' : ''}`}>
            <section className="wc-card overflow-hidden" aria-label="People">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[14px]">
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--wc-line)' }}>
                      <th scope="col" className="wc-label pl-6 pr-4 py-3 min-w-[190px]">Person</th>
                      <th scope="col" className="wc-label px-4 py-3">Role</th>
                      <th scope="col" className="wc-label px-4 py-3">Scope</th>
                      <th scope="col" className="wc-label px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-6 py-6 text-center" style={muted}>
                          Nobody matches this search.
                        </td>
                      </tr>
                    )}
                    {rows.map((r) => {
                      const on = r.id === selectedId;
                      return (
                        <tr
                          key={r.id}
                          style={{ borderTop: '1px solid var(--wc-line)', backgroundColor: on ? 'var(--wc-primary-soft)' : undefined, boxShadow: on ? 'inset 3px 0 0 var(--wc-primary)' : undefined }}
                        >
                          <td className="pl-6 pr-4 py-3 align-top">
                            <button type="button" onClick={() => select(on ? null : r.id)} aria-pressed={on} className="font-semibold text-left cursor-pointer hover:underline" style={{ color: 'var(--wc-ink)' }}>
                              {r.name}
                            </button>
                            <span className="block text-[13px]" style={muted}>
                              {r.record ? `${r.record.jobTitle} · Entra ID${r.record.status === 'disabled' ? ' · disabled' : ''}` : 'Not in the directory'}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className="flex flex-wrap gap-1.5">
                              {r.assignments.map((a) => (
                                <span key={a.roleId} className="wc-chip wc-chip-primary">
                                  {ROLES_BY_ID[a.roleId].name}
                                  {a.source === 'exception' || (setup && setupExceptionHoldingOf(setup, a.roleId, r.id)) ? ' · exception' : ''}
                                </span>
                              ))}
                              {r.waiting.map((w) => (
                                <span key={w.id} className="wc-chip wc-chip-amber">
                                  {ROLES_BY_ID[w.roleId].name} · waiting
                                </span>
                              ))}
                              {r.assignments.length === 0 && r.waiting.length === 0 && (
                                <span className="text-[13px]" style={muted}>
                                  No role
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className="flex flex-wrap gap-1.5">
                              {[...new Set([...r.assignments.map((a) => a.scope), ...r.waiting.map((w) => w.scope)].flatMap(scopeChips))].map((c) => (
                                <span key={c} className="wc-chip wc-chip-neutral">
                                  {c}
                                </span>
                              ))}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className={`wc-chip wc-chip-${r.status.tone}`}>
                              {r.status.tone === 'amber' && <span className="wc-dot wc-dot-amber" aria-hidden="true" />}
                              {r.status.text}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="px-6 py-3 text-[13px]" style={{ ...muted, borderTop: '1px solid var(--wc-line)' }}>
                Showing {rows.length} of {listedPersonIds().length} people in the directory. Roles come from directory groups; the console adds scope,
                the conflict check and the role owner's approval.
              </p>
            </section>
            {selectedId && <PersonPanel personId={selectedId} viewer={viewer} access={access} onClose={() => select(null)} cases={cases} onOpenCase={onOpenCase} />}
          </div>
        )}
        {tab === 'digital' && <DigitalEmployeesTab cases={cases} onOpenEmployeeProfile={onOpenEmployeeProfile} />}
        {tab === 'roles' && <RolesTab />}
        {tab === 'conflicts' && <ConflictRulesTab />}
      </div>

      <IdentityPanel />
    </div>
  );
};
