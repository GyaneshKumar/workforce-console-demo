import type { RouteId } from '../types/console';
import { canAtAll, type AccessDecision, type AccessPerson, type GeneralPermission } from './can';

// The menu entries and screen-wide controls, each tied to one permission, so the Shell, the
// pages and the App handlers ask the same question of can() and give the same reason.

/** Menu entries that need a permission. Every other entry is open to every signed-in person. */
export const MENU_PERMISSIONS: Partial<Record<RouteId, GeneralPermission>> = {
  // Access spec section 8, K3.
  integrations: 'integrations.view',
};

/**
 * K18 (section 9.7): "Organisation" (set-up) is listed for anyone holding either permission: an
 * Admin configures it, a role owner or the Auditor reads it.
 */
export const SETUP_MENU_PERMISSIONS: readonly GeneralPermission[] = ['integrations.view', 'people.propose'];

/** May the person see this menu entry and open its page? */
export function canOpenRoute(person: AccessPerson, route: RouteId): AccessDecision {
  if (route === 'setup') {
    const decisions = SETUP_MENU_PERMISSIONS.map((p) => canAtAll(person, p));
    return decisions.find((d) => d.allowed) ?? decisions[0];
  }
  const permission = MENU_PERMISSIONS[route];
  if (!permission) return { allowed: true, reason: '' };
  return canAtAll(person, permission);
}

/** Controls that act on the whole console rather than on one case, change or digital employee. */
export type ScreenControl = 'editFlow' | 'manageIntegrations' | 'stopEverything';

/**
 * The permission behind each control.
 * - editFlow: access spec section 14.2, flow.edit (Admin): editing makes a draft and changes nothing.
 * - manageIntegrations: connector, tool-access and mapping changes (section 8, K3).
 * - stopEverything: the Governance switch that stops every digital employee (A6: stop.all).
 */
export const SCREEN_CONTROL_PERMISSIONS: Record<ScreenControl, GeneralPermission> = {
  editFlow: 'flow.edit',
  manageIntegrations: 'integrations.manage',
  stopEverything: 'stop.all',
};

/** May the person use this control? The reason is shown beside the control when it is disabled. */
export function canUseControl(person: AccessPerson, control: ScreenControl): AccessDecision {
  return canAtAll(person, SCREEN_CONTROL_PERMISSIONS[control]);
}
