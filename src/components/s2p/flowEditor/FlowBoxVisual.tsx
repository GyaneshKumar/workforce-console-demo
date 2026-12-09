import React, { useEffect, useRef, useState } from 'react';
import type { S2PStageNode } from '../../../data/s2pStageWorkflows';
import { boxMinHeight, boxShape } from './boxGeometry';

/**
 * How a box looks, on the canvas and under the pointer while it is dragged from "Objects".
 * Steps are rounded rectangles, a Decision has pointed ends, Start and End are pills. Height
 * grows with the text; a compact box shows its title only.
 */

const PERFORMED_BY_WORD: Record<string, string> = {
  Person: 'Person',
  'Digital employee': 'Digital employee',
  'System job': 'System',
  External: 'External',
};

export function boxKicker(node: S2PStageNode): string {
  switch (node.nodeKind) {
    case 'decision':
      return `Decision ${node.code}`;
    case 'approval':
      return node.approver ? `Approval · ${node.approver}` : `Approval ${node.code}`;
    case 'invoke-digital':
      return `Digital employee · ${node.code}`;
    default:
      return node.objectId === 'start' || node.objectId === 'end'
        ? ''
        : `Step ${node.code}${node.performedBy ? ` · ${PERFORMED_BY_WORD[node.performedBy] ?? node.performedBy}` : ''}`;
  }
}

export function boxSubline(node: S2PStageNode): string {
  switch (node.nodeKind) {
    case 'decision':
      return node.condition ? `${node.condition.field} ${node.condition.operator} ${node.condition.value}` : '';
    case 'approval':
      return node.triggerCondition ? `When ${node.triggerCondition}` : '';
    case 'invoke-digital':
      return [node.digitalEmployee, node.action].filter(Boolean).join(' · ');
    default:
      return node.performerName || node.owner || '';
  }
}

interface FlowBoxVisualProps {
  node: S2PStageNode;
  minH?: number;
  selected?: boolean;
  errors?: string[];
  ghost?: boolean;
  /** A drag preview from "Objects": no tour anchor, no editing. */
  preview?: boolean;
  editingTitle?: boolean;
  onCommitTitle?: (title: string) => void;
  onCancelTitle?: () => void;
}

export const FlowBoxVisual: React.FC<FlowBoxVisualProps> = ({
  node,
  minH,
  selected,
  errors,
  ghost,
  preview,
  editingTitle,
  onCommitTitle,
  onCancelTitle,
}) => {
  const shape = boxShape(node);
  const kicker = boxKicker(node);
  const subline = boxSubline(node);
  const hasErrors = Boolean(errors && errors.length);
  const isPill = shape === 'pill';
  // FE-02: a box dropped from "Objects" settles with a short ease (it mounts with its title in edit mode).
  const [entering] = useState(Boolean(editingTitle));

  const className = [
    'fe-box',
    `fe-box-${shape}`,
    node.nodeKind === 'invoke-digital' ? 'fe-box-digital' : '',
    selected ? 'is-selected' : '',
    hasErrors ? 'has-errors' : '',
    ghost ? 'is-ghost' : '',
    preview ? 'is-preview' : '',
    entering ? 'is-entering' : '',
    node.compact ? 'is-compact' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      style={{ minHeight: minH ?? boxMinHeight(node) }}
      data-tour={preview ? undefined : node.tourAnchorId}
    >
      {shape === 'decision' && (
        <svg className="fe-box-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="9,0 91,0 100,50 91,100 9,100 0,50" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <div className="fe-box-body">
        {!node.compact && !isPill && kicker && <div className="fe-box-kicker">{kicker}</div>}
        {editingTitle && onCommitTitle ? (
          <TitleEditor initial={node.title} onCommit={onCommitTitle} onCancel={onCancelTitle} />
        ) : (
          <div className="fe-box-title">{node.title || 'Untitled step'}</div>
        )}
        {!node.compact && !isPill && subline && <div className="fe-box-subline">{subline}</div>}
      </div>
      {hasErrors && (
        <span className="fe-box-badge" title={errors!.join('. ')} aria-label={`${errors!.length} to fix: ${errors!.join('. ')}`}>
          !
        </span>
      )}
    </div>
  );
};

/** On drop the title is in edit mode with its text selected, so typing names the box. */
const TitleEditor: React.FC<{ initial: string; onCommit: (t: string) => void; onCancel?: () => void }> = ({
  initial,
  onCommit,
  onCancel,
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => {
    // React Flow keeps a new box hidden until it is measured, and a hidden field cannot take
    // focus: try again on the next frames until it does.
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const el = ref.current;
      if (!el || done.current) return;
      el.focus({ preventScroll: true });
      if (document.activeElement === el) {
        el.select();
        return;
      }
      tries += 1;
      if (tries < 20) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, []);
  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    const value = ref.current?.value.trim() ?? '';
    if (commit && value) onCommit(value);
    else onCancel?.();
  };
  return (
    <textarea
      ref={ref}
      className="fe-box-title fe-box-title-input nodrag nopan nowheel"
      defaultValue={initial}
      rows={1}
      aria-label="Box title"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
    />
  );
};
