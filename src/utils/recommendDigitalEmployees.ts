import type { ConflictPair, RoleId } from '../types/access';

/**
 * Recommended for Norvik (Iris UI-12, o7; Kiran K12 `recommend`).
 *
 * A pure function: the same inputs always give the same answer. It compares each role's steps
 * in the role map with what each digital employee's catalogue entry declares it prepares, then
 * checks the role it runs under, the systems it needs, its access and the conflict pairs. These
 * are rules and counts: no language model, no score, no percentage.
 */

export type SetupSystemId =
  | 'erp'
  | 'invoice-intake'
  | 'sanctions-screening'
  | 'customs-broker-feed'
  | 'erp-write-back'
  | 'bank-status-feed'
  | 'contract-store';

/** One piece of a role's work, tied to the role map step it belongs to. */
export interface CatalogueItem {
  text: string;
  stepCode: string;
}

/** What the catalogue declares about a digital employee (its job card facts). */
export interface CatalogueEntry {
  employeeId: string;
  name: string;
  runsUnderRoleId: RoleId;
  /** "designed": on the catalogue, not live yet. */
  status: 'live' | 'designed';
  prepares: CatalogueItem[];
  staysWithPeople: CatalogueItem[];
  needsSystemIds: SetupSystemId[];
  /** True when it would write back to a system; otherwise it reads only. */
  writes: boolean;
  /** One line from Norvik's data, with where and when it was read. */
  signal: { text: string; source: string; date: string };
  /** Said after the reason when it is not recommended yet. */
  notYetNote?: string;
  /**
   * Kiran 10.2: the furthest it may ever go. "proposes-only" when its work ends in an action that
   * always stays with people (payment release, supplier activation, bank detail changes).
   */
  maxMode: DigitalEmployeeMaxMode;
}

export type DigitalEmployeeMaxMode = 'proposes-only' | 'acts-within-limits';

/** The parts of the role map the recommendation reads. */
export interface RecommendRoleMapStage {
  index: number;
  name: string;
  roleIds: RoleId[];
  steps: { code: string; title: string; workRoleId: RoleId | null; decisions: { roleId: RoleId }[] }[];
}

export interface RecommendInputs {
  catalogue: readonly CatalogueEntry[];
  roleMap: readonly RecommendRoleMapStage[];
  roles: Readonly<Partial<Record<RoleId, { name: string; holders: number; hasCover: boolean }>>>;
  systems: readonly { id: SetupSystemId; name: string; connected: boolean }[];
  conflictPairs: readonly ConflictPair[];
  /** Recommendations declined, with the inputs they were declined on. */
  declined: readonly { employeeId: string; inputsKey: string }[];
}

export type RecommendationGroup = 'ready' | 'ready-when' | 'not-yet';

export interface RecommendationStep {
  text: string;
  stepCode: string;
  prepares: boolean;
}

export interface RecommendationCheck {
  id: 'role' | 'systems' | 'access' | 'conflicts';
  label: string;
  value: string;
  passed: boolean;
}

export interface Recommendation {
  employeeId: string;
  name: string;
  roleId: RoleId;
  roleName: string;
  /** Live, or designed and not live (never proposable). */
  status: CatalogueEntry['status'];
  maxMode: DigitalEmployeeMaxMode;
  group: RecommendationGroup;
  /** The role's work this recommendation covers, each tied to a role map step: what it prepares, then what stays with people. */
  steps: RecommendationStep[];
  coversN: number;
  ofM: number;
  systems: { id: SetupSystemId; name: string; connected: boolean }[];
  missingSystems: { id: SetupSystemId; name: string }[];
  checks: RecommendationCheck[];
  signal: CatalogueEntry['signal'];
  /** Why it is not recommended yet; null otherwise. Never empty for "not-yet". */
  reason: string | null;
  /** Fingerprint of the inputs. A declined recommendation stays hidden until this changes. */
  inputsKey: string;
  /** Declined on these same inputs: not shown until an input changes. */
  declined: boolean;
}

/** Lower-cases the first letter, but not of an acronym ("ERP write-back"). */
const lowerFirst = (text: string) =>
  /^[A-Z]{2}/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);

function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The role map step with this code, if the role takes part in its stage (does the work or decides there). */
function stepForRole(roleMap: readonly RecommendRoleMapStage[], code: string, roleId: RoleId) {
  for (const stage of roleMap) {
    const step = stage.steps.find((s) => s.code === code);
    if (!step) continue;
    const inStep = step.workRoleId === roleId || step.decisions.some((d) => d.roleId === roleId);
    return inStep || stage.roleIds.includes(roleId) ? step : null;
  }
  return null;
}

/** A blocking conflict pair between two named roles ("any-..." pairs concern people, not these). */
function conflictBetween(pairs: readonly ConflictPair[], x: RoleId, y: RoleId): ConflictPair | undefined {
  return pairs.find((p) => (p.a === x && p.b === y) || (p.a === y && p.b === x));
}

export function recommendDigitalEmployees(inputs: RecommendInputs): Recommendation[] {
  const out: Recommendation[] = [];
  for (const entry of inputs.catalogue) {
    const roleId = entry.runsUnderRoleId;
    const role = inputs.roles[roleId];
    const roleName = role?.name ?? roleId;
    const holders = role?.holders ?? 0;

    // The role's work, from the role map: an item whose step the role does not take part in is left out.
    const steps: RecommendationStep[] = [
      ...entry.prepares.map((i) => ({ ...i, prepares: true })),
      ...entry.staysWithPeople.map((i) => ({ ...i, prepares: false })),
    ].filter((i) => stepForRole(inputs.roleMap, i.stepCode, roleId) !== null);
    const coversN = steps.filter((s) => s.prepares).length;

    const systems = entry.needsSystemIds.map((id) => {
      const s = inputs.systems.find((x) => x.id === id);
      return { id, name: s?.name ?? id, connected: s?.connected ?? false };
    });
    const missingSystems = systems.filter((s) => !s.connected).map(({ id, name }) => ({ id, name }));

    // Roles that decide a step it prepares, other than the role it runs under: preparing work
    // for a role it may not be held with breaks a conflict pair.
    const touched = new Set<RoleId>();
    for (const s of steps.filter((x) => x.prepares)) {
      const step = stepForRole(inputs.roleMap, s.stepCode, roleId);
      if (!step) continue;
      for (const d of step.decisions) if (d.roleId !== roleId) touched.add(d.roleId);
    }
    const conflicts = [...touched]
      .map((other) => ({ other, pair: conflictBetween(inputs.conflictPairs, roleId, other) }))
      .filter((c): c is { other: RoleId; pair: ConflictPair } => c.pair !== undefined);

    const checks: RecommendationCheck[] = [
      {
        id: 'role',
        label: 'Role to run under',
        value:
          holders > 0
            ? `${roleName} · ${holders} ${holders === 1 ? 'holder' : 'holders'}${role?.hasCover ? ', cover named' : ', no cover named'}`
            : `No role to run under: nobody holds the ${roleName} role`,
        passed: holders > 0 && (role?.hasCover ?? false),
      },
      {
        id: 'systems',
        label: 'Systems it needs',
        value:
          missingSystems.length === 0
            ? `${joinAnd(systems.map((s, i) => (i === 0 ? s.name : lowerFirst(s.name))))} · connected`
            : `Waits for ${joinAnd(missingSystems.map((s) => lowerFirst(s.name)))}`,
        passed: missingSystems.length === 0,
      },
      {
        id: 'access',
        label: 'Access',
        value: entry.writes
          ? `Writes back only after a person approves, inside what a ${roleName} may do`
          : `Read only, inside what ${/^[AEIOU]/.test(roleName) ? 'an' : 'a'} ${roleName} may read`,
        passed: true,
      },
      {
        id: 'conflicts',
        label: 'Conflicting duties',
        value:
          conflicts.length === 0
            ? `None. No conflict pair with the ${roleName} role`
            : conflicts.map((c) => `With the ${inputs.roles[c.other]?.name ?? c.other} role: ${c.pair.reason}`).join(' '),
        passed: conflicts.length === 0,
      },
    ];

    let group: RecommendationGroup;
    let reason: string | null = null;
    const note = entry.notYetNote ? ` ${entry.notYetNote}` : '';
    const alsoNeeds = missingSystems.length
      ? ` It also needs ${joinAnd(missingSystems.map((s) => `the ${lowerFirst(s.name)}`))}.`
      : '';
    if (holders === 0) {
      group = 'not-yet';
      reason = `No role to run under: nobody holds the ${roleName} role.`;
    } else if (entry.status === 'designed') {
      group = 'not-yet';
      reason = `Designed, not live. Cannot be proposed.${alsoNeeds}${note}`;
    } else if (conflicts.length > 0) {
      group = 'not-yet';
      reason = `Conflicting duties. ${checks[3].value}`;
    } else if (coversN === 0) {
      group = 'not-yet';
      reason = `None of the ${roleName} role's steps in the role map is one it prepares.`;
    } else if (missingSystems.length > 0) {
      group = 'ready-when';
    } else {
      group = 'ready';
    }

    const inputsKey = JSON.stringify({
      role: roleId,
      holders: holders > 0,
      cover: role?.hasCover ?? false,
      status: entry.status,
      steps: steps.map((s) => `${s.stepCode}:${s.prepares ? 'p' : 's'}`),
      systems: systems.map((s) => `${s.id}:${s.connected ? 1 : 0}`),
      conflicts: conflicts.map((c) => c.other),
    });
    const declined = inputs.declined.some((d) => d.employeeId === entry.employeeId && d.inputsKey === inputsKey);

    out.push({
      employeeId: entry.employeeId,
      name: entry.name,
      roleId,
      roleName,
      status: entry.status,
      maxMode: entry.maxMode,
      group,
      steps,
      coversN,
      ofM: steps.length,
      systems,
      missingSystems,
      checks,
      signal: entry.signal,
      reason,
      inputsKey,
      declined,
    });
  }
  return out;
}
