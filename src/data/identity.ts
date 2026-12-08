// Review item M9: how people get into the console and how they lose access. Illustrative for
// Norvik; the demo itself signs people in with Switch person.

export interface IdentityFact {
  label: string;
  value: string;
  note: string;
}

export const IDENTITY_FACTS: IdentityFact[] = [
  {
    label: 'Sign-in',
    value: 'Single sign-on with Microsoft Entra ID',
    note: 'SAML 2.0 or OpenID Connect. The console holds no passwords; the identity provider signs people in.',
  },
  {
    label: 'Multi-factor sign-in',
    value: 'Enforced for every person',
    note: 'Set by the identity provider’s conditional access policy; the console refuses a session without it.',
  },
  {
    label: 'Joiners, movers and leavers',
    value: 'Automatic from the directory (SCIM)',
    note: 'Last sync today 08:00 · a leaver loses access within 1 hour · a mover’s old role ends when the group changes.',
  },
  {
    label: 'Access review',
    value: 'Quarterly, signed by each role owner',
    note: 'Last review 30 Sep: 14 of 14 people confirmed · next due 31 Dec. Results are written to Logs.',
  },
  {
    label: 'Digital employees',
    value: 'Service identities, never a person’s login',
    note: 'Each runs under a named role with its own credentials, scoped to the tools on Integrations › Access.',
  },
];

export const IDENTITY_NOTE = 'Illustrative for Norvik. In this demo, Switch person signs you in as anyone.';
