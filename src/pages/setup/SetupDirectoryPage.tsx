import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { StageRibbon } from '../../components/setup/StageRibbon';
import { TourCaption } from '../../components/setup/TourCaption';
import { ROLES_BY_ID } from '../../data/access/roles';
import {
  DIRECTORY_SYNC_RESULT,
  directoryRepeatSyncNote,
  directorySyncTime,
  SETUP_TOUR_CAPTIONS,
  SETUP_TOUR_STAGE_COUNT,
  SetupStageId,
  SetupStageStatus,
  SetupState,
} from '../../data/setupData';
import {
  CREDENTIAL_KINDS,
  createScimToken,
  currentReceipt,
  currentTest,
  DIRECTORY_ATTRIBUTES,
  DIRECTORY_PATH_OPTIONS,
  discardDraft,
  downloadRolesLog,
  editDraft,
  ENTRA_PERMISSIONS,
  ENTRA_REDIRECT_ADDRESS,
  ENTRA_WHAT_HAPPENS,
  entraReadSummary,
  FIELD_LABELS,
  fillExampleValues,
  hasUnsavedChanges,
  iamCompleteRefusal,
  iamWhatChanges,
  publishableRoles,
  publishedRolesFile,
  publishRefusal,
  publishRoles,
  receiveAssignments,
  saveConnection,
  SCIM_ADDRESS,
  SYNC_SCHEDULES,
  syncRefusal,
  testSavedConnection,
  toggleAccepted,
  togglePublishTick,
  type ConnectionTestRecord,
} from '../../data/setup/directoryConfig';
import type { DirectoryConnectionStore } from '../../data/setup/useDirectoryConnection';
import {
  directoryName,
  IAM_TOOL_NAMES,
  looksLikeSecretValue,
  type DirectoryField,
  type DirectoryPath,
  type EntraConfig,
  type IamConfig,
  type IamToolId,
} from '../../domain/directoryConfig';

interface SetupDirectoryPageProps {
  setup: SetupState;
  statusOf: (stageId: SetupStageId) => SetupStageStatus;
  connection: DirectoryConnectionStore;
  /** Choosing the other path; the caller clears the stage's results. */
  onChoosePath: (path: DirectoryPath) => void;
  onSyncNow: () => void;
  /** Entra path, "Map roles and scope": approves Directory after the first sync and opens Roles and scope. */
  onMapRoles: () => void;
  /** IAM path, "Continue to Roles and scope": approves Directory after the assignments are received. */
  onCompleteIam: () => void;
}

const BTN = 'px-3.5 py-2 text-[13.5px] font-semibold whitespace-nowrap';
const INPUT =
  'mt-1.5 w-full wc-control px-3 py-2 text-[14px] bg-[var(--wc-card)] focus:outline-2 focus:outline-offset-1 focus:outline-[var(--wc-primary)] disabled:bg-[var(--wc-ground)] disabled:text-[var(--wc-muted)]';

function inputStyle(invalid: boolean): React.CSSProperties {
  return { border: `1px solid ${invalid ? 'var(--wc-bad)' : 'var(--wc-line-strong)'}`, color: 'var(--wc-ink)' };
}

/** A copy button for an address the Admin hands to Norvik IT. */
const CopyButton: React.FC<{ value: string; label: string }> = ({ value, label }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={() => {
        const done = () => setCopied(true);
        try {
          void navigator.clipboard?.writeText(value).then(done, done);
        } catch {
          done();
        }
      }}
      className="text-[13.5px] font-semibold cursor-pointer hover:underline"
      style={{ color: 'var(--wc-primary)' }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
};

/** The error beside a field, from the last test, while the field still holds the value it tested. */
function fieldErrors(
  test: ConnectionTestRecord | null,
  draft: EntraConfig | IamConfig,
  saved: EntraConfig | IamConfig,
): (field: DirectoryField) => string | null {
  return (field) => {
    if (!test || test.ok) return null;
    const error = test.errors.find((e) => e.field === field);
    if (!error) return null;
    const valueOf = (cfg: EntraConfig | IamConfig) => Object.entries(cfg).find(([key]) => key === field)?.[1];
    return valueOf(draft) === valueOf(saved) ? error.message : null;
  };
}

const FieldError: React.FC<{ id: string; message: string | null }> = ({ id, message }) =>
  message ? (
    <p id={id} className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
      {message}
    </p>
  ) : null;

const Label: React.FC<{ htmlFor: string; children: React.ReactNode }> = ({ htmlFor, children }) => (
  <label htmlFor={htmlFor} className="block text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }}>
    {children}
  </label>
);

/** Footer of a connection form: the last test, Save and Test connection. */
const FormFooter: React.FC<{
  test: ConnectionTestRecord | null;
  dirty: boolean;
  savedAt: string | null;
  readOnly: boolean;
  onSave: () => void;
  onTest: () => void;
  onDiscard: () => void;
}> = ({ test, dirty, savedAt, readOnly, onSave, onTest, onDiscard }) => (
  <div
    className="mt-5 pt-4 flex flex-wrap items-center justify-between gap-3"
    style={{ borderTop: '1px solid var(--wc-line)' }}
  >
    <p role="status" aria-live="polite" className="text-[13.5px] min-w-0 flex-1">
      {test && !test.ok ? (
        <span style={{ color: 'var(--wc-bad)' }}>
          <b className="font-semibold">Test failed at {test.at}.</b> {test.headline}
        </span>
      ) : test?.ok ? (
        <span style={{ color: 'var(--wc-ok)' }}>
          <b className="font-semibold">Test passed at {test.at}.</b> {test.headline}
        </span>
      ) : dirty ? (
        <span style={{ color: 'var(--wc-muted)' }}>Not saved yet.</span>
      ) : savedAt ? (
        <span style={{ color: 'var(--wc-muted)' }}>Saved at {savedAt}. Not tested yet.</span>
      ) : (
        <span style={{ color: 'var(--wc-muted)' }}>Nothing entered yet. Fill in the fields, then test the connection.</span>
      )}
    </p>
    {!readOnly && (
      <div className="flex flex-wrap items-center gap-2.5">
        {dirty && savedAt && (
          <button type="button" onClick={onDiscard} className={`wc-btn-secondary ${BTN} cursor-pointer`}>
            Discard changes
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty}
          className={`${dirty ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-unavailable'} ${BTN}`}
        >
          {dirty ? 'Save' : 'Saved'}
        </button>
        <button type="button" onClick={onTest} className={`wc-btn-primary ${BTN} cursor-pointer`}>
          Test connection
        </button>
      </div>
    )}
  </div>
);

const StepMark: React.FC<{ n: number; done: boolean }> = ({ n, done }) => (
  <span
    aria-hidden="true"
    className="inline-flex items-center justify-center w-[22px] h-[22px] rounded-full text-[12px] font-semibold shrink-0"
    style={
      done
        ? { backgroundColor: 'var(--wc-primary)', color: 'var(--wc-card)' }
        : { border: '1.5px solid var(--wc-line-strong)', color: 'var(--wc-muted)' }
    }
  >
    {done ? <Check size={13} strokeWidth={3} /> : n}
  </span>
);

export const SetupDirectoryPage: React.FC<SetupDirectoryPageProps> = ({
  setup,
  statusOf,
  connection,
  onChoosePath,
  onSyncNow,
  onMapRoles,
  onCompleteIam,
}) => {
  const conn = connection.state;
  const path = conn.path;
  const stageDone = statusOf('directory') === 'done';
  const synced = setup.directory.syncCount > 0;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const [pendingPath, setPendingPath] = useState<DirectoryPath | null>(null);
  const [secretNotice, setSecretNotice] = useState(false);
  const [tokenShown, setTokenShown] = useState(false);

  // Opening the stage moves focus to its heading, so keyboard and screen-reader users land here.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const test = currentTest(conn, path);
  const passed = test?.ok === true;
  const dirty = hasUnsavedChanges(conn, path);
  // After a passed test the form closes to a summary; "Edit connection" reopens it.
  const [editing, setEditing] = useState(!passed);
  const passedAt = passed && test ? `${test.fingerprint}|${test.at}` : null;
  useEffect(() => {
    if (passedAt) setEditing(false);
  }, [passedAt]);
  const formOpen = !stageDone && (editing || !passed || dirty);

  const chooseSource = (next: DirectoryPath) => {
    if (next === path || stageDone) return;
    const hasResults = synced || conn.received !== null;
    if (hasResults) setPendingPath(next);
    else onChoosePath(next);
  };

  const save = () => connection.apply(saveConnection(conn, path));
  const runTest = () => {
    const step = testSavedConnection(conn, path);
    connection.apply(step);
    if (step.next.test[path]?.ok) setEditing(false);
  };
  const discard = () => connection.update((s) => discardDraft(s, path));
  const fill = () => {
    setSecretNotice(false);
    connection.update((s) => fillExampleValues(s, path));
  };

  /* ---------- Entra form ---------- */
  const entra = conn.draft.entra;
  const entraError = fieldErrors(currentTest(conn, 'entra'), entra, conn.saved.entra);
  const setEntra = (patch: Partial<EntraConfig>) => connection.update((s) => editDraft(s, 'entra', patch));
  const errId = (field: DirectoryField) => `${uid}-${field}-error`;
  const fieldId = (field: DirectoryField) => `${uid}-${field}`;
  const describedBy = (field: DirectoryField, error: string | null) => (error ? errId(field) : undefined);

  const entraForm = (
    <>
      <div className="mt-4 grid gap-x-5 gap-y-4 md:grid-cols-2">
        {(['tenantId', 'clientId'] as const).map((field) => {
          const error = entraError(field);
          return (
            <div key={field}>
              <Label htmlFor={fieldId(field)}>{FIELD_LABELS[field]}</Label>
              <input
                id={fieldId(field)}
                type="text"
                spellCheck={false}
                autoComplete="off"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={entra[field]}
                onChange={(e) => setEntra(field === 'tenantId' ? { tenantId: e.target.value } : { clientId: e.target.value })}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy(field, error)}
                className={`${INPUT}`}
                style={inputStyle(Boolean(error))}
              />
              <FieldError id={errId(field)} message={error} />
            </div>
          );
        })}
        <div>
          <Label htmlFor={fieldId('credentialKind')}>Credential</Label>
          <select
            id={fieldId('credentialKind')}
            value={entra.credentialKind}
            onChange={(e) => setEntra({ credentialKind: e.target.value as EntraConfig['credentialKind'] })}
            className={INPUT}
            style={inputStyle(false)}
          >
            {CREDENTIAL_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor={fieldId('credentialRef')}>Held as a vault reference</Label>
          <input
            id={fieldId('credentialRef')}
            type="text"
            spellCheck={false}
            autoComplete="off"
            placeholder="vault://norvik/entra-sync"
            value={entra.credentialRef}
            onChange={(e) => {
              const v = e.target.value;
              // A value that cannot be a vault reference may be the secret itself: it is not kept.
              if (looksLikeSecretValue(v)) {
                setSecretNotice(true);
                setEntra({ credentialRef: '' });
                return;
              }
              setSecretNotice(false);
              setEntra({ credentialRef: v });
            }}
            aria-invalid={Boolean(entraError('credentialRef')) || secretNotice}
            aria-describedby={secretNotice ? `${uid}-secret-notice` : describedBy('credentialRef', entraError('credentialRef'))}
            className={`${INPUT}`}
            style={inputStyle(Boolean(entraError('credentialRef')) || secretNotice)}
          />
          {secretNotice ? (
            <p id={`${uid}-secret-notice`} role="alert" className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-bad)' }}>
              That looked like a secret, so it was not kept. Enter where Norvik's vault holds it, starting with vault://.
            </p>
          ) : (
            <FieldError id={errId('credentialRef')} message={entraError('credentialRef')} />
          )}
        </div>
      </div>
      <p className="mt-2.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
        The console keeps the reference only. The certificate or secret is never typed here, shown or stored.
      </p>

      <div className="mt-4 grid gap-x-5 gap-y-4 md:grid-cols-2">
        <div>
          <p className="text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }}>
            Permissions the console asks for · read only
          </p>
          <ul className="mt-1.5 grid gap-1 text-[13.5px]">
            {ENTRA_PERMISSIONS.map((p) => (
              <li key={p.permission}>
                {p.label}{' '}
                <span className="text-[12.5px]" style={{ color: 'var(--wc-muted)' }}>
                  {p.permission}
                </span>
              </li>
            ))}
            <li style={{ color: 'var(--wc-muted)' }}>No write permission</li>
          </ul>
        </div>
        <div>
          <p className="text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }} id={`${uid}-consent-label`}>
            Consent by Norvik's directory administrator
          </p>
          <label className="mt-1.5 inline-flex items-center gap-2 text-[14px] cursor-pointer">
            <input
              id={fieldId('consent')}
              type="checkbox"
              checked={entra.consent}
              onChange={(e) => setEntra({ consent: e.target.checked })}
              aria-invalid={Boolean(entraError('consent'))}
              aria-describedby={describedBy('consent', entraError('consent'))}
              className="w-4 h-4 accent-[var(--wc-primary)]"
            />
            Consent recorded
          </label>
          <FieldError id={errId('consent')} message={entraError('consent')} />
        </div>
      </div>

      <div className="mt-4">
        <p className="text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }}>
          Sign-in · address for Norvik IT to register
        </p>
        <div
          className="mt-1.5 flex items-center justify-between gap-3 wc-control px-3 py-2"
          style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-ground)' }}
        >
          <span className="text-[13.5px] wc-wrap-anywhere">{ENTRA_REDIRECT_ADDRESS}</span>
          <CopyButton value={ENTRA_REDIRECT_ADDRESS} label="sign-in address" />
        </div>
      </div>

      <div className="mt-4 grid gap-x-5 gap-y-4 md:grid-cols-2">
        <div>
          <Label htmlFor={fieldId('groupPrefix')}>Group search · name starts with (optional)</Label>
          <input
            id={fieldId('groupPrefix')}
            type="text"
            spellCheck={false}
            autoComplete="off"
            placeholder="Empty reads all security groups"
            value={entra.groupPrefix}
            onChange={(e) => setEntra({ groupPrefix: e.target.value })}
            aria-invalid={Boolean(entraError('groupPrefix'))}
            aria-describedby={describedBy('groupPrefix', entraError('groupPrefix'))}
            className={INPUT}
            style={inputStyle(Boolean(entraError('groupPrefix')))}
          />
          <FieldError id={errId('groupPrefix')} message={entraError('groupPrefix')} />
        </div>
        <div>
          <Label htmlFor={fieldId('schedule')}>Sync schedule</Label>
          <select
            id={fieldId('schedule')}
            value={entra.schedule}
            onChange={(e) => setEntra({ schedule: e.target.value as EntraConfig['schedule'] })}
            aria-invalid={Boolean(entraError('schedule'))}
            aria-describedby={describedBy('schedule', entraError('schedule'))}
            className={INPUT}
            style={inputStyle(Boolean(entraError('schedule')))}
          >
            <option value="">Choose</option>
            {SYNC_SCHEDULES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <FieldError id={errId('schedule')} message={entraError('schedule')} />
        </div>
        {(['categoryAttribute', 'entityAttribute'] as const).map((field) => {
          const error = entraError(field);
          return (
            <div key={field}>
              <Label htmlFor={fieldId(field)}>{FIELD_LABELS[field]}</Label>
              <select
                id={fieldId(field)}
                value={entra[field]}
                onChange={(e) =>
                  setEntra(field === 'categoryAttribute' ? { categoryAttribute: e.target.value } : { entityAttribute: e.target.value })
                }
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy(field, error)}
                className={`${INPUT}`}
                style={inputStyle(Boolean(error))}
              >
                <option value="">Choose</option>
                {DIRECTORY_ATTRIBUTES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <FieldError id={errId(field)} message={error} />
            </div>
          );
        })}
      </div>
    </>
  );

  const savedEntra = conn.saved.entra;
  const entraSummary: { label: string; value: string }[] = [
    { label: 'Tenant ID', value: savedEntra.tenantId },
    { label: 'Application ID', value: savedEntra.clientId },
    {
      label: 'Credential',
      value: `${CREDENTIAL_KINDS.find((k) => k.id === savedEntra.credentialKind)?.label.replace(' (recommended)', '') ?? ''}, held as ${savedEntra.credentialRef}`,
    },
    { label: 'Consent', value: savedEntra.consent ? 'Recorded' : 'Not recorded' },
    { label: 'Reads', value: entraReadSummary(savedEntra) },
  ];

  /* ---------- IAM form ---------- */
  const iam = conn.draft.iam;
  const iamError = fieldErrors(currentTest(conn, 'iam'), iam, conn.saved.iam);
  const setIam = (patch: Partial<IamConfig>) => connection.update((s) => editDraft(s, 'iam', patch));
  const toolName = iam.tool ? IAM_TOOL_NAMES[iam.tool] : 'the IAM tool';
  const savedToolName = directoryName(conn.saved.iam);

  const iamForm = (
    <div className="mt-4 grid gap-x-5 gap-y-4 md:grid-cols-2">
      <div>
        <Label htmlFor={fieldId('tool')}>{FIELD_LABELS.tool}</Label>
        <select
          id={fieldId('tool')}
          value={iam.tool}
          onChange={(e) => setIam({ tool: e.target.value as IamToolId | '' })}
          aria-invalid={Boolean(iamError('tool'))}
          aria-describedby={describedBy('tool', iamError('tool'))}
          className={INPUT}
          style={inputStyle(Boolean(iamError('tool')))}
        >
          <option value="">Choose</option>
          {(Object.keys(IAM_TOOL_NAMES) as IamToolId[]).map((id) => (
            <option key={id} value={id}>
              {IAM_TOOL_NAMES[id]}
            </option>
          ))}
        </select>
        <FieldError id={errId('tool')} message={iamError('tool')} />
      </div>
      <div>
        <Label htmlFor={fieldId('tenantAddress')}>Tenant address</Label>
        <input
          id={fieldId('tenantAddress')}
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder="https://norvik.sailpoint.example"
          value={iam.tenantAddress}
          onChange={(e) => setIam({ tenantAddress: e.target.value })}
          aria-invalid={Boolean(iamError('tenantAddress'))}
          aria-describedby={describedBy('tenantAddress', iamError('tenantAddress'))}
          className={`${INPUT}`}
          style={inputStyle(Boolean(iamError('tenantAddress')))}
        />
        <FieldError id={errId('tenantAddress')} message={iamError('tenantAddress')} />
      </div>
      <div className="md:col-span-2">
        <p className="text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }}>
          The console's SCIM address, to enter in {toolName}
        </p>
        <div
          className="mt-1.5 flex items-center justify-between gap-3 wc-control px-3 py-2"
          style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-ground)' }}
        >
          <span className="text-[13.5px] wc-wrap-anywhere">{SCIM_ADDRESS}</span>
          <CopyButton value={SCIM_ADDRESS} label="SCIM address" />
        </div>
      </div>
      <div className="md:col-span-2">
        <p className="text-[13.5px] font-medium" style={{ color: 'var(--wc-ink)' }} id={fieldId('scimTokenRef')}>
          {FIELD_LABELS.scimTokenRef}
        </p>
        <div
          className="mt-1.5 flex flex-wrap items-center justify-between gap-3 wc-control px-3 py-2"
          style={inputStyle(Boolean(iamError('scimTokenRef')))}
          aria-describedby={describedBy('scimTokenRef', iamError('scimTokenRef'))}
        >
          <span className="text-[13.5px] min-w-0">
            {iam.scimTokenRef ? (
              <>
                Created {iam.scimTokenCreatedAt}
                {tokenShown ? (
                  <>
                    , shown once:{' '}
                    <span className="text-[13.5px]" aria-label="token, masked">
                      scim_••••••••••••••••••••
                    </span>
                    . Enter it in {toolName} now.
                  </>
                ) : (
                  ', shown once'
                )}{' '}
                · now held as <span className="text-[13.5px]">{iam.scimTokenRef}</span>
              </>
            ) : (
              <span style={{ color: 'var(--wc-muted)' }}>No token yet</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => {
              connection.apply(createScimToken(conn));
              setTokenShown(true);
            }}
            className="text-[13.5px] font-semibold cursor-pointer hover:underline"
            style={{ color: 'var(--wc-primary)' }}
          >
            {iam.scimTokenRef ? 'Create a new token' : 'Create a token'}
          </button>
        </div>
        <FieldError id={errId('scimTokenRef')} message={iamError('scimTokenRef')} />
      </div>
    </div>
  );

  const savedIam = conn.saved.iam;
  const iamSummary: { label: string; value: string }[] = [
    { label: 'IAM tool', value: savedToolName },
    { label: 'Tenant address', value: savedIam.tenantAddress },
    { label: 'SCIM address', value: SCIM_ADDRESS },
    { label: 'Token', value: `Created ${savedIam.scimTokenCreatedAt ?? ''}, held as ${savedIam.scimTokenRef ?? ''}` },
  ];

  /* ---------- Shared parts ---------- */

  const connectionCard = (
    <section data-tour="tour-setup-directory-connection" className="wc-card wc-card-pad" aria-labelledby={`${uid}-conn-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${uid}-conn-title`} className="wc-card-title flex items-center gap-2">
          {path === 'iam' && <StepMark n={1} done={passed} />}
          {path === 'entra' ? 'Connection details' : 'Connect the IAM tool'}
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          {passed && (
            <span className="wc-chip wc-chip-ok">
              <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full bg-current" />
              Connected · {test?.at}
            </span>
          )}
          <span className="wc-chip wc-chip-neutral">Simulated for the demo</span>
          {formOpen && (
            <button
              type="button"
              onClick={fill}
              className="text-[13.5px] font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--wc-primary)' }}
            >
              Fill example values
            </button>
          )}
        </div>
      </div>

      {formOpen ? (
        <>
          {path === 'entra' ? entraForm : iamForm}
          <FormFooter
            test={dirty ? null : test}
            dirty={dirty}
            savedAt={conn.savedAt[path]}
            readOnly={false}
            onSave={save}
            onTest={runTest}
            onDiscard={discard}
          />
        </>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-[13.5px]">
            {(path === 'entra' ? entraSummary : iamSummary).map((f) => (
              <React.Fragment key={f.label}>
                <dt style={{ color: 'var(--wc-muted)' }}>{f.label}</dt>
                <dd className="wc-wrap-anywhere">{f.value}</dd>
              </React.Fragment>
            ))}
          </dl>
          {test?.ok && (
            <p className="mt-3 text-[13.5px]" style={{ color: 'var(--wc-ok)' }}>
              <b className="font-semibold">Test passed at {test.at}.</b> {test.headline}
            </p>
          )}
          {stageDone ? (
            <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              Stage 1 is approved, so the connection is read only here. Changing it after approval is not built in this demo yet.
            </p>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className={`mt-3.5 wc-btn-secondary ${BTN} cursor-pointer`}>
              Edit connection
            </button>
          )}
        </>
      )}
    </section>
  );

  const sourceCard = (
    <section data-tour="tour-setup-directory-source" className="wc-card wc-card-pad">
      <fieldset disabled={stageDone}>
        <legend className="wc-card-title">Where do roles come from at Norvik?</legend>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {DIRECTORY_PATH_OPTIONS.map((option) => {
            const selected = option.id === path;
            return (
              <label
                key={option.id}
                className={`block rounded-[10px] px-3.5 py-3 ${stageDone ? '' : 'cursor-pointer'} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--wc-primary)]`}
                style={{
                  border: selected ? '1.5px solid var(--wc-primary)' : '1px solid var(--wc-line-strong)',
                  backgroundColor: selected ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
                }}
              >
                <input
                  type="radio"
                  name={`${uid}-source`}
                  value={option.id}
                  checked={selected}
                  onChange={() => chooseSource(option.id)}
                  className="sr-only"
                />
                <span className="flex items-center justify-between gap-2">
                  <b className="font-semibold text-[14.5px]" style={{ color: 'var(--wc-ink)' }}>
                    {option.label}
                  </b>
                  {selected && <span className="wc-chip wc-chip-primary">Chosen</span>}
                </span>
                <span className="block mt-1 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                  {option.description}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {pendingPath && (
        <div
          role="alertdialog"
          aria-labelledby={`${uid}-switch-title`}
          className="mt-3.5 px-3.5 py-3 rounded-[9px]"
          style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPendingPath(null);
          }}
        >
          <p id={`${uid}-switch-title`} className="text-[13.5px]">
            <b className="font-semibold">
              Switch to {DIRECTORY_PATH_OPTIONS.find((o) => o.id === pendingPath)?.label}?
            </b>{' '}
            This clears what this stage has received so far. The saved connection details of each path are kept.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => {
                onChoosePath(pendingPath);
                setPendingPath(null);
                setEditing(true);
              }}
              className={`wc-btn-primary ${BTN} cursor-pointer`}
            >
              Switch and clear
            </button>
            <button type="button" onClick={() => setPendingPath(null)} className={`wc-btn-secondary ${BTN} cursor-pointer`}>
              Keep {DIRECTORY_PATH_OPTIONS.find((o) => o.id === path)?.label}
            </button>
          </div>
        </div>
      )}
    </section>
  );

  /* ---------- Entra: first sync ---------- */
  const syncWhy = syncRefusal(conn);
  const result = DIRECTORY_SYNC_RESULT;
  const figures = [
    { value: result.peopleFound, label: 'people found' },
    { value: result.groupsFound, label: 'groups found' },
    { value: result.peopleWithAccess, label: 'people with access' },
    { value: result.passwordsStored, label: 'passwords stored' },
  ];
  const syncCard = (
    <section
      data-tour="tour-setup-sync-result"
      className="wc-card wc-card-pad"
      style={synced ? { borderColor: 'var(--wc-ok)' } : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="wc-card-title">{synced ? `First sync finished at ${result.finishedAt}` : 'First sync'}</h2>
        {!stageDone && (
          <button
            type="button"
            onClick={onSyncNow}
            disabled={Boolean(syncWhy)}
            aria-describedby={syncWhy ? `${uid}-sync-why` : undefined}
            className={`${syncWhy ? 'wc-btn-unavailable' : synced ? 'wc-btn-secondary cursor-pointer' : 'wc-btn-primary cursor-pointer'} ${BTN}`}
          >
            {synced ? 'Sync again' : 'Sync now'}
          </button>
        )}
      </div>
      {syncWhy && !stageDone && (
        <p id={`${uid}-sync-why`} className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
          {syncWhy}
        </p>
      )}
      {!syncWhy && !synced && (
        <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
          {entraReadSummary(conn.saved.entra)}
        </p>
      )}
      {synced && (
        <>
          <div className="mt-3.5 grid gap-3.5 grid-cols-2 md:grid-cols-4">
            {figures.map((f) => (
              <div key={f.label} className="rounded-[10px] px-3.5 py-3" style={{ border: '1px solid var(--wc-line)' }}>
                <div className="wc-figure text-[28px] leading-none">{f.value}</div>
                <div className="mt-1.5 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                  {f.label}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            {entraReadSummary(conn.saved.entra)}
          </p>
          {setup.directory.syncCount > 1 && (
            <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              Synced again at {directorySyncTime(setup.directory.syncCount)}: {directoryRepeatSyncNote(setup.directory.syncCount)}.
            </p>
          )}
          <p
            className="mt-3.5 px-3 py-2.5 rounded-[9px] text-[13px]"
            style={{ backgroundColor: 'var(--wc-accent-soft)', color: 'var(--wc-accent-ink)' }}
          >
            <b className="font-semibold">A sync gives nobody access.</b> The next stage matches groups to roles. Role
            owners then confirm the people.
          </p>
        </>
      )}
    </section>
  );

  /* ---------- IAM: publish and receive ---------- */
  const roles = publishableRoles();
  const publishWhy = publishRefusal(conn);
  const iamPassed = currentTest(conn, 'iam')?.ok === true;
  const download = () => {
    const ids = conn.publishTicks;
    const blob = new Blob([publishedRolesFile(ids)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'norvik-console-roles.json';
    a.click();
    URL.revokeObjectURL(url);
    connection.apply(downloadRolesLog(conn, ids));
  };

  const publishCard = (
    <section className="wc-card wc-card-pad" aria-labelledby={`${uid}-publish-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${uid}-publish-title`} className="wc-card-title flex items-center gap-2">
          <StepMark n={2} done={Boolean(conn.published)} />
          Publish the console's roles
        </h2>
        {conn.published && (
          <span className="wc-chip wc-chip-ok">
            <span aria-hidden="true" className="w-[7px] h-[7px] rounded-full bg-current" />
            {conn.published.roleIds.length} roles published · {conn.published.at}
          </span>
        )}
      </div>
      <p className="mt-2 text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
        Each role is sent with its id, name and the scope it needs (stage, category, legal entity), so it can be requested
        in {savedToolName}. A role you leave out cannot be requested there.
      </p>
      <fieldset className="mt-3" disabled={stageDone || !iamPassed}>
        <legend className="sr-only">Roles to publish</legend>
        <div className="flex flex-wrap gap-2">
          {roles.map((r) => {
            const ticked = conn.publishTicks.includes(r.id);
            return (
              <label
                key={r.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--wc-primary)]"
                style={{
                  border: `1px solid ${ticked ? 'var(--wc-primary)' : 'var(--wc-line-strong)'}`,
                  backgroundColor: ticked ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
                }}
              >
                <input
                  type="checkbox"
                  checked={ticked}
                  onChange={() => connection.update((s) => togglePublishTick(s, r.id))}
                  className="w-3.5 h-3.5 accent-[var(--wc-primary)]"
                />
                {r.name}
              </label>
            );
          })}
        </div>
      </fieldset>
      {!stageDone && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={download}
            disabled={conn.publishTicks.length === 0}
            className={`${conn.publishTicks.length === 0 ? 'wc-btn-unavailable' : 'wc-btn-secondary cursor-pointer'} ${BTN}`}
          >
            Download the list
          </button>
          <button
            type="button"
            onClick={() => {
              const step = publishRoles(conn);
              if ('next' in step) connection.apply(step);
            }}
            disabled={Boolean(publishWhy)}
            aria-describedby={publishWhy ? `${uid}-publish-why` : undefined}
            className={`${publishWhy ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${BTN}`}
          >
            {conn.published ? 'Publish again' : `Publish to ${savedToolName}`}
          </button>
          {publishWhy && (
            <span id={`${uid}-publish-why`} className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {publishWhy}
            </span>
          )}
        </div>
      )}
    </section>
  );

  const rows = currentReceipt(conn);
  const refusedRows = rows.filter((r) => r.refused);
  const receiveWhy = !iamPassed ? 'Test the connection first.' : !conn.published ? 'Publish the console\'s roles first.' : null;
  const completeWhy = iamCompleteRefusal(conn);
  const receiveCard = (
    <section className="wc-card wc-card-pad" aria-labelledby={`${uid}-receive-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${uid}-receive-title`} className="wc-card-title flex items-center gap-2">
          <StepMark n={3} done={Boolean(conn.received)} />
          Receive who holds each role
        </h2>
        {!stageDone && (
          <button
            type="button"
            onClick={() => {
              const step = receiveAssignments(conn);
              if ('next' in step) connection.apply(step);
            }}
            disabled={Boolean(receiveWhy)}
            aria-describedby={receiveWhy ? `${uid}-receive-why` : undefined}
            className={`${receiveWhy ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} ${BTN}`}
          >
            {conn.received ? 'Receive again' : 'Receive now'}
          </button>
        )}
      </div>
      {receiveWhy && !stageDone && (
        <p id={`${uid}-receive-why`} className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
          {receiveWhy}
        </p>
      )}
      {conn.received && (
        <>
          <p className="mt-2 text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
            Last received {conn.received.at} · {rows.length} people with roles from {savedToolName}, already approved there.
            Tick the ones the console accepts. Nobody has access until stage 6.
          </p>
          <div className="mt-3 wc-table-wrap overflow-x-auto">
            <table className="wc-table text-[13.5px] [&_th]:px-2.5 [&_th]:py-2 [&_td]:px-2.5 [&_td]:py-2.5 [&_td]:align-top">
              <thead>
                <tr>
                  <th scope="col">Accept</th>
                  <th scope="col">Person</th>
                  <th scope="col">Role</th>
                  <th scope="col">Scope</th>
                  <th scope="col">Approved in {savedToolName} by</th>
                  <th scope="col">Console check</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const roleNames = r.roleIds.map((id) => ROLES_BY_ID[id].name).join(' and ');
                  return (
                    <tr key={r.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Accept ${r.personName}, ${roleNames}`}
                          checked={conn.acceptedRowIds.includes(r.id)}
                          disabled={Boolean(r.refused) || stageDone}
                          onChange={() => connection.update((s) => toggleAccepted(s, r.id))}
                          className="w-4 h-4 accent-[var(--wc-primary)]"
                        />
                      </td>
                      <td className="font-semibold">{r.personName}</td>
                      <td>{roleNames}</td>
                      <td>{r.scopeText}</td>
                      <td>
                        {r.approvedBy} · {r.approvedOn}
                      </td>
                      <td>
                        {r.refused ? (
                          <span className="wc-chip wc-chip-bad">Refused · conflicting duties</span>
                        ) : (
                          <span className="wc-chip wc-chip-ok">Passed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {refusedRows.map((r) => (
            <p
              key={r.id}
              className="mt-3 px-3 py-2.5 rounded-[9px] text-[13.5px]"
              style={{ backgroundColor: 'var(--wc-bad-soft)', color: 'var(--wc-bad)' }}
            >
              <b className="font-semibold">Assignment refused and reported back to {savedToolName}.</b> {r.personName} may not
              hold {r.roleIds.map((id) => ROLES_BY_ID[id].name).join(' and ')}. {r.refused?.reason} Norvik removes one of the
              two in {savedToolName} and it is received again.
            </p>
          ))}
        </>
      )}
    </section>
  );

  /* ---------- Right column ---------- */
  const aside =
    path === 'entra' ? (
      <section className="wc-card wc-card-pad">
        <h2 className="wc-card-title">What happens when the test passes</h2>
        <dl className="mt-3 grid grid-cols-[118px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
          {ENTRA_WHAT_HAPPENS.map((f) => (
            <React.Fragment key={f.label}>
              <dt style={{ color: 'var(--wc-muted)' }}>{f.label}</dt>
              <dd>{f.value}</dd>
            </React.Fragment>
          ))}
        </dl>
      </section>
    ) : (
      <>
        <section className="wc-card wc-card-pad">
          <h2 className="wc-card-title">What changes on this path</h2>
          <dl className="mt-3 grid grid-cols-[86px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
            {iamWhatChanges(savedToolName === 'the IAM tool' ? 'the IAM tool' : savedToolName).map((f) => (
              <React.Fragment key={f.label}>
                <dt style={{ color: 'var(--wc-muted)' }}>{f.label}</dt>
                <dd>{f.value}</dd>
              </React.Fragment>
            ))}
          </dl>
        </section>
        <section className="wc-card wc-card-pad">
          <h2 className="wc-card-title">Switching path</h2>
          <p className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
            Choosing "Directory groups" asks for confirmation once this stage has received assignments, and clears them.
          </p>
        </section>
      </>
    );

  const nextTitle =
    path === 'entra'
      ? synced
        ? `Match the ${result.groupsFound} groups to console roles`
        : passed
        ? 'Run the first sync'
        : 'Fill in the connection details and test them'
      : !iamPassed
      ? 'Fill in the connection details and test them'
      : !conn.published
      ? `Publish the console's roles to ${savedToolName}`
      : !conn.received
      ? `Receive who holds each role from ${savedToolName}`
      : 'Name role owners in Roles and scope';

  const nextCard = (
    <section className="wc-card-next wc-card-pad">
      <div className="wc-label" style={{ color: 'var(--wc-primary)' }}>
        Suggested next step
      </div>
      <p className="font-display text-[20px] leading-tight mt-2" style={{ color: 'var(--wc-ink)' }}>
        {stageDone ? 'Directory is approved' : nextTitle}
      </p>
      {path === 'entra' && (synced || stageDone) && (
        <button
          type="button"
          onClick={onMapRoles}
          className={`mt-3.5 wc-btn-primary inline-flex items-center gap-1.5 ${BTN} cursor-pointer`}
        >
          {stageDone ? 'Open Roles and scope' : 'Map roles and scope'}
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      )}
      {path === 'iam' && (stageDone || conn.received) && (
        <>
          <button
            type="button"
            onClick={onCompleteIam}
            disabled={!stageDone && Boolean(completeWhy)}
            aria-describedby={!stageDone && completeWhy ? `${uid}-complete-why` : undefined}
            className={`mt-3.5 ${!stageDone && completeWhy ? 'wc-btn-unavailable' : 'wc-btn-primary cursor-pointer'} inline-flex items-center gap-1.5 ${BTN}`}
          >
            {stageDone ? 'Open Roles and scope' : 'Continue to Roles and scope'}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
          {!stageDone && completeWhy && (
            <p id={`${uid}-complete-why`} className="mt-2 text-[13px]" style={{ color: 'var(--wc-muted)' }}>
              {completeWhy}
            </p>
          )}
        </>
      )}
    </section>
  );

  return (
    <div className="max-w-[1180px]">
      <TourCaption
        stage={SETUP_TOUR_CAPTIONS.directory.stage}
        of={SETUP_TOUR_STAGE_COUNT}
        text={SETUP_TOUR_CAPTIONS.directory.text}
      />
      <StageRibbon statusOf={statusOf} />

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-display text-[34px] leading-tight focus:outline-none"
        style={{ color: 'var(--wc-ink)' }}
      >
        {path === 'entra' ? 'Connect the directory' : 'Connect the IAM tool'}
      </h1>

      <div className="mt-[18px] grid gap-5 items-start xl:grid-cols-[minmax(0,1fr)_372px]">
        <div className="grid gap-5 min-w-0">
          {sourceCard}
          {connectionCard}
          {path === 'entra' ? (
            syncCard
          ) : (
            <>
              {publishCard}
              {receiveCard}
            </>
          )}
        </div>
        <div className="grid gap-4">
          {nextCard}
          {aside}
        </div>
      </div>
    </div>
  );
};
