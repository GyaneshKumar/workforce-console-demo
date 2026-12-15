import React from 'react';
import { holdersOf } from '../../access/can';
import type { AccessRequest } from '../../access/directorySync';
import { ROLES_BY_ID } from '../../data/access/roles';
import type { OperationalCase, PersonProfile } from '../../types/console';
import { clockTime } from '../../utils/caseView';
import { requestKindLabel, requestQuestion, roleWithHolders, scopeChips } from './peopleFormat';
import { personNameOf } from './usePeopleAccess';

const muted = { color: 'var(--wc-muted)' } as const;

interface Props {
  request: AccessRequest;
  viewer: PersonProfile;
  /** The cases: a waiting request is decided on its case, in the approver's Inbox (IN-01 rows 13, 14). */
  cases: readonly OperationalCase[];
  onOpenCase?: (caseId: string) => void;
  /** Show the question as a heading (the "Waiting for your approval" card) or not (inside a person panel). */
  headingLevel?: 'h2' | 'h3';
}

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[120px_1fr] gap-3 text-[13.5px]">
    <dt style={muted}>{label}</dt>
    <dd className="min-w-0">{children}</dd>
  </div>
);

/**
 * One access request (K10): what is asked, who proposed it, who approves. Nothing is decided
 * here: a waiting request reads "With <name>" and links to its case in the approver's Inbox.
 */
export const AccessRequestCard: React.FC<Props> = ({ request: req, viewer, cases, onOpenCase, headingLevel = 'h3' }) => {
  const Heading = headingLevel;
  const linkedCase = cases.find((c) => c.peopleRequest?.requestId === req.id && c.status === 'Needs a person');
  const withRoleId = linkedCase?.escalatedToRoleId ?? linkedCase?.decidingRoleId ?? req.deciderRoleId;
  const withIds = holdersOf(withRoleId).filter((id) => id !== req.raisedById && id !== req.personId);
  const withYou = withIds.includes(viewer.id);
  const withText = `${withYou ? 'you' : withIds.length > 0 ? withIds.map(personNameOf).join(', ') : 'no holder'} (${ROLES_BY_ID[withRoleId].name})`;

  const statusChip =
    req.status === 'waiting' ? (
      <span className="wc-chip wc-chip-amber">
        <span className="wc-dot wc-dot-amber" aria-hidden="true" />
        Waiting for approval
      </span>
    ) : req.status === 'approved' ? (
      <span className="wc-chip wc-chip-ok">Approved</span>
    ) : (
      <span className="wc-chip wc-chip-neutral">Rejected</span>
    );

  return (
    <div className="space-y-3" data-request-id={req.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="wc-label tabular-nums">Access request · {req.id}</div>
          <Heading className="mt-1 text-[16px] font-semibold leading-snug" style={{ color: 'var(--wc-ink)' }}>
            {requestQuestion(req)}
          </Heading>
        </div>
        {statusChip}
      </div>

      <dl className="space-y-1.5">
        <Fact label="Came from">{requestKindLabel(req)}</Fact>
        <Fact label="Group">{req.group ? <code className="text-[12.5px]">{req.group}</code> : 'No directory group: a labelled exception'}</Fact>
        <Fact label="Scope">
          <span className="flex flex-wrap gap-1.5">
            {scopeChips(req.scope).map((c) => (
              <span key={c} className="wc-chip wc-chip-neutral">
                {c}
              </span>
            ))}
          </span>
        </Fact>
        <Fact label="Proposed by">
          {personNameOf(req.raisedById)} ({req.raisedByRoleIds.map((id) => ROLES_BY_ID[id].name).join(', ')}) · {clockTime(req.raisedAt)}
        </Fact>
        {req.raisedReason && <Fact label="Their reason">{req.raisedReason}</Fact>}
        <Fact label="Approves">{roleWithHolders(req.deciderRoleId)}</Fact>
        <Fact label="Access starts">{req.status === 'approved' ? `Started ${clockTime(req.decision?.at ?? req.raisedAt)}` : 'When the role owner approves'}</Fact>
      </dl>

      {req.overridesRule && (
        <p className="text-[13px] rounded-[10px] px-3 py-2" style={{ backgroundColor: 'var(--wc-bad-soft)', color: 'var(--wc-bad)' }}>
          Conflict rule {req.overridesRule.rule}: {req.overridesRule.reason}
        </p>
      )}
      {req.compensatingControl && (
        <p className="text-[13px] rounded-[10px] px-3 py-2" style={{ backgroundColor: 'var(--wc-ground)', border: '1px solid var(--wc-line)' }}>
          Accepted conflict, flagged: {req.compensatingControl}
        </p>
      )}

      {req.decision && (
        <p className="text-[13.5px]">
          {req.status === 'approved' ? 'Approved' : 'Rejected'} by {personNameOf(req.decision.personId)} ({ROLES_BY_ID[req.decision.roleId].name}) ·{' '}
          {clockTime(req.decision.at)}
          {req.decision.reason ? `. Reason: ${req.decision.reason}` : ''}
        </p>
      )}

      {req.status === 'waiting' && (
        <p className="text-[13.5px]" data-request-with={req.id}>
          {linkedCase && onOpenCase ? (
            <button
              type="button"
              onClick={() => onOpenCase(linkedCase.id)}
              className="font-semibold underline underline-offset-2 cursor-pointer"
              style={{ color: 'var(--wc-primary)' }}
            >
              With {withText}
            </button>
          ) : (
            <span className="font-semibold">With {withText}</span>
          )}
          <span style={muted}>
            {' '}
            · decided on {linkedCase ? `case ${linkedCase.id}` : 'the case'} in {withYou ? 'your' : 'their'} Inbox.
          </span>
        </p>
      )}
    </div>
  );
};
