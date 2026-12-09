import React, { useMemo } from 'react';
import { DIRECTORY_SOURCE_NAME, DIRECTORY_SYNC_SCHEDULE } from '../../data/access/directory';
import { ROLES, ROLES_BY_ID } from '../../data/access/roles';
import {
  catalogueEntry,
  foundGroups,
  GO_LIVE_STAGE_NAME,
  GO_LIVE_SIGN_DAY,
  FIRST_DAY_LOG_DAY,
  GO_LIVE_TIMES,
  personName,
  personWithRole,
  setupMapping,
  setupMatchedGroups,
  keptGroups,
  setupRoleHolderIds,
} from '../../data/setupData';
import { caseDecision, sampleSetupReplay } from '../../workspace/replay';
import { modePhrase } from '../../data/digitalEmployeeSteps';

interface LiveOrganisationPageProps {
  organisationName: string;
  /** "Go to the new organisation": the last line of Organisation. */
  otherWorkspaceLabel: string;
  onGoToOtherWorkspace: () => void;
}

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };
const roleName = (roleId: string) => ROLES_BY_ID[roleId as keyof typeof ROLES_BY_ID]?.name ?? roleId;

/**
 * K19, OP-01 rule 2 (limited form): Organisation in the sample organisation. Live versions of the
 * set-up pages, without stage numbers, read from the set-up replayed with default choices
 * (src/workspace/replay.ts): the kept groups, the mapping, the people, the digital employee
 * assignments and the go-live record. `can()` reads the seed; a test holds the two equal.
 */
export const LiveOrganisationPage: React.FC<LiveOrganisationPageProps> = ({ organisationName, otherWorkspaceLabel, onGoToOtherWorkspace }) => {
  const replay = sampleSetupReplay();
  const { state, laterGoLives } = replay;
  const view = useMemo(() => {
    const groups = setupMatchedGroups(state);
    const mapping = setupMapping(state);
    // Kept groups that give no role (the finance mail list, kept for its people only): counted in
    // "Groups kept" as the log counts them, and listed in the mapping with no role.
    const peopleOnly = keptGroups(state)
      .filter((k) => !groups.some((row) => row.groupId === k.id))
      .map((k) => ({ groupId: k.id, people: mapping.people.filter((p) => p.groupIds.includes(k.id)).length }));
    const holders = ROLES.map((r) => ({ roleId: r.id, ids: setupRoleHolderIds(state, r.id) }));
    // The day and decider of each case, from the sample's history (afterGoLive.ts).
    const assignments = state.digital.assignments
      .filter((a) => a.status === 'approved')
      .map((a) => ({ ...a, approved: caseDecision(replay, a.id, a.decidedById), movedUp: a.moveUp ? caseDecision(replay, a.moveUp.id, a.moveUp.decidedById) : null }));
    const kept = keptGroups(state).length;
    return { groups, peopleOnly, kept, leftOut: foundGroups(state).length - kept, peopleRead: mapping.people.length, holders, assignments };
  }, [state, replay]);
  const g = state.goLive;
  const signDay = GO_LIVE_SIGN_DAY.replace(/^\w+ /, '');

  return (
    <div className="max-w-[960px] space-y-5" data-testid="live-organisation">
      <header className="space-y-1.5">
        <p className="wc-label">Organisation</p>
        <h1 className="font-display text-[26px] leading-tight" style={{ color: 'var(--wc-ink)' }}>
          {organisationName}
        </h1>
        <p className="text-[14px]" style={{ color: 'var(--wc-ink)' }}>
          {GO_LIVE_STAGE_NAME} live since {FIRST_DAY_LOG_DAY.replace(/^\w+ /, '')}{laterGoLives.map((r) => `, ${r.stage} since ${r.day.replace(/^\w+ /, '')}`).join('')}. Every change goes through the normal approvals.
        </p>
      </header>

      <section className="wc-card wc-card-pad space-y-2" aria-labelledby="org-directory">
        <h2 id="org-directory" className="wc-card-title">Directory and sync</h2>
        <dl className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px]">
          <dt style={muted}>Source</dt>
          <dd>{DIRECTORY_SOURCE_NAME}</dd>
          <dt style={muted}>Sync</dt>
          <dd>{DIRECTORY_SYNC_SCHEDULE}</dd>
          <dt style={muted}>Groups kept</dt>
          <dd className="tabular-nums">
            {view.kept} <span style={muted}>· {view.leftOut} left out</span>
          </dd>
          <dt style={muted}>People read from them</dt>
          <dd className="tabular-nums">{view.peopleRead}</dd>
        </dl>
      </section>

      <section className="wc-card wc-card-pad space-y-2" aria-labelledby="org-mapping">
        <h2 id="org-mapping" className="wc-card-title">Groups and role mapping</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px] text-left">
            <thead>
              <tr className="wc-label">
                <th scope="col" className="py-2 pr-4 font-semibold">Directory group</th>
                <th scope="col" className="py-2 pr-4 font-semibold">Gives the role</th>
                <th scope="col" className="py-2 font-semibold text-right">People</th>
              </tr>
            </thead>
            <tbody>
              {view.groups.map((row) => (
                <tr key={row.groupId} style={{ borderTop: '1px solid var(--wc-line)' }}>
                  <td className="py-2 pr-4 wc-wrap-anywhere">{row.groupId}</td>
                  <td className="py-2 pr-4">{roleName(row.roleId)}</td>
                  <td className="py-2 text-right tabular-nums">{row.people}</td>
                </tr>
              ))}
              {view.peopleOnly.map((row) => (
                <tr key={row.groupId} style={{ borderTop: '1px solid var(--wc-line)' }}>
                  <td className="py-2 pr-4 wc-wrap-anywhere">{row.groupId}</td>
                  <td className="py-2 pr-4" style={muted}>No role, people only</td>
                  <td className="py-2 text-right tabular-nums">{row.people}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="wc-card wc-card-pad space-y-2" aria-labelledby="org-people">
        <h2 id="org-people" className="wc-card-title">People</h2>
        <ul className="text-[13.5px] grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {view.holders.map((h) => (
            <li key={h.roleId} className="min-w-0 wc-wrap-anywhere">
              <span className="font-medium">{roleName(h.roleId)}</span>{' '}
              <span style={muted}>· {h.ids.length ? h.ids.map(personName).join(', ') : 'No holder'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="wc-card wc-card-pad space-y-2" aria-labelledby="org-digital">
        <h2 id="org-digital" className="wc-card-title">Digital employee assignments</h2>
        <ul className="text-[13.5px] space-y-1.5">
          {view.assignments.map((a) => (
            <li key={a.id}>
              <span className="font-medium">{catalogueEntry(a.employeeId)?.name ?? a.employeeId}</span>{' '}
              <span style={muted}>
                · runs under {roleName(a.roleId)} · {a.moveUp?.status === 'approved' ? modePhrase(a.employeeId, 'acts-within-limits', a.actsWithinLimitsFor) : <>in &quot;proposes only&quot;</>}
              </span>
              <span className="block" style={muted}>
                Assigned {a.approved ? a.approved.day.replace(/^\w+ /, '') : ''}: proposed by {personName(a.proposedById)}, approved by{' '}
                {a.decidedById ? personWithRole(a.decidedById) : 'nobody'}
                {a.moveUp && a.movedUp && (
                  <>
                    . Moved up {a.movedUp.day.replace(/^\w+ /, '')}: raised by {personWithRole(a.moveUp.proposedById)}, approved by {personWithRole(a.movedUp.decidedById)}
                    {a.moveUp.limit ? `. Limit: ${a.moveUp.limit}` : ''}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="wc-card wc-card-pad space-y-2" aria-labelledby="org-golive">
        <h2 id="org-golive" className="wc-card-title">Go-live record</h2>
        <h3 className="text-[13.5px] font-semibold">{GO_LIVE_STAGE_NAME}</h3>
        <dl className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px]">
          {g.controllerSignedById && (
            <>
              <dt style={muted}>Signed first</dt>
              <dd>{personWithRole(g.controllerSignedById)} · {signDay}, {GO_LIVE_TIMES.controllerSigned}</dd>
            </>
          )}
          {g.cfoSignedById && (
            <>
              <dt style={muted}>Signed second</dt>
              <dd>{personWithRole(g.cfoSignedById)} · {signDay}, {GO_LIVE_TIMES.cfoSigned}</dd>
            </>
          )}
          {g.carriedOutById && (
            <>
              <dt style={muted}>Carried out</dt>
              <dd>{personWithRole(g.carriedOutById)} · {signDay}, {GO_LIVE_TIMES.carriedOut}</dd>
            </>
          )}
          {g.observedById && (
            <>
              <dt style={muted}>Observed</dt>
              <dd>{personWithRole(g.observedById)} · {signDay}, {GO_LIVE_TIMES.observed}</dd>
            </>
          )}
          {g.acceptedGaps.map((gap) => (
            <React.Fragment key={gap.roleId}>
              <dt style={muted}>Gap accepted</dt>
              <dd>
                {roleName(gap.roleId)}, by {personWithRole(gap.byId)}. Reason: {gap.reason}
              </dd>
            </React.Fragment>
          ))}
        </dl>
        {laterGoLives.map((r) => (
          <React.Fragment key={r.stage}>
            <h3 className="text-[13.5px] font-semibold pt-2">{r.stage}</h3>
            <dl className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13.5px]">
              {r.steps.map((st) => (
                <React.Fragment key={st.label}>
                  <dt style={muted}>{st.label}</dt>
                  <dd>
                    {personWithRole(st.personId)} · {r.day.replace(/^\w+ /, '')}, {st.time}
                  </dd>
                </React.Fragment>
              ))}
            </dl>
          </React.Fragment>
        ))}
      </section>

      <p className="text-[13px]" style={muted}>
        In a real product the sample organisation would be a separate sandbox tenant that the client&apos;s Admin can switch off.
      </p>
      <p className="text-[14px]">
        <button type="button" onClick={onGoToOtherWorkspace} className="font-semibold hover:underline underline-offset-4 cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
          {otherWorkspaceLabel}
        </button>
      </p>
    </div>
  );
};
