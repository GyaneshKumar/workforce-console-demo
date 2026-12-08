// "Follow the part end to end" (build spec rohan-s2p-process.md, prompt R10): the timeline of
// section 3.3 as one row per stage, for the panel on the Flow page. Every date, name and amount
// comes from `S2P_STORY`; the open row takes its state from the duty case as it stands now.

import { can, type AccessPerson } from '../access/can';
import type { OperationalCase } from '../types/console';
import { ALL_S2P_STEPS, S2P_STAGE_NAMES } from './s2pFlowData';
import { PEOPLE } from './mockData';
import { caseAccessResource, S2P_HISTORY_CASES, withHolderNames } from './s2pCases';
import { money, S2P_STORY, type S2PStageName, type TimelineRow } from './s2pStory';

const STORY = S2P_STORY;
const PO = STORY.po4471;

export type PartStageState = 'Closed' | 'Closed without a person' | 'Open' | 'Not yet due';

/** One timeline event inside a stage that has more than one (Invoice). */
export interface PartStageEvent {
  /** Time of day, "08:18", or the full "When" cell when it is not on the row's day. */
  time: string;
  step: string | null;
  event: string;
  who: string | null;
  state: PartStageState | null;
}

export interface PartStageRow {
  stage: S2PStageName;
  /** 1 to 6, the stage number on the Flow page. */
  stageIndex: number;
  when: string;
  event: string;
  who: string;
  /** A line under the event, e.g. "Entry summary filed Fri 13 Nov". */
  detail: string | null;
  /** The events of the stage, when it has more than one. */
  events: PartStageEvent[];
  state: PartStageState;
  /** The case the row links to, when the person may open it. */
  caseId: string | null;
  /** The case named on the row, linked or not. */
  caseLabel: string | null;
}

export const PART_TIMELINE_TITLE = `${PO.part.number} on ${PO.purchaseOrder.number}`;

/** Address of the Flow page with the panel open: Home's "Follow the part end to end" goes here. */
export const PART_TIMELINE_QUERY = `part=${PO.purchaseOrder.number}`;

/** True when the address asks the Flow page to open the panel. */
export function hashOpensPartTimeline(hash: string): boolean {
  const query = hash.split('?')[1] ?? '';
  return query.split('&').includes(PART_TIMELINE_QUERY);
}

const TIME_OF_DAY = / (\d{2}:\d{2})$/;

/** The stage an unstaged "When" row belongs to: the entry summary joins Receive (R10 Do 1), others the stage before. */
function stageOf(row: TimelineRow, previous: S2PStageName | null): S2PStageName | null {
  if (row.stage) return row.stage;
  if (row.when === PO.entrySummary.filedOn) return 'Receive';
  return previous;
}

/** Comma-separated names, each once, in order. */
function joinWho(rows: readonly TimelineRow[]): string {
  const names = rows.flatMap((r) => (r.who ? r.who.split(', ') : []));
  return [...new Set(names)].join(', ');
}

/**
 * Six rows, one per stage, in stage order. `cases` are the live cases (for the duty case's
 * current status); `historyCases` are the closed history cases S2P-5980 and S2P-3077.
 */
export function partStageRows(
  person: AccessPerson,
  cases: readonly OperationalCase[],
  historyCases: readonly OperationalCase[]
): PartStageRow[] {
  const byStage = new Map<S2PStageName, TimelineRow[]>();
  let previous: S2PStageName | null = null;
  for (const row of STORY.timeline) {
    const stage = stageOf(row, previous);
    if (!stage) continue;
    previous = row.stage ?? previous;
    byStage.set(stage, [...(byStage.get(stage) ?? []), row]);
  }

  const mayOpen = (c: OperationalCase | undefined): c is OperationalCase =>
    Boolean(c && can(person, 'case.view', caseAccessResource(c)).allowed);

  return S2P_STAGE_NAMES.map((stage, i) => {
    const rows = byStage.get(stage) ?? [];
    const staged = rows.filter((r) => r.stage === stage);
    const side = rows.filter((r) => r.stage !== stage);
    const openRow = rows.find((r) => r.state === 'Open');
    const historyRow = rows.find((r) => r.historyCase);
    const base = {
      stage,
      stageIndex: i + 1,
      detail: side.length > 0 ? side.map((r) => sideLine(r)).join(' · ') : null,
      events: [] as PartStageEvent[],
      caseId: null as string | null,
      caseLabel: null as string | null,
    };

    if (stage === 'Pay') {
      const runRelease = ALL_S2P_STEPS.find((s) => s.code === '6.2');
      return {
        ...base,
        when: staged.map((r) => r.when).join(' · '),
        event: `Duty of ${money(PO.dutyPayment.amount)} paid ${PO.dutyPayment.paidOn} ${PO.dutyPayment.basis} · ${PO.supplierInvoice.supplier} invoice due ${PO.supplierInvoice.dueOn}`,
        who: runRelease?.jobTitle ?? '',
        state: 'Not yet due',
      };
    }

    if (openRow) {
      const dutyCaseId = STORY.evidenceArrival.caseId;
      const duty = cases.find((c) => c.id === dutyCaseId);
      const day = staged[0]?.when.replace(TIME_OF_DAY, '') ?? '';
      const state: PartStageState = duty?.status === 'Resolved' ? 'Closed' : 'Open';
      return {
        ...base,
        // The events list shows every row of the stage, the claim included.
        detail: null,
        when: day,
        event: openRow.event,
        who: joinWho(rows),
        events: rows.map((r) => ({
          time: r.when.startsWith(`${day} `) ? r.when.slice(day.length + 1) : r.when,
          step: r.step,
          event: r.event,
          who: r.who,
          // The event that opened the case shows the case's state now.
          state: r.state === 'Open' ? state : r.state,
        })),
        state,
        caseId: mayOpen(duty) ? duty.id : null,
        caseLabel: dutyCaseId,
      };
    }

    const main = staged[0];
    const history = historyRow?.historyCase ? historyCases.find((c) => c.id === historyRow.historyCase?.id) : undefined;
    return {
      ...base,
      when: main?.when ?? '',
      event: main?.event ?? '',
      who: joinWho(staged),
      state: main?.state ?? 'Closed',
      caseId: mayOpen(history) ? history.id : null,
      caseLabel: historyRow?.historyCase ? `${historyRow.historyCase.id} · ${historyRow.historyCase.title}` : null,
    };
  });
}

/** An unstaged row folded into a stage, as a short line: "Entry summary filed Fri 13 Nov". */
function sideLine(row: TimelineRow): string {
  if (row.when === PO.entrySummary.filedOn) return `Entry summary filed ${PO.entrySummary.filedOn}`;
  return `${row.event} · ${row.when}`;
}

/**
 * The case records the case page reads: the live cases, plus the closed history case `caseId`
 * when it is one (S2P-5980, S2P-3077). History cases are not listed or counted anywhere; the
 * part timeline links to them, and they open read-only.
 */
export function withHistoryCase(
  cases: OperationalCase[],
  caseId: string | null,
  historyCases: readonly OperationalCase[] = S2P_HISTORY_CASES.map((c) => withHolderNames(c, PEOPLE))
): OperationalCase[] {
  if (!caseId || cases.some((c) => c.id === caseId)) return cases;
  const history = historyCases.find((c) => c.id === caseId);
  return history ? [...cases, history] : cases;
}
