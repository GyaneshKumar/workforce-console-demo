import { findDecidingRow, NoCaseRaisedError } from '../data/access/authority';
import { NORVIK_US } from '../data/access/assignments';
import { ROUTING_ROWS } from '../data/access/routing';
import type { AccessResource, CaseType, RoleId, S2PStage } from '../types/access';
import { ALL_S2P_STAGES } from '../types/access';
import type { OperationalCase } from '../types/console';
import { stageLabel } from './wording';

// [decide] Interim, until K4 gives each seeded case its access facts (caseType, stage,
// category, entity, amount, decidingRoleId). The seeded cases in mockData.ts carry only
// display fields, so the facts are read from them here, in one place, and nowhere else:
// - the case type from the display `type`,
// - the stage from the step label at the start of `scope` ("Invoice 5.4"),
// - the deciding role from the authority table; the amount, needed only where the deciding
//   role depends on it, is the first dollar figure in the title.
// When K4 lands, this file reads the case's own fields instead and keeps its signature.

/** The display case types of the seeded cases, as case types in code. */
const DISPLAY_TYPE_TO_CASE_TYPE: Readonly<Record<string, CaseType>> = {
  'Supplier onboarding': 'supplier-activation',
  'Compliance hold': 'duty-correction',
  'Purchase order': 'po-above-buyer-cap',
  'Three-way match': 'invoice-match-exception',
};

function caseTypeOf(c: OperationalCase): CaseType | undefined {
  return DISPLAY_TYPE_TO_CASE_TYPE[c.type];
}

/** "Source and onboard 2.7" is the Source stage; longest label first so no label shadows another. */
function stageOf(c: OperationalCase): S2PStage | undefined {
  const byLength = [...ALL_S2P_STAGES].sort((a, b) => stageLabel(b).length - stageLabel(a).length);
  return byLength.find((s) => c.scope.startsWith(stageLabel(s)));
}

/** The first dollar figure in the title: "Approve a $10,500 ..." is 10500. */
function amountOf(c: OperationalCase): number | undefined {
  const match = /\$([\d,]+(?:\.\d+)?)/.exec(c.title);
  return match ? Number(match[1].replace(/,/g, '')) : undefined;
}

/** The role that decides the case by the authority table, or undefined if it cannot be told. */
function decidingRoleOf(caseType: CaseType, c: OperationalCase): RoleId | undefined {
  const amount = amountOf(c) ?? 0;
  try {
    const row = findDecidingRow(caseType, amount);
    const decider = row.decidingRoleId;
    if (decider === 'digital-employee' || decider === 'owner-of-role-concerned') return undefined;
    return decider;
  } catch (e) {
    if (e instanceof NoCaseRaisedError) return undefined;
    throw e;
  }
}

/** The access facts of a case, for `can(person, 'case.view' | 'case.decide' | ..., caseResource(c))`. */
export function caseResource(c: OperationalCase): AccessResource {
  const caseType = caseTypeOf(c);
  const routing = caseType ? ROUTING_ROWS.find((r) => r.caseType === caseType) : undefined;
  return {
    caseId: c.id,
    caseType,
    stage: stageOf(c),
    entity: NORVIK_US,
    decidingRoleId: caseType ? decidingRoleOf(caseType, c) : undefined,
    informedRoleIds: routing?.informedRoleIds,
  };
}
