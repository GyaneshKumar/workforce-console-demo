import { describe, expect, it } from 'vitest';
import {
  configFingerprint,
  isGuid,
  looksLikeSecretValue,
  testConnection,
  validateDirectoryConfig,
  type EntraConfig,
  type IamConfig,
} from './directoryConfig';

const GOOD_ENTRA: EntraConfig = {
  path: 'entra',
  tenantId: '8f2c1e7a-4b60-4d1c-9a38-0c5e7d21b9aa',
  clientId: '41b7d0c2-6e3a-4f85-b1d9-27ac5e930f14',
  credentialKind: 'certificate',
  credentialRef: 'vault://norvik/entra-sync',
  consent: true,
  groupPrefix: 'SG-',
  categoryAttribute: 'extensionAttribute3',
  entityAttribute: 'companyName',
  schedule: 'hourly',
};

const GOOD_IAM: IamConfig = {
  path: 'iam',
  tool: 'sailpoint',
  tenantAddress: 'https://norvik.sailpoint.example',
  scimTokenRef: 'vault://norvik/scim-token',
  scimTokenCreatedAt: '10:05',
};

const directory = { groupNames: ['SG-AP-Leads', 'SG-Finance-CFO'] };
const fields = (cfg: EntraConfig | IamConfig) => validateDirectoryConfig(cfg).errors.map((e) => e.field);

describe('validateDirectoryConfig (K14)', () => {
  it('accepts a complete Entra configuration and a complete IAM configuration', () => {
    expect(validateDirectoryConfig(GOOD_ENTRA)).toEqual({ ok: true, errors: [] });
    expect(validateDirectoryConfig(GOOD_IAM)).toEqual({ ok: true, errors: [] });
  });

  it('names every empty Entra field beside the field', () => {
    const empty: EntraConfig = { ...GOOD_ENTRA, tenantId: '', clientId: '', credentialRef: '', consent: false, categoryAttribute: '', entityAttribute: '', schedule: '' };
    expect(fields(empty)).toEqual(['tenantId', 'clientId', 'credentialRef', 'consent', 'categoryAttribute', 'entityAttribute', 'schedule']);
  });

  it('refuses malformed ids, a client id equal to the tenant id, and a credential that is not a vault reference', () => {
    expect(validateDirectoryConfig({ ...GOOD_ENTRA, clientId: '41b7' }).errors[0]).toEqual({
      field: 'clientId',
      message: expect.stringContaining('36 characters'),
    });
    expect(fields({ ...GOOD_ENTRA, tenantId: '8f2c1e7a-4b60-4d1c-9a38-0c5e7d21b9zz' })).toEqual(['tenantId']);
    expect(validateDirectoryConfig({ ...GOOD_ENTRA, clientId: GOOD_ENTRA.tenantId }).errors[0].message).toMatch(/This is the tenant ID/);
    expect(fields({ ...GOOD_ENTRA, credentialRef: 'vault://' })).toEqual(['credentialRef']);
    expect(fields({ ...GOOD_ENTRA, entityAttribute: 'extensionAttribute3' })).toEqual(['entityAttribute']);
  });

  it('checks the IAM tool, the tenant address and the token', () => {
    expect(fields({ ...GOOD_IAM, tool: '', tenantAddress: 'norvik.sailpoint.example', scimTokenRef: null })).toEqual([
      'tool',
      'tenantAddress',
      'scimTokenRef',
    ]);
    expect(fields({ ...GOOD_IAM, tenantAddress: 'http://norvik.sailpoint.example' })).toEqual(['tenantAddress']);
  });
});

describe('testConnection (K14, SU-03)', () => {
  it('passes a correct configuration and says how many groups the search finds', () => {
    const r = testConnection(GOOD_ENTRA, directory);
    expect(r.ok).toBe(true);
    expect(r.groupsMatched).toBe(2);
    expect(testConnection({ ...GOOD_ENTRA, groupPrefix: 'SG-AP' }, directory).groupsMatched).toBe(1);
  });

  it('fails with the plain reason when only consent is missing', () => {
    const r = testConnection({ ...GOOD_ENTRA, consent: false }, directory);
    expect(r.ok).toBe(false);
    expect(r.headline).toBe('Microsoft Entra ID refused the sign-in: admin consent has not been granted.');
  });

  it('fails three different ways, counting the things to fix', () => {
    expect(testConnection({ ...GOOD_ENTRA, tenantId: '' }, directory).headline).toBe('One thing to fix, marked above.');
    expect(testConnection({ ...GOOD_ENTRA, clientId: '41b7', consent: false }, directory).headline).toBe('Two things to fix, marked above.');
    const prefix = testConnection({ ...GOOD_ENTRA, groupPrefix: 'XYZ' }, directory);
    expect(prefix.ok).toBe(false);
    expect(prefix.errors).toEqual([{ field: 'groupPrefix', message: 'No security group at Norvik starts with "XYZ".' }]);
  });

  it('fails the IAM test without a token, naming the tool, and passes with one', () => {
    const r = testConnection({ ...GOOD_IAM, scimTokenRef: null }, directory);
    expect(r.headline).toBe('SailPoint could not reach the console: no SCIM token has been created yet.');
    expect(testConnection(GOOD_IAM, directory).ok).toBe(true);
  });
});

describe('secrets and fingerprints', () => {
  it('treats anything that cannot start a vault reference as a secret value', () => {
    expect(looksLikeSecretValue('')).toBe(false);
    expect(looksLikeSecretValue('va')).toBe(false);
    expect(looksLikeSecretValue('vault://norvik/x')).toBe(false);
    expect(looksLikeSecretValue('Xk9~s3cr3t')).toBe(true);
  });

  it('gives a new fingerprint for any change, so a change needs a new test', () => {
    expect(configFingerprint(GOOD_ENTRA)).toBe(configFingerprint({ ...GOOD_ENTRA }));
    expect(configFingerprint(GOOD_ENTRA)).not.toBe(configFingerprint({ ...GOOD_ENTRA, schedule: 'manual' }));
    expect(configFingerprint(GOOD_IAM)).not.toBe(configFingerprint({ ...GOOD_IAM, scimTokenCreatedAt: '10:07' }));
    expect(isGuid(GOOD_ENTRA.tenantId.toUpperCase())).toBe(true);
  });
});
