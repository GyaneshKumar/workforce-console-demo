import React, { useId, useState } from 'react';
import { holdersOf } from '../../access/can';
import { ROLES_BY_ID } from '../../data/access/roles';
import type { RoleId } from '../../types/access';
import { personNameOf } from './usePeopleAccess';

const muted = { color: 'var(--wc-muted)' } as const;

interface Props {
  roleId: RoleId;
  /** Done: `reason` is the name of the cover. Cannot: the reason it stays open. True when written. */
  onSubmit: (outcome: 'done' | 'cannot', reason: string) => boolean;
}

/**
 * IN-01 row 15, a role left without cover: one plain question and its real choices. Name a cover
 * from the people who hold the role or the role above it, or leave it open with a reason.
 */
export const CoverRequestForm: React.FC<Props> = ({ roleId, onSubmit }) => {
  const role = ROLES_BY_ID[roleId];
  const above = role.roleAboveId;
  const candidates = [...new Set([...holdersOf(roleId), ...(above ? holdersOf(above) : [])])];
  const [choice, setChoice] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const group = useId();
  const reasonId = useId();
  const leaveOpen = choice === 'leave-open';

  const send = () => {
    if (!choice) return;
    if (leaveOpen && !reason.trim()) {
      setError('Say why it stays open.');
      return;
    }
    setError(null);
    onSubmit(leaveOpen ? 'cannot' : 'done', leaveOpen ? reason : personNameOf(choice));
  };

  const option = (id: string, label: string, sentence: string) => {
    const on = choice === id;
    return (
      <label
        key={id}
        className="flex items-start gap-3 rounded-[12px] px-3.5 py-3 cursor-pointer"
        style={{ border: `1px solid ${on ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`, backgroundColor: on ? 'var(--wc-primary-soft)' : 'var(--wc-card)' }}
      >
        <input type="radio" name={group} className="mt-1" checked={on} onChange={() => { setChoice(id); setError(null); }} />
        <span>
          <span className="block text-[14px] font-semibold">{label}</span>
          <span className="block text-[13px]" style={muted}>{sentence}</span>
        </span>
      </label>
    );
  };

  return (
    <fieldset className="space-y-2.5 pt-1" data-cover-request={roleId}>
      <legend className="text-[14.5px] font-semibold mb-2">Who covers {role.name} when its holder is away?</legend>
      {candidates.map((id) =>
        option(id, `Name ${personNameOf(id)}`, `${personNameOf(id)} holds ${holdersOf(roleId).includes(id) ? role.name : ROLES_BY_ID[above ?? roleId].name} and covers ${role.name} from now.`),
      )}
      {option('leave-open', 'Leave it open for now', `${role.name} stays without a cover. Your reason is recorded on the case.`)}
      {leaveOpen && (
        <>
          <label htmlFor={reasonId} className="block text-[13.5px] font-semibold pt-1">
            Reason <span className="font-normal" style={muted}>· required</span>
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
        </>
      )}
      {error && (
        <p role="alert" className="text-[13px]" style={{ color: 'var(--wc-bad)' }}>
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={send}
        disabled={!choice}
        className={`px-4 py-2 text-[14px] font-semibold ${choice ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
      >
        {!choice ? 'Choose an answer to continue' : leaveOpen ? 'Leave it open' : `Name ${personNameOf(choice)} as cover`}
      </button>
    </fieldset>
  );
};
