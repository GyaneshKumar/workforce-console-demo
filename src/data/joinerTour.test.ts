import { afterEach, describe, expect, it } from 'vitest';
import { ask } from '../access/askFilter';
import { holdsRole } from '../access/can';
import { accessRequestDecider, decideAccessRequest, raiseAccessRequest, syncDirectory } from '../access/directorySync';
import { applyLiveAccess, resetLiveAccess, seededAssignments } from '../access/liveAccess';
import { NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING } from './access/directory';
import {
  JOINER_TOUR_BLOCKED_ROLE_ID,
  JOINER_TOUR_PERSON_ID,
  JOINER_TOUR_QUESTION,
  JOINER_TOUR_ROLE_ID,
  PEOPLE,
  POST_CYCLE_CASES,
  TOUR_TRACKS,
} from './mockData';

const track = TOUR_TRACKS.find((t) => t.id === 'new-person-joins');
if (!track) throw new Error('missing "A new person joins" track');
const steps = track.steps;
const personaOf = (i: number) => steps[i].personaId ?? track.personaId;
const NOW = '2026-11-17T11:30';
const morgan = { id: 'morgan-ellis' };

/** The demo as the track starts it: the joiner's access not given yet. */
const withoutJoiner = () => seededAssignments().filter((a) => a.personId !== JOINER_TOUR_PERSON_ID);

afterEach(() => resetLiveAccess());

describe('"A new person joins" (UI-14 second track, K10, K11)', () => {
  it('has ten steps (INT-11: the owner Inbox row before the case, and back to it after), every persona is a console person, and says so whenever the person changes', () => {
    expect(steps).toHaveLength(10);
    const approve = steps.findIndex((s) => s.action === 'joiner-approve');
    expect(steps[approve + 1]).toMatchObject({ route: 'inbox', personaId: steps[approve].personaId });
    steps.forEach((step, i) => {
      expect(PEOPLE.some((p) => p.id === personaOf(i)), `${step.stepNumber}`).toBe(true);
      const changed = i > 0 && personaOf(i) !== personaOf(i - 1);
      expect(/^Switch person to /.test(step.body), `step ${step.stepNumber}`).toBe(changed);
    });
  });

  it('the sync finds Leila Haddad as a joiner with Category manager for her category', () => {
    const r = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, withoutJoiner());
    const joiner = r.joiners.find((c) => c.personId === JOINER_TOUR_PERSON_ID);
    expect(joiner?.add.map((a) => a.roleId)).toEqual([JOINER_TOUR_ROLE_ID]);
    expect(joiner?.add[0].scope.categories).toEqual(['Packaging and indirect']);
  });

  it('blocks the second role, and the step 4 persona owns the role and approves', () => {
    applyLiveAccess(withoutJoiner(), []);
    const base = { kind: 'add-role' as const, personId: JOINER_TOUR_PERSON_ID, raiser: morgan, at: NOW, removeRoleIds: [] };
    const blocked = raiseAccessRequest({ ...base, id: 'ACC-0101', roleId: JOINER_TOUR_BLOCKED_ROLE_ID, scope: { stages: ['source'], categories: 'all', entities: 'all' }, group: null, heldRoleIds: [JOINER_TOUR_ROLE_ID] });
    expect(blocked.ok).toBe(false);
    const approverStep = steps.findIndex((s) => s.action === 'joiner-approve');
    const approver = personaOf(approverStep);
    expect(holdsRole({ id: approver }, accessRequestDecider('add-role', JOINER_TOUR_ROLE_ID, ['admin']))).toBe(true);
    const sync = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, withoutJoiner());
    const add = sync.joiners.find((c) => c.personId === JOINER_TOUR_PERSON_ID)!.add[0];
    const raised = raiseAccessRequest({ ...base, id: 'ACC-0102', roleId: add.roleId, scope: add.scope, group: add.group, heldRoleIds: [] });
    if (!raised.ok) throw new Error(raised.why);
    const approved = decideAccessRequest(raised.request, { id: approver }, 'approve', '', NOW, withoutJoiner());
    expect(approved.ok).toBe(true);
  });

  it('Ask answers Leila from Packaging and indirect and Hannah from Semiconductors, with the same question', () => {
    expect(steps.filter((s) => s.askQuestion === JOINER_TOUR_QUESTION)).toHaveLength(2);
    const leila = ask({ id: JOINER_TOUR_PERSON_ID }, JOINER_TOUR_QUESTION, POST_CYCLE_CASES);
    const hannah = ask({ id: 'hannah-brooks' }, JOINER_TOUR_QUESTION, POST_CYCLE_CASES);
    expect(leila.kind === 'answer' && leila.shown).toBe(2);
    expect(hannah.kind === 'answer' && hannah.shown).toBe(1);
    expect(leila.text).not.toMatch(/Power management/);
    // Before her access is approved, she gets the refusal.
    applyLiveAccess(withoutJoiner(), []);
    expect(ask({ id: JOINER_TOUR_PERSON_ID }, JOINER_TOUR_QUESTION, POST_CYCLE_CASES).kind).toBe('refusal');
  });
});
