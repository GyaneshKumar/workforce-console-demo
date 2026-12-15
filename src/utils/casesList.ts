import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import { ROLES_BY_ID } from '../data/access/roles';
import { stageLabel } from '../access/wording';
import type { AccessPerson } from '../access/can';
import type { S2PStage } from '../types/access';
import type { OperationalCase } from '../types/console';
import { caseScreenState, decidedOutcome, FOR_INFORMATION_DECIDES, isInformationItem, type ScreenState, type ScreenTone } from './caseView';
import { personNameIn } from '../data/workspacePeople';

// The Cases list (iris-ui-ux.md UI-05): the cell text of one row, search and the claim.
// Visibility comes from `casesVisibleTo`; these helpers only word what the person may see.

export interface NamedPerson {
  id: string;
  name: string;
}

const nameOf = (id: string, people: readonly NamedPerson[]) => personNameIn(people, id);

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
  // QA item 4: an information item has nobody deciding.
  if (isInformationItem(c)) return { role: FOR_INFORMATION_DECIDES, person: null, second: null };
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

export type StateTone = ScreenTone;

/**
 * The "State" cell: "Unclaimed", "Claimed by you", "Decided: supplier rejected · closed", from
 * `caseScreenState`, the one mapping every screen uses. `live` marks a cell that changed for the viewer.
 */
export function stateCell(
  c: OperationalCase,
  viewer: AccessPerson,
  people: readonly NamedPerson[],
): { label: string; tone: StateTone; live: boolean; state: ScreenState } {
  const s = caseScreenState(c, { viewerId: viewer.id, people });
  const live = c.claimedBy?.personId === viewer.id && c.status === TO_DECIDE_STATUS ? true : s.state === 'Resolved' || s.state === 'Being carried out';
  return { label: s.text, tone: s.tone, live, state: s.state };
}

/** "back by Tue 24 Nov": the day a case waiting on others comes back (`returnsAt`). Null otherwise. */
export function returnsByLabel(c: OperationalCase): string | null {
  if (c.status !== 'Sent back' || !c.returnsAt) return null;
  const day = new Date(`${c.returnsAt}:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `back by ${day.replace(',', '')}`;
}

/** The state as people read it, everywhere a status shows: `caseScreenState(c).text`. */
export function statusWords(c: OperationalCase, people?: readonly NamedPerson[]): string {
  return caseScreenState(c, { people }).text;
}

export { decidedOutcome };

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
