import React, { useId, useState } from 'react';
import { canDecideAccessRequest, decisionNeedsReason, type AccessRequest } from '../../access/directorySync';
import { ROLES_BY_ID } from '../../data/access/roles';
import type { PersonProfile } from '../../types/console';
import { clockTime } from '../../utils/caseView';
import { requestKindLabel, requestQuestion, roleWithHolders, scopeChips } from './peopleFormat';
import { personNameOf } from './usePeopleAccess';

const muted = { color: 'var(--wc-muted)' } as const;

interface Props {
  request: AccessRequest;
  viewer: PersonProfile;
  onDecide: (requestId: string, outcome: 'approve' | 'reject', reason: string) => string | null;
  /** Show the question as a heading (the "Waiting for your approval" card) or not (inside a person panel). */
  headingLevel?: 'h2' | 'h3';
  /** False where the same request's decision is shown in another card on the page. */
  decideHere?: boolean;
}

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[120px_1fr] gap-3 text-[13.5px]">
    <dt style={muted}>{label}</dt>
    <dd className="min-w-0">{children}</dd>
  </div>
);

/**
 * One access request (K10): what is asked, who proposed it, who approves, and for the person
 * who may decide it, the choices with a reason and a confirm step. Everyone else sees why not.
 */
export const AccessRequestCard: React.FC<Props> = ({ request: req, viewer, onDecide, headingLevel = 'h3', decideHere = true }) => {
  const [outcome, setOutcome] = useState<'approve' | 'reject' | null>(null);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonId = useId();
  const groupName = useId();
  const role = ROLES_BY_ID[req.roleId].name;
  const subject = personNameOf(req.personId);
  const decideAccess = canDecideAccessRequest(viewer, req);
  const reasonRequired = outcome ? decisionNeedsReason(req, outcome) : req.group === null;
  const Heading = headingLevel;

  const choices: { id: 'approve' | 'reject'; label: string; sentence: string }[] = [
    {
      id: 'approve',
      label: 'Approve access',
      sentence: `Access starts now. ${subject} sees the ${role} queue for ${scopeChips(req.scope).join(', ')}.${
        req.removeRoleIds.length > 0 ? ` ${req.removeRoleIds.map((id) => ROLES_BY_ID[id].name).join(', ')} ends.` : ''
      }`,
    },
    { id: 'reject', label: 'Reject', sentence: 'No access is given. The request is returned with your reason.' },
  ];

  const press = () => {
    if (!outcome) return;
    if (reasonRequired && !reason.trim()) {
      setError(outcome === 'reject' ? 'Say why you reject it.' : 'An exception needs a reason to approve.');
      return;
    }
    setError(null);
    setConfirming(true);
  };

  const confirm = () => {
    if (!outcome) return;
    const why = onDecide(req.id, outcome, reason);
    setConfirming(false);
    if (why) setError(why);
  };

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

      {req.status === 'waiting' && decideAccess.allowed && !decideHere && (
        <p className="text-[13px]" style={muted}>
          Waiting for your approval: decide it in the card at the top of the page.
        </p>
      )}

      {req.status === 'waiting' && decideAccess.allowed && decideHere && (
        <fieldset className="space-y-2.5 pt-1" aria-describedby={`${reasonId}-who`}>
          <legend className="wc-label mb-2">Your decision</legend>
          {choices.map((c) => {
            const active = outcome === c.id;
            return (
              <label
                key={c.id}
                className="flex items-start gap-3 rounded-[12px] px-3.5 py-3 cursor-pointer"
                style={{ border: `1px solid ${active ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`, backgroundColor: active ? 'var(--wc-primary-soft)' : 'var(--wc-card)' }}
              >
                <input
                  type="radio"
                  name={groupName}
                  className="mt-1"
                  checked={active}
                  onChange={() => {
                    setOutcome(c.id);
                    setConfirming(false);
                    setError(null);
                  }}
                />
                <span>
                  <span className="block text-[14px] font-semibold">{c.label}</span>
                  <span className="block text-[13px]" style={muted}>
                    {c.sentence}
                  </span>
                </span>
              </label>
            );
          })}
          <label htmlFor={reasonId} className="block text-[13.5px] font-semibold pt-1">
            Reason{' '}
            <span className="font-normal" style={muted}>
              · {reasonRequired ? 'required' : 'required to reject'}
            </span>
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="Say why, for the audit trail"
            className="w-full rounded-[10px] px-3 py-2 text-[14px]"
            style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
          />
          {error && (
            <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
              {error}
            </p>
          )}
          {confirming && outcome ? (
            <div className="rounded-[12px] px-3.5 py-3 space-y-2.5" style={{ backgroundColor: 'var(--wc-ground)', border: '1px solid var(--wc-line)' }}>
              <p className="text-[13.5px]">
                {outcome === 'approve' ? `Confirm: ${subject} holds ${role} from now.` : `Confirm: reject ${req.id}. ${subject} is not given ${role}.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={confirm} className="wc-btn-primary px-4 py-2 text-[13.5px] font-semibold cursor-pointer" autoFocus>
                  {outcome === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="wc-btn-secondary px-4 py-2 text-[13.5px] font-medium cursor-pointer">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={press}
              disabled={!outcome}
              className={`w-full px-4 py-2.5 text-[14px] font-semibold ${outcome ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
            >
              {outcome === 'approve' ? 'Approve access' : outcome === 'reject' ? 'Reject the request' : 'Choose an outcome to continue'}
            </button>
          )}
          <p id={`${reasonId}-who`} className="text-[12.5px] text-center" style={muted}>
            Recorded as {viewer.name} ({ROLES_BY_ID[req.deciderRoleId].name}).
          </p>
        </fieldset>
      )}

      {req.status === 'waiting' && !decideAccess.allowed && (
        <p className="text-[13px]" style={muted}>
          {decideAccess.reason}
        </p>
      )}
    </div>
  );
};
