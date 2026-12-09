import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import { ROLES_BY_ID } from '../data/access/roles';
import { stageLabel } from '../access/wording';
import type { AccessPerson } from '../access/can';
import type { S2PStage } from '../types/access';
import type { OperationalCase } from '../types/console';
import { caseTypeDef, type OutcomeDef } from '../domain/decide';
import { outcomeDid } from '../domain/decisionWording';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';

// The Cases list (iris-ui-ux.md UI-05): the cell text of one row, search and the claim.
// Visibility comes from `casesVisibleTo`; these helpers only word what the person may see.

export interface NamedPerson {
  id: string;
  name: string;
}

const nameOf = (id: string, people: readonly NamedPerson[]) => people.find((p) => p.id === id)?.name ?? id;

/** True when the case is claimed by the viewer. */
export function isOwnCase(c: OperationalCase, viewer: AccessPerson): boolean {
  return c.status === TO_DECIDE_STATUS && c.claimedBy?.personId === viewer.id;
}

export interface DecidesCell {
  /** The role first ("Supplier master lead"), or the case's own text ("Cleared within limit"). */
  role: string;
  /** "You", the claimer's name, or "Not claimed yet". Null when no person decides. */
  person: string | null;
  /** "Then Controller, second approver", when the case has one. */
  second: string | null;
}

/** The "Decides" cell: role first, then the person, or "Not claimed yet". */
export function decidesCell(c: OperationalCase, viewer: AccessPerson, people: readonly NamedPerson[]): DecidesCell {
  // K6: the role that decides now, after escalation, take-over or a first approval.
  const roleId = c.decidingRoleId ? (c.escalatedToRoleId ?? c.decidingRoleId) : c.decidingRoleId;
  // QA: a decided case names the role that decided it, never a second approver it no longer needs.
  if (c.decidingRoleId && decidedOutcome(c)) return { role: ROLES_BY_ID[c.decidingRoleId].name, person: null, second: null };
  if (!roleId || c.status !== TO_DECIDE_STATUS) {
    return { role: c.decidesText ?? 'None yet', person: null, second: null };
  }
  const claimer = c.claimedBy?.personId;
  const person = !claimer ? 'Not claimed yet' : claimer === viewer.id ? 'You' : nameOf(claimer, people);
  const second =
    c.secondApproval && !c.firstApproval ? `Then ${ROLES_BY_ID[c.secondApproval.roleId].name}, second approver` : null;
  return { role: ROLES_BY_ID[roleId].name, person, second };
}

export type StateTone = 'neutral' | 'primary' | 'ok' | 'bad';

/** The "State" cell: "Unclaimed", "Claimed by you", "Claimed by Owen Carter", or the status. */
export function stateCell(
  c: OperationalCase,
  viewer: AccessPerson,
  people: readonly NamedPerson[],
): { label: string; tone: StateTone; live: boolean } {
  if (c.status === TO_DECIDE_STATUS) {
    const claimer = c.claimedBy?.personId;
    if (!claimer) return { label: 'Unclaimed', tone: 'neutral', live: false };
    if (claimer === viewer.id) return { label: 'Claimed by you', tone: 'primary', live: true };
    return { label: `Claimed by ${nameOf(claimer, people)}`, tone: 'neutral', live: false };
  }
  if (c.status === 'Resolved') return { label: 'Resolved', tone: 'ok', live: true };
  if (c.status === 'Sent back') return { label: statusWords(c), tone: 'bad', live: false };
  if (c.status === 'Returned') return { label: statusWords(c), tone: 'neutral', live: false };
  return { label: c.status, tone: 'neutral', live: false };
}

/** "returns by Tue 24 Nov": the day a Sent back case returns (`returnsAt`). Null otherwise. */
export function returnsByLabel(c: OperationalCase): string | null {
  if (c.status !== 'Sent back' || !c.returnsAt) return null;
  const day = new Date(`${c.returnsAt}:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `returns by ${day.replace(',', '')}`;
}

/**
 * The state as people read it, everywhere a status shows (case page, Cases, Inbox, Home). A Sent
 * back case says what it waits for and its return day, in its case type's words (R6, section 4.1):
 * "Waiting for Tembusu's origin evidence · returns by Tue 24 Nov". Other states read as named.
 */
export function statusWords(c: OperationalCase): string {
  if (c.status === 'Returned') return returnedWords(c);
  if (c.status !== 'Sent back') return c.status;
  const waiting = caseTypeDef(c.caseType, { firstReview: Boolean(c.firstReview) })?.sentBackWaiting;
  return [waiting ?? c.status, returnsByLabel(c)].filter(Boolean).join(' · ');
}

/**
 * The outcome a person chose on this case, while the case is still in the state it led to.
 * Undefined for a case no person has decided (or one that has since come back to decide).
 */
export function decidedOutcome(c: Pick<OperationalCase, 'caseType' | 'status' | 'decidedOutcomeId' | 'firstReview'>): OutcomeDef | undefined {
  if (!c.decidedOutcomeId) return undefined;
  const outcome = caseTypeDef(c.caseType, { firstReview: Boolean(c.firstReview) })?.outcomes.find((o) => o.id === c.decidedOutcomeId);
  return outcome && outcome.resultState === c.status ? outcome : undefined;
}

/** Who a Returned case goes back to: the digital employee that raised it, or the person. */
function raisedByName(c: OperationalCase): string | undefined {
  if (c.raisedBy?.kind === 'digital') {
    const name = getDigitalEmployeeProfile(c.raisedBy.id)?.name ?? c.raisedByLabel;
    return name ? `the ${name} to carry out` : undefined;
  }
  return c.raisedByLabel;
}

/**
 * Rohan 4.1 to 4.4, Kiran R6: "Returned" is the state of a case a person decided against what
 * was proposed; it goes back to whoever raised it to carry out the decision. On screen it reads
 * as the decision and where the case is now, never a bare "Returned":
 * "Decided: accepted China origin · back with the Trade compliance analyst to carry out".
 */
export function returnedWords(c: OperationalCase): string {
  const outcome = decidedOutcome(c);
  const did = outcome ? outcomeDid(outcome) : 'not approved';
  const back = raisedByName(c);
  return back ? `Decided: ${did} · back with ${back}` : `Decided: ${did}`;
}

/** What the Returned filter means, under the filter pills. */
export const RETURNED_FILTER_HELP =
  'Returned: a person decided against what was proposed, and the case went back to whoever raised it to carry out the decision.';

/** Under a Sent back case's state: "Waiting for ... · returns by Tue 24 Nov", or "Returns by Tue 24 Nov". */
export function sentBackSubLine(c: OperationalCase, waiting?: string): string | undefined {
  if (c.status !== 'Sent back') return undefined;
  const by = returnsByLabel(c);
  if (!by) return waiting;
  return waiting ? `${waiting} · ${by}` : `R${by.slice(1)}`;
}

/** "Source and onboard 2.9 · raised by Onboarding specialist". */
export function questionSubline(c: OperationalCase): string {
  const where = c.stageLine ?? c.scope;
  const who = c.raisedByLabel ?? c.digitalEmployee;
  return who ? `${where} · raised by ${who}` : where;
}

/** Search over case id, question, stage line, type, summary and who raised it (POs and suppliers sit in these). */
export function matchesSearch(c: OperationalCase, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [c.id, c.title, c.stageLine, c.scope, c.type, c.summary, c.raisedByLabel, c.digitalEmployee]
    .filter((v): v is string => Boolean(v))
    .some((v) => v.toLowerCase().includes(q));
}

/** The stages the listed cases sit in, in process order, for the "Stage" pill. */
export function stagesOf(cases: readonly OperationalCase[]): { id: S2PStage; label: string }[] {
  const order: S2PStage[] = ['need', 'source', 'order', 'receive', 'invoice', 'pay'];
  const present = new Set(cases.map((c) => c.stage).filter((s): s is S2PStage => Boolean(s)));
  return order.filter((s) => present.has(s)).map((id) => ({ id, label: stageLabel(id) }));
}

/**
 * The cases after `person` takes `caseId` ("Take this case"): the claim is a field, not a
 * status. Unchanged when the case is already claimed. The caller checks `can(..., 'case.claim')`.
 */
export function claimCase<T extends OperationalCase>(cases: readonly T[], caseId: string, person: AccessPerson, at: string): T[] {
  return cases.map((c) => (c.id === caseId && !c.claimedBy ? { ...c, claimedBy: { personId: person.id, at } } : c));
}
