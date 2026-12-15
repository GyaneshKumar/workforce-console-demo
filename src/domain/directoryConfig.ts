// K14, SU-03, SU-05: the directory connection the first administrator enters in stage 1.
// Pure: no React, no clock, no storage. Nothing is called: the values are checked for shape,
// and the simulated directory answers from Norvik's seeded group names.
//
// Rule: the console never holds a certificate or secret. The credential is a reference to
// Norvik's vault (`vault://...`); anything else typed into that field is not kept.

export type DirectoryPath = 'entra' | 'iam';
export type CredentialKind = 'certificate' | 'client-secret';
export type SyncSchedule = 'hourly' | 'manual';
export type IamToolId = 'sailpoint' | 'saviynt' | 'okta';

/** Path A: Microsoft Entra ID groups (Kiran 9.3). */
export interface EntraConfig {
  path: 'entra';
  tenantId: string;
  clientId: string;
  credentialKind: CredentialKind;
  /** A vault reference such as vault://norvik/entra-sync. Never the value. */
  credentialRef: string;
  /** Admin consent recorded by Norvik's directory administrator. */
  consent: boolean;
  /** Empty: all security groups. Otherwise the group name prefix to search. */
  groupPrefix: string;
  categoryAttribute: string;
  entityAttribute: string;
  schedule: SyncSchedule | '';
}

/** Path B: an IAM tool pushing roles and assignments over SCIM 2.0 (Kiran 9.3). */
export interface IamConfig {
  path: 'iam';
  tool: IamToolId | '';
  /** Address of Norvik's tenant in the IAM tool, https only. */
  tenantAddress: string;
  /** Set by "Create a token": the vault reference the token is held as. Never the token. */
  scimTokenRef: string | null;
  /** When the token was created; a new token needs a new test. */
  scimTokenCreatedAt: string | null;
}

export type DirectoryConfig = EntraConfig | IamConfig;

export type EntraField = keyof Omit<EntraConfig, 'path'>;
export type IamField = keyof Omit<IamConfig, 'path' | 'scimTokenCreatedAt'>;
export type DirectoryField = EntraField | IamField;

export interface FieldError {
  field: DirectoryField;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: FieldError[];
}

export const IAM_TOOL_NAMES: Readonly<Record<IamToolId, string>> = {
  sailpoint: 'SailPoint',
  saviynt: 'Saviynt',
  okta: 'Okta',
};

export const ENTRA_NAME = 'Microsoft Entra ID';

/** The directory the connection points at, as the path's product name. */
export function directoryName(cfg: DirectoryConfig): string {
  if (cfg.path === 'entra') return ENTRA_NAME;
  return cfg.tool ? IAM_TOOL_NAMES[cfg.tool] : 'the IAM tool';
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VAULT_PREFIX = 'vault://';
const VAULT_REF = /^vault:\/\/[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9._-]*)+$/i;
const HTTPS_ADDRESS = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i;

export function isGuid(value: string): boolean {
  return GUID.test(value.trim());
}

export function isVaultReference(value: string): boolean {
  return VAULT_REF.test(value.trim());
}

/**
 * True when what was typed into the credential field cannot be the start of a vault reference,
 * so it may be the secret itself. The form does not keep such a value.
 */
export function looksLikeSecretValue(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (v === '') return false;
  return !(VAULT_PREFIX.startsWith(v) || v.startsWith(VAULT_PREFIX));
}

function guidError(field: 'tenantId' | 'clientId', value: string, label: string): FieldError | null {
  const v = value.trim();
  if (v === '') return { field, message: `Enter the ${label}.` };
  if (!isGuid(v)) {
    return v.replace(/-/g, '').length !== 32
      ? { field, message: 'This should be 36 characters, like 8f2c1e7a-4b60-4d1c-9a38-0c5e7d21b9aa.' }
      : { field, message: 'Use digits, the letters a to f and hyphens in groups of 8, 4, 4, 4 and 12.' };
  }
  return null;
}

/** Shape checks, one message per field, beside the field. */
export function validateDirectoryConfig(cfg: DirectoryConfig): ValidationResult {
  const errors: FieldError[] = [];
  const push = (e: FieldError | null) => {
    if (e) errors.push(e);
  };
  if (cfg.path === 'entra') {
    push(guidError('tenantId', cfg.tenantId, 'tenant ID from Norvik\'s Entra admin centre'));
    const clientError = guidError('clientId', cfg.clientId, 'application (client) ID of the console\'s app registration');
    if (clientError) push(clientError);
    else if (cfg.clientId.trim().toLowerCase() === cfg.tenantId.trim().toLowerCase()) {
      push({ field: 'clientId', message: 'This is the tenant ID. Enter the application (client) ID of the console\'s app registration.' });
    }
    if (cfg.credentialRef.trim() === '') {
      push({ field: 'credentialRef', message: 'Enter the vault reference, for example vault://norvik/entra-sync.' });
    } else if (!isVaultReference(cfg.credentialRef)) {
      push({ field: 'credentialRef', message: 'Enter a full reference such as vault://norvik/entra-sync. The console never holds the certificate or secret itself.' });
    }
    if (!cfg.consent) push({ field: 'consent', message: 'Tick this once Norvik IT has granted consent.' });
    if (cfg.groupPrefix.trim() !== '' && !/^[A-Za-z0-9_.-]+$/.test(cfg.groupPrefix.trim())) {
      push({ field: 'groupPrefix', message: 'Use letters, digits, hyphens, dots or underscores only.' });
    }
    if (!cfg.categoryAttribute) push({ field: 'categoryAttribute', message: 'Choose the attribute that holds the purchasing category.' });
    if (!cfg.entityAttribute) push({ field: 'entityAttribute', message: 'Choose the attribute that holds the legal entity.' });
    else if (cfg.entityAttribute === cfg.categoryAttribute) {
      push({ field: 'entityAttribute', message: 'Category and legal entity must come from two different attributes.' });
    }
    if (!cfg.schedule) push({ field: 'schedule', message: 'Choose when the console syncs.' });
  } else {
    const tool = cfg.tool ? IAM_TOOL_NAMES[cfg.tool] : null;
    if (!tool) push({ field: 'tool', message: 'Choose the IAM tool Norvik uses.' });
    const address = cfg.tenantAddress.trim();
    if (address === '') push({ field: 'tenantAddress', message: `Enter the address of Norvik's ${tool ?? 'IAM'} tenant.` });
    else if (!HTTPS_ADDRESS.test(address)) {
      push({ field: 'tenantAddress', message: 'Enter a full address that starts with https://, for example https://norvik.sailpoint.example.' });
    }
    if (!cfg.scimTokenRef) {
      push({ field: 'scimTokenRef', message: `Create a token, then enter it in ${tool ?? 'the IAM tool'} with the SCIM address.` });
    }
  }
  return { ok: errors.length === 0, errors };
}

/** What the simulated directory knows when it answers a test. */
export interface SimulatedDirectory {
  /** Security group names in Norvik's directory. */
  groupNames: readonly string[];
}

export interface ConnectionTestResult {
  ok: boolean;
  errors: FieldError[];
  /** One plain sentence: why it failed, or what answered. */
  headline: string;
  /** Entra only: the groups the group search finds. */
  groupsMatched?: number;
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
function thingsToFix(n: number): string {
  return `${COUNT_WORDS[n] ?? n} ${n === 1 ? 'thing' : 'things'} to fix, marked above.`;
}

/**
 * "Test connection": the shape checks, then the simulated directory's answer. Fails with a plain
 * reason when a field is empty or malformed, when consent is not recorded, when the group search
 * finds nothing, or when no SCIM token exists; passes otherwise.
 */
export function testConnection(cfg: DirectoryConfig, directory: SimulatedDirectory): ConnectionTestResult {
  const { errors } = validateDirectoryConfig(cfg);
  const name = directoryName(cfg);
  if (cfg.path === 'entra') {
    const prefix = cfg.groupPrefix.trim();
    const matched = directory.groupNames.filter((g) => g.toLowerCase().startsWith(prefix.toLowerCase())).length;
    if (errors.length === 0 && matched === 0) {
      errors.push({ field: 'groupPrefix', message: `No security group at Norvik starts with "${prefix}".` });
    }
    if (errors.length === 0) {
      return {
        ok: true,
        errors,
        headline: `${name} answered. The console can read people, groups and group members, and nothing else.`,
        groupsMatched: matched,
      };
    }
    const onlyConsent = errors.length === 1 && errors[0].field === 'consent';
    return {
      ok: false,
      errors,
      headline: onlyConsent ? `${name} refused the sign-in: admin consent has not been granted.` : thingsToFix(errors.length),
    };
  }
  if (errors.length === 0) {
    return { ok: true, errors, headline: `${name} reached the console's SCIM address with the token.` };
  }
  const onlyToken = errors.length === 1 && errors[0].field === 'scimTokenRef';
  return {
    ok: false,
    errors,
    headline: onlyToken ? `${name} could not reach the console: no SCIM token has been created yet.` : thingsToFix(errors.length),
  };
}

/** A stable key of a configuration: a test is valid only for the configuration it tested. */
export function configFingerprint(cfg: DirectoryConfig): string {
  if (cfg.path === 'entra') {
    return JSON.stringify([
      cfg.path,
      cfg.tenantId.trim().toLowerCase(),
      cfg.clientId.trim().toLowerCase(),
      cfg.credentialKind,
      cfg.credentialRef.trim(),
      cfg.consent,
      cfg.groupPrefix.trim(),
      cfg.categoryAttribute,
      cfg.entityAttribute,
      cfg.schedule,
    ]);
  }
  return JSON.stringify([cfg.path, cfg.tool, cfg.tenantAddress.trim(), cfg.scimTokenRef, cfg.scimTokenCreatedAt]);
}

/** "8f2c1e7a-…": enough of an id to recognise it in the log. */
export function shortId(id: string): string {
  const v = id.trim();
  return v.length > 8 ? `${v.slice(0, 8)}-…` : v;
}
