import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChipDot, SETUP_BUTTON, SetupStageHeader } from '../../components/setup/SetupStageHeader';
import { NORVIK_US } from '../../data/access/assignments';
import { ROLES_BY_ID } from '../../data/access/roles';
import { can } from '../../access/can';
import { joinAnd } from '../../access/wording';
import {
  approveMapping,
  approveMappingRefusal,
  conflictChoiceRefusal,
  conflictDeciderRoleId,
  conflictOutcomes,
  ConflictOutcomeId,
  conflictSettled,
  decideConflict,
  directoryConflictRule,
  mappingApproverId,
  ownerAndCoverText,
  personName,
  personWithRole,
  roleHolderIds,
  roleScopeSource,
  sendConflictToDecider,
  sendMappingForApproval,
  sendMappingRefusal,
  SETUP_DIRECTORY_CONFLICT,
  SETUP_MATCHED_GROUPS,
  SETUP_ROLES_NEEDING_OWNER,
  SETUP_ROLES_WITHOUT_GROUP,
  SETUP_TOUR_CAPTIONS,
  SetupStageId,
  SetupStageStatus,
  SetupState,
  SetupStep,
} from '../../data/setupData';

interface SetupRolesPageProps {
  setup: SetupState;
  /** The person signed in. */
  personId: string;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  onStep: (step: SetupStep) => void;
  onOpenStage: (stageId: SetupStageId) => void;
}

export const SetupRolesPage: React.FC<SetupRolesPageProps> = ({ setup, personId, statusOf, onStep, onOpenStage }) => {
  const [choice, setChoice] = useState<ConflictOutcomeId | null>(null);
  const [reason, setReason] = useState('');
  const { conflict, mapping } = setup.roles;
  const settled = conflictSettled(setup);
  const rule = directoryConflictRule();
  const outcomes = conflictOutcomes();
  const deciderRoleId = conflictDeciderRoleId();
  const deciderId = roleHolderIds(deciderRoleId)[0];
  const deciderName = deciderId ? personName(deciderId) : ROLES_BY_ID[deciderRoleId].name;
  const choiceRefusal = conflictChoiceRefusal(setup, personId);
  const sendRefusal = sendMappingRefusal(setup, personId);
  const approveRefusal = approveMappingRefusal(setup, personId);
  const approverId = mappingApproverId();
  // Sending the directory conflict to its decider proposes a change to people and access.
  const canSendChoice = can({ id: personId }, 'people.propose').allowed;
  const chosen = outcomes.find((o) => o.id === choice) ?? null;
  const decided = outcomes.find((o) => o.id === conflict.outcome) ?? null;
  const reasonMissing = Boolean(chosen?.reasonRequired && !reason.trim());
  const conflictGroups = SETUP_DIRECTORY_CONFLICT.roleIds.map((id) => ROLES_BY_ID[id].directoryGroup ?? ROLES_BY_ID[id].name);

  const decideLabel = chosen ? chosen.label : 'Choose an outcome to continue';

  return (
    <div className="max-w-[1180px]">
      <SetupStageHeader
        caption={SETUP_TOUR_CAPTIONS['roles-and-scope']}
        statusOf={statusOf}
        title="Map roles and scope"
      >
        <span className="wc-chip wc-chip-ok">
          {SETUP_MATCHED_GROUPS.length} of {SETUP_MATCHED_GROUPS.length} groups matched
        </span>
        {settled ? (
          <span className="wc-chip wc-chip-ok">Conflict settled</span>
        ) : (
          <span className="wc-chip wc-chip-bad">
            <ChipDot />1 conflict to settle
          </span>
        )}
        {mapping === 'draft' ? (
          <button
            type="button"
            data-tour="tour-setup-send-mapping"
            onClick={() => onStep(sendMappingForApproval(setup, personId))}
            disabled={Boolean(sendRefusal)}
            aria-describedby={sendRefusal ? 'setup-roles-send-why' : undefined}
            className={`wc-btn-primary ${SETUP_BUTTON} ${sendRefusal ? '' : 'cursor-pointer'}`}
          >
            Send mapping for approval
          </button>
        ) : (
          <span data-tour="tour-setup-send-mapping" className="wc-chip wc-chip-primary">
            {mapping === 'approved' ? 'Mapping approved' : 'Mapping sent for approval'}
          </span>
        )}
      </SetupStageHeader>
      {mapping === 'draft' && sendRefusal && (
        <p id="setup-roles-send-why" className="mt-1.5 text-[13px] text-right" style={{ color: 'var(--wc-muted)' }}>
          {sendRefusal}
        </p>
      )}

      <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_372px]">
        <section data-tour="tour-setup-roles-table" className="wc-card overflow-hidden min-w-0" aria-labelledby="setup-roles-table-title">
          <h3 id="setup-roles-table-title" className="sr-only">
            Directory groups matched to console roles
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="wc-label text-left" style={{ borderBottom: '1px solid var(--wc-line)' }}>
                  <th scope="col" className="font-semibold px-4 py-2.5">Directory group</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">Console role</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">Scope comes from</th>
                  <th scope="col" className="font-semibold px-3 py-2.5">Owner and cover</th>
                  <th scope="col" className="font-semibold px-4 py-2.5 text-right">People</th>
                </tr>
              </thead>
              <tbody>
                {SETUP_MATCHED_GROUPS.map((group) => {
                  const role = ROLES_BY_ID[group.roleId];
                  const inConflict =
                    !settled && (SETUP_DIRECTORY_CONFLICT.roleIds as readonly string[]).includes(group.roleId);
                  return (
                    <tr key={group.roleId} style={{ borderTop: '1px solid var(--wc-line)' }}>
                      <td className="px-4 py-2.5" style={{ color: 'var(--wc-muted)' }}>
                        {(role.directoryGroup ?? '').split('-').map((part, i) => (
                          <React.Fragment key={i}>
                            {i > 0 && (
                              <>
                                -<wbr />
                              </>
                            )}
                            {part}
                          </React.Fragment>
                        ))}
                      </td>
                      <th scope="row" className="px-3 py-2.5 text-left font-semibold text-[14px]">
                        {role.name}
                      </th>
                      <td className="px-3 py-2.5">{roleScopeSource(group.roleId)}</td>
                      <td className="px-3 py-2.5">{ownerAndCoverText(group.roleId)}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <span className="wc-figure">{group.people}</span>
                        {inConflict && (
                          <span className="wc-chip wc-chip-bad ml-1.5" title="One person in this group is in a conflict">
                            !<span className="sr-only">, includes a conflict</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-[13px]" style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}>
            Suggested from group names and job titles. The CFO approves the mapping and the role owners it names.
            Owner and cover are always two different people.
          </p>
          {SETUP_ROLES_WITHOUT_GROUP.length > 0 && (
            <p
              className="mx-4 mb-4 px-3 py-2.5 rounded-[9px] text-[13px]"
              style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
            >
              <b className="font-semibold">
                No group yet for {SETUP_ROLES_WITHOUT_GROUP.length}{' '}
                {SETUP_ROLES_WITHOUT_GROUP.length === 1 ? 'role' : 'roles'}:
              </b>{' '}
              {joinAnd(SETUP_ROLES_WITHOUT_GROUP.map((r) => r.name))}. Ask Norvik IT to create a group for each, then
              sync again.
            </p>
          )}
        </section>

        <div className="grid gap-4 min-w-0">
          <section
            data-tour="tour-setup-conflict"
            className={!settled ? 'wc-card-next wc-card-pad' : 'wc-card wc-card-pad'}
            aria-labelledby="setup-conflict-title"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="setup-conflict-title" className="wc-card-title">
                Conflict found in the directory
              </h3>
              <span className="wc-chip wc-chip-bad">Rule {rule.number}</span>
            </div>
            <p className="mt-2 text-[14px]">
              <b className="font-semibold">{SETUP_DIRECTORY_CONFLICT.personName}</b>, {SETUP_DIRECTORY_CONFLICT.jobTitle},
              is in two groups.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {conflictGroups.map((g) => (
                <span key={g} className="wc-chip wc-chip-bad">
                  {g}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[13px]">
              {rule.reason} {SETUP_DIRECTORY_CONFLICT.story}
            </p>

            {decided ? (
              <div
                className="mt-3 px-3 py-2.5 rounded-[9px] text-[13px]"
                role="status"
                style={{ backgroundColor: 'var(--wc-ok-soft)', color: 'var(--wc-ok)' }}
              >
                <b className="font-semibold">
                  Settled by {conflict.decidedById ? personWithRole(conflict.decidedById) : deciderName}:{' '}
                  {decided.label}.
                </b>{' '}
                {decided.effect}
                {conflict.reason && <span className="block mt-1">Reason: {conflict.reason}</span>}
              </div>
            ) : (
              <fieldset className="mt-3" disabled={Boolean(choiceRefusal)} aria-describedby="setup-conflict-who">
                <legend className="sr-only">Outcome for {SETUP_DIRECTORY_CONFLICT.personName}</legend>
                <div className="grid gap-2">
                  {outcomes.map((o) => {
                    const selected = choice === o.id;
                    return (
                      <label
                        key={o.id}
                        className={`block rounded-[10px] px-3 py-2.5 text-[13px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--wc-primary)] ${
                          choiceRefusal ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`}
                        style={{
                          border: selected ? '1.5px solid var(--wc-primary)' : '1px solid var(--wc-line-strong)',
                          backgroundColor: selected ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
                        }}
                      >
                        <input
                          type="radio"
                          name="setup-conflict-outcome"
                          value={o.id}
                          checked={selected}
                          onChange={() => setChoice(o.id)}
                          className="sr-only"
                        />
                        <span className="flex items-center justify-between gap-2">
                          <b className="font-semibold">{o.label}</b>
                          {selected && <span className="wc-chip wc-chip-primary">Chosen</span>}
                        </span>
                        <span className="block mt-0.5" style={{ color: 'var(--wc-muted)' }}>
                          {o.effect}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {!choiceRefusal && (
                  <>
                    <label htmlFor="setup-conflict-reason" className="block mt-3 text-[13px] font-semibold">
                      Reason {chosen?.reasonRequired ? '(required for the exception)' : '(optional)'}
                    </label>
                    <textarea
                      id="setup-conflict-reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-[8px] px-2.5 py-2 text-[13px]"
                      style={{ border: '1px solid var(--wc-line-strong)' }}
                    />
                    <button
                      type="button"
                      disabled={!chosen || reasonMissing}
                      onClick={() => chosen && onStep(decideConflict(setup, personId, chosen.id, reason))}
                      className={`mt-2.5 wc-btn-primary ${SETUP_BUTTON} ${chosen && !reasonMissing ? 'cursor-pointer' : ''}`}
                    >
                      {reasonMissing ? 'Give a reason to continue' : decideLabel}
                    </button>
                  </>
                )}
              </fieldset>
            )}

            {!decided && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {conflict.sentToDecider ? (
                  <span className="wc-chip wc-chip-amber">
                    <ChipDot />
                    Waiting on {deciderId ? personWithRole(deciderId) : deciderName}
                  </span>
                ) : (
                  canSendChoice && (
                    <button
                      type="button"
                      onClick={() => onStep(sendConflictToDecider(setup, personId))}
                      className={`wc-btn-secondary ${SETUP_BUTTON} cursor-pointer`}
                    >
                      Send the choice to {deciderName}
                    </button>
                  )
                )}
              </div>
            )}
            <p
              id="setup-conflict-who"
              className="mt-3 pt-3 text-[13px]"
              style={{ color: 'var(--wc-muted)', borderTop: '1px solid var(--wc-line)' }}
            >
              Decided by the owner of both roles, the {ROLES_BY_ID[deciderRoleId].name}, {deciderName}. An Admin sends the choice and
              cannot make it. The mapping cannot be sent for approval until this is settled.
              {!decided && choiceRefusal && conflict.sentToDecider && ` ${choiceRefusal}`}
            </p>
          </section>

          {mapping !== 'draft' && (
            <section
              data-tour="tour-setup-mapping"
              className="wc-card-next wc-card-pad"
              aria-labelledby="setup-mapping-title"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="setup-mapping-title" className="wc-card-title">
                  Mapping approval
                </h3>
                {mapping === 'approved' ? (
                  <span className="wc-chip wc-chip-ok">
                    Approved by {setup.roles.mappingApprovedById ? personName(setup.roles.mappingApprovedById) : ''}
                  </span>
                ) : (
                  <span className="wc-chip wc-chip-amber">
                    <ChipDot />
                    Waiting on {approverId ? personWithRole(approverId) : ROLES_BY_ID.cfo.name}
                  </span>
                )}
              </div>
              {mapping === 'sent' ? (
                <>
                  <p className="mt-2 text-[13px]">
                    A case for the CFO: approve {SETUP_MATCHED_GROUPS.length} groups matched to console roles, and the
                    owner and cover of {SETUP_ROLES_NEEDING_OWNER.length} roles. Role owners can approve from then on.
                  </p>
                  {approveRefusal ? (
                    <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                      {approveRefusal}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStep(approveMapping(setup, personId))}
                      className={`mt-3 wc-btn-primary ${SETUP_BUTTON} cursor-pointer`}
                    >
                      Approve the mapping
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="wc-label mt-3" style={{ color: 'var(--wc-primary)' }}>
                    Suggested next step
                  </div>
                  <p className="font-display text-[20px] leading-tight mt-1.5">Connect the ERP first, read-only</p>
                  <button
                    type="button"
                    onClick={() => onOpenStage('systems')}
                    className={`mt-3 wc-btn-primary inline-flex items-center gap-1.5 ${SETUP_BUTTON} cursor-pointer`}
                  >
                    Connect the systems
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </>
              )}
            </section>
          )}

          <section className="wc-card wc-card-pad">
            <h3 className="wc-card-title">Scope from attributes</h3>
            <dl className="mt-3 grid grid-cols-[132px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
              <dt style={{ color: 'var(--wc-muted)' }}>Purchasing category</dt>
              <dd>Gives a {ROLES_BY_ID['category-manager'].name} one category</dd>
              <dt style={{ color: 'var(--wc-muted)' }}>Legal entity</dt>
              <dd>{NORVIK_US} only</dd>
              <dt style={{ color: 'var(--wc-muted)' }}>Department</dt>
              <dd>Checked against the role, not used for scope</dd>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
