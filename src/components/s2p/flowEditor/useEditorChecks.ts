import { useMemo } from 'react';
import type { FlowConnectedSystem } from '../../../data/flowObjects';
import type { SetupState } from '../../../data/setupData';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { flowStepEnablementProblems, organisationName } from '../../../workspace/enabledEmployees';
import type { WorkspaceId } from '../../../workspace/workspace';
import { isEmployeeEnabled } from '../../../workspace/workspaceState';
import { useOptionalEditorState, type EditorStore } from './editorStore';
import type { FlowChecksContext } from './flowChecks';
import { useFlowCheckResult, type FlowChecksValue } from './flowChecksContext';
import { buildObjectGroups } from './objectCatalogue';
import type { FlowObjectGroup } from './objectTypes';

interface Options {
  editor: EditorStore | null;
  /** The stage workflows in use (the published version). */
  workflows: readonly S2PStageWorkflow[];
  /** The open workspace's set-up state: who is enabled (Kiran 14.5). Absent: everyone counts as enabled. */
  setup?: SetupState;
  connectedSystems?: readonly FlowConnectedSystem[];
  workspaceId: WorkspaceId;
}

/**
 * Everything the page needs to give the flow editor its object list and "things to fix": the
 * workspace's enabled digital employees and connected systems, the published stage to compare
 * with, and the checks of the draft (debounced).
 */
export function useEditorChecks({ editor, workflows, setup, connectedSystems, workspaceId }: Options): {
  value: FlowChecksValue;
  objectGroups: FlowObjectGroup[];
} {
  const input = useMemo<FlowChecksContext>(
    () => ({
      isEnabled: (id: string) => (setup ? isEmployeeEnabled({ setup }, id) : true),
      connectedSystems: connectedSystems ?? [],
      organisationName: organisationName(workspaceId),
      enablementProblems: setup ? (w: S2PStageWorkflow) => flowStepEnablementProblems(setup, [w]) : undefined,
    }),
    [setup, connectedSystems, workspaceId]
  );
  const stageIndex = useOptionalEditorState(editor, (s) => s.stage.stageIndex, null);
  const published = useMemo(() => workflows.find((w) => w.stageIndex === stageIndex), [workflows, stageIndex]);
  const result = useFlowCheckResult(editor, published, input);
  // Hints ("Works in Invoice, not in Pay") follow the stage; drops read the live draft themselves.
  const objectGroups = useMemo(() => buildObjectGroups(input, published), [input, published]);
  const value = useMemo<FlowChecksValue>(() => ({ result, input, published }), [result, input, published]);
  return { value, objectGroups };
}
