import { describe, expect, it } from 'vitest';
import { S2P_PERSONA_IDS } from '../data/access/assignments';
import { AUTHORITY_ROWS } from '../data/access/authority';
import { PEOPLE } from '../data/mockData';
import type { PersonProfile } from '../types/console';
import { money } from '../data/s2pStory';
import { describeAccess } from './describe';

const d = (id: string) => describeAccess({ id });

function allText(id: string): string[] {
  const s = d(id).sentences;
  return [s.roles, s.sees, ...s.does, s.accessLevel, s.permissions, s.source];
}

describe('describeAccess (A9)', () => {
  it('reads as the access spec requires', () => {
    expect(d('owen-carter').sentences.does).toContain('Owen Carter approves purchase orders above $25,000.');
    expect(d('claire-bennett').sentences.does.join(' ')).toContain(
      'Claire Bennett releases payment runs, with the CFO as second approver above $1,000,000',
    );
    expect(d('tom-gallagher').sentences.does).toEqual(['Tom Gallagher records receipts in the Receive stage of Source to Pay.']);
  });

  it('shows no amount that is not in authority.ts', () => {
    const amounts = new Set(AUTHORITY_ROWS.flatMap((r) => [r.min, r.max]).filter((n): n is number => n !== null).map(money));
    let seen = 0;
    for (const id of S2P_PERSONA_IDS) {
      for (const text of allText(id)) {
        for (const figure of text.match(/\$\d{1,3}(,\d{3})*(\.\d+)?/g) ?? []) {
          seen += 1;
          expect(amounts.has(figure), `${id}: ${figure} in "${text}"`).toBe(true);
        }
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('derives roles, scope and source from the assignments', () => {
    const david = d('david-patel');
    expect(david.roleIds).toEqual(['ap-lead']);
    expect(david.roleNames).toBe('AP lead');
    expect(david.sentences.sees).toBe(
      'Sees cases in the Invoice and Pay stages, in every category, for Norvik Technologies Inc. (US). ' +
        'Also sees a case in another stage when it is routed to the AP lead role.',
    );
    expect(david.sentences.source).toBe('Holds AP lead through the directory group SG-AP-Leads.');
    expect(david.decides.map((x) => x.caseType)).toEqual(['invoice-match-exception', 'duplicate-invoice', 'supplier-claim']);
    expect(david.sentences.permissions).toContain('Stop digital employees that run under own role');
    expect(david.sentences.permissions).toContain('View the log for own cases');
  });

  it('finding 9: Hannah Brooks sees Source and onboard cases, limited to her category only where the category applies (A7)', () => {
    expect(d('hannah-brooks').sentences.sees).toBe(
      'Sees cases in the Source and onboard stage, for Norvik Technologies Inc. (US); ' +
        'sourcing recommendations and supplier awards only in the Semiconductors category. ' +
        'Also sees a case in another stage when it is routed to the Category manager role.',
    );
    // Access spec section 10.1: the Buyer now decides a row, so routing can bring it a case.
    expect(d('nadia-reyes').sentences.sees).toBe(
      'Sees cases in the Order stage, in every category, for Norvik Technologies Inc. (US). ' +
        'Also sees a case in another stage when it is routed to the Buyer role.',
    );
  });

  it('interim rulings K1 and K2: Owen Carter approves changes for the roles he owns; Sam Okafor is a Platform engineer', () => {
    expect(d('owen-carter').approvesChangesFor).toEqual(['category-manager', 'buyer', 'receiving-clerk']);
    expect(d('owen-carter').accessLevel).toBe('Decides cases and approves changes');
    const sam = d('sam-okafor');
    expect(sam.roleNames).toBe('Platform engineer');
    expect(sam.accessLevel).toBe('Manages integrations, does not decide cases');
    expect(sam.sentences.sees).toBe('Sees no cases.');
    expect(sam.sentences.source).toBe('Holds Platform engineer through the directory group SG-WFC-Engineers.');
    expect(sam.sentences.permissions).toBe('View the log for integration entries · Use Ask · See integrations · Propose integration changes · See the process flow');
  });

  it('category managers decide in their own category', () => {
    expect(d('hannah-brooks').sentences.does).toContain(
      'Hannah Brooks approves sourcing recommendations in the Semiconductors category.',
    );
    expect(d('leila-haddad').decides.every((x) => x.categories !== 'all' && x.categories[0] === 'Packaging and indirect')).toBe(true);
  });

  it('bands and second approvers come from the authority rows', () => {
    const claire = d('claire-bennett');
    const duty = claire.decides.find((x) => x.caseType === 'duty-correction');
    expect(duty?.bands).toEqual([{ min: 25_000, max: 100_000 }]);
    expect(duty?.secondApprovers).toEqual([{ roleId: 'trade-compliance-lead', band: null, when: 'always' }]);
    const runs = claire.decides.find((x) => x.caseType === 'payment-run-release');
    expect(runs?.bands).toEqual([{ min: 0, max: null }]);
    expect(d('elena-marsh').secondApprovals.map((x) => x.caseType)).toEqual(['payment-run-release', 'go-live']);
    // Access spec section 10.1: the Buyer also confirms draft purchase orders up to the buyer limit.
    expect(d('nadia-reyes').sentences.does).toEqual([
      'Nadia Reyes places purchase orders up to $25,000 in the Order stage of Source to Pay.',
      'Nadia Reyes confirms draft purchase orders up to $25,000.',
    ]);
    expect(d('nadia-reyes').decides.map((x) => x.caseType)).toEqual(['draft-po-confirmation']);
  });

  it('Admin and Auditor decide nothing', () => {
    expect(d('morgan-ellis').decides).toEqual([]);
    expect(d('morgan-ellis').accessLevel).toBe('Configures, does not decide cases');
    expect(d('ingrid-larsen').decides).toEqual([]);
    expect(d('ingrid-larsen').accessLevel).toBe('Read only');
    expect(d('ingrid-larsen').approvesChangesFor).toEqual([]);
  });

  it('escalations and owned roles follow roleAboveId and ownerRoleId (A2)', () => {
    expect(d('elena-marsh').escalationsFrom).toEqual(['controller']);
    // Access spec section 10.1: the Buyer's draft confirmations escalate to the Procurement operations lead.
    expect(d('owen-carter').escalationsFrom).toEqual(['category-manager', 'buyer']);
    expect(d('claire-bennett').approvesChangesFor).toEqual(['cfo', 'trade-compliance-lead', 'ap-lead', 'supplier-master-lead']);
    expect(d('david-patel').approvesChangesFor).toEqual([]);
    // QA finding 25b: the role name takes its article.
    expect(d('elena-marsh').sentences.does).toContain('Elena Marsh decides cases escalated after the time limit from the Controller.');
    expect(d('owen-carter').sentences.does).toContain('Owen Carter decides cases escalated after the time limit from the Category manager and the Buyer.');
  });

  it('takes the name from the person passed in, or PEOPLE, and never from PersonProfile.role', () => {
    const elena = PEOPLE.find((p) => p.id === 'elena-marsh');
    expect(elena).toBeDefined();
    if (!elena) return;
    const labelledAdmin: PersonProfile = { ...elena, role: 'Admin' };
    expect(describeAccess(labelledAdmin).roleNames).toBe('CFO');
    expect(describeAccess({ id: 'elena-marsh', name: 'E. M.' }).sentences.roles).toBe('E. M. holds CFO.');
  });

  it('an unknown person has no access', () => {
    const nobody = d('nobody');
    expect(nobody.name).toBeNull();
    expect(nobody.roleIds).toEqual([]);
    expect(nobody.accessLevel).toBe('No access');
    expect(nobody.sentences.does).toEqual(['This person holds no role, so has no access in Workforce Console.']);
  });

  it('writes no em-dash and no on-screen word the wording rules forbid', () => {
    for (const id of S2P_PERSONA_IDS) {
      for (const text of allText(id)) expect(text, id).not.toMatch(/—|\bagent\b|\bbot\b|\bLLM\b|use case/);
    }
  });
});
