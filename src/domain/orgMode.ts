import {
  assignmentMode,
  catalogueEntry,
  digitalRowState,
  firstCycleFigures,
  firstCycleSummary,
  type FirstCycleSummary,
  type FirstCycleFigure,
  firstDayCases,
  setupClockLabel,
  setupDayLabel,
  setupGoLiveDayLabel,
  FIRST_DAY_LABEL,
  setupPersonLabel,
  setupRecommendations,
  workingAssignments,
  notReadyLine,
  systemsLeftOut,
  connectableSystem,
  lateConnectionRefusal,
  setupRoleHolderIds,
  workspaceEmployeeState,
  liveSinceIso,
  SETUP_ORGANISATION_NAME,
  SETUP_STAGES,
  setupInProgress,
  setupPersonLine,
  setupSignInIds,
  type SetupStageId,
  type SetupState,
  setupExceptionHoldings,
  type SetupExceptionHolding,
  setupRoleHolderNames,
} from '../data/setupData';
import { findPerson } from '../data/workspacePeople';
import { ROLES_BY_ID } from '../data/access/roles';
import { PEOPLE } from '../data/mockData';
import { joinAnd } from '../access/wording';
import { catalogueEmployeeIds, isEnabledIn, ORGANISATION_SHORT_NAME } from '../data/setup/enablement';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { GO_LIVE_DAY_ISO } from '../data/firstDayCase';
import { dayShort } from '../utils/dayLabel';
import { queueFor } from '../access/queue';
import type { AccessPerson } from '../access/can';
import type { OperationalCase } from '../types/console';

/**
 * Which story the daily pages read. A new organisation, from "Start as a new organisation" until
 * go-live is carried out, has only what set-up has created: no case, figure, digital employee or
 * role holder from the daily story, and one clock (the set-up date). The daily story is the
 * default after Reset demo, and the first day after go-live applies as built.
 */
export type OrgMode = 'new-organisation' | 'first-day' | 'daily-story';

export interface OrgModeState {
  mode: OrgMode;
  /** Approved set-up stages, 0 to 8. */
  stage: number;
}

export function orgModeOf(setup: Pick<SetupState, 'running' | 'stage' | 'goLive'>): OrgModeState {
  // After go-live of a new organisation: the first day, with only what set-up created and what
  // has happened since go-live. The daily story is only the default after Reset demo.
  if (setup.running && setup.goLive.carriedOutById) return { mode: 'first-day', stage: setup.stage };
  const dayZero = setupInProgress(setup);
  return { mode: dayZero ? 'new-organisation' : 'daily-story', stage: setup.stage };
}

/** The set-up clock while the organisation is new: Monday 1 June, the set-up date. */
export const SETUP_DAY_CLOCK = '2026-06-01T09:00';

/** The daily pages that read the set-up state in a new organisation. */
export const DAY_ZERO_PAGES = [
  'home',
  'inbox',
  's2p-cases',
  's2p-flow',
  's2p-brief',
  'supervisor',
  's2p-employees',
  'governance',
  'directory',
  'logs',
  'ask',
  's2p-ask',
  'welcome',
  'people-changes',
] as const;
export type DayZeroPageId = (typeof DAY_ZERO_PAGES)[number];

export function isDayZeroPage(route: string): route is DayZeroPageId {
  return (DAY_ZERO_PAGES as readonly string[]).includes(route);
}

export interface DayZeroView {
  page: DayZeroPageId;
  /** The set-up date, the one clock. */
  dateLabel: string;
  title: string;
  /** Where set-up stands. */
  status: string;
  /** Why the page is empty, and which stage creates its content. */
  empty: string;
  /**
   * Digital employees only (Kiran 14.1, QA): what is enabled for the organisation, in plain words.
   * "Nothing is enabled for Norvik yet. …" until an Admin enables one.
   */
  enabledLine?: string;
  /** The stage that creates the content, linked to Organisation. */
  createdIn: { stageId: SetupStageId; label: string };
  /** People who exist now (an account in set-up), with their set-up line. */
  people: { id: string; name: string; line: string }[];
}

const stageRef = (id: SetupStageId) => {
  const s = SETUP_STAGES.find((x) => x.id === id);
  if (!s) return { stageId: id, label: id };
  return { stageId: id, label: id === 'go-live' ? `Fills in after go-live (stage ${s.number})` : `Fills in at stage ${s.number}, ${s.name.toLowerCase()}` };
};

const PAGE_COPY: Record<DayZeroPageId, { title: string; empty: string; stage: SetupStageId }> = {
  home: {
    title: '',
    empty: 'Nothing runs before go-live: no case, figure or digital employee exists yet. Home fills on the first day, after go-live.',
    stage: 'go-live',
  },
  inbox: {
    title: 'Inbox',
    empty: 'Only set-up approvals reach the Inbox before go-live. Business cases arrive on the first day, after go-live.',
    stage: 'go-live',
  },
  's2p-cases': {
    title: 'Cases',
    empty: 'No case exists yet. Cases are raised once digital employees work, from the first day after go-live.',
    stage: 'go-live',
  },
  's2p-flow': {
    title: 'Source to Pay',
    empty: 'No step has run, so there are no counts. The process and approval policy are loaded in stage 5; counts start at go-live.',
    stage: 'process-and-policy',
  },
  's2p-brief': {
    title: 'Brief',
    empty: 'No brief yet. The first brief is written after the first cycle, on the first day after go-live.',
    stage: 'go-live',
  },
  supervisor: {
    title: 'Supervisor',
    empty: 'No digital employee is live, so there is nothing to supervise. Digital employees are designed and assigned in stage 7.',
    stage: 'digital-employees',
  },
  's2p-employees': {
    title: 'Digital employees',
    empty: 'No digital employee is assigned yet. Stage 7 designs them and assigns each one to a role; they start at go-live.',
    stage: 'digital-employees',
  },
  governance: {
    title: 'Governance',
    empty: 'No control is in force yet. Owners of roles are named in stage 2, and the stop controls are tested in stage 8 before go-live.',
    stage: 'roles-and-scope',
  },
  directory: {
    title: 'People and access',
    empty: 'Nobody holds a role yet. People are read from the directory in stage 2 and given access in stage 6.',
    stage: 'people',
  },
  logs: {
    title: 'Logs',
    empty: 'The log holds what set-up has done so far. Each set-up step adds an entry.',
    stage: 'directory',
  },
  ask: {
    title: 'Ask',
    empty: 'Ask answers from cases, figures and the log. None exist before go-live.',
    stage: 'go-live',
  },
  's2p-ask': {
    title: 'Ask',
    empty: 'Ask answers from cases, figures and the log. None exist before go-live.',
    stage: 'go-live',
  },
  welcome: {
    title: 'My role',
    empty: 'Nobody holds a role before stage 6 gives access. Your role and scope appear here once it is approved.',
    stage: 'people',
  },
  'people-changes': {
    title: 'People changes',
    empty: 'No directory change has been applied. Changes start at the first sync after go-live.',
    stage: 'go-live',
  },
};

/** The view-model of a daily page in a new organisation: only what set-up has created. */
export function dayZeroView(page: DayZeroPageId, setup: SetupState, viewerId: string): DayZeroView {
  const copy = PAGE_COPY[page];
  const current = SETUP_STAGES[Math.min(setup.stage, SETUP_STAGES.length - 1)];
  const ids = setupSignInIds(setup) ?? [];
  const people = ids.flatMap((id) => {
    const p = findPerson(id);
    return p ? [{ id, name: p.name, line: setupPersonLine(setup, id) ?? 'Account in set-up' }] : [];
  });
  const viewer = people.find((p) => p.id === viewerId);
  const firstName = viewer?.name.split(' ')[0];
  return {
    page,
    dateLabel: setupClockLabel(setup),
    title: page === 'home' ? (firstName ? `Good morning, ${firstName}` : SETUP_ORGANISATION_NAME) : copy.title,
    status: `${SETUP_ORGANISATION_NAME} is in set-up: ${setup.stage} of ${SETUP_STAGES.length} stages approved. Next: stage ${current.number}, ${current.name}.`,
    empty: copy.empty,
    ...(page === 's2p-employees' ? { enabledLine: enabledForOrganisationLine(setup) } : {}),
    createdIn: stageRef(copy.stage),
    people,
  };
}

/**
 * Kiran 14.1: a new organisation starts with nothing enabled. The Digital employees page says so
 * before and during set-up, and names the ones an Admin has enabled since.
 */
export function enabledForOrganisationLine(setup: Pick<SetupState, 'enabledEmployees'>): string {
  const enabled = catalogueEmployeeIds().filter((id) => isEnabledIn(setup, id));
  if (enabled.length === 0) {
    return `Nothing is enabled for ${ORGANISATION_SHORT_NAME} yet. No digital employee can be proposed for a role or added to the process flow until an Admin enables it, in stage 7.`;
  }
  const names = enabled.map((id) => catalogueEntry(id)?.name ?? getDigitalEmployeeProfile(id)?.name ?? id);
  return `Enabled for ${ORGANISATION_SHORT_NAME}: ${joinAnd(names)}. Every other digital employee is not enabled. Enabling grants nothing: a role owner still approves each assignment.`;
}

/** Logs in a new organisation: only what set-up wrote, never the seeded daily story. */
export function dayZeroLogEntries<T extends { id: string }>(entries: readonly T[], seededIds: ReadonlySet<string>): T[] {
  return entries.filter((e) => !seededIds.has(e.id) && !e.id.startsWith('log-demo-reset-'));
}

/** The daily pages that show the first-day view after go-live (Inbox, Cases and My role read the first day themselves). */
export const FIRST_DAY_VIEW_PAGES = DAY_ZERO_PAGES.filter((p) => p !== 'inbox' && p !== 's2p-cases' && p !== 'welcome');
export type FirstDayViewPageId = (typeof FIRST_DAY_VIEW_PAGES)[number];

export function isFirstDayViewPage(route: string): route is FirstDayViewPageId {
  return (FIRST_DAY_VIEW_PAGES as readonly string[]).includes(route);
}

/** The view-model of a daily page after go-live of a new organisation: what set-up created and what happened since go-live. */
export interface FirstDayView {
  page: DayZeroPageId;
  /** The one clock: the first day live (or the first month-end once it has passed). */
  dateLabel: string;
  title: string;
  status: string;
  /** "Nothing yet since go-live on <date>" for a page with no first-day content. */
  empty: string | null;
  people: { id: string; name: string; line: string }[];
  /** Every digital employee of set-up, with its state: live only when assigned in stage 7. */
  employees: {
    id: string;
    name: string;
    state: string;
    live: boolean;
    lateAssigned?: boolean;
    mode?: ReturnType<typeof assignmentMode>;
    /** PR 17 item 3: waiting for a system left out at set-up; the viewer may propose connecting it, or who can. */
    connect?: { names: string; mayConnect: boolean; who: string };
  }[];
  /** Cases raised since go-live. */
  cases: { id: string; title: string; line: string }[];
  /** Figures since go-live: zero until the first cycle runs. */
  figures: FirstCycleFigure[];
  /**
   * Rohan 14.1 and 14.2: the first cycle's summary line, from the one selector (`firstCycleSummary`),
   * on Home, Flow, Brief and Ask; null where the page shows no figures.
   */
  cycle: FirstCycleSummary | null;
  /** Home: the Invoice stage, with what checks exceptions ("Manual today" when nobody does, 14.2). */
  invoiceStage: { label: string; value: string; note?: string }[] | null;
}

/** Which first-day content each page shows. */
/** `afterCycle`: the page shows its figures only once the first cycle has run (Brief and Ask answer from what happened, not from zeros). */
const FIRST_DAY_SECTIONS: Record<DayZeroPageId, { people?: boolean; employees?: boolean; cases?: boolean; figures?: boolean; afterCycle?: boolean }> = {
  home: { employees: true, cases: true, figures: true },
  inbox: { cases: true },
  's2p-cases': { cases: true },
  's2p-flow': { figures: true },
  's2p-brief': { cases: true, figures: true, afterCycle: true },
  supervisor: { employees: true },
  's2p-employees': { employees: true },
  governance: {},
  directory: { people: true },
  logs: {},
  ask: { cases: true, figures: true, afterCycle: true },
  's2p-ask': { cases: true, figures: true, afterCycle: true },
  welcome: { people: true },
  'people-changes': {},
};

export function firstDayView(
  page: DayZeroPageId,
  setup: SetupState,
  viewerId: string,
  /** The workspace's case records: the summary says once the batch is confirmed (14.3 point 3). */
  records: readonly Pick<OperationalCase, 'id' | 'decidedOutcomeId'>[] = [],
  /** The cases the daily pages list (Inbox, Cases, the badges): the one source of "cases since go-live". */
  sinceGoLive: readonly OperationalCase[] = [],
): FirstDayView {
  const date = setupDayLabel(setup);
  // The go-live day is one value, whatever day the set-up clock reads now.
  const goLiveDay = setupGoLiveDayLabel(setup) ?? FIRST_DAY_LABEL;
  const sections = FIRST_DAY_SECTIONS[page];
  // Kiran section 13: a holding that is an exception (named in the contract, or proposed by hand)
  // is labelled with its reason and who approved it; a holder with no console account is listed too.
  const exceptions = setupExceptionHoldings(setup);
  const exceptionText = (match: (x: SetupExceptionHolding) => boolean) =>
    exceptions
      .filter(match)
      .map((x) => ` · exception, ${ROLES_BY_ID[x.roleId].name}: ${x.line.replace(/^Exception · /, '')}`)
      .join('');
  const people = setup.accounts.flatMap((a) => {
    const p = findPerson(a.personId);
    return p ? [{ id: p.id, name: p.name, line: `${setupPersonLabel(setup, p.id)}${exceptionText((x) => x.personId === p.id)}` }] : [];
  });
  for (const x of exceptions) {
    if (x.personId && people.some((p) => p.id === x.personId)) continue;
    if (people.some((p) => p.id === x.key)) continue;
    people.push({ id: x.key, name: x.name, line: `${ROLES_BY_ID[x.roleId].name}${exceptionText((y) => y.key === x.key)}` });
  }
  const working = new Map(workingAssignments(setup).map((a) => [a.employeeId, a.roleId]));
  const assignmentOf = new Map(workingAssignments(setup).map((a) => [a.employeeId, a]));
  // QA item 1: a daily page lists only the digital employees assigned in this workspace.
  const employees: FirstDayView['employees'] = setupRecommendations(setup).filter((rec) => working.has(rec.employeeId)).map((rec) => {
    const name = catalogueEntry(rec.employeeId)?.name ?? rec.employeeId;
    const roleId = working.get(rec.employeeId);
    // QA item 2: never live while a system it needs is not connected in this workspace.
    const notReady = roleId ? notReadyLine(setup, rec.employeeId, roleId) : null;
    // QA connectors-fix2 item 1: the one workspace selector decides "live".
    const live = roleId !== undefined && !notReady && workspaceEmployeeState(setup, rec.employeeId).live;
    // QA PR16 2b: the day it actually went live, which is after go-live on the late path.
    const since = live ? liveSinceIso(setup, rec.employeeId) : null;
    const afterGoLive = since !== null && since > GO_LIVE_DAY_ISO;
    const state = live ? (afterGoLive ? `Live since ${dayShort(since)}` : 'Live since go-live') : notReady ? notReady : digitalRowState(setup, rec).kind === 'designed' ? 'Designed, not assigned' : 'Not assigned';
    const lateAssigned = live && Boolean(setup.digital.assignments.find((a) => a.employeeId === rec.employeeId && a.status === 'approved')?.approvedAfterGoLiveIso);
    // Iris 9 Dec point 6: the mode from this workspace's assignment, not the profile's seed mode.
    const a = assignmentOf.get(rec.employeeId);
    return { id: rec.employeeId, name, state, live, lateAssigned, ...(live && a ? { mode: assignmentMode(a) } : {}) };
  });
  // PR 17 item 3: a digital employee recommended here that waits for a system left out at set-up
  // is listed too, "Ready when a system is connected: <system>", as on Organisation.
  const listed = new Set(employees.map((e) => e.id));
  const leftOut = setup.systems.sentIds ? systemsLeftOut(setup).map((r) => r.id) : [];
  for (const rec of setupRecommendations(setup)) {
    if (listed.has(rec.employeeId) || rec.status !== 'live' || rec.group !== 'ready-when') continue;
    const line = notReadyLine(setup, rec.employeeId, rec.roleId);
    if (!line) continue;
    listed.add(rec.employeeId);
    const needed = leftOut.filter((sys) => (catalogueEntry(rec.employeeId)?.needsSystemIds ?? []).some((n) => n === sys));
    const names = joinAnd(needed.map((sys) => connectableSystem(sys).system.name));
    const admins = setupRoleHolderIds(setup, 'admin').map((id) => findPerson(id)?.name ?? id);
    employees.push({
      id: rec.employeeId,
      name: catalogueEntry(rec.employeeId)?.name ?? rec.employeeId,
      state: line,
      live: false,
      lateAssigned: false,
      ...(needed.length
        ? {
            connect: {
              names,
              mayConnect: needed.every((sys) => lateConnectionRefusal(setup, viewerId, sys) === null),
              who: admins.length ? `${joinAnd(admins)} (Admin)` : 'The Admin',
            },
          }
        : {}),
    });
  }
  const since = sinceGoLiveCases(setup, sinceGoLive);
  const cases = since.map(({ id, title, line }) => ({ id, title, line }));
  const later = since.filter((c) => !c.firstCycle);
  const firstCycleCount = since.length - later.length;
  const laterWords = later.length
    ? ` (${firstCycleCount} from the first cycle, then ${joinAnd(later.map((c) => `${c.id}, ${c.open ? 'still open' : 'done'}`))})`
    : '';
  const figures = firstCycleFigures(setup, records);
  const summary = firstCycleSummary(setup, records);
  const shown = {
    people: sections.people ? people : [],
    employees: sections.employees ? employees : [],
    cases: sections.cases ? cases : [],
    figures: sections.figures && (!sections.afterCycle || setup.goLive.firstCycleRan) ? figures : [],
  };
  // Zero figures before the first cycle are not content: the page still says nothing has happened yet.
  const hasContent = shown.people.length + shown.employees.length + shown.cases.length + (setup.goLive.firstCycleRan ? shown.figures.length : 0) > 0;
  const viewer = people.find((p) => p.id === viewerId);
  const liveCount = employees.filter((e) => e.live && !e.lateAssigned).length;
  const lateCount = employees.filter((e) => e.lateAssigned).length;
  const late = lateCount ? `, ${lateCount} assigned after go-live` : '';
  return {
    page,
    dateLabel: date,
    title: page === 'home' ? (viewer ? `Good morning, ${viewer.name.split(' ')[0]}` : SETUP_ORGANISATION_NAME) : PAGE_COPY[page].title,
    status: `${SETUP_ORGANISATION_NAME} went live on ${goLiveDay}: ${liveCount} digital employee${liveCount === 1 ? '' : 's'} assigned in set-up${late}, ${cases.length} case${cases.length === 1 ? '' : 's'} raised since go-live${laterWords}.`,
    empty: hasContent ? null : `Nothing yet since go-live on ${goLiveDay}.`,
    ...shown,
    cycle: shown.figures.length > 0 ? summary : null,
    invoiceStage:
      page === 'home'
        ? [
            { label: 'Invoice stage', value: summary.ran ? 'Live since go-live, first cycle run' : 'Live since go-live, first cycle not run yet' },
            { label: 'Exceptions', value: summary.exceptions },
            { label: 'Touchless rate', value: summary.touchless, ...(summary.touchlessNote ? { note: summary.touchlessNote } : {}) },
          ]
        : null,
  };
}

/**
 * QA gate: on the first day, the cases waiting in a person's Inbox ("Needs a decision" and "Also
 * waiting for you"), from the Inbox's own selector (queueFor). My role counts the same number.
 */
export function firstDayWaitingCount(person: AccessPerson, cases: readonly OperationalCase[]): number {
  return queueFor(person, cases).toDecide.length;
}

/** One case raised since go-live, as Home and the first-day Inbox list it. */
export interface SinceGoLiveCase {
  id: string;
  title: string;
  /** "Invoice exception · raised Monday 15 June, 08:12" or "Request to Receiving clerk (Tom Gallagher) · raised Wed 17 Jun, 08:18 by Exceptions analyst · still open". */
  line: string;
  /** One of the first cycle's cases (S2P-0001 to S2P-0005). */
  firstCycle: boolean;
  /** Something is still to be done on it by a person. */
  open: boolean;
}

/**
 * QA noor2 item 1: the cases raised since go-live, from the same case list Inbox, Cases and the
 * badges read (the first cycle's cases, then anything raised later, such as the request to record
 * the receipts still missing two working days on). Home counts these and the Inbox names the open ones.
 */
export function sinceGoLiveCases(setup: SetupState, cases: readonly OperationalCase[]): SinceGoLiveCase[] {
  const goLiveDay = setupGoLiveDayLabel(setup) ?? FIRST_DAY_LABEL;
  const firstDay = firstDayCases(setup);
  const firstIds = new Set(firstDay.map((c) => c.id));
  const recordOf = new Map(cases.map((c) => [c.id, c]));
  const rows: SinceGoLiveCase[] = firstDay.map((c) => {
    const r = recordOf.get(c.id);
    return { id: c.id, title: c.question, line: `${c.kind} · raised ${goLiveDay}, ${c.raisedAt}`, firstCycle: true, open: !r || r.status === 'Needs a person' };
  });
  const later = cases
    .filter((c) => !firstIds.has(c.id) && c.listed !== false && c.raisedAt)
    .sort((a, b) => (a.raisedAt ?? '').localeCompare(b.raisedAt ?? ''));
  for (const c of later) {
    const at = c.raisedAt ?? '';
    const raised = `raised ${dayShort(at)}, ${at.slice(11, 16)}${c.raisedByLabel ? ` by ${c.raisedByLabel}` : ''}`;
    const openRequests = (c.requests ?? []).filter((r) => !r.done);
    const open = c.status !== 'Resolved' && (c.needsDecision || openRequests.length > 0);
    const request = c.needsDecision ? null : (openRequests[0] ?? c.requests?.[0] ?? null);
    const what = request
      ? (() => {
          const holders = setupRoleHolderNames(setup, request.toRoleId);
          return `Request to ${ROLES_BY_ID[request.toRoleId].name}${holders.length ? ` (${joinAnd(holders)})` : ''}`;
        })()
      : (c.type ?? 'Case');
    rows.push({ id: c.id, title: c.title, line: `${what} · ${raised} · ${open ? 'still open' : 'done'}`, firstCycle: false, open });
  }
  return rows;
}
