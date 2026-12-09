import React from 'react';
import { useReactFlow, type ReactFlowInstance } from '@xyflow/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  Copy,
  LayoutPanelLeft,
  Network,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { deleteSelection, duplicateSelection } from './selectionActions';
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
export const AutoArrangeMenu: React.FC<{ editor: EditorStore; iconOnly?: boolean }> = ({ editor, iconOnly }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const ui = useFlowUi();
  const count = useSelectedCount(editor);
  const empty = useEditorState(editor, (s) => s.stage.nodes.length === 0);
  return (
    <ToolbarMenu
      label={
        <>
          <Network size={15} aria-hidden="true" className="fe-tb-glyph" />
          {!iconOnly && <span>Auto arrange</span>}
        </>
      }
      ariaLabel="Auto arrange"
      tip={empty ? 'Add a step first' : iconOnly ? 'Auto arrange: lay the stage out with equal gaps' : 'Lay the stage out with equal gaps'}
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
export const AlignMenu: React.FC<{ editor: EditorStore; iconOnly?: boolean }> = ({ editor, iconOnly }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const count = useSelectedCount(editor);
  return (
    <ToolbarMenu
      label={
        <>
          <AlignCenterVertical size={15} aria-hidden="true" className="fe-tb-glyph" />
          {!iconOnly && <span>Align</span>}
        </>
      }
      ariaLabel="Align"
      tip={count < 2 ? 'Align: select two or more boxes first' : `Align: line up ${count} boxes`}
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

const ALIGN_ICONS: Record<AlignMode, LucideIcon> = {
  left: AlignStartVertical,
  centre: AlignCenterVertical,
  right: AlignEndVertical,
  top: AlignStartHorizontal,
  middle: AlignCenterHorizontal,
  bottom: AlignEndHorizontal,
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * "Properties" for a multiple selection: "4 objects selected", what they are, and the align and
 * arrange actions with their names on (the floating bar has the same, shorter).
 */
export const SelectionProperties: React.FC<{ editor: EditorStore }> = ({ editor }) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const ui = useFlowUi();
  const boxes = useEditorState(editor, (s) => s.selection.nodeIds.length);
  const connectors = useEditorState(editor, (s) => s.selection.connectorIds.length);
  const total = boxes + connectors;
  const what = [boxes ? plural(boxes, 'box', 'boxes') : '', connectors ? plural(connectors, 'connector', 'connectors') : '']
    .filter(Boolean)
    .join(' and ');
  const alignReason = boxes < 2 ? 'Select two or more boxes to align them' : undefined;
  const spaceReason = boxes < 3 ? 'Select three or more boxes to space them' : undefined;
  return (
    <section className="fe-multi" aria-label={`${total} objects selected`}>
      <div className="fe-multi-head">
        <h3 className="fe-multi-title">{total} objects selected</h3>
        <p className="fe-multi-sub">{what}</p>
      </div>

      <div className="fe-multi-group">
        <div className="fe-multi-label">Align</div>
        <div className="fe-multi-grid" role="group" aria-label="Align">
          {ALIGN_MODES.map((mode) => {
            const Icon = ALIGN_ICONS[mode];
            return (
              <button
                key={mode}
                type="button"
                className="fe-multi-tile"
                aria-disabled={alignReason ? true : undefined}
                title={alignReason ?? `Align ${ALIGN_LABELS[mode].toLowerCase()}`}
                onClick={() => {
                  if (!alignReason) alignSelection(editor, rf, mode);
                }}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{ALIGN_LABELS[mode]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="fe-multi-group">
        <div className="fe-multi-label">Arrange</div>
        <div className="fe-multi-rows">
          <button
            type="button"
            className="fe-multi-row"
            aria-disabled={alignReason ? true : undefined}
            title={alignReason ?? 'Lay the selected boxes out left to right, where they are'}
            onClick={() => {
              if (!alignReason) tidySelection(editor, rf, ui);
            }}
          >
            <LayoutPanelLeft size={15} aria-hidden="true" />
            <span>Tidy the selection</span>
          </button>
          <button
            type="button"
            className="fe-multi-row"
            aria-disabled={spaceReason ? true : undefined}
            title={spaceReason}
            onClick={() => {
              if (!spaceReason) spaceSelection(editor, rf, 'across');
            }}
          >
            <AlignHorizontalSpaceAround size={15} aria-hidden="true" />
            <span>Space evenly across</span>
          </button>
          <button
            type="button"
            className="fe-multi-row"
            aria-disabled={spaceReason ? true : undefined}
            title={spaceReason}
            onClick={() => {
              if (!spaceReason) spaceSelection(editor, rf, 'down');
            }}
          >
            <AlignVerticalSpaceAround size={15} aria-hidden="true" />
            <span>Space evenly down</span>
          </button>
        </div>
      </div>

      <div className="fe-multi-actions">
        <button type="button" className="fe-multi-action" onClick={() => duplicateSelection(editor)} disabled={boxes === 0} title={boxes === 0 ? 'Select a box to duplicate' : undefined}>
          <Copy size={14} aria-hidden="true" />
          <span>Duplicate</span>
        </button>
        <button type="button" className="fe-multi-action is-danger" onClick={() => deleteSelection(editor)}>
          <Trash2 size={14} aria-hidden="true" />
          <span>Delete</span>
        </button>
      </div>
      <p className="fe-multi-hint">Drag any of them to move them together. Shift+click adds or removes one.</p>
    </section>
  );
};
