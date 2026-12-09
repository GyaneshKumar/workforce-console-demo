import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { useOptionalEditorState, type EditorStore } from './editorStore';
import { EMPTY_CHECK_RESULT, runFlowChecks, type FlowCheckResult, type FlowChecksContext as ChecksInput } from './flowChecks';

/**
 * "Things to fix" for the open draft, shared by the toolbar chip (ToolbarStatus), the boxes
 * (FlowBoxVisual), the Properties panel and the page's Publish button. The page provides it around
 * the editor; outside it every reader sees no problems.
 */
export interface FlowChecksValue {
  result: FlowCheckResult;
  /** The check's inputs: enabled state, connected systems, organisation name. */
  input: ChecksInput;
  /** The published stage the draft is compared with. */
  published: S2PStageWorkflow | undefined;
}

export const FlowChecks = createContext<FlowChecksValue | null>(null);

export function useFlowChecksValue(): FlowChecksValue | null {
  return useContext(FlowChecks);
}

const DEBOUNCE_MS = 180;

/**
 * Runs the checks on every change of the draft, debounced so typing stays smooth; at once when the
 * editor opens or the inputs change (a digital employee disabled elsewhere).
 */
export function useFlowCheckResult(editor: EditorStore | null, published: S2PStageWorkflow | undefined, input: ChecksInput): FlowCheckResult {
  const stage = useOptionalEditorState(editor, (s) => s.stage, null);
  const [result, setResult] = useState<FlowCheckResult>(EMPTY_CHECK_RESULT);
  const lastInputs = useRef<{ editor: EditorStore | null; published: S2PStageWorkflow | undefined; input: ChecksInput } | null>(null);

  useEffect(() => {
    if (!stage) {
      setResult(EMPTY_CHECK_RESULT);
      lastInputs.current = { editor, published, input };
      return;
    }
    const prev = lastInputs.current;
    const immediate = !prev || prev.editor !== editor || prev.published !== published || prev.input !== input;
    lastInputs.current = { editor, published, input };
    if (immediate) {
      setResult(runFlowChecks(stage, published, input));
      return;
    }
    const timer = window.setTimeout(() => setResult(runFlowChecks(stage, published, input)), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [stage, editor, published, input]);

  return result;
}
