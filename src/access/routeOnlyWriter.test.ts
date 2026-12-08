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

const FIELD = /(?:^|[{,(]\s*)\s*(decidingRoleId|secondApproverRoleId|secondApproval|informedRoleIds|timeLimitAt)\??\s*:\s*([^,;]*)/g;

/** Every `field: value` in the app's source, outside types and the access tables. */
function writes(): string[] {
  const out: string[] = [];
  for (const { file, text } of SOURCES) {
    if (file.startsWith('types/') || file.startsWith('data/access/')) continue;
    for (const line of text.split('\n')) {
      if (/^\s*(\/\/|\*)/.test(line)) continue;
      for (const m of line.matchAll(FIELD)) {
        const value = m[2].trim();
        if (/^(RoleId|string)\b/.test(value)) continue; // a type, not a value
        out.push(`${file} ${m[1]}: ${value}`);
      }
    }
  }
  return out;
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
]);

describe('QA 7: route() is the only writer of who decides and the time limit', () => {
  it('every value written to these fields is route() output, a copy, or a listed time-limit step', () => {
    const unexpected = writes().filter((w) => {
      const value = w.slice(w.indexOf(': ') + 2);
      return !FROM_ROUTE.test(value) && !LISTED.has(w);
    });
    expect(unexpected).toEqual([]);
  });

  it('the listed steps are still in the source (the list is not stale)', () => {
    const all = new Set(writes());
    for (const w of LISTED) expect(all.has(w), w).toBe(true);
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
