import type { S2PNodeKind, S2PStageNode } from '../../../data/s2pStageWorkflows';

/**
 * What the "Objects" panel lists. Groups come in as a prop (FlowEditor `objectGroups`); the full
 * list is written in src/data/flowObjects.ts and adapted to this shape. Until then the default
 * is the four kinds the old palette offered.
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
  /**
   * EXTENSION POINT (FE-06, digital employee enabled state): a disabled object is listed greyed
   * with a lock, cannot be dragged, clicked or entered onto the canvas, and says why.
   */
  disabled?: boolean;
  disabledReason?: string;
}

export interface FlowObjectGroup {
  id: string;
  title: string;
  items: FlowObjectItem[];
  /** Shown under a thin divider, as "Not enabled for Norvik" is. */
  muted?: boolean;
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
