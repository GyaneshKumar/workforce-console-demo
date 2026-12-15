// IN-01 "No set-up page has an approve button outside a case page": a static check of call sites.
// Every state-changing set-up approval function may be called only from the set-up case page
// (#/setup/case/<id>, opened from an Inbox row or a "With <name>" chip), or from the case views
// that page alone renders. setupData.ts (where they are defined, and the tour runner that plays
// a recorded step) and tests are not screens.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));

/** Every state-changing approval of set-up, by the function that makes it. */
export const SETUP_DECISION_FUNCTIONS = [
  'decideConflict',
  'approveMapping',
  'approveErpAccess',
  'agreeOpeningSnapshot',
  'reviewPolicy',
  'approvePolicy',
  'editAccessRequest',
  'decideAccessRequest',
  'approveScreening',
  'decideAssignment',
  'undoAssignmentDecision',
  'keepAfterFirstReview',
  'proposeMoveUp',
  'approveMoveUp',
  'declineMoveUp',
  'runDryRun',
  'acceptGap',
  'runStopTest',
  'signGoLive',
  'carryOutGoLive',
  'observeGoLive',
] as const;

/** The case page, and the components holding case views that only the case page renders. */
const CASE_PAGE = 'pages/setup/SetupCasePage.tsx';
const CASE_VIEWS: Record<string, readonly string[]> = {
  'pages/setup/SetupDigitalEmployeesPage.tsx': ['AssignmentCaseView', 'MoveUpCaseView'],
  'components/setup/PeopleRequestView.tsx': ['PeopleRequestView'],
};
/**
 * Not screens: the definitions with the tour runner, and the daily People and access hook (K16's own
 * decideAccessRequest). setupTourMoves.ts is the model of what each case page does, for the tests'
 * walk and "done by hand" checks; the runner never writes a decision through it (INT-11: tourDecide
 * runs no decision action, see selfGuidedTour.test.ts). joining.ts applies the owner's decision on
 * the first review case (EO-04), after it is made on the case page.
 */
const NOT_SCREENS = [
  'data/setupData.ts',
  'data/setupTourMoves.ts',
  'data/setup/joining.ts',
  'components/people/usePeopleAccess.ts',
  'access/directorySync.ts',
  // The sample organisation's replay of its dated decisions after go-live (Kiran 11 ruling): no
  // screen, like the tour runner; it replays recorded decisions through the same functions.
  'workspace/afterGoLive.ts',
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$|\.testkit\.ts$/.test(name) ? [path] : [];
  });
}

/** The top-level component `name` in `text`, from its declaration to the next top-level declaration. */
function componentBody(text: string, name: string): string {
  const start = text.search(new RegExp(`\\n(export )?const ${name}\\b`));
  if (start < 0) return '';
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n(export )?(const|function|interface|type) /);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

const callRe = (fn: string) => new RegExp(`\\b${fn}\\(`, 'g');

/**
 * Pure over the sources: each call of a set-up decision function made outside the case page or
 * a case view, as "file: function". Empty when every decision goes through an Inbox case.
 */
export function decisionsMadeOutsideInbox(sources: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    if (file === CASE_PAGE || NOT_SCREENS.includes(file)) continue;
    const views = CASE_VIEWS[file] ?? [];
    let outside = text;
    for (const v of views) outside = outside.replace(componentBody(text, v), '');
    for (const fn of SETUP_DECISION_FUNCTIONS) {
      if (callRe(fn).test(outside)) out.push(`${file}: ${fn}`);
    }
  }
  return out;
}

/** Where each case view is rendered, outside its own file: must be the case page only. */
export function caseViewsRenderedOutsideCasePage(sources: Record<string, string>): string[] {
  const names = Object.values(CASE_VIEWS).flat();
  const out: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    if (file === CASE_PAGE) continue;
    for (const n of names) {
      if (CASE_VIEWS[file]?.includes(n)) continue;
      // A case view rendered with the owner's decision: AssignmentCaseView and MoveUpCaseView always decide;
      // PeopleRequestView decides only with `asCase`.
      const rendered = n === 'PeopleRequestView' ? new RegExp(`<${n}[^>]*\\basCase\\b`).test(text) : new RegExp(`\\b${n}\\b`).test(text);
      if (rendered) out.push(`${file}: ${n}`);
    }
  }
  return out;
}

const SOURCES: Record<string, string> = Object.fromEntries(
  sourceFiles(SRC).map((p) => [relative(SRC, p).split('\\').join('/'), readFileSync(p, 'utf8')]),
);

describe('IN-01: every set-up decision is made on a case opened from an Inbox item', () => {
  it('finds the case page and the case views it renders', () => {
    expect(SOURCES[CASE_PAGE]).toMatch(/AssignmentCaseView/);
    expect(SOURCES[CASE_PAGE]).toMatch(/MoveUpCaseView/);
    expect(SOURCES[CASE_PAGE]).toMatch(/<PeopleRequestView[\s\S]*?asCase/);
    expect(componentBody(SOURCES['pages/setup/SetupDigitalEmployeesPage.tsx'], 'AssignmentCaseView')).toMatch(/decideAssignment\(/);
    expect(componentBody(SOURCES['pages/setup/SetupDigitalEmployeesPage.tsx'], 'MoveUpCaseView')).toMatch(/approveMoveUp\(/);
    for (const fn of SETUP_DECISION_FUNCTIONS) {
      expect(SOURCES['data/setupData.ts'], fn).toMatch(new RegExp(`export function ${fn}\\(`));
    }
  });

  it('no set-up decision is called from a set-up page, App or any other screen', () => {
    expect(decisionsMadeOutsideInbox(SOURCES)).toEqual([]);
  });

  it('the case views that decide are rendered by the case page only', () => {
    expect(caseViewsRenderedOutsideCasePage(SOURCES)).toEqual([]);
  });

  it('the check catches a decision button on a stage page', () => {
    const planted = { 'pages/setup/SetupGoLivePage.tsx': 'onClick={() => onStep(runDryRun(setup, personId))}' };
    expect(decisionsMadeOutsideInbox(planted)).toEqual(['pages/setup/SetupGoLivePage.tsx: runDryRun']);
  });
});
