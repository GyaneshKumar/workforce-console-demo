import type { CreatedObjects } from '../../../data/flowObjects';
import type { S2PNodeKind, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';

/**
 * What the "Objects" panel lists. Groups come in as a prop (FlowEditor `objectGroups`), built from
 * the catalogue in src/data/flowObjects.ts by `buildObjectGroups` (objectCatalogue.ts). Without
 * them the default is the four kinds the old palette offered.
 */
export interface FlowObjectItem {
  /** Stable id, saved on the box as `objectId`. */
  id: string;
  kind: S2PNodeKind;
  name: string;
  /** The one line under the name. */
  line: string;
  /** Fields the new box starts with, on top of its kind's defaults (createBlankNode). */
  preset?: Partial<S2PStageNode>;
  /** Initials shown instead of the kind's icon (digital employees). */
  initials?: string;
  /** A lucide icon name from the catalogue (FlowObjectsPanel maps it). */
  icon?: string;
  /** A small chip after the name: a digital employee's mode. */
  chip?: string;
  /** A second, quieter line: "Works in Invoice", "4 objects, connected". */
  hint?: string;
  /** Words the search also matches. */
  keywords?: string[];
  /** A ready-made group: drops several connected boxes. */
  readyMade?: boolean;
  /** The digital employee it puts on the flow. */
  employeeId?: string;
  /**
   * Makes the boxes (and connectors) to drop at `at` in `stage`, or says why it cannot be dropped
   * there (`refused`). Absent: one blank box of `kind` with `preset`.
   */
  create?: (stage: S2PStageWorkflow, at: { x: number; y: number }) => CreatedObjects;
  /**
   * FE-06: a disabled object is listed greyed with a lock, cannot be dragged, clicked or entered
   * onto the canvas, and says why.
   */
  disabled?: boolean;
  disabledReason?: string;
  /** "Not enabled" (offers "Ask to enable" when the panel has `onAskToEnable`) or "Designed, not live". */
  disabledKind?: 'not-enabled' | 'designed' | 'not-connected';
}

export interface FlowObjectGroup {
  id: string;
  title: string;
  items: FlowObjectItem[];
  /** Shown under a thin divider, as "Not enabled for Norvik" is. */
  muted?: boolean;
  /** Greyed items under a thin divider inside the group, with this small heading. */
  unavailable?: FlowObjectItem[];
  unavailableHeading?: string;
}

export const DEFAULT_OBJECT_GROUPS: FlowObjectGroup[] = [
  {
    id: 'steps',
    title: 'Steps',
    items: [
      { id: 'process', kind: 'process', name: 'Process step', line: 'Work done by a person or a system' },
      { id: 'decision', kind: 'decision', name: 'Decision', line: 'Two or more ways on' },
      { id: 'approval', kind: 'approval', name: 'Approval', line: 'A named role must approve' },
      {
        id: 'invoke-digital',
        kind: 'invoke-digital',
        name: 'Invoke digital employee',
        line: 'A digital employee does the work',
      },
    ],
  },
];

/** Raised by objectPlacement when a drop is refused; FlowObjectsPanel shows the message. */
export const OBJECT_REFUSED_EVENT = 'fe-object-refused';
export interface ObjectRefusedDetail {
  message: string;
}
