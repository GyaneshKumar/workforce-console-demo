import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NORVIK_US } from '../data/access/assignments';
import { PEOPLE } from '../data/mockData';
import { S2P_SEEDED_CASES as S2P_CASES } from '../data/s2pCases';
import { S2P_STORY } from '../data/s2pStory';
import { DUTY_REFUND_CLAIM, receiveEvidence } from '../domain/decide';
import { followOnRecord, withEvidenceReceived } from '../utils/caseView';
import { addHoursIso, route, timeLimitHoursFor } from './route';

// QA item 7: route() is the only writer of a case's deciding role, second approver, informed
// roles and time limit. Every later change (first approval, escalation, Sent back return, the
// evidence arriving) takes its hours from the routing row through route.ts, never a literal.

const SRC = fileURLToPath(new URL('..', import.meta.url));
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const SOURCES = walk(SRC)
  .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.|testkit/.test(f))
  .map((f) => ({ file: relative(SRC, f).replace(/\\/g, '/'), text: readFileSync(f, 'utf8') }));

const NAMES = 'decidingRoleId|secondApproverRoleId|secondApproval|informedRoleIds|timeLimitAt';
/** `field: value` in an object literal. */
const FIELD = new RegExp(`(?:^|[{,(]\\s*)\\s*(${NAMES})\\??\\s*:\\s*([^,;]*)`, 'g');
/** Shorthand `{ field }` / `{ ..., field, ... }`: the value is the local binding of the same name. */
const SHORTHAND = new RegExp(`(?<=[{,]\\s*)(${NAMES})(?=\\s*(?:,|}))`, 'g');
/** `x.field = value`, `x.field ??= value`, `x['field'] = value`. */
const MEMBER = new RegExp(`(?:\\.\\s*(${NAMES})|\\[\\s*['"\`](${NAMES})['"\`]\\s*\\])\\s*(?:\\?\\?=|\\|\\|=|&&=|=(?![=>]))\\s*([^;\\n]*)`, 'g');
/**
 * `Object.assign(x, { ... })` (any use: its keys may be computed), `Reflect.set(x, 'field', ...)`
 * and `defineProperty` would hide a write from the scan: refused outright.
 */
const ASSIGN = /Object\.assign\(/;
const HIDDEN = new RegExp(`Reflect\\.set\\([^)]*['"\`](${NAMES})['"\`]|defineProperty\\([^)]*['"\`](${NAMES})['"\`]`);

/** Source without comments: block comments and whole-line `//` comments become blank, keeping line count. */
function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map((l) => (/^\s*\/\//.test(l) ? '' : l))
    .join('\n');
}

/** The `{`...`}` around `at`, or null. */
function enclosingBraces(text: string, at: number): { open: number; close: number } | null {
  let depth = 0;
  let open = -1;
  for (let i = at - 1; i >= 0; i -= 1) {
    if (text[i] === '}') depth += 1;
    else if (text[i] === '{') {
      if (depth === 0) {
        open = i;
        break;
      }
      depth -= 1;
    }
  }
  if (open < 0) return null;
  depth = 0;
  for (let i = open + 1; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      if (depth === 0) return { open, close: i };
      depth -= 1;
    }
  }
  return null;
}

/** A shorthand inside a destructuring pattern (`const { field } = c`, `({ field }) =>`, `({ field }: P)`) is a read. */
function isDestructuring(text: string, braces: { open: number; close: number }): boolean {
  const before = text.slice(Math.max(0, braces.open - 12), braces.open);
  const after = text.slice(braces.close + 1, braces.close + 8);
  return /\b(?:const|let|var)\s*$/.test(before) || /^\s*=(?![=>])/.test(after) || /^\s*\)?\s*(?:=>|:)/.test(after);
}

/** The values a local name is given in a file: `const name = v`, `let name: T = v`, `name = v`. */
function bindingsOf(text: string, name: string): string[] {
  const decl = new RegExp(`\\b(?:const|let|var)\\s+${name}\\b(?:\\s*:[^=;]+)?\\s*=(?![=>])\\s*([^;\\n]*)`, 'g');
  const assign = new RegExp(`(?<![.\\w]\\s*)\\b${name}\\s*=(?![=>])\\s*([^;\\n]*)`, 'g');
  const values = [...text.matchAll(decl), ...text.matchAll(assign)].map((m) => m[1].trim());
  return [...new Set(values)];
}

/** Every write to the routed fields in one file: `field: value`, shorthand `{ field }` (with its binding) and `x.field = value`. */
export function writesIn(file: string, source: string): string[] {
  const text = stripComments(source);
  const out: string[] = [];
  for (const line of text.split('\n')) {
    for (const m of line.matchAll(FIELD)) {
      const value = m[2].trim();
      if (/^(RoleId|string)\b/.test(value)) continue; // a type, not a value
      out.push(`${file} ${m[1]}: ${value}`);
    }
  }
  for (const m of text.matchAll(SHORTHAND)) {
    const braces = enclosingBraces(text, m.index);
    if (!braces || isDestructuring(text, braces)) continue;
    // A type literal (`{ decidingRoleId; ... }`) has no shorthand; a shorthand value comes from a local binding.
    const values = bindingsOf(text, m[1]);
    if (values.length === 0) out.push(`${file} ${m[1]}: (shorthand with no local binding)`);
    for (const v of values) out.push(`${file} ${m[1]}: ${v}`);
  }
  for (const m of text.matchAll(MEMBER)) out.push(`${file} ${m[1] ?? m[2]}: ${m[3].trim()}`);
  const hidden = HIDDEN.exec(text);
  if (hidden) out.push(`${file} ${hidden[1] ?? hidden[2]}: (written through Reflect.set or defineProperty)`);
  if (ASSIGN.test(text)) out.push(`${file} (written through Object.assign)`);
  return [...new Set(out)];
}

/** Every write in the app's source, outside types and the access tables. */
function writes(): string[] {
  return SOURCES.filter(({ file }) => !file.startsWith('types/') && !file.startsWith('data/access/')).flatMap(({ file, text }) => writesIn(file, text));
}

/**
 * A value is allowed when it is route()'s output, a copy of what a record already carries, or a
 * time limit computed from the routing row's hours. The few others are listed by hand, each with
 * the reason it is not a second router.
 */
const FROM_ROUTE = /routed\.|^null\b|^undefined$|^informed \?\? (\[\]|routed\.)|^(c|facts|record)\.[\w.?]+|^facts\.decidingRoleId === null/;
const LISTED = new Set([
  // route() itself.
  'access/route.ts informedRoleIds: ranUnder ? [ranUnder] : []',
  'access/route.ts informedRoleIds: informedFor(row',
  'access/route.ts timeLimitAt: addHoursIso(facts.raisedAt',
  'access/route.ts decidingRoleId: resolveOwnerDecider(facts.concernsRoleId',
  'access/route.ts decidingRoleId: authority.decidingRoleId',
  // Access spec section 10, R14 and IN-01: before roles exist the sponsor decides set-up approvals.
  'access/route.ts decidingRoleId: SPONSOR_ROLE_ID',
  // The seed: `secondRoleId` is route()'s `secondApprover`.
  'data/s2pCases.ts secondApproval: { roleId: secondRoleId } } : {})',
  // A8: the first approval hands the case to the second approver route() set on the record.
  'domain/caseLifecycle.ts decidingRoleId: second',
  'domain/decide.ts secondApproverRoleId: second',
  'domain/caseLifecycle.ts secondApproval: { ...target.secondApproval',
  // K6: new time limits, hours from the routing row (timeLimitHoursFor).
  'domain/caseLifecycle.ts timeLimitAt: target.caseType ? addHoursIso(nowIso',
  'domain/caseLifecycle.ts timeLimitAt: limit }',
  'domain/caseLifecycle.ts timeLimitAt: addHoursIso(passedAt',
  'domain/decide.ts timeLimitAt: addHoursIso(atIso',
  'utils/caseView.ts timeLimitAt: received.timeLimitAt',
  // The case page's step line, a view of the role deciding now; not written to the case.
  'pages/CasePage.tsx decidingRoleId: currentRoleId',
  // K10: an access request is not a case. An exception to a conflict rule is decided by the
  // Controller (access spec K10, accessRequestDecider); can() is told so through the resource.
  'access/directorySync.ts decidingRoleId: req.deciderRoleId }',
]);

/** A listed write: the write starts with one of the listed entries. */
const isListed = (w: string) => [...LISTED].some((l) => w.startsWith(l));

describe('QA 7: the scan finds every way of writing a routed field', () => {
  const found = (src: string) => writesIn('x.ts', src).map((w) => w.slice('x.ts '.length));
  it('finds `field: value`', () => {
    expect(found("const c = { id: 'a', decidingRoleId: 'cfo' };")).toEqual(["decidingRoleId: 'cfo' }"]);
  });
  it('finds a shorthand property, with the value of its local binding', () => {
    expect(found("const decidingRoleId = 'cfo';\nconst c = { id: 'a', decidingRoleId };")).toEqual(["decidingRoleId: 'cfo'"]);
    expect(found("let timeLimitAt = '2026-11-18T08:00';\nreturn {\n  ...c,\n  timeLimitAt,\n};")).toEqual(["timeLimitAt: '2026-11-18T08:00'"]);
  });
  it('finds `x.field = value`, `x.field ??= value` and `x["field"] = value`', () => {
    expect(found("c.decidingRoleId = 'cfo';")).toEqual(["decidingRoleId: 'cfo'"]);
    expect(found("c.secondApproval ??= { roleId: 'cfo' };")).toEqual(["secondApproval: { roleId: 'cfo' }"]);
    expect(found("c['informedRoleIds'] = ['admin'];")).toEqual(["informedRoleIds: ['admin']"]);
  });
  it('finds a write hidden behind Reflect.set', () => {
    expect(found("Reflect.set(c, 'timeLimitAt', later);")).toEqual(['timeLimitAt: (written through Reflect.set or defineProperty)']);
  });
  it('refuses Object.assign outright, whatever its keys (the old caseFacts copy used one)', () => {
    expect(found('Object.assign(facts, { [key]: record[key] });')).toEqual(['(written through Object.assign)']);
  });
  it('reads are not writes: destructuring, comparisons, arrow parameters, comments', () => {
    expect(found('const { decidingRoleId, timeLimitAt } = c;')).toEqual([]);
    expect(found("if (c.decidingRoleId === 'cfo') return;")).toEqual([]);
    expect(found('const f = ({ decidingRoleId }: P) => decidingRoleId;')).toEqual([]);
    expect(found("// c.decidingRoleId = 'cfo';\n/* decidingRoleId: 'cfo' */")).toEqual([]);
  });
});

describe('QA 7: route() is the only writer of who decides and the time limit', () => {
  it('every value written to these fields is route() output, a copy, or a listed time-limit step', () => {
    const unexpected = writes().filter((w) => {
      const value = w.slice(w.indexOf(': ') + 2);
      return !FROM_ROUTE.test(value) && !isListed(w);
    });
    expect(unexpected).toEqual([]);
  });

  it('the listed steps are still in the source (the list is not stale)', () => {
    const all = new Set(writes());
    for (const w of LISTED) expect([...all].some((x) => x.startsWith(w)), w).toBe(true);
  });

  it('no time limit is a literal: every addHoursIso takes its hours from the routing row or a variable', () => {
    const literal = /addHours(?:Iso)?\([^()]*,\s*\d+\s*\)/;
    const offenders = SOURCES.filter(({ file }) => !file.startsWith('data/access/'))
      .flatMap(({ file, text }) => text.split('\n').filter((l) => literal.test(l)).map((l) => `${file}: ${l.trim()}`));
    expect(offenders).toEqual([]);
  });

  it('the routing row\'s hours are read only in route.ts', () => {
    const readers = SOURCES.filter(({ file, text }) => !file.startsWith('data/') && !file.startsWith('types/') && /\.timeLimitHours\b/.test(text)).map((s) => s.file);
    expect(readers).toEqual(['access/route.ts']);
  });

  it('caseView.ts casts no role id and has no router of its own', () => {
    const view = SOURCES.find((s) => s.file === 'utils/caseView.ts')!.text;
    expect(view).not.toMatch(/as RoleId/);
    expect(view).not.toMatch(/findDecidingRow|findAuthorityRow|AUTHORITY_ROWS/);
  });

  it('followOnRecord takes the decider, second approver, informed roles and time limit from route()', () => {
    const spec = DUTY_REFUND_CLAIM.outcomes.flatMap((o) => (o.followOn ? [o.followOn] : []))[0];
    if (!spec) throw new Error('The duty case raises no follow-on case');
    expect(spec.caseType).toBe('supplier-claim');
    const at = S2P_STORY.now;
    const rec = followOnRecord(spec, S2P_CASES, at, PEOPLE);
    const routed = route({ caseType: spec.caseType, stage: spec.stage, amount: spec.amount, entity: NORVIK_US, raisedAt: at, raisedBy: spec.raisedBy });
    expect(rec.decidingRoleId).toBe(routed.decidingRoleId);
    expect(rec.secondApproval?.roleId).toBe(routed.secondApprover);
    expect(rec.informedRoleIds).toEqual(routed.informedRoleIds);
    expect(rec.timeLimitAt).toBe(routed.timeLimitAt);
  });

  it('the evidence arriving sets the routing row\'s time limit, not a literal 24 hours', () => {
    const at = S2P_STORY.evidenceArrival.at;
    const received = receiveEvidence(
      { caseType: 'duty-correction', status: 'Sent back', evidenceComplete: false, documentCount: 0 },
      at,
    );
    expect(received?.timeLimitAt).toBe(addHoursIso(at, timeLimitHoursFor('duty-correction')));
    const duty = S2P_CASES.find((c) => c.id === S2P_STORY.evidenceArrival.caseId)!;
    const after = withEvidenceReceived([{ ...duty, status: 'Sent back' }], duty.id, at)[0];
    expect(after.timeLimitAt).toBe(addHoursIso(at, timeLimitHoursFor('duty-correction')));
  });
});
