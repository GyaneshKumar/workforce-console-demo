import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { can, holdersOf, holdsRole } from '../access/can';
import { findDecidingRow } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import { PEOPLE } from '../data/mockData';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { money } from '../data/s2pStory';
import type { RoleId } from '../types/access';
import type { CaseActor, CaseRelatedRecord, RichText } from '../types/caseDetail';
import type { OperationalCase, PersonProfile } from '../types/console';
import {
  caseContext,
  caseDocuments,
  caseListOrder,
  caseTypeChoices,
  caseTypeState,
  clockTime,
  evidenceSummary,
  genericChoices,
  handlerOutcome,
  hoursLeft,
  isEvidenceReceived,
  neighbours,
  outcomesFor,
  stepLine,
  timeLeftText,
} from '../utils/caseView';
import { casesVisibleTo } from '../utils/visibleCases';
import { sentBackSubLine } from '../utils/casesList';
import { caseTypeDef } from '../domain/decide';
import { ActivityList, type ActivityRow } from '../components/case/ActivityList';
import { logEntriesForCase } from '../data/auditLog';
import type { ChainedLogEntry } from '../utils/auditChain';
import { DecisionCard, type DecisionCardMode } from '../components/case/DecisionCard';
import { DocumentCard } from '../components/case/DocumentCard';
import { StepLine } from '../components/case/StepLine';
import type { PendingDecision } from '../components/case/usePendingDecision';
import { actingRoleOf, mayTakeOver, outsideOwnRow, outsideOwnRowPhrase } from '../access/decision';

interface CasePageProps {
  caseId: string;
  cases: OperationalCase[];
  currentUser: PersonProfile;
  /** The demo clock, ISO local time "YYYY-MM-DDTHH:MM" (K6). */
  now: string;
  pending: PendingDecision | null;
  onDecide: (decision: Omit<PendingDecision, 'writeAt'>) => void;
  onUndo: () => void;
  /** K5: "Take this case", Release and Take over (with a reason). */
  onTakeCase: (caseId: string) => void;
  onReleaseCase: (caseId: string) => void;
  onTakeOverCase: (caseId: string, reason: string) => void;
  onOpenCase: (caseId: string) => void;
  onBackToCases: () => void;
  /** The tour step's pre-filled choice and reason for this case (CFO tour step 5). */
  decisionPrefill?: { choiceId: string; reason: string } | null;
  /** The whole hash-chained audit log, for this case's evidence pack (review item M4). */
  auditLog?: ChainedLogEntry[];
}

type TabId = 'activity' | 'documents' | 'related' | 'notes';

const personName = (id: string) => PEOPLE.find((p) => p.id === id)?.name;
const roleName = (id: RoleId) => ROLES_BY_ID[id].name;

/** "Controller · Claire Bennett", or the role alone when nobody holds it. */
function roleWithHolders(roleId: RoleId): string {
  const names = holdersOf(roleId).map(personName).filter((n): n is string => Boolean(n));
  return names.length > 0 ? `${roleName(roleId)} · ${names.join(', ')}` : roleName(roleId);
}

function actorText(actor: CaseActor | undefined): { actor?: string; role?: string } {
  if (!actor) return {};
  if (actor.kind === 'digital') {
    return {
      actor: getDigitalEmployeeProfile(actor.employeeId)?.name ?? actor.employeeId,
      role: `running under ${roleName(actor.runningUnderRoleId)}`,
    };
  }
  return { actor: personName(actor.personId) ?? actor.personId, role: roleName(actor.roleId) };
}

const Rich: React.FC<{ text: RichText }> = ({ text }) => (
  <>
    {text.map((part, i) =>
      typeof part === 'string' ? (
        <React.Fragment key={i}>{part}</React.Fragment>
      ) : (
        <b key={i} className="font-semibold">
          {part.strong}
        </b>
      )
    )}
  </>
);

const NothingYet = () => (
  <p className="text-[14.5px]" style={{ color: 'var(--wc-muted)' }}>
    Nothing here yet
  </p>
);

export const CasePage: React.FC<CasePageProps> = ({
  caseId,
  cases,
  currentUser,
  now,
  pending,
  onDecide,
  onUndo,
  onTakeCase,
  onReleaseCase,
  onTakeOverCase,
  onOpenCase,
  onBackToCases,
  decisionPrefill = null,
  auditLog,
}) => {
  const [tab, setTab] = useState<TabId>('activity');
  const record = cases.find((c) => c.id === caseId);
  const ctx = useMemo(() => (record ? caseContext(record) : null), [record]);

  // Previous and Next follow the Cases list and pass only through cases the person may see.
  const visibleIds = useMemo(
    () =>
      caseListOrder(casesVisibleTo(currentUser, cases, 'source-to-pay'), 'source-to-pay').map((c) => c.id),
    [cases, currentUser]
  );
  const { previous, next } = neighbours(visibleIds, caseId);

  const navButtons = (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        disabled={!previous}
        onClick={() => previous && onOpenCase(previous)}
        className={`inline-flex items-center gap-1 px-3.5 py-2 text-[14px] font-semibold ${previous ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-unavailable'}`}
        title={previous ? undefined : 'This is the first case you can see'}
      >
        <ChevronLeft size={16} aria-hidden="true" />
        Previous
      </button>
      <button
        type="button"
        disabled={!next}
        onClick={() => next && onOpenCase(next)}
        className={`inline-flex items-center gap-1 px-3.5 py-2 text-[14px] font-semibold ${next ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-unavailable'}`}
        title={next ? undefined : 'This is the last case you can see'}
      >
        Next case
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );

  // Out of scope, or no such case: the same page, with no details (can() says nothing either).
  if (!record || !ctx || !can(currentUser, 'case.view', ctx.resource).allowed) {
    return (
      <div className="space-y-4 max-w-2xl">
        <h1 className="text-[34px] font-semibold tracking-[-0.02em] leading-tight">
          This case is outside your scope
        </h1>
        <p className="text-[14.5px]" style={{ color: 'var(--wc-muted)' }}>
          Cases you can see are listed under Cases.
        </p>
        <button type="button" onClick={onBackToCases} className="wc-btn-secondary px-4 py-2 text-[14px] font-semibold cursor-pointer">
          Open Cases
        </button>
      </div>
    );
  }

  const { detail, facts, routed, resource } = ctx;
  const decidingRoleId = routed.decidingRoleId;
  const pendingHere = pending?.caseId === record.id ? pending : null;
  // K5, K6: the role that decides now (the role above after escalation or take-over).
  const currentRoleId = decidingRoleId ? (actingRoleOf(record) ?? decidingRoleId) : decidingRoleId;
  // R6: a case type with its own outcomes (the duty case); others keep the generic choices.
  const typeDef = caseTypeDef(facts.caseType);
  const typeState = caseTypeState(record);
  const evidenceReceived = isEvidenceReceived(record);
  const documents = caseDocuments(record);

  // ---- Header chips ----
  const severityTone = record.severity === 'High' ? 'wc-chip-bad' : record.severity === 'Medium' ? 'wc-chip-amber' : 'wc-chip-neutral';
  const roleAbove = currentRoleId ? ROLES_BY_ID[currentRoleId].roleAboveId : null;
  const waitingOnPerson = record.status === 'Needs a person';
  const hours = routed.timeLimitAt && waitingOnPerson ? hoursLeft(routed.timeLimitAt, now) : null;

  // ---- Step line ----
  const raiser = facts.raisedBy
    ? facts.raisedBy.kind === 'digital'
      ? getDigitalEmployeeProfile(facts.raisedBy.id)?.name
      : personName(facts.raisedBy.id)
    : undefined;
  const raisedDetail = [raiser, facts.raisedAt ? clockTime(facts.raisedAt) : undefined].filter(Boolean).join(' · ');
  const steps = stepLine({
    status: record.status,
    raisedDetail: raisedDetail || undefined,
    evidenceDetail: evidenceSummary(documents),
    decidingRoleId: currentRoleId,
    laterSteps: detail?.laterSteps,
  });

  // ---- Authority chip ----
  let authorityChip: string | null = null;
  if (facts.caseType && decidingRoleId) {
    try {
      const row = findDecidingRow(facts.caseType, facts.amount ?? 0);
      const band = row.max === null ? `above ${money(row.min)}` : `${money(row.min)} to ${money(row.max)}`;
      const label = detail?.reasons?.authorityLabel;
      // The row's own decider: a first approval moves decidingRoleId to the second approver (A8).
      const rowRole = row.decidingRoleId === 'digital-employee' || row.decidingRoleId === 'owner-of-role-concerned' ? decidingRoleId : row.decidingRoleId;
      authorityChip = ['Authority table', label ? `${label} ${band}` : band, roleName(rowRole)].join(' · ');
    } catch {
      authorityChip = null;
    }
  }
  const runsUnder =
    facts.raisedBy?.kind === 'digital' && facts.raisedBy.runningUnderRoleId
      ? roleName(facts.raisedBy.runningUnderRoleId)
      : null;

  // ---- Decision card ----
  const decide = can(currentUser, 'case.decide', resource);
  const decidingRoleHeld = currentRoleId ? holdsRole(currentUser, currentRoleId) : false;
  const claimedByOther = facts.claimedBy && facts.claimedBy.personId !== currentUser.id ? facts.claimedBy : null;
  const takeOverOffered = waitingOnPerson && mayTakeOver(currentUser, record);
  // The newest decision line a person wrote on the case, as one sentence.
  const lastPersonLine = record.addedActivity?.find((l) => l.actor?.kind === 'person');
  let mode: DecisionCardMode;
  if (!waitingOnPerson) {
    const who = lastPersonLine ? actorText(lastPersonLine.actor) : null;
    mode = {
      kind: 'closed',
      status: record.status,
      subLine: sentBackSubLine(record, typeDef?.sentBackWaiting),
      line:
        who && lastPersonLine
          ? `${who.actor} (${who.role}) ${lastPersonLine.text}`
          : decidingRoleId === null
            ? 'This case needs no decision from a person.'
            : undefined,
    };
  } else if (!decide.allowed) {
    // R6 step 7: the panel names the deciding role, in can()'s wording on every case (QA).
    mode = {
      kind: 'read-only',
      reason: decide.reason,
      takeOver: takeOverOffered,
    };
  } else if (claimedByOther) {
    const claimedAt = claimedByOther.at ? ` at ${claimedByOther.at}` : '';
    mode = {
      kind: 'read-only',
      reason: `Claimed by ${personName(claimedByOther.personId) ?? 'another person'}${claimedAt}. Only they can decide it while it is claimed.`,
      takeOver: takeOverOffered,
    };
  } else if (!facts.claimedBy) {
    mode = { kind: 'claim' };
  } else {
    mode = { kind: 'decide' };
  }
  const deciderRoleName = currentRoleId ? roleName(currentRoleId) : currentUser.role;
  // R6, section 8 K6: deciding outside the case's own authority row needs a reason on every outcome.
  const outside = mode.kind === 'decide' ? outsideOwnRow(currentUser, record) : null;
  // Who raised the case, as it reads in a sentence: "the Exceptions analyst" or "Nadia Reyes".
  const proposer = record.digitalEmployee
    ? `the ${record.digitalEmployee}`
    : (facts.raisedBy?.kind === 'person' ? personName(facts.raisedBy.id) : undefined) ?? record.raisedByLabel ?? 'the person who raised it';
  const baseChoices = typeDef
    ? caseTypeChoices(typeDef, typeState)
    : genericChoices(outcomesFor(facts.caseType), proposer, record.proposedAction);
  const secondPending = record.secondApproval && !record.firstApproval ? record.secondApproval.roleId : null;
  const choices = baseChoices.map((c) => ({
    ...c,
    ...(outside ? { reasonRequired: true } : {}),
    // K6: the first of two approvals hands the case to the second approver.
    ...(secondPending && c.outcome === 'approve'
      ? { effect: `${c.effect} The case then goes to the ${roleName(secondPending)} as second approver.`.trim() }
      : {}),
  }));

  // ---- Who is involved ----
  const involved: [string, React.ReactNode][] = [];
  if (decidingRoleId && currentRoleId) {
    // A8: the first approver holds the role but may not give the second approval.
    const gaveFirst = record.firstApproval?.personId === currentUser.id;
    const decidesText = gaveFirst
      ? `${roleName(currentRoleId)} · another person: you gave the first approval`
      : decidingRoleHeld ? `${roleName(currentRoleId)} · you` : roleWithHolders(currentRoleId);
    involved.push(['Decides', <b className="font-semibold">{decidesText}</b>]);
    if (record.escalatedToRoleId && record.escalatedToRoleId !== decidingRoleId) {
      involved.push([
        'Moved',
        record.escalatedBecause === 'take-over'
          ? `Taken over from ${roleName(decidingRoleId)}`
          : `From ${roleName(decidingRoleId)} after the time limit`,
      ]);
    }
    if (record.firstApproval) {
      const fa = record.firstApproval;
      involved.push(['First approval', `${personName(fa.personId) ?? fa.personId} (${roleName(fa.roleId)}) at ${fa.at}`]);
    }
    if (facts.claimedBy && waitingOnPerson) {
      const mine = facts.claimedBy.personId === currentUser.id;
      const at = facts.claimedBy.at ? ` at ${facts.claimedBy.at}` : '';
      involved.push([
        'Claimed',
        mine ? (
          <span>
            Claimed by you{at} ·{' '}
            <button
              type="button"
              onClick={() => onReleaseCase(record.id)}
              disabled={pendingHere !== null}
              className="font-semibold underline underline-offset-2 cursor-pointer disabled:cursor-not-allowed disabled:no-underline"
              style={{ color: pendingHere ? 'var(--wc-muted)' : 'var(--wc-primary)' }}
              title={pendingHere ? 'A decision is waiting to be recorded' : undefined}
            >
              Release
            </button>
          </span>
        ) : (
          `Claimed by ${personName(facts.claimedBy.personId) ?? 'another person'}${at}`
        ),
      ]);
    } else if (waitingOnPerson) {
      involved.push(['Claimed', 'Not claimed yet']);
    }
  }
  if (routed.informedRoleIds.length > 0) {
    involved.push(['Informed', routed.informedRoleIds.map(roleWithHolders).join('; ')]);
  }
  if (roleAbove && hours !== null) {
    involved.push(['If no decision', `${roleWithHolders(roleAbove)}, in ${Math.max(0, hours)}h`]);
  }
  // ---- Tabs ----
  // A case type writes its own Activity lines (record.addedActivity); others show the decision.
  const added = record.addedActivity ?? [];
  const addedRows: ActivityRow[] = added.map((line, i) => ({
    key: `a-${added.length - i}`,
    at: line.at,
    ...actorText(line.actor),
    text: line.text,
  }));
  const seededRows: ActivityRow[] = (detail?.activity ?? []).map((line, i) => ({
    key: `s-${i}`,
    at: line.at,
    ...actorText(line.actor),
    text: line.text,
  }));
  const activityRows = [...addedRows, ...seededRows];
  // A case a decision raised, and the case that raised it, are listed first and open on press.
  const linked: (CaseRelatedRecord & { caseId?: string })[] = cases
    .filter((c) => c.raisedFromId === record.id || c.id === record.raisedFromId)
    .map((c) => ({
      caseId: c.id,
      title: `${c.id} · ${c.type}`,
      lines: [c.title, c.raisedFromId === record.id ? `Raised from this case · ${c.status}` : `Raised this case · ${c.status}`],
    }));
  const related: (CaseRelatedRecord & { caseId?: string })[] = [...linked, ...(detail?.related ?? [])];
  const notes = detail?.notes ?? [];
  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'activity', label: 'Activity', count: activityRows.length },
    { id: 'documents', label: 'Documents', count: documents.filter((d) => !d.outstanding).length },
    { id: 'related', label: 'Related records', count: related.length },
    { id: 'notes', label: 'Notes', count: notes.length },
  ];

  const onTabKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === tab);
    const nextTab = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    setTab(nextTab.id);
    document.getElementById(`case-tab-${nextTab.id}`)?.focus();
  };

  const reasons = detail?.reasons;

  // Evidence pack (review item M4): everything an auditor asks for about one case, in one file.
  const caseLog = logEntriesForCase(auditLog ?? [], record.id);
  const exportEvidencePack = () => {
    const pack = {
      exportedAt: new Date().toISOString(),
      exportedBy: `${currentUser.name} (${currentUser.role})`,
      note: 'Fictional Norvik data; figures illustrative.',
      case: {
        id: record.id,
        question: record.title,
        type: record.type,
        status: record.status,
        amount: record.amount ?? null,
        decides: routed.decidingRoleId ? roleName(routed.decidingRoleId) : null,
      },
      documents,
      activity: activityRows.map(({ at, actor, role, text }) => ({ at, actor, role, text })),
      auditLog: caseLog.map(({ id, timestamp, actor, actorRole, actorType, event, outcome, prevHash, hash }) => ({
        id, timestamp, actor, role: actorRole ?? actorType, event, outcome, prevHash, hash,
      })),
      chainMethod: 'SHA-256 over the previous entry hash followed by the entry fields; verify on the Logs page',
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evidence-pack-${record.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* 1. Chips, question, Previous and Next */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`wc-chip ${severityTone}`}>
              {record.severity === 'High' && <span className="wc-dot wc-dot-bad" aria-hidden="true" />}
              {record.severity}
            </span>
            <span className="wc-chip wc-chip-neutral">{detail?.stageCheck ?? record.scope}</span>
            {hours !== null && (
              <span className="wc-chip wc-chip-amber">
                <span className="wc-dot wc-dot-amber" aria-hidden="true" />
                {timeLeftText(hours, roleAbove)}
              </span>
            )}
            {waitingOnPerson && record.firstApproval && currentRoleId && (
              <span className="wc-chip wc-chip-primary">Waiting on {roleName(currentRoleId)}</span>
            )}
            {!waitingOnPerson && <span className="wc-chip wc-chip-neutral">{record.status}</span>}
            {detail?.businessDates?.map((d) => (
              <span key={d} className="wc-chip wc-chip-neutral">
                {d}
              </span>
            ))}
          </div>
          <h1 className="mt-2.5 text-[34px] font-semibold tracking-[-0.02em] leading-[1.15] max-w-[760px] wc-wrap-anywhere">
            {record.title}
          </h1>
        </div>
        <div className="pt-1.5">{navButtons}</div>
      </div>

      {detail?.evidence && evidenceReceived && waitingOnPerson && (
        <p
          role="status"
          className="px-4 py-3 rounded-[10px] text-[14.5px] font-semibold"
          style={{ backgroundColor: 'var(--wc-ok-soft)', color: 'var(--wc-ok)' }}
        >
          {detail.evidence.backWithYou}
        </p>
      )}

      {/* 2. Step line */}
      <StepLine steps={steps} />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_372px] gap-5 items-start">
        {/* 3. Left column */}
        <div className="grid gap-5 min-w-0">
          {detail?.compared && (
            <section className="wc-card wc-card-pad min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="wc-card-title">What was compared</h2>
                {detail.compared.note && (
                  <span className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                    {detail.compared.note}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 mt-3">
                {detail.compared.documents.map((doc) => (
                  <DocumentCard key={doc.kind} doc={doc} />
                ))}
              </div>
            </section>
          )}

          <section className="wc-card wc-card-pad min-w-0">
            <h2 className="wc-card-title">Why {proposer} proposes this</h2>
            <ol className="grid gap-2.5 mt-3 text-[14.5px]">
              {(reasons?.items ?? [[record.summary]]).map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span
                    className="w-[22px] h-[22px] rounded-md inline-flex items-center justify-center text-[12px] font-semibold shrink-0"
                    style={{ backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-primary)' }}
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <Rich text={item} />
                  </span>
                </li>
              ))}
            </ol>
            {reasons?.notYetKnown &&
              !evidenceReceived &&
              (record.status === 'Needs a person' || record.status === 'Sent back') && (
              <div
                className="mt-3.5 px-3 py-2.5 rounded-[9px] text-[13.5px]"
                style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
              >
                <b className="font-semibold">Not yet known.</b> {reasons.notYetKnown}
              </div>
            )}
            {detail?.evidence && evidenceReceived && (
              <div
                className="mt-3.5 px-3 py-2.5 rounded-[9px] text-[13.5px]"
                style={{ backgroundColor: 'var(--wc-ok-soft)', color: 'var(--wc-ok)' }}
              >
                <b className="font-semibold">Now known.</b> {detail.evidence.nowKnown}
              </div>
            )}
            {(authorityChip || runsUnder) && (
              <div className="flex flex-wrap gap-2 mt-3">
                {authorityChip && (
                  <span className="wc-chip wc-chip-neutral min-w-0 max-w-full" style={{ whiteSpace: 'normal', flexShrink: 1 }}>
                    {authorityChip}
                  </span>
                )}
                {runsUnder && <span className="wc-chip wc-chip-neutral">Runs under {runsUnder}</span>}
              </div>
            )}
          </section>

          <section className="wc-card min-w-0">
            <div role="tablist" aria-label="Case records" className="flex flex-wrap gap-x-6 px-[22px] border-b" style={{ borderColor: 'var(--wc-line)' }}>
              {tabs.map((t) => {
                const active = t.id === tab;
                return (
                  <button
                    key={t.id}
                    id={`case-tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={`case-panel-${t.id}`}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setTab(t.id)}
                    onKeyDown={onTabKey}
                    className="py-3.5 text-[14.5px] font-semibold cursor-pointer"
                    style={{
                      color: active ? 'var(--wc-primary)' : 'var(--wc-muted)',
                      boxShadow: active ? 'inset 0 -2px 0 var(--wc-primary)' : undefined,
                    }}
                  >
                    {t.label} · {t.count}
                  </button>
                );
              })}
            </div>
            <div
              id={`case-panel-${tab}`}
              role="tabpanel"
              aria-labelledby={`case-tab-${tab}`}
              tabIndex={0}
              className="wc-card-pad"
            >
              {tab === 'activity' && (
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                    <span>
                      {caseLog.length} {caseLog.length === 1 ? 'entry' : 'entries'} for this case in the hash-chained audit log
                    </span>
                    <button
                      type="button"
                      onClick={exportEvidencePack}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
                    >
                      <Download size={15} aria-hidden="true" /> Export evidence pack
                    </button>
                  </div>
                  {activityRows.length > 0 ? <ActivityList rows={activityRows} /> : <NothingYet />}
                </div>
              )}
              {tab === 'documents' &&
                (documents.length > 0 ? (
                  <ul className="grid gap-2.5 text-[14.5px]">
                    {documents.map((d) => (
                      <li key={d.title} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">{d.title}</span>
                        <span className={`wc-chip ${d.outstanding ? 'wc-chip-amber' : 'wc-chip-neutral'}`}>{d.status}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <NothingYet />
                ))}
              {tab === 'related' &&
                (related.length > 0 ? (
                  <ul className="grid gap-2.5 text-[14.5px]">
                    {related.map((r) => (
                      <li key={r.title}>
                        {r.caseId ? (
                          <button
                            type="button"
                            onClick={() => r.caseId && onOpenCase(r.caseId)}
                            className="font-semibold hover:underline underline-offset-4 cursor-pointer text-left"
                            style={{ color: 'var(--wc-primary)' }}
                          >
                            {r.title}
                          </button>
                        ) : (
                          <span className="font-semibold">{r.title}</span>
                        )}
                        {r.lines.map((l) => (
                          <span key={l} className="block text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                            {l}
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <NothingYet />
                ))}
              {tab === 'notes' &&
                (notes.length > 0 ? (
                  <ul className="grid gap-2.5 text-[14.5px]">
                    {notes.map((note) => (
                      <li key={note.text}>
                        <b className="font-semibold">{note.by}:</b> {note.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <NothingYet />
                ))}
            </div>
          </section>
        </div>

        {/* 4. Right column, sticky */}
        {/* The column scrolls on its own, so the decision card stays in view while the page scrolls. */}
        <aside
          className="grid gap-4 min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:p-1 lg:-m-1"
          aria-label="Decision"
        >
          <div data-tour="tour-case-decision" className="min-w-0">
            <DecisionCard
              // A new state (Sent back, back with you) starts a fresh card: no stale choice or reason.
              key={`${record.id}:${record.status}`}
              prefill={decisionPrefill}
              mode={mode}
              intro={typeDef?.intro}
              choices={choices}
              recordedAs={`${currentUser.name} (${deciderRoleName})`}
              pending={pendingHere}
              reasonNote={outside ? `Reason required on every outcome: ${outsideOwnRowPhrase(outside)}.` : undefined}
              onTake={() => onTakeCase(record.id)}
              onTakeOver={(reason) => onTakeOverCase(record.id, reason)}
              onSubmit={(choice, reason) =>
                onDecide({
                  caseId: record.id,
                  decision: handlerOutcome(choice.outcome),
                  outcomeId: choice.typeOutcomeId ?? choice.id,
                  ...(currentRoleId ? { roleId: currentRoleId } : {}),
                  label: choice.label,
                  reason,
                  person: currentUser,
                  roleName: deciderRoleName,
                })
              }
              onUndo={onUndo}
            />
          </div>

          {involved.length > 0 && (
            <section className="wc-card wc-card-pad min-w-0">
              <h2 className="wc-card-title">Who is involved</h2>
              <dl className="grid grid-cols-[104px_1fr] gap-x-2.5 gap-y-2 mt-3 text-[13.5px]">
                {involved.map(([term, value]) => (
                  <React.Fragment key={term}>
                    <dt style={{ color: 'var(--wc-muted)' }}>{term}</dt>
                    <dd className="min-w-0">{value}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </section>
          )}

          {related.length > 0 && (
            <section className="wc-card wc-card-pad min-w-0">
              <h2 className="wc-card-title">Related</h2>
              <ul className="grid gap-2 mt-2.5 text-[13.5px]">
                {related.map((r) => (
                  <li key={r.title}>
                    {r.caseId ? (
                          <button
                            type="button"
                            onClick={() => r.caseId && onOpenCase(r.caseId)}
                            className="font-semibold hover:underline underline-offset-4 cursor-pointer text-left"
                            style={{ color: 'var(--wc-primary)' }}
                          >
                            {r.title}
                          </button>
                        ) : (
                          <span className="font-semibold">{r.title}</span>
                        )}
                    {r.lines.map((l) => (
                      <span key={l} className="block" style={{ color: 'var(--wc-muted)' }}>
                        {l}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};
