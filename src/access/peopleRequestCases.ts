// INT-11 (iris-ui-ux.md IN-01, rows 13 and 14): a People and access request that waits on the
// owner of a role is an Inbox case for that owner, decided on the case page. K10 raises the
// request (a sync, "+ Add a role"); this keeps one access-request case beside each waiting
// request, and closes the case when the request is decided some other way. Pure: no React.

import { ROLES_BY_ID } from '../data/access/roles';
import { DIRECTORY_SOURCE_NAME } from '../data/access/directory';
import { setupApprovalCase } from '../domain/setupApproval';
import type { OperationalCase } from '../types/console';
import { nextFreeCaseId } from '../utils/caseView';
import { decisionNeedsReason, type AccessRequest } from './directorySync';

const roleName = (id: AccessRequest['roleId']) => ROLES_BY_ID[id].name;

/** The case for one waiting request: "Give Leila Haddad the Category manager role?" */
export function peopleRequestCase(req: AccessRequest, cases: readonly Pick<OperationalCase, 'id'>[], nameOf: (personId: string) => string): OperationalCase {
  const name = nameOf(req.personId);
  const role = roleName(req.roleId);
  const record = setupApprovalCase({
    id: nextFreeCaseId(cases),
    kind: req.kind === 'mover' ? 'scope-widen' : 'joiner',
    question:
      req.kind === 'mover'
        ? `Give ${name} the ${role} role, after a move?`
        : req.kind === 'exception'
          ? `Allow ${name} to hold ${role} as an exception?`
          : `Give ${name} the ${role} role?`,
    concernsRoleId: req.roleId,
    raisedBy: { kind: 'person', id: req.raisedById },
    raisedByLabel: req.group ? `${DIRECTORY_SOURCE_NAME} sync, by ${nameOf(req.raisedById)}` : nameOf(req.raisedById),
    raiserRoleIds: req.raisedByRoleIds,
    raisedAt: req.raisedAt,
    stageLine: `People and access · ${req.id}`,
    summary: `${req.group ? `${name} is in ${req.group}, which gives the ${role} role.` : `${nameOf(req.raisedById)} proposed the ${role} role for ${name}.`} Nothing is given until you approve (${req.id}).`,
  });
  const reasonToApprove = decisionNeedsReason(req, 'approve');
  return { ...record, peopleRequest: { requestId: req.id, ...(reasonToApprove ? { reasonToApprove: true as const } : {}) }, proposedAction: `Approving gives the access in ${req.id}. Nothing changes until you decide.` };
}

/**
 * The cases with one open case per waiting request (an exception too, routed like any other), and a case closed once its request was decided elsewhere. Null when
 * nothing changes.
 */
export function withPeopleRequestCases(
  cases: readonly OperationalCase[],
  requests: readonly AccessRequest[],
  nameOf: (personId: string) => string,
): OperationalCase[] | null {
  let next = [...cases];
  let changed = false;
  for (const r of requests) {
    const linked = next.find((c) => c.peopleRequest?.requestId === r.id);
    if (r.status === 'waiting' && !linked) {
      next = [...next, peopleRequestCase(r, next, nameOf)];
      changed = true;
    } else if (r.status !== 'waiting' && linked && linked.status === 'Needs a person') {
      next = next.map((c) => (c === linked ? { ...c, status: r.status === 'approved' ? 'Resolved' : 'Returned', needsDecision: false } : c));
      changed = true;
    }
  }
  return changed ? next : null;
}
