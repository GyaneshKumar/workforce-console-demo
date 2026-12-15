import { ACCEPTED_CONFLICT_PAIRS, CONFLICT_PAIRS } from '../data/access/conflicts';
import { ROLES_BY_ID } from '../data/access/roles';
import type { RoleId } from '../types/access';
import type { AccessLevel } from '../types/console';

// K9: segregation of duties on tool access, as a block (R7). A tool that proposes or writes does
// the work of one role. A digital employee may not act through tools of two roles in a blocking
// conflict pair (src/data/access/conflicts.ts), counting the role it runs under. An accepted pair
// is flagged with its compensating control, not blocked. Read access acts on nothing.

/** The role whose work each native connector does when it proposes or writes. */
export const TOOL_ROLE: Readonly<Record<string, RoleId>> = {
  'mcp-supplier-master': 'supplier-master-lead',
  'mcp-invoice-match': 'ap-lead',
  'mcp-payments-file': 'ap-lead',
  'mcp-payment-release': 'controller',
};

const ACTS: readonly AccessLevel[] = ['Propose', 'Write'];

export interface ToolConflictCheck {
  /** Blocking conflicts, each a sentence: the change cannot be proposed. */
  blocks: string[];
  /** Accepted conflicts, each with its compensating control: shown, not blocked. */
  flags: string[];
}

/**
 * The conflicts a tool-access change would create for a digital employee: its row of the access
 * matrix with `serverId` set to `level`, plus the role it runs under.
 */
export function toolAccessConflicts(
  employee: { name: string; runsUnderRoleId: RoleId },
  row: Readonly<Record<string, AccessLevel>>,
  serverId: string,
  level: AccessLevel,
): ToolConflictCheck {
  const next = { ...row, [serverId]: level };
  const acting = new Set<RoleId>([employee.runsUnderRoleId]);
  for (const [id, lvl] of Object.entries(next)) {
    const role = TOOL_ROLE[id];
    if (role && ACTS.includes(lvl)) acting.add(role);
  }
  const roles = [...acting];
  const has = (r: RoleId) => roles.includes(r);
  const pairText = (a: RoleId, b: RoleId) => `${ROLES_BY_ID[a].name} and ${ROLES_BY_ID[b].name}`;
  const blocks: string[] = [];
  for (const p of CONFLICT_PAIRS) {
    if (p.a === 'any-deciding-role' || p.a === 'any-other-role') continue;
    if (has(p.a) && has(p.b)) {
      blocks.push(`${employee.name} would act for both the ${pairText(p.a, p.b)} roles. ${p.reason}`);
    }
  }
  const flags: string[] = [];
  for (const p of ACCEPTED_CONFLICT_PAIRS) {
    if (p.a === 'any-deciding-role' || p.a === 'any-other-role') continue;
    if (has(p.a) && has(p.b)) {
      flags.push(`${employee.name} would act for both the ${pairText(p.a, p.b)} roles. Accepted, with this control: ${p.compensatingControl}`);
    }
  }
  return { blocks, flags };
}
