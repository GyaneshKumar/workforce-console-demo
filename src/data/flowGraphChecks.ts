/**
 * Graph checks shared by every flow validator: the stage editor's `validateStageWorkflow`, the
 * whole-map `validateWorkflowGraph`, and the flow editor's rules (`flowRules.ts`, V1 to V20).
 * One implementation of each, so the validators cannot drift apart.
 */

/** An arrow as the checks see it: where it starts and where it ends. */
export interface GraphArrow {
  id: string;
  source: string;
  target: string;
}

/** Every node reached from the roots along the arrows (the roots included). */
export function reachableFrom(roots: readonly string[], arrows: readonly GraphArrow[], nodeIds?: ReadonlySet<string>): Set<string> {
  const reached = new Set<string>();
  const queue: string[] = [];
  for (const root of roots) {
    if (nodeIds && !nodeIds.has(root)) continue;
    if (!reached.has(root)) {
      reached.add(root);
      queue.push(root);
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const a of arrows) {
      if (a.source !== cur) continue;
      if (nodeIds && !nodeIds.has(a.target)) continue;
      if (!reached.has(a.target)) {
        reached.add(a.target);
        queue.push(a.target);
      }
    }
  }
  return reached;
}

/** Every node from which the target is reached along the arrows (the target excluded). */
export function reachingTo(target: string, arrows: readonly GraphArrow[]): Set<string> {
  const reversed = arrows.map((a) => ({ id: a.id, source: a.target, target: a.source }));
  const found = reachableFrom([target], reversed);
  found.delete(target);
  return found;
}

/** One loop of forward arrows: the arrow that closes it and the nodes on it, in order. */
export interface ForwardLoop {
  arrowId: string;
  cycle: string[];
}

/**
 * Loops of forward (solid) arrows, by depth-first search: one entry per arrow that closes a loop.
 * Pass only the arrows that carry the item forward.
 */
export function findForwardLoops(nodeIds: readonly string[], arrows: readonly GraphArrow[]): ForwardLoop[] {
  const adj: Record<string, GraphArrow[]> = {};
  nodeIds.forEach((id) => {
    adj[id] = [];
  });
  arrows.forEach((a) => {
    if (adj[a.source]) adj[a.source].push(a);
  });

  const color: Record<string, 0 | 1 | 2> = {};
  nodeIds.forEach((id) => {
    color[id] = 0;
  });

  const loops: ForwardLoop[] = [];
  const reported = new Set<string>();
  const stack: string[] = [];
  const dfs = (u: string) => {
    color[u] = 1;
    stack.push(u);
    for (const arrow of adj[u] ?? []) {
      const v = arrow.target;
      if (color[v] === 1) {
        if (!reported.has(arrow.id)) {
          reported.add(arrow.id);
          loops.push({ arrowId: arrow.id, cycle: stack.slice(stack.indexOf(v)) });
        }
      } else if (color[v] === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color[u] = 2;
  };

  nodeIds.forEach((id) => {
    if (color[id] === 0) dfs(id);
  });
  return loops;
}

/** A "May do alone" limit is set when it has any text. */
export function hasMayDoAloneLimit(limit: string | undefined): boolean {
  return Boolean(limit && limit.trim());
}

/** The same role, compared without case or surrounding spaces. */
export function sameRole(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Segregation of duties for a payment: the first preparing step whose role also releases.
 * Returns the pair, or null when every preparer differs from the releaser.
 */
export function paymentDutyClash<T extends { role: string | undefined }>(
  preparers: readonly T[],
  release: T
): T | null {
  return preparers.find((p) => sameRole(p.role, release.role)) ?? null;
}
