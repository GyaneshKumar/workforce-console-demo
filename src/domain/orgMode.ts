import {
  setupClockLabel,
  SETUP_ORGANISATION_NAME,
  SETUP_STAGES,
  setupInProgress,
  setupPersonLine,
  setupSignInIds,
  type SetupStageId,
  type SetupState,
} from '../data/setupData';
import { PEOPLE } from '../data/mockData';

/**
 * Which story the daily pages read. A new organisation, from "Start as a new organisation" until
 * go-live is carried out, has only what set-up has created: no case, figure, digital employee or
 * role holder from the daily story, and one clock (the set-up date). The daily story is the
 * default after Reset demo, and the first day after go-live applies as built.
 */
export type OrgMode = 'new-organisation' | 'daily-story';

export interface OrgModeState {
  mode: OrgMode;
  /** Approved set-up stages, 0 to 8. */
  stage: number;
}

export function orgModeOf(setup: Pick<SetupState, 'running' | 'stage' | 'goLive'>): OrgModeState {
  const dayZero = setupInProgress(setup) && !setup.goLive.carriedOutById;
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
    const p = PEOPLE.find((x) => x.id === id);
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
    createdIn: stageRef(copy.stage),
    people,
  };
}

/** Logs in a new organisation: only what set-up wrote, never the seeded daily story. */
export function dayZeroLogEntries<T extends { id: string }>(entries: readonly T[], seededIds: ReadonlySet<string>): T[] {
  return entries.filter((e) => !seededIds.has(e.id) && !e.id.startsWith('log-demo-reset-'));
}
