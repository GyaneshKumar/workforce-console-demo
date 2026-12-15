// QA no-holder 3, tour stuck: a set-up tour step that acts as a named person resolves who acts
// from the workspace, not from the default cast. When the person the card expects does not hold
// the decision (the role has no holder and the case was routed up, or it is someone else's), Next
// carries the step out as whoever holds it, and the card says so; when nobody in this workspace
// can carry it out now, the card says so and Next skips it. Pure: no React.

import type { TourStep } from '../types/console';
import { ROLES_BY_ID } from './access/roles';
import { isSetupTourAction, personName, policyChainBlock, setupInProgress, setupPersonLabel, type LogChainCheck, type SetupState, type SetupStep } from './setupData';
import { decideTourCase, isSetupTourMove, runTourStepAction, setupTourAdaptedBody, tourActionDone } from './setupTourMoves';
import { openSetupInboxItems, setupInboxFor, type SetupInboxItem } from '../domain/setupInbox';

export interface SetupTourStepPlan {
  /** Who is signed in for the step and carries it out. */
  actorId: string;
  /** The actor is not the person the card names. */
  standIn: boolean;
  /** Nobody can carry the step out now: Next moves on without acting. */
  skip: boolean;
  /** One plain sentence for the card, or null when the step goes as written. */
  note: string | null;
  /** The note replaces the card's text (the step's own words would name someone who cannot act). */
  noteOnly?: boolean;
  /**
   * The case this step decides, as it stood in the actor's Inbox when the plan was made (before
   * the move): its id and question. Once that case with that question has left the actor's Inbox
   * the step is done, even when the same case comes back to the actor for the next decision (a
   * stand-in who also holds the next role, e.g. the CFO reviewing for a missing Controller).
   */
  caseAtStart?: string | null;
}

/** Actions whose done-ness the screen's own progress says, not a refusal: they always go as written. */
const SCREEN_ACTIONS = new Set([
  'setup-sync-directory',
  'setup-complete-directory',
  'setup-choose-groups',
  'setup-read-people',
  'setup-leave-out-person',
  'setup-translate-roles',
  'setup-send-conflict',
]);

const asWritten = (actorId: string): SetupTourStepPlan => ({ actorId, standIn: false, skip: false, note: null });

/** The open Inbox items a step is about, whoever holds them. */
function stepItems(state: SetupState, step: TourStep, log: LogChainCheck): SetupInboxItem[] {
  const inbox = step.inbox;
  if (!inbox) return [];
  return openSetupInboxItems(state, log).filter(
    (i) => i.inboxKind !== 'information' && i.kind === inbox.kind && (inbox.roleId === undefined || i.roleId === inbox.roleId),
  );
}

/** "a Controller" when the role that should decide has no holder, else the person the card names. */
function expected(item: SetupInboxItem | undefined, defaultId: string): string {
  if (item?.noHolderOf) return `a ${ROLES_BY_ID[item.noHolderOf].name}`;
  return personName(defaultId);
}

function standInNote(state: SetupState, item: SetupInboxItem | undefined, defaultId: string, actorId: string): string {
  const who = `the ${setupPersonLabel(state, actorId)}, ${personName(actorId)}`;
  const why = item?.noHolderOf ? `Nobody holds that role, so the case went to ${who}.` : `In this workspace the case is with ${who}.`;
  return `This step expects ${expected(item, defaultId)}. ${why} Next carries it out as ${personName(actorId)}.`;
}

function skipNote(item: SetupInboxItem | undefined, defaultId: string, reason: string): string {
  const because = reason.trim().replace(/\.?$/, '.');
  return `This step expects ${expected(item, defaultId)}. It cannot be carried out in this workspace now: ${because.charAt(0).toLowerCase()}${because.slice(1)} Next skips it.`;
}

/**
 * Who carries out a set-up tour step, read from the workspace: the step's own person when they
 * can, else the person the case is with (route()'s decider), else nobody (Next skips it).
 */
export function setupTourStepPlan(state: SetupState, step: TourStep, defaultId: string, log: LogChainCheck = null): SetupTourStepPlan {
  const plan = resolveStepPlan(state, step, defaultId, log);
  const item = step.inbox && state.running ? stepCaseOf(state, step, plan.actorId, log) : undefined;
  return { ...plan, caseAtStart: item ? caseKey(item) : null };
}

const caseKey = (i: SetupInboxItem) => `${i.id}|${i.question}`;

/** The step's case in `actorId`'s Inbox, or undefined. */
function stepCaseOf(state: SetupState, step: TourStep, actorId: string, log: LogChainCheck): SetupInboxItem | undefined {
  const inbox = step.inbox;
  if (!inbox) return undefined;
  return setupInboxFor(state, actorId, log).find((i) => i.kind === inbox.kind && (inbox.roleId === undefined || i.roleId === inbox.roleId));
}

function resolveStepPlan(state: SetupState, step: TourStep, defaultId: string, log: LogChainCheck): SetupTourStepPlan {
  if (!state.running) return asWritten(defaultId);
  // Kiran 14.7: the policy's review and approval would fall to one person, so the stage stops and
  // the card says why and what to do; Next moves on without acting (the end card says not live).
  const policyBlock = step.inbox?.kind === 'policy' ? policyChainBlock(state) : null;
  if (policyBlock && state.policy.loadedById) {
    const why = `${policyBlock.line} ${policyBlock.next}`;
    const note = `This step expects a ${ROLES_BY_ID[policyBlock.roleId].name}. It cannot be carried out in this workspace now. ${why} Next skips it.`;
    return { actorId: defaultId, standIn: false, skip: true, note, noteOnly: true };
  }
  const action = step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action)) ? step.action : undefined;
  const items = stepItems(state, step, log);
  const mine = items.find((i) => i.deciderIds.includes(defaultId));
  if (action) {
    if (SCREEN_ACTIONS.has(action)) return asWritten(defaultId);
    // The step's kind is not an Inbox case yet: its screen and Next's action go as written.
    if (step.inbox?.fallback && items.length === 0) return asWritten(defaultId);
    const own = runTourStepAction(state, action, defaultId, log);
    // The case is in the named person's Inbox: Next decides it on the case page as them.
    if (own.ok || mine) return asWritten(defaultId);
    const others = [...new Set(items.flatMap((i) => i.deciderIds))].filter((id) => id !== defaultId);
    const actor = others.find((id) => runTourStepAction(state, action, id, log).ok) ?? others[0];
    if (actor) {
      const item = items.find((i) => i.deciderIds.includes(actor));
      return { actorId: actor, standIn: true, skip: false, note: standInNote(state, item, defaultId, actor) };
    }
    // Nothing left to do here (done already, by hand or by the tour): the tour notices and moves on.
    if (step.inbox && items.length === 0 && !mine) return asWritten(defaultId);
    // A step of the tour's own administrator (no named person) goes as written: a refusal there means done.
    if (!step.personaId) return asWritten(defaultId);
    return { actorId: defaultId, standIn: false, skip: true, note: skipNote(items[0], defaultId, own.reason) };
  }
  // An Inbox step with no action: it opens the case from the Inbox of whoever holds it.
  if (step.inbox && !mine) {
    const item = items.find((i) => i.deciderIds.length > 0);
    if (item) return { actorId: item.deciderIds[0], standIn: true, skip: false, note: standInNote(state, item, defaultId, item.deciderIds[0]) };
  }
  return asWritten(defaultId);
}

/**
 * One Next on a set-up tour step, by its plan: the step's action as the actor, or else the
 * decision on the case page of the actor's Inbox item. A skipped step changes nothing.
 */
export function carryOutSetupTourStep(state: SetupState, step: TourStep, plan: SetupTourStepPlan, log: LogChainCheck = null): SetupStep | null {
  if (plan.skip) return null;
  const action = step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action)) ? step.action : undefined;
  if (!action) return null;
  const first = runTourStepAction(state, action, plan.actorId, log);
  let last: SetupStep = first;
  if (!first.ok) {
    const item = stepItems(state, step, log).find((i) => i.deciderIds.includes(plan.actorId));
    last = (item && decideTourCase(state, item, plan.actorId, log)) || first;
  }
  if (!last.ok || !step.inbox?.all) return last;
  // A step that decides every item of its kind: one after another, bounded by how many are open.
  let next = last;
  for (let n = stepItems(next.next, step, log).length; n > 0; n -= 1) {
    const item = stepItems(next.next, step, log).find((i) => i.deciderIds.includes(plan.actorId));
    const r = item ? decideTourCase(next.next, item, plan.actorId, log) : null;
    if (!r?.ok) break;
    next = { ...r, log: next.log, more: [...(next.more ?? []), r.log, ...(r.more ?? [])] };
  }
  return next;
}

/*
 * QA 4, item 1 (default tour regressed): the plan above is resolved ONCE, when the step opens and
 * before its move, and kept for the step. Read again after the move, the case has moved on to the
 * next decider, so the step would look as if it expected someone else and its control was missing.
 * The two functions below take that frozen plan: whether the step is done is read from state (the
 * decision exists) as the actor resolved before the move, and the card's text is built from the
 * same actor, so the card and the footer never disagree.
 */

/** Whether a set-up tour step is done, from state, as `actorId` (the plan's actor); null when the step has nothing to do. */
export function setupTourStepDoneFromState(
  state: SetupState,
  step: TourStep,
  actorId: string,
  log: LogChainCheck = null,
  caseAtStart: string | null = null,
): boolean | null {
  const action = step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action)) ? step.action : undefined;
  const inbox = step.inbox;
  if (inbox) {
    const usesFallback = Boolean(inbox.fallback) && !openSetupInboxItems(state, log).some((i) => i.kind === inbox.kind);
    if (usesFallback) return action ? tourActionDone(state, action, actorId, log) : null;
    if (inbox.at === 'row' || inbox.at === 'inbox') return null;
    // The case this step decides, as it stood when the step opened, has left the actor's Inbox:
    // done, even when the same case waits on the actor again for the next decision.
    if (!inbox.all && caseAtStart) return !setupInboxFor(state, actorId, log).some((i) => caseKey(i) === caseAtStart);
    return !setupInboxFor(state, actorId, log).some((i) => i.kind === inbox.kind && (inbox.roleId === undefined || i.roleId === inbox.roleId));
  }
  return action ? tourActionDone(state, action, actorId, log) : null;
}

/** "Switch person to Claire Bennett, Controller." at the start of a card. */
const SWITCH_SENTENCE = /^Switch person to ([^.,]+)(?:, ([^.]+))?\.\s*/;

/**
 * The body a set-up tour card shows for its frozen plan: the step's own text (adapted to choices
 * made by hand), with the plan's one sentence in place of the "Switch person to ..." sentence when
 * someone else carries it out, and the actor's label as the footer says it when the label written
 * in the step is a role the actor does not hold here.
 */
export function setupTourCardBody(state: SetupState, step: TourStep, plan: SetupTourStepPlan | null): string {
  const body = setupTourAdaptedBody(state, step.action, step.body) ?? step.body;
  if (!plan) return body;
  const m = SWITCH_SENTENCE.exec(body);
  const rest = m ? body.slice(m[0].length) : body;
  if (plan.note && plan.noteOnly) return plan.note;
  if (plan.note) return `${plan.note} ${rest}`.trim();
  if (!m || !m[2] || m[1] !== personName(plan.actorId) || !setupInProgress(state)) return body;
  const written = m[2].trim();
  const roleNames = Object.values(ROLES_BY_ID).map((r) => r.name.toLowerCase());
  if (!roleNames.includes(written.toLowerCase())) return body;
  const label = setupPersonLabel(state, plan.actorId);
  const held = label.split(/, | and /).map((x) => x.trim().toLowerCase());
  if (held.includes(written.toLowerCase())) return body;
  return `Switch person to ${m[1]}, ${label}. ${rest}`.trim();
}

/** What a card says when Next could not finish a step: plain words, never the tour's internal reason. */
export function setupTourFailureLine(where: 'case' | 'page' | 'time'): string {
  if (where === 'case') return 'The tour could not make this decision on the case page. Make it yourself on the page, or press Next to move on.';
  if (where === 'page') return 'The tour could not do this step on the page. Do it yourself, or press Next to move on.';
  return 'The tour could not finish this step in time. Do it yourself, or press Next to move on.';
}
