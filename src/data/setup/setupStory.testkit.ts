import { conflictKey } from '../../access/groupMapping';
import {
  decideConflict,
  readChosenGroups,
  runSetupTourAction,
  sendConflictToDecider,
  SETUP_BOOTSTRAP,
  SETUP_TOUR_LEFT_OUT,
  setRolesStep,
  tourChooseGroups,
  tourTranslateRoles,
  keptGroups,
  type SetupState,
  type SetupStep,
} from '../setupData';

/** K15 test kit: Norvik's stage 2 as the story (and the tour) makes it. */

export const MORGAN = SETUP_BOOTSTRAP.firstAdminId;
export const ELENA = SETUP_BOOTSTRAP.sponsorId;
/** Jun Ishikawa's conflict: AP lead with Supplier master lead. */
export const JUN_CONFLICT = conflictKey('jun-ishikawa', ['ap-lead', 'supplier-master-lead']);

export function ok(step: SetupStep): SetupState {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
}

/**
 * The story's stage 2 choices on any state, without checking who may make them: the groups kept,
 * their people read, the tax manager left out, the groups translated and Jun's conflict settled
 * by keeping AP lead. For tests that build a later stage directly.
 */
export function withStoryMapping(state: SetupState): SetupState {
  let s: SetupState = { ...state, directory: { ...state.directory, syncCount: Math.max(1, state.directory.syncCount) } };
  s = tourChooseGroups(s);
  s = { ...s, roles: { ...s.roles, readGroupIds: keptGroups(s).map((g) => g.id), leftOut: { [SETUP_TOUR_LEFT_OUT.key]: SETUP_TOUR_LEFT_OUT.reason } } };
  s = tourTranslateRoles(s);
  return {
    ...s,
    roles: {
      ...s.roles,
      conflicts: {
        [JUN_CONFLICT]: {
          personKey: 'jun-ishikawa',
          roleIds: ['supplier-master-lead', 'ap-lead'],
          sentToDecider: true,
          outcome: 'keep:ap-lead',
          reason: '',
          decidedById: ELENA,
        },
      },
    },
  };
}

/** Stage 2 by the screens' functions, as the first administrator: choose, read, translate. The conflict stays open. */
export function mapAsStory(state: SetupState): SetupState {
  let s = setRolesStep(tourChooseGroups(state), 'choose');
  s = ok(readChosenGroups(s, MORGAN));
  return ok(runSetupTourAction(s, 'setup-translate-roles'));
}

/** Sends Jun's conflict to the sponsor and settles it by keeping AP lead. */
export function settleJun(state: SetupState): SetupState {
  const sent = ok(sendConflictToDecider(state, MORGAN, JUN_CONFLICT));
  return ok(decideConflict(sent, ELENA, JUN_CONFLICT, 'keep:ap-lead', ''));
}
