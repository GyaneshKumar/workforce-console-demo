import {
  createFromObject,
  objectGroups as catalogueGroups,
  stageNameOf,
  type CreatedObjects,
  type FlowObject,
  type FlowObjectContext,
} from '../../../data/flowObjects';
import { DIGITAL_EMPLOYEES_ROSTER } from '../../../data/employeeRoster';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { FlowObjectGroup, FlowObjectItem } from './objectTypes';
import { nextStepCode } from './stageOps';

/**
 * The "Objects" panel's groups, from Rohan's catalogue (src/data/flowObjects.ts) for this
 * workspace: enabled digital employees can be dropped, the others sit greyed under "Not enabled
 * for Norvik" (Kiran 14.4, Iris FE-06); systems that are not connected sit under "Not connected".
 */

export const NOT_ENABLED_TOOLTIP = 'Not enabled for this organisation. It cannot be used in a flow.';
export const DESIGNED_TOOLTIP = 'Designed, not live. It cannot be used in a flow.';
export const NOT_CONNECTED_TOOLTIP = 'Not connected. It cannot be used in a flow until the system is connected.';

/** "EA" for "Exceptions analyst", "PC" for "Payments & close analyst". */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
  return words
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function modeWords(mode: string | undefined): string {
  return mode === 'acts-within-limits' ? 'Acts within limits' : 'Proposes only';
}

/** Codes of the dropped boxes follow on from the stage's ("5.7", "5.8"), never a duplicate. */
function renumber(created: CreatedObjects, stage: S2PStageWorkflow): CreatedObjects {
  if (created.refused) return created;
  let working = stage;
  const nodes = created.nodes.map((n) => {
    if (!/^\d+\.\d+$/.test(n.code)) return n;
    const code = nextStepCode(working);
    const next = { ...n, code, stageIndex: stage.stageIndex };
    working = { ...working, nodes: [...working.nodes, next] };
    return next;
  });
  return { ...created, nodes };
}

function itemOf(obj: FlowObject, ctx: FlowObjectContext, stage: S2PStageWorkflow | undefined): FlowObjectItem {
  const base: FlowObjectItem = {
    id: obj.id,
    kind: obj.nodeKind,
    name: obj.name,
    line: obj.description,
    icon: obj.icon,
    keywords: [...obj.keywords, ...(obj.runsUnderRole ? [obj.runsUnderRole] : [])],
    preset: {
      ...obj.defaults,
      title: obj.template ? obj.name : obj.defaultTitle,
      description: obj.description,
      objectId: obj.id,
      objectKind: obj.objectKind,
      ...(obj.outcomes ? { outcomes: [...obj.outcomes] } : {}),
      ...(Object.keys(obj.fieldDefaults).length ? { fields: { ...obj.fieldDefaults } } : {}),
    },
    create: (s, at) => renumber(createFromObject(obj.id, { x: at.x, y: at.y, stageIndex: s.stageIndex }, { ...ctx, workflow: s }), s),
  };
  if (obj.template) {
    base.readyMade = true;
    base.hint = `${obj.template.parts.length} objects, connected`;
  }
  if (obj.group === 'digital' && obj.employeeId) {
    const profile = DIGITAL_EMPLOYEES_ROSTER.find((p) => p.id === obj.employeeId);
    base.employeeId = obj.employeeId;
    base.initials = initialsOf(obj.name);
    base.chip = obj.available ? modeWords(profile?.mode) : undefined;
    const fits = obj.fitsStageIndexes ?? [];
    if (stage && obj.available && fits.length && !fits.includes(stage.stageIndex)) {
      base.hint = `Works in ${fits.map(stageNameOf).join(' and ')}, not in ${stageNameOf(stage.stageIndex)}`;
    }
  }
  if (!obj.available) {
    base.disabled = true;
    if (obj.group === 'digital') {
      const designed = obj.catalogueState === 'designed';
      base.disabledKind = designed ? 'designed' : 'not-enabled';
      base.disabledReason = designed ? DESIGNED_TOOLTIP : NOT_ENABLED_TOOLTIP;
      base.line = designed ? 'Designed, not live' : 'Not enabled';
    } else {
      base.disabledKind = 'not-connected';
      base.disabledReason = NOT_CONNECTED_TOOLTIP;
      base.line = obj.unavailableReason ?? 'Not connected';
    }
  }
  return base;
}

/** The groups the "Objects" panel shows for this workspace and stage. */
export function buildObjectGroups(ctx: FlowObjectContext, stage?: S2PStageWorkflow): FlowObjectGroup[] {
  return catalogueGroups({ ...ctx, workflow: stage }).map((g) => ({
    id: g.id,
    title: g.name,
    items: g.objects.map((o) => itemOf(o, ctx, stage)),
    unavailable: g.unavailable.map((o) => itemOf(o, ctx, stage)),
    unavailableHeading: g.unavailableHeading,
  }));
}
