import React from 'react';
import { findPerson } from '../data/workspacePeople';
import { EmployeeMode } from '../components/EmployeeMode';
import {
  ArrowLeft,
  Ban,
  Bot,
  CheckCircle2,
  Database,
  HelpCircle,
  Inbox,
  Layers,
  Lock,
  ShieldCheck,
  TrendingUp,
  User,
} from 'lucide-react';
import { DigitalEmployeeProfile, PersonProfile } from '../types/console';
import { asSwitchedOn, getDigitalEmployeeProfile } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import { ROLES_BY_ID } from '../data/access/roles';
import { holdersOf } from '../access/can';
import { DESIGNED_NOT_LIVE, describeAgentLimits } from '../access/agentAccess';
import { formatProcessLabel, pluralize } from '../utils/format';
import { EnableSwitch, type EnablementControl } from '../components/governance/EnableSwitch';
import { employeeRunRefusal, workspaceMode } from '../workspace/enabledEmployees';
import { isEnabledIn, notEnabledForLabel, PAUSED_WAS_DISABLED } from '../data/setup/enablement';

interface EmployeeProfilePageProps {
  employeeId: string;
  onBack?: () => void;
  onOpenPerson?: (personId: string) => void;
  /** EO-04: its joining record during or after set-up, once the owner of a role approved it. */
  joining?: { roleName: string; chipText: string; tone: 'amber' | 'bad' | 'ok'; onOpen: () => void } | null;
  /** D3: `isLive(employeeId, cases)` from the caller: one of the three switched on reads as live, in proposes only. */
  live?: boolean;
  /** Access spec section 14: the "Enabled for Norvik" switch (catalogue digital employees only). */
  enablement?: EnablementControl;
}

export const EmployeeProfilePage: React.FC<EmployeeProfilePageProps> = ({
  employeeId,
  onBack,
  onOpenPerson,
  joining = null,
  live = false,
  enablement,
}) => {
  const card = getDigitalEmployeeProfile(employeeId);
  const profile: DigitalEmployeeProfile | undefined = card && live && card.state !== 'Live' ? asSwitchedOn(card) : card;

  if (!profile) {
    return (
      <div className="space-y-5">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
        </div>
        <div className="wc-card p-8 text-center space-y-2">
          <Bot size={28} className="mx-auto" style={{ color: 'var(--wc-navy-muted)' }} />
          <h2 className="font-display text-[20px] font-medium">Digital employee not found</h2>
          <p className="text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
            No profile exists with identifier &ldquo;{employeeId}&rdquo;.
          </p>
        </div>
      </div>
    );
  }

  const isLive = profile.state === 'Live';
  // Access spec 14.3: a live one that is disabled, or paused until its owner resumes it, is not running; say so in place of its health.
  const notRunning =
    enablement && isLive && profile.department !== 'Oversight' && employeeRunRefusal(enablement.state.setup, profile.id) !== null
      ? isEnabledIn(enablement.state.setup, profile.id)
        ? PAUSED_WAS_DISABLED
        : notEnabledForLabel()
      : null;
  const role = ROLES_BY_ID[profile.runsUnderRoleId];
  const holders = holdersOf(profile.runsUnderRoleId)
    .map((id) => findPerson(id))
    .filter((p): p is PersonProfile => Boolean(p));
  // QA item 3: after a resume it is "proposes only" here too, from the one selector.
  const mode = workspaceMode(enablement?.state.setup, profile.id, { mode: profile.mode }).mode;
  const limits = describeAgentLimits({ ...profile, mode });

  return (
    <div className="space-y-5">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
        >
          <ArrowLeft size={16} />
          <span>Back to previous view</span>
        </button>
      </div>

      {/* EO-04: the joining record, once the owner of a role approved it in set-up */}
      {joining && (
        <section className="wc-card p-5 flex flex-wrap items-center justify-between gap-3" aria-labelledby="profile-joining-title">
          <div className="min-w-0">
            <h2 id="profile-joining-title" className="text-[15px] font-semibold">
              Joining the {joining.roleName} role
            </h2>
            <p className="text-[13.5px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
              Seven steps from proposed to the first review with the owner of the role after 30 days.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`wc-chip wc-chip-${joining.tone}`}>{joining.chipText}</span>
            <button type="button" onClick={joining.onOpen} className="px-3.5 py-2 text-[13px] font-semibold wc-btn-secondary cursor-pointer">
              Open its joining record
            </button>
          </div>
        </section>
      )}

      {/* Header & Section 1 (Brief) & Section 2-3 (Metadata + Reports to) */}
      <section className="wc-card p-5 sm:p-6 space-y-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="wc-badge-data inline-flex items-center gap-1.5">
              <Bot size={14} aria-hidden="true" />
              <span>Digital employee</span>
            </span>

            {isLive ? (
              <span className="wc-badge">
                <span className="wc-dot wc-dot-sage" aria-hidden="true" />
                <span>Live</span>
              </span>
            ) : (
              <span
                className="wc-badge"
                style={{
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                  fontWeight: 400,
                }}
              >
                {DESIGNED_NOT_LIVE}
              </span>
            )}

            {notRunning && (
              <span className="wc-badge" data-not-running>
                <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                <span style={{ color: 'var(--wc-navy)' }}>{notRunning}</span>
              </span>
            )}

            {profile.healthStatus && isLive && !notRunning && (
              <span className="wc-badge">
                <span
                  className={`wc-dot ${
                    profile.healthStatus === 'Healthy'
                      ? 'wc-dot-sage'
                      : profile.healthStatus === 'Attention'
                        ? 'wc-dot-tan'
                        : 'wc-dot-brick'
                  }`}
                  aria-hidden="true"
                />
                <span style={{ color: 'var(--wc-navy)' }}>
                  {profile.healthStatus}
                </span>
              </span>
            )}
          </div>

          <h2 className="font-display text-[26px] sm:text-[28px] font-medium leading-tight wc-wrap-anywhere">
            {profile.title}
          </h2>
        </div>

        {/* Access spec section 14: enabled for the organisation (the Supervisor is a platform control, not in the catalogue). */}
        {enablement && profile.department !== 'Oversight' && (
          <div className="rounded-[10px] px-3.5 py-3" style={{ border: '1px solid var(--wc-line)' }}>
            <EnableSwitch control={enablement} employeeId={profile.id} />
          </div>
        )}

        {/* Section 1: Brief */}
        <p
          className="text-[15px] leading-relaxed pl-3.5 py-0.5 wc-wrap-anywhere"
          style={{ borderLeft: '2px solid var(--wc-navy)' }}
        >
          {profile.brief}
        </p>

        {/* Section 2 & 3: Department, Process, Steps, Reports to */}
        <div
          className="pt-3 flex flex-wrap items-center gap-x-6 gap-y-3 text-[13px]"
          style={{ borderTop: '1px solid var(--wc-border)' }}
        >
          <div className="flex items-center gap-2">
            <span className="font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              Department:
            </span>
            <span className="wc-badge-data">{profile.department}</span>
          </div>

          {profile.process && (
            <div className="flex items-center gap-2">
              <span className="font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Process:
              </span>
              <span className="wc-badge-data">
                {formatProcessLabel(profile.process)}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium mr-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
              Steps:
            </span>
            {profile.steps.map((st) => (
              <span key={st} className="wc-badge-data font-mono text-[12px]">
                {st}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              Runs under:
            </span>
            <span className="wc-chip wc-chip-primary">{role.name}</span>
            {holders.length > 0 ? (
              holders.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onOpenPerson?.(h.id)}
                  disabled={!onOpenPerson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[13px] font-medium wc-btn-outline cursor-pointer"
                >
                  <User size={14} style={{ color: 'var(--wc-navy-muted)' }} />
                  <span>{h.name}</span>
                </button>
              ))
            ) : (
              <span style={{ color: 'var(--wc-navy-muted)' }}>No one holds this role</span>
            )}
          </div>
        </div>

        {/* Health note if present */}
        {profile.healthNote && (
          <div
            className="p-3.5 wc-control text-[13px] flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--wc-surface-subtle)',
              border: '1px solid var(--wc-border)',
            }}
          >
            <ShieldCheck size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--wc-navy-muted)' }} />
            <span className="wc-wrap-anywhere">
              <strong className="font-medium">Operational note:</strong> {profile.healthNote}
            </span>
          </div>
        )}
      </section>

      {/* K3: the role it runs under, its owner and its limits, from the access data */}
      <section className="wc-card p-5 sm:p-6 space-y-4" aria-labelledby="runs-under-heading">
        <div className="min-w-0">
          <h3 id="runs-under-heading" className="font-display text-[20px] font-medium flex items-center gap-2">
            <Lock size={18} style={{ color: 'var(--wc-navy-muted)' }} />
            <span>Runs under {role.name}</span>
          </h3>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
            {/* PR 17 item 2: worded per mode, so it never contradicts the mode line ("Runs its steps itself"). */}
            {isLive ? `It sees what the ${role.name} sees.` : `Once live, it would see what the ${role.name} sees.`}{' '}
            {!isLive
              ? 'It would prepare and propose; a person would decide every case it raises. It never approves a change or stops a digital employee.'
              : mode === 'acts-within-limits'
              ? 'Within its limits it carries out its steps itself; every case it raises is decided by a person. It never approves a change or stops a digital employee.'
              : 'It prepares and proposes; a person decides every case it raises. It never approves a change or stops a digital employee.'}
          </p>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
          <div className="min-w-0">
            <dt className="wc-label">Role owner</dt>
            <dd className="text-[15px] font-medium">{ROLES_BY_ID[role.ownerRoleId].name}</dd>
          </div>
          <div className="min-w-0">
            <dt className="wc-label">Mode</dt>
            <dd className="text-[15px] font-medium">
              {isLive ? (
                <EmployeeMode employeeId={profile.id} mode={mode} />
              ) : (
                <span className="flex flex-col items-start gap-1">
                  <span>{DESIGNED_NOT_LIVE}</span>
                  <EmployeeMode employeeId={profile.id} mode={profile.mode} designed />
                </span>
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="wc-label">Raises cases</dt>
            <dd className="text-[15px] font-medium">{!isLive ? 'No, not live' : profile.raisesCaseTypes.length > 0 ? 'Yes, for a person to decide' : 'No'}</dd>
          </div>
        </dl>
        {(limits.own.length > 0 || limits.proposes.length > 0) && (
          <table className="w-full text-[13px]">
            <caption className="sr-only">Limits from the authority table</caption>
            <thead>
              <tr style={{ color: 'var(--wc-navy-muted)' }}>
                <th scope="col" className="text-left font-medium py-1.5">Case and amount</th>
                <th scope="col" className="text-left font-medium py-1.5">Who decides</th>
              </tr>
            </thead>
            <tbody>
              {[...limits.own, ...limits.proposes].map((line) => (
                <tr key={`${line.what}-${line.who}`} style={{ borderTop: '1px solid var(--wc-border)' }}>
                  <td className="py-1.5 pr-3 wc-wrap-anywhere">{line.what}</td>
                  <td className="py-1.5 wc-wrap-anywhere">{line.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Section 4: Responsibilities */}
      <section className="wc-card p-5 sm:p-6 space-y-3">
        <h3 className="font-display text-[20px] font-medium flex items-center gap-2">
          <Layers size={18} style={{ color: 'var(--wc-navy-muted)' }} />
          <span>What it covers</span>
        </h3>
        <ul className="space-y-2 text-[15px]">
          {profile.responsibilities.map((resp, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="wc-dot wc-dot-navy mt-2 shrink-0" aria-hidden="true" />
              <span className="leading-relaxed wc-wrap-anywhere">{resp}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Section 5: Decision tiers (3 columns) */}
      <section className="wc-card p-5 sm:p-6 space-y-4">
        <div className="min-w-0">
          <h3 className="font-display text-[20px] font-medium flex items-center gap-2">
            <ShieldCheck size={18} style={{ color: 'var(--wc-navy-muted)' }} />
            <span>Decision tiers</span>
          </h3>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
            Policy-governed separation between autonomous actions, advisory proposals, and exclusive human authority.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="wc-tile-cream p-4 space-y-2.5 min-w-0">
            <div
              className="flex items-center gap-2 pb-2"
              style={{ borderBottom: '1px solid var(--wc-border)' }}
            >
              <CheckCircle2 size={16} style={{ color: 'var(--wc-navy-muted)' }} className="shrink-0" />
              <h4 className="text-[13px] font-semibold">Acts within policy</h4>
            </div>
            <ul className="space-y-2 text-[13px]">
              {profile.decisionTiers.actsWithinPolicy.map((item, i) => (
                <li key={i} className="flex items-start gap-2 leading-snug">
                  <span className="wc-dot wc-dot-sage mt-1.5 shrink-0" aria-hidden="true" />
                  <span className="wc-wrap-anywhere">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="wc-tile-cream p-4 space-y-2.5 min-w-0">
            <div
              className="flex items-center gap-2 pb-2"
              style={{ borderBottom: '1px solid var(--wc-border)' }}
            >
              <HelpCircle size={16} style={{ color: 'var(--wc-navy-muted)' }} className="shrink-0" />
              <h4 className="text-[13px] font-semibold">Recommends, person approves</h4>
            </div>
            <ul className="space-y-2 text-[13px]">
              {profile.decisionTiers.recommendsPersonApproves.map((item, i) => (
                <li key={i} className="flex items-start gap-2 leading-snug">
                  <span className="wc-dot wc-dot-tan mt-1.5 shrink-0" aria-hidden="true" />
                  <span className="wc-wrap-anywhere">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="wc-tile-cream p-4 space-y-2.5 min-w-0">
            <div
              className="flex items-center gap-2 pb-2"
              style={{ borderBottom: '1px solid var(--wc-border)' }}
            >
              <Lock size={16} style={{ color: 'var(--wc-navy)' }} className="shrink-0" />
              <h4 className="text-[13px] font-semibold">What stays with people</h4>
            </div>
            <ul className="space-y-2 text-[13px]">
              {profile.decisionTiers.peopleDecide.map((item, i) => (
                <li key={i} className="flex items-start gap-2 leading-snug">
                  <span className="wc-dot wc-dot-navy mt-1.5 shrink-0" aria-hidden="true" />
                  <span className="wc-wrap-anywhere">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* rohan-digital-employees section 3: every Inbox item it raises, after the decision tiers */}
      <section className="wc-card p-5 sm:p-6 space-y-3" aria-labelledby="sends-to-people-heading">
        <div className="min-w-0">
          <h3 id="sends-to-people-heading" className="font-display text-[20px] font-medium flex items-center gap-2">
            <Inbox size={18} style={{ color: 'var(--wc-navy-muted)' }} />
            <span>{isLive ? 'What it sends to people' : 'What it would send to people'}</span>
          </h3>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
            {isLive
              ? 'Each item lands in the Inbox of every person who holds the deciding role.'
              : 'Once live, each item would land in the Inbox of every person who holds the deciding role.'}
          </p>
        </div>
        {profile.inboxItems.length > 0 ? (
          <ul className="text-[13px]">
            {profile.inboxItems.map((item) => (
              <li
                key={item.example}
                className="py-2.5 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1 min-w-0"
                style={{ borderTop: '1px solid var(--wc-border)' }}
              >
                <span className="md:col-span-5 text-[15px] font-medium wc-wrap-anywhere">
                  <span className="wc-chip wc-chip-neutral mr-1.5 align-middle">Example</span>
                  {item.example}
                </span>
                <span className="md:col-span-3 wc-wrap-anywhere">
                  Goes to {ROLES_BY_ID[item.goesToRoleId].name}
                  {item.goesToNote}
                </span>
                <span className="md:col-span-4 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {item.when}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
            Nothing. It raises no case for a person.
          </p>
        )}
      </section>

      {/* Section 6: Systems (Reads & Writes) */}
      <section className="wc-card p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-[20px] font-medium flex items-center gap-2">
          <Database size={18} style={{ color: 'var(--wc-navy-muted)' }} />
          <span>Systems</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="wc-tile-cream p-4 space-y-2 min-w-0">
            <div
              className="text-[13px] font-medium pb-1.5"
              style={{ color: 'var(--wc-navy-muted)', borderBottom: '1px solid var(--wc-border)' }}
            >
              Reads ({pluralize(profile.systems.reads.length, 'source')})
            </div>
            <ul className="space-y-1.5 text-[14px]">
              {profile.systems.reads.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[12px] shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                    ↳
                  </span>
                  <span className="wc-wrap-anywhere">{r}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="wc-tile-cream p-4 space-y-2 min-w-0">
            <div
              className="text-[13px] font-medium pb-1.5"
              style={{ color: 'var(--wc-navy-muted)', borderBottom: '1px solid var(--wc-border)' }}
            >
              Writes ({pluralize(profile.systems.writes.length, 'target')})
            </div>
            <ul className="space-y-1.5 text-[14px]">
              {profile.systems.writes.map((w, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[12px] shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                    ↳
                  </span>
                  <span className="wc-wrap-anywhere">{w}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section 7: Never does */}
      <section className="wc-card p-5 sm:p-6 space-y-3">
        <h3 className="font-display text-[20px] font-medium flex items-center gap-2">
          <Ban size={18} style={{ color: 'var(--wc-navy-muted)' }} />
          <span>Never does</span>
        </h3>
        <p className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
          Hard governance constraints enforced by the Supervisor. Any attempt triggers an immediate automated halt and escalation.
        </p>
        <ul className="space-y-2 text-[15px]">
          {profile.neverDoes.map((nd, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="wc-dot wc-dot-brick mt-2 shrink-0" aria-hidden="true" />
              <span className="leading-relaxed wc-wrap-anywhere">{nd}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Section 8: Measures */}
      <section className="wc-card p-5 sm:p-6 space-y-3">
        <h3 className="font-display text-[20px] font-medium flex items-center gap-2">
          <TrendingUp size={18} style={{ color: 'var(--wc-navy-muted)' }} />
          <span>Measures</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {profile.measures.map((m, i) => (
            <div key={i} className="wc-tile-cream p-4 space-y-1 min-w-0">
              <div className="text-[13px] font-medium leading-tight" style={{ color: 'var(--wc-navy-muted)' }}>
                {m.label}
              </div>
              <div className="font-display text-[22px] font-medium tabular-nums">{m.value}</div>
              {m.trend && (
                <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                  {m.trend}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
