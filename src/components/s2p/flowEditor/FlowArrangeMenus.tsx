import React from 'react';
import { useReactFlow, type ReactFlowInstance } from '@xyflow/react';
import { AlignCenterVertical, Network } from 'lucide-react';
import { useEditorState, type EditorStore } from './editorStore';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { ToolbarMenu, type MenuItem } from './ToolbarMenu';
import { alignSelection, arrangeAll, spaceSelection, tidySelection, useFlowUi } from './arrangeActions';
import { ALIGN_LABELS, type AlignMode } from './autoArrange';

const ALIGN_MODES: AlignMode[] = ['left', 'centre', 'right', 'top', 'middle', 'bottom'];

function useSelectedCount(editor: EditorStore): number {
  return useEditorState(editor, (s) => s.selection.nodeIds.length);
}

/** FE-04 "Auto arrange": "Left to right", "Top to bottom", "Tidy the selection". */
export const AutoArrangeMenu: React.FC<{ editor: EditorStore }> = ({ editor }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const ui = useFlowUi();
  const count = useSelectedCount(editor);
  const empty = useEditorState(editor, (s) => s.stage.nodes.length === 0);
  return (
    <ToolbarMenu
      label={
        <>
          <Network size={14} aria-hidden="true" className="fe-tb-glyph" />
          <span>Auto arrange</span>
        </>
      }
      ariaLabel="Auto arrange"
      tip={empty ? 'Add a step first' : 'Lay the stage out with equal gaps'}
      disabled={empty}
      dataTour="fe-auto-arrange"
      items={[
        { label: 'Left to right', onSelect: () => arrangeAll(editor, rf, ui, 'LR') },
        { label: 'Top to bottom', onSelect: () => arrangeAll(editor, rf, ui, 'TB') },
        {
          label: 'Tidy the selection',
          divider: true,
          disabled: count < 2,
          disabledReason: 'Select two or more boxes first',
          onSelect: () => tidySelection(editor, rf, ui),
        },
      ]}
    />
  );
};

function alignItems(editor: EditorStore, rf: ReactFlowInstance<BoxNode, ConnectorEdge>, count: number): MenuItem[] {
  return [
    ...ALIGN_MODES.map<MenuItem>((mode, i) => ({
      label: ALIGN_LABELS[mode],
      divider: i === 3,
      onSelect: () => alignSelection(editor, rf, mode),
    })),
    {
      label: 'Space evenly across',
      divider: true,
      disabled: count < 3,
      disabledReason: 'Select three or more boxes to space them',
      onSelect: () => spaceSelection(editor, rf, 'across'),
    },
    {
      label: 'Space evenly down',
      disabled: count < 3,
      disabledReason: 'Select three or more boxes to space them',
      onSelect: () => spaceSelection(editor, rf, 'down'),
    },
  ];
}

/** FE-04 "Align": enabled with two or more boxes selected. */
export const AlignMenu: React.FC<{ editor: EditorStore }> = ({ editor }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const count = useSelectedCount(editor);
  return (
    <ToolbarMenu
      label={
        <>
          <AlignCenterVertical size={14} aria-hidden="true" className="fe-tb-glyph" />
          <span>Align</span>
        </>
      }
      ariaLabel="Align"
      tip={count < 2 ? 'Select two or more boxes to align them' : `Line up ${count} boxes`}
      disabled={count < 2}
      items={alignItems(editor, rf, count)}
    />
  );
};

/** The floating bar's extra buttons for two or more boxes: "Align" (a menu) and "Tidy". */
export const SelectionArrangeButtons: React.FC<{ editor: EditorStore }> = ({ editor }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const ui = useFlowUi();
  const count = useSelectedCount(editor);
  if (count < 2) return null;
  return (
    <>
      <ToolbarMenu label={<span>Align</span>} ariaLabel="Align" buttonClassName="fe-bar-menu-btn" items={alignItems(editor, rf, count)} />
      <button type="button" onClick={() => tidySelection(editor, rf, ui)} title="Arrange the selected boxes left to right">
        Tidy
      </button>
    </>
  );
};
