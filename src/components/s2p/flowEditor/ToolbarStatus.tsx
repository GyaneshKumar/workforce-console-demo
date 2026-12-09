import React from 'react';
import type { EditorStore } from './editorStore';

/**
 * FE-05 the toolbar chip, "2 things to fix" or "Ready to publish", before "Discard draft".
 * Owned by the "things to fix" work (Ravi): FlowToolbar only renders it. This is the stub.
 */
export interface ToolbarStatusProps {
  editor: EditorStore;
  /** Validation problems per box id, as the canvas gets them. */
  nodeErrors: Record<string, string[]>;
}

export const ToolbarStatus: React.FC<ToolbarStatusProps> = () => (
  <span className="wc-chip wc-chip-ok whitespace-nowrap">Ready to publish</span>
);
