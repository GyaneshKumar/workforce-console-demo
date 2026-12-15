// PR 17 (iris-ui-ux.md, answers of 9 December 2026): one vocabulary of five case states on every
// screen. Every case type × outcome maps to one state and one text through `caseScreenState`;
// "Returned" and "Sent back" never reach a screen.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CASE_TYPE_DEFS, FIRST_REVIEW, OUTCOME_ON_SCREEN } from '../domain/decide';
import { claim, decideCase } from '../domain/caseLifecycle';
import { getCaseDetail } from '../data/caseDetails';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { CasesPage } from '../pages/CasesPage';
import type { OperationalCase } from '../types/console';
import {
  SCREEN_STATES,
  SCREEN_STATE_HELP,
  SCREEN_STATE_TONE,
  businessDatesShown,
  caseScreenState,
  laterStepRemains,
  screenStateCounts,
  stepLine,
} from './caseView';
import { stateCell } from './casesList';

const OLD_NAMES = /\b(Returned|Sent back)\b/;
/** Past forms of "send back" and "return the case" inside a string, in any letter case. */
// No-holder QA 3, item 5: "returned for clarification", "Return to AP lead", "Send back for documents".
const LEFTOVER_FORMS = /[^\n]*\breturned for\b[^\n]*|[^\n]*\breturn to (?:the )?(?:AP lead|requester|sourcing analyst|originator)\b[^\n]*|[^\n]*\bSend back for documents\b[^\n]*|[^\n]*\bsent[- ](?:[^\s,:;'"`]+ ){0,4}?back\b[^\n]*|[^\n]*\breturn(?:s|ed|ing)? (?:the|this|that|it|a) (?:case|request)\b[^\n]*/gi;
const NOW = '2026-11-17T11:30';
const person = (id: string) => {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(`no person ${id}`);
  return p;
};
const byId = (cases: readonly OperationalCase[], id: string) => {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`no case ${id}`);
  return c;
};
/** The cases after `personId` takes the case and decides it (a claim comes first, R5). */
const decideOn = (from: readonly OperationalCase[], caseId: string, personId: string, outcomeId: string, reason = 'A reason.') => {
  const claimed = claim(from, caseId, person(personId), NOW, PEOPLE);
  return decideCase(claimed.ok ? claimed.cases : from, caseId, person(personId), outcomeId, reason, NOW, PEOPLE, {
    callBack: { spokeTo: 'Dana Wu', time: '11:20' },
  });
};
const decided = (caseId: string, personId: string, outcomeId: string, reason = 'A reason.') => {
  const r = decideOn(POST_CYCLE_CASES, caseId, personId, outcomeId, reason);
  if (!r.ok) throw new Error(r.why);
  return { cases: r.cases, c: byId(r.cases, caseId), events: r.events };
};

describe('every case type × outcome maps to one of five states', () => {
  for (const def of [...CASE_TYPE_DEFS, FIRST_REVIEW]) {
    for (const o of def.outcomes) {
      it(`${def.id}: ${o.id}`, () => {
        const words = OUTCOME_ON_SCREEN[o.id];
        expect(words, `no on-screen words for ${o.id}`).toBeDefined();
        // Lower case after "Decided: ", unless it starts with a name ("China origin accepted").
        expect(words.what).toMatch(/^([a-z0-9]|China origin )/);
        const record = {
          ...(def.caseId ? { id: def.caseId } : {}),
          status: o.resultState,
          caseType: def.id,
          decidedOutcomeId: o.id,
          ...(def === FIRST_REVIEW ? { firstReview: { employeeId: 'emp-onboarding-specialist' } as OperationalCase['firstReview'] } : {}),
          ...(o.resultState === 'Sent back' ? { returnsAt: '2026-11-24T11:30' } : {}),
        };
        const s = caseScreenState(record);
        expect(SCREEN_STATES).toContain(s.state);
        expect(s.tone).toBe(SCREEN_STATE_TONE[s.state]);
        expect(s.text).not.toMatch(OLD_NAMES);
        expect(s.text).not.toMatch(/back with the|to carry out/);
        if (o.kind === 'send-back') {
          expect(s.state).toBe('Waiting on others');
          expect(s.text).toBe(`Waiting on ${words.waitingOn?.who} for ${words.waitingOn?.what} · back by Tue 24 Nov`);
          return;
        }
        // Being carried out only while a later step remains that the decision did not cancel.
        const remains = laterStepRemains(o.id, o.resultState);
        if (remains) expect(words.next ?? words.by, `${o.id} leaves a step to do: name who carries it out or what follows`).toBeDefined();
        expect(s.state).toBe(remains ? 'Being carried out' : 'Resolved');
        expect(s.text).toBe(remains ? `Decided: ${words.what} · ${words.next ?? `${words.by} is carrying it out`}` : `Decided: ${words.what} · closed`);
      });
    }
  }
});

describe('the designer\'s cases, word for word', () => {
  it('S2P-6105 accepting China origin closes the case; the filing chip goes', () => {
    const { c } = decided('S2P-6105', 'priya-raman', 'accept-declared-origin');
    expect(caseScreenState(c)).toEqual({ state: 'Resolved', text: 'Decided: China origin accepted · closed', tone: 'ok' });
    const chips = businessDatesShown(getCaseDetail('S2P-6105'), c).map((d) => d.text);
    expect(chips.some((t) => /filed/.test(t))).toBe(false);
  });
  it('S2P-6105 claim back: being carried out by the Trade compliance analyst', () => {
    const c: OperationalCase = { ...byId(POST_CYCLE_CASES, 'S2P-6105'), status: 'Waiting for refund', decidedOutcomeId: 'file-refund-claim' };
    expect(caseScreenState(c)).toEqual({
      state: 'Being carried out',
      text: 'Decided: claim back the duty · Trade compliance analyst is carrying it out',
      tone: 'primary-soft',
    });
    // Rohan 4.1: the claim is filed at the decision, so the chip already reads "Waiting for refund".
    const chips = businessDatesShown(getCaseDetail('S2P-6105'), c).map((d) => d.text);
    expect(chips).toContain('Waiting for refund');
    expect(chips.some((t) => /to be filed/.test(t))).toBe(false);
    const steps = stepLine({
      status: c.status,
      decidingRoleId: 'trade-compliance-lead',
      laterSteps: getCaseDetail('S2P-6105')?.laterSteps,
      decidedOutcomeId: 'file-refund-claim',
    });
    expect(steps.slice(3).map((s) => [s.label, s.state])).toEqual([['Claim filed', 'done'], ['Refund received', 'later']]);
  });
  it('S2P-6109 rejected', () => {
    const { c } = decided('S2P-6109', 'rafael-costa', 'reject-bank-change');
    expect(caseScreenState(c).text).toBe('Decided: bank detail change rejected · closed');
    // "Before Friday's run" named a deadline for the decision: removed once decided.
    expect(businessDatesShown(getCaseDetail('S2P-6109'), c)).toEqual([]);
  });
  it('S2P-6104 rejected, and waiting on others', () => {
    const rejected = decided('S2P-6104', 'rafael-costa', 'reject-supplier').c;
    expect(caseScreenState(rejected).text).toBe('Decided: supplier rejected · closed');
    expect(businessDatesShown(getCaseDetail('S2P-6104'), rejected)).toEqual([{ text: 'First order needs another supplier', tone: 'amber' }]);
    const waiting = decided('S2P-6104', 'rafael-costa', 'send-back-for-documents').c;
    expect(caseScreenState(waiting)).toEqual({
      state: 'Waiting on others',
      text: 'Waiting on Kestrel Components for a bank call-back · back by Tue 24 Nov',
      tone: 'amber-soft',
    });
    expect(businessDatesShown(getCaseDetail('S2P-6104'), waiting).map((d) => d.text)).toEqual(['First order waiting']);
  });
  it('S2P-6103 ask for a fix waits on the Platform engineer; keep paused closes', () => {
    const decider = byId(POST_CYCLE_CASES, 'S2P-6103');
    const holder = PEOPLE.find((p) => decideOn(POST_CYCLE_CASES, 'S2P-6103', p.id, 'ask-for-a-fix').ok);
    if (!holder) throw new Error(`nobody may decide ${decider.id}`);
    const fix = decided('S2P-6103', holder.id, 'ask-for-a-fix').c;
    expect(caseScreenState(fix).text).toBe('Waiting on the Platform engineer for a fix · back by Tue 24 Nov');
    const kept = decided('S2P-6103', holder.id, 'keep-paused').c;
    expect(caseScreenState(kept).text).toBe('Decided: kept paused · closed');
  });
  it('the Logs outcome of a decision is one of the five states, never the old names', () => {
    const { events } = decided('S2P-6104', 'rafael-costa', 'reject-supplier');
    for (const e of events) expect(e.outcome).not.toMatch(OLD_NAMES);
  });
});

describe('Cases filters and counts', () => {
  it('five states in the designer\'s order, with helper lines', () => {
    expect([...SCREEN_STATES, 'All']).toEqual(['Needs a person', 'Waiting on others', 'In progress', 'Being carried out', 'Resolved', 'All']);
    expect(SCREEN_STATE_HELP['Waiting on others']).toBe('A person asked for something before deciding. The case comes back to them when it arrives, or on the date shown.');
    expect(SCREEN_STATE_HELP['Being carried out']).toBe('A person has decided. The work that follows is under way.');
  });
  it('the counts add up to All, and each row is counted under the state its cell shows', () => {
    const { cases } = decided('S2P-6104', 'rafael-costa', 'reject-supplier');
    const counts = screenStateCounts(cases);
    const listed = cases.filter((c) => c.listed !== false);
    expect(SCREEN_STATES.reduce((n, s) => n + counts[s], 0)).toBe(counts.All);
    for (const s of SCREEN_STATES) {
      expect(listed.filter((c) => stateCell(c, person('rafael-costa'), PEOPLE).state === s).length).toBe(counts[s]);
    }
  });
});

describe('"Returned" and "Sent back" leave every screen', () => {
  it('the Cases page, rendered after every kind of decision', () => {
    let cases = POST_CYCLE_CASES;
    for (const [id, who, outcome] of [
      ['S2P-6104', 'rafael-costa', 'reject-supplier'],
      ['S2P-6109', 'rafael-costa', 'ask-for-bank-letter'],
      ['S2P-3102', 'owen-carter', 'send-back-to-buyer'],
    ] as const) {
      const r = decideOn(cases, id, who, outcome);
      if (!r.ok) throw new Error(r.why);
      cases = r.cases;
    }
    for (const viewer of ['rafael-costa', 'owen-carter', 'priya-raman']) {
      const html = renderToStaticMarkup(
        createElement(CasesPage, { flowId: 'source-to-pay', currentUser: person(viewer), cases, onOpenCase: () => undefined }),
      );
      const text = html.replace(/<[^>]+>/g, ' ');
      expect(text).not.toMatch(OLD_NAMES);
      expect(text).toContain('Waiting on others');
      expect(text).toContain('Being carried out');
    }
  });

  it('no user-facing string in the source names them', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) files.push(p);
      }
    };
    walk(join(__dirname, '..'));
    const hits: string[] = [];
    for (const f of files) {
      const code = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
      // A status value in code ('Sent back' as a whole literal, or an object key) may stay.
      const stripped = code
        .replace(/'(Sent back|Returned)'/g, '')
        .replace(/\bReturned:/g, '');
      for (const m of stripped.matchAll(/[^\n]*\b(Sent back|Returned)\b[^\n]*/g)) hits.push(`${f}: ${m[0].trim()}`);
      // PR 17 QA: the same words in any letter case and verb form, on set-up screens, tour cards and
      // log sentences ("sent back", "sent it back", "the sent-back request", "returned the case").
      // The kind literal 'sent-back' and identifiers (sentBack) may stay; "Send back to <who>" is an
      // action a person presses, not a state, and "back by <date>" / "Back to Home" do not match.
      // PR 17 QA item 4: the process flow's rework arrows use the same words ("asked for changes").
      const verbs = stripped.replace(/'[a-z-]*sent-back[a-z-]*'/g, '');
      for (const m of verbs.matchAll(LEFTOVER_FORMS)) hits.push(`${f}: ${m[0].trim()}`);
    }
    expect(hits).toEqual([]);
  });

  it('the scan catches every leftover form it is meant to', () => {
    for (const s of ['returned for clarification', 'Return to AP lead', 'Send back for documents', 'Buyer sent back', 'Its owner sent it back', 'The sent-back request', 'and returned the case.', 'SENT THEM BACK', 'returns this request', 'Owen Carter sent ${roleName(roleId)} back: change', 'sent ${poOf(s).number} back to'])
      expect(`"${s}"`, s).toMatch(new RegExp(LEFTOVER_FORMS.source, 'i'));
    for (const s of ['Waiting on Owen Carter for a change · back by Tue 24 Nov', 'Back to Home', 'Send back to Morgan Ellis', 'sentBack'])
      expect(`"${s}"`, s).not.toMatch(new RegExp(LEFTOVER_FORMS.source, 'i'));
  });
});
