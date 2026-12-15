// Home (UI-06): every line is built here from the story (`S2P_STORY`), the case rows and the
// selectors, so Home cannot drift from Inbox, Cases or a case's current status.

import type { AccessPerson } from '../access/can';
import { actingRoleOf } from '../access/decision';
import { queueFor } from '../access/queue';
import { stageLabel } from '../access/wording';
import type { RoleId } from '../types/access';
import type { OperationalCase } from '../types/console';
import { countNeedsAPerson } from '../utils/caseCounts';
import { casesVisibleTo } from '../utils/visibleCases';
import { listedCases } from '../utils/casesInView';
import { ROLES_BY_ID } from './access/roles';
import { SOURCE_TO_PAY_ROSTER } from './employeeRoster';
import { SUPERVISOR_INCIDENTS } from './mockData';
import { switchedOnNames, withSwitchedOnStep } from '../domain/switchOn';
import { ALL_S2P_STEPS, S2P_STAGE_NAMES } from './s2pFlowData';
import { homeDecisionsHeadline, teamDecisionsFor, timeLeftLine, type NamedPerson } from './s2pCases';
import { money, S2P_STORY, type S2PStageName } from './s2pStory';

const STORY = S2P_STORY;
const PO = STORY.po4471;

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The listed case of a case type, as it stands now (the seed has one of each that Home names). */
function caseOfType(cases: readonly OperationalCase[], caseType: OperationalCase['caseType']): OperationalCase | undefined {
  return cases.find((c) => c.caseType === caseType && c.listed !== false);
}

// ---------------------------------------------------------------------------------------
// Counts that must agree with Inbox and Cases.

export interface HomeCounts {
  /** The Inbox list and badge: `queueFor(person).toDecide`. */
  forYou: OperationalCase[];
  /** Open decisions the person may see and does not decide, in time-left order. */
  withOthers: OperationalCase[];
  /** The Cases badge and the "Needs a person" filter: visible cases in that status. */
  needsAPerson: number;
  /** "Nothing needs you right now. Four decisions are with your team." */
  headline: string;
}

/**
 * What Home counts for a person. Everything is taken from the cases the person may see
 * (`casesVisibleTo`), the same list the Cases page and its badge read, so for every person
 * `forYou + withOthers` equals the Cases "Needs a person" count and `forYou` is the Inbox.
 */
export function homeCountsFor(
  person: AccessPerson,
  cases: readonly OperationalCase[],
  withWhom: 'your team' | 'others',
): HomeCounts {
  const visible = listedCases(casesVisibleTo(person, cases, 'source-to-pay'));
  return {
    forYou: queueFor(person, visible).toDecide,
    withOthers: teamDecisionsFor(person, visible),
    needsAPerson: countNeedsAPerson(visible, 'source-to-pay'),
    headline: homeDecisionsHeadline(person, visible, withWhom),
  };
}

// ---------------------------------------------------------------------------------------
// Who holds an open case.

/** The person who claimed the case, or null when it is unclaimed. */
export function claimerName(c: OperationalCase, people: readonly NamedPerson[]): string | null {
  if (!c.claimedBy) return null;
  return people.find((p) => p.id === c.claimedBy?.personId)?.name ?? null;
}

/** "Priya Raman" when claimed, else the deciding role: "Supplier master lead". */
export function waitingOn(c: OperationalCase, people: readonly NamedPerson[]): string {
  const roleId = actingRoleOf(c);
  return claimerName(c, people) ?? (roleId ? roleName(roleId) : (c.decidesText ?? ''));
}

/** "Invoice · with Trade compliance lead · Priya Raman · duty paid Friday". */
export function decisionRowLine(c: OperationalCase, people: readonly NamedPerson[]): string {
  const parts: string[] = [];
  if (c.stage) parts.push(stageLabel(c.stage));
  const roleId = actingRoleOf(c);
  if (roleId) parts.push(`with ${roleName(roleId)}`);
  parts.push(claimerName(c, people) ?? 'unclaimed');
  const second = c.secondApproval?.roleId;
  if (second && second !== roleId) parts.push(`then ${roleName(second)} as second approver`);
  if (c.businessDeadline) parts.push(lowerFirst(c.businessDeadline));
  return parts.join(' · ');
}

export interface HomeDecisionRow {
  id: string;
  question: string;
  line: string;
  /** "20h left", or null when the case has no time limit. */
  timeLeft: string | null;
  amount: string | null;
}

/** One row a decision, in the order given (time left, least first). */
export function homeDecisionRows(cases: readonly OperationalCase[], people: readonly NamedPerson[]): HomeDecisionRow[] {
  return cases.map((c) => {
    const left = timeLeftLine(c);
    return {
      id: c.id,
      question: c.title,
      line: decisionRowLine(c, people),
      timeLeft: left,
      amount: c.amount === undefined ? null : money(c.amount),
    };
  });
}

// ---------------------------------------------------------------------------------------
// "Where the work is today": six stages.

export interface HomeStage {
  number: number;
  name: S2PStageName;
  /** The figure with its period: "148 matched this week". */
  line: string;
  /** A digital employee runs a live step in this stage. */
  live: boolean;
  /** "Digital employee", "Digital employee · proposes only" when every one live here proposes only, or "Manual today". */
  chip: string;
  /** QA item 1: a digital employee that would run here and does not now: "Exceptions analyst disabled · 5.1, 5.2 by hand". */
  notRunning: string[];
  /** "2 waiting on Supplier master lead"; empty when nobody is waited on. */
  waiting: { count: number; onWhom: string; text: string }[];
}

/** True while the bank change keeps the Orrin Plastics invoices out of Friday's run. */
export function bankChangeOpen(cases: readonly OperationalCase[]): boolean {
  const bank = caseOfType(cases, 'supplier-bank-change');
  return Boolean(bank && bank.status !== 'Resolved' && bank.status !== 'Returned');
}

/** The invoices held out of Friday's run for the bank change: all of them while it is open, none once decided. */
export function heldForBankChange(cases: readonly OperationalCase[]): number {
  return bankChangeOpen(cases) ? STORY.paymentRun.held : 0;
}

/**
 * "Next run Fri · 186 invoices, $612,400 · 3 held ($18,240) for a bank change", "none held" once
 * it is decided. Review item M2: the Pay stage carries the dollars, not only the count.
 */
export function payStageLine(cases: readonly OperationalCase[]): string {
  const run = STORY.paymentRun;
  const day = run.date.split(' ')[0];
  const held = bankChangeOpen(cases)
    ? `${run.held} held (${money(run.heldAmount)}) for ${run.heldReason}`
    : 'none held';
  return `Next run ${day} · ${run.invoices} invoices, ${money(run.amount)} · ${held}`;
}

/** The Order line follows the purchase order case: "PO-4502 awaiting approval" while it is open. */
export function orderStageLine(cases: readonly OperationalCase[]): string {
  const storyLine = STORY.stageStrip.find((r) => r.stage === 'Order')?.line ?? '';
  const po = /PO-\d+/.exec(storyLine)?.[0];
  const c = caseOfType(cases, 'po-above-buyer-cap');
  if (!po || !c || c.status === 'Needs a person') return storyLine;
  if (c.status === 'Resolved') return `${po} approved today`;
  if (c.status === 'Returned') return `${po} not approved today`;
  if (c.status === 'Sent back') return `${po} waiting on the buyer for changes`;
  return `${po} ${lowerFirst(c.status)}`;
}

/**
 * The steps as they read in this state: those of a switched-on digital employee are live (D3).
 * Access spec section 14.3: a step whose digital employee may not run (disabled for the
 * organisation, or paused since) is done by people, so it is not live (`notRunning`: names).
 */
export function liveStepsOf(cases: readonly OperationalCase[], notRunning: NotRunningInput = []) {
  const names = switchedOnNames(cases);
  const off = notRunningNames(notRunning);
  return ALL_S2P_STEPS.map((st) => withSwitchedOnStep(st, names)).filter((st) => st.live && !(st.digitalEmployee && off.includes(st.digitalEmployee)));
}

/**
 * How a digital employee stands in the open workspace (`employeeRunStates` in
 * workspace/enabledEmployees.ts). A bare name means it is not running.
 */
export interface EmployeeRunStateInput {
  name: string;
  running: boolean;
  why?: string;
  byHandRole?: string;
  proposesOnly?: boolean;
}
export type NotRunningInput = readonly (string | EmployeeRunStateInput)[];

const asRunState = (x: string | EmployeeRunStateInput): EmployeeRunStateInput => (typeof x === 'string' ? { name: x, running: false } : x);
/** The names of the digital employees that are not running now. */
export const notRunningNames = (input: NotRunningInput): string[] => input.map(asRunState).filter((x) => !x.running).map((x) => x.name);

/**
 * QA item 1: the one count of steps and live steps that Home shows ("23 steps (5 live)"), from
 * the same live steps as the stage strip, and what is not running, in words.
 */
export function s2pStepCounts(cases: readonly OperationalCase[], notRunning: NotRunningInput = []): { total: number; live: number; notRunningLine: string | null } {
  const total = ALL_S2P_STEPS.length;
  const live = liveStepsOf(cases, notRunning).length;
  const byHand = liveStepsOf(cases).filter((st) => st.digitalEmployee && notRunningNames(notRunning).includes(st.digitalEmployee));
  const lines = notRunning.map(asRunState).filter((x) => !x.running).flatMap((x) => {
    const codes = byHand.filter((st) => st.digitalEmployee === x.name).map((st) => st.code);
    return codes.length ? [`${x.name} ${x.why ?? 'not running'}: ${codes.join(', ')} done by ${x.byHandRole ?? 'people'} by hand`] : [];
  });
  return { total, live, notRunningLine: lines.length ? lines.join('; ') : null };
}

/**
 * QA item 1: per stage, the chip naming a digital employee that would run a live step here and
 * does not now: "Exceptions analyst disabled · 5.1, 5.2 by hand".
 */
export function stageNotRunningChips(stageIndex: number, cases: readonly OperationalCase[], notRunning: NotRunningInput = []): string[] {
  const off = notRunning.map(asRunState).filter((x) => !x.running);
  const wouldRun = liveStepsOf(cases).filter((st) => st.stageIndex === stageIndex && st.digitalEmployee);
  return off.flatMap((x) => {
    const codes = wouldRun.filter((st) => st.digitalEmployee === x.name).map((st) => st.code);
    return codes.length ? [`${x.name} ${x.why ?? 'not running'} · ${codes.join(', ')} by hand`] : [];
  });
}

/** Mode of a digital employee on Home: "proposes only" since a resume, otherwise its job card's. */
function homeModeOf(name: string, notRunning: NotRunningInput) {
  if (notRunning.map(asRunState).some((x) => x.name === name && x.running && x.proposesOnly)) return 'proposes-only' as const;
  return SOURCE_TO_PAY_ROSTER.find((e) => e.name === name)?.mode;
}

/**
 * The six stages. `waitingCases` are the decisions listed under the strip, so the "waiting
 * on" lines add up to that list: grouped by stage, then by who holds the case.
 */
export function homeStages(
  cases: readonly OperationalCase[],
  waitingCases: readonly OperationalCase[],
  people: readonly NamedPerson[],
  notRunning: NotRunningInput = [],
): HomeStage[] {
  return S2P_STAGE_NAMES.map((name, i) => {
    let line = STORY.stageStrip.find((r) => r.stage === name)?.line ?? '';
    if (name === 'Order') line = orderStageLine(cases);
    if (name === 'Pay') line = payStageLine(cases);
    const groups = new Map<string, number>();
    for (const c of waitingCases) {
      if (!c.stage || stageLabel(c.stage) !== name) continue;
      const who = waitingOn(c, people);
      groups.set(who, (groups.get(who) ?? 0) + 1);
    }
    const waiting = [...groups].map(([onWhom, count]) => ({ count, onWhom, text: `${count} waiting on ${onWhom}` }));
    const liveHere = liveStepsOf(cases, notRunning).filter((st) => st.stageIndex === i + 1 && st.digitalEmployee);
    const modes = liveHere.map((st) => homeModeOf(st.digitalEmployee as string, notRunning));
    const live = liveHere.length > 0;
    const chip = !live ? 'Manual today' : modes.every((m) => m === 'proposes-only') ? 'Digital employee · proposes only' : 'Digital employee';
    return { number: i + 1, name, line, live, chip, notRunning: stageNotRunningChips(i + 1, cases, notRunning), waiting };
  });
}

// ---------------------------------------------------------------------------------------
// Four figures, each with its period and a comparison.

export interface HomeFigure {
  value: string;
  label: string;
  /** "this week, of 208 · within $25 or 1%, whichever is lower". */
  detail: string;
}

export const HOME_FIGURES: readonly HomeFigure[] = [
  STORY.homeTiles.matched,
  STORY.homeTiles.screenings,
  STORY.homeTiles.touchless,
  STORY.homeTiles.costPerInvoice,
].map((t) => ({ value: t.value, label: t.label, detail: `${t.period} · ${t.note}` }));

// ---------------------------------------------------------------------------------------
// Suggested next step: the duty case, worded from its current status.

export interface SuggestedNextStep {
  caseId: string;
  title: string;
  body: string;
}

export function suggestedNextStep(cases: readonly OperationalCase[], people: readonly NamedPerson[]): SuggestedNextStep | null {
  const c = caseOfType(cases, 'duty-correction');
  if (!c) return null;
  const duty = money(c.amount ?? PO.entrySummary.duty);
  const importer = PO.purchaseOrder.importer;
  const found = `The ${c.raisedByLabel ?? c.digitalEmployee} found a ${PO.entrySummary.declaredOrigin} origin on lot ${PO.goodsReceipt.lot} that the landed cost did not include.`;
  const roleId = actingRoleOf(c);
  const holder = claimerName(c, people) ?? (roleId ? `The ${roleName(roleId)}` : 'A person');
  const now: Record<OperationalCase['status'], string> = {
    'Needs a person': `${holder} decides whether ${importer} claims it back.`,
    'Sent back': `${holder} waits for ${PO.supplier.shortName}'s origin evidence before deciding whether ${importer} claims it back.`,
    'In progress': `The decision is being carried out.`,
    'Waiting for refund': `The refund claim is filed. The case waits for the refund and needs nobody.`,
    Returned: `The declared origin was accepted, so ${importer} does not claim the duty back.`,
    Resolved: `The refund is received and the case is closed.`,
  };
  return {
    caseId: c.id,
    title: `See how a ${duty} duty difference was caught the morning the invoice matched`,
    body: `${found} ${now[c.status]}`,
  };
}

// ---------------------------------------------------------------------------------------
// Controls held this week.

export interface HomeControl {
  label: string;
  count: number;
  tone: 'ok' | 'amber';
}

export const BANK_CHANGE_VERIFIED_LABEL = 'bank detail change verified by call-back';
export const BANK_CHANGE_REFUSED_LABEL = 'bank detail change refused';

/** Section 3.5: the bank change row turns green when S2P-6109 is approved; incidents are counted live. */
export function homeControls(cases: readonly OperationalCase[]): HomeControl[] {
  const bank = caseOfType(cases, 'supplier-bank-change');
  return STORY.controlsHeld.map((row) => {
    if (row.label.startsWith('bank detail change') && bank) {
      if (bank.status === 'Resolved') return { label: BANK_CHANGE_VERIFIED_LABEL, count: row.count, tone: 'ok' };
      if (bank.status === 'Returned') return { label: BANK_CHANGE_REFUSED_LABEL, count: row.count, tone: 'ok' };
      return { label: row.label, count: row.count, tone: 'amber' };
    }
    if (row.label === 'supervisor incident open') {
      const n = SUPERVISOR_INCIDENTS.filter((i) => i.process === 'source-to-pay').length;
      return { label: n === 1 ? row.label : 'supervisor incidents open', count: n, tone: n > 0 ? 'amber' : 'ok' };
    }
    return { label: row.label, count: row.count, tone: row.count > 0 && row.tone === 'amber' ? 'amber' : 'ok' };
  });
}

// ---------------------------------------------------------------------------------------
// Digital employees: those that run a live step, in stage order.

export interface HomeDigitalEmployee {
  id: string;
  name: string;
  runsUnder: string;
  health: 'Healthy' | 'Attention' | 'Stopped';
}

export function homeDigitalEmployees(emergencyStop: boolean, cases: readonly OperationalCase[] = [], notRunning: NotRunningInput = []): HomeDigitalEmployee[] {
  const order = [...new Set(liveStepsOf(cases, notRunning).filter((s) => s.digitalEmployee).map((s) => s.digitalEmployee as string))];
  return order.flatMap((name) => {
    const emp = SOURCE_TO_PAY_ROSTER.find((e) => e.name === name);
    if (!emp) return [];
    const health = emergencyStop ? 'Stopped' : emp.healthStatus === 'Attention' ? 'Attention' : 'Healthy';
    return [{ id: emp.id, name: emp.name, runsUnder: roleName(emp.runsUnderRoleId), health }];
  });
}

