import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '@xyflow/react';
import type { S2PStageNode } from '../../../data/s2pStageWorkflows';
import { objectKindName } from '../../../data/flowObjects';
import { CASE_TYPE_LABELS } from '../../../data/access/caseTypeLabels';
import { money } from '../../../data/s2pStory';
import { boxMinHeight, boxShape } from './boxGeometry';
import { useFlowChecksValue } from './flowChecksContext';
import './flowObjectsUi.css';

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

/**
 * QA polish: below 100% a box's text grows a little in canvas units, up to 15%, so its kind
 * label, title and meta stay legible at the 75 to 82% the editor opens at (kind label about 9.5 px
 * on screen at 75%). Under 60% it tapers back to none: an overview is read by its shapes.
 */
export const TEXT_BOOST_MAX = 1.15;
export function textBoost(zoom: number): number {
  if (!(zoom > 0) || zoom >= 1) return 1;
  const wanted = Math.min(TEXT_BOOST_MAX, 0.95 / zoom);
  const full = Math.max(1, wanted);
  if (zoom >= 0.6) return Math.round(full * 1000) / 1000;
  const t = Math.max(0, Math.min(1, (zoom - 0.5) / 0.1));
  return Math.round((1 + (full - 1) * t) * 1000) / 1000;
}

const zoomOf = (s: { transform: [number, number, number] }) => s.transform[2];

const numbered = (code: string) => /^\d+\.\d+$/.test(code);

/** Kicker of a box made from the "Objects" list: its object's name and step code. */
function objectKicker(node: S2PStageNode): string | null {
  const kind = node.objectKind;
  if (!kind || kind === 'start' || kind === 'end') return null;
  if (kind === 'subflow' && node.objectId?.startsWith('ready-')) return 'Ready-made group';
  const name =
    kind === 'digital'
      ? 'Digital employee'
      : kind === 'system'
        ? 'System'
        : kind === 'approval-gate'
          ? node.approver
            ? `Decision · ${node.approver}`
            : 'Decision by a person'
          : objectKindName(kind);
  return numbered(node.code) ? `${name} · ${node.code}` : name;
}

/** The line under the title of a box made from the "Objects" list. */
function objectSubline(node: S2PStageNode): string | null {
  const kind = node.objectKind;
  if (!kind) return null;
  const f = node.fields ?? {};
  const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  switch (kind) {
    case 'digital':
      return [node.digitalEmployee, node.mode === 'acts-within-limits' ? 'acts within limits' : 'proposes only'].filter(Boolean).join(' · ');
    case 'approval-gate':
    case 'second-approval': {
      const ct = node.caseType ? CASE_TYPE_LABELS[node.caseType] : '';
      return [ct, node.slaHours > 0 ? `${node.slaHours} h to decide` : ''].filter(Boolean).join(' · ');
    }
    case 'amount-limit':
      return typeof node.limitAmount === 'number' ? `${money(node.limitAmount)}${str(f.limitName) ? ` · ${str(f.limitName)}` : ''}` : str(f.limitName);
    case 'system':
      return [node.systemName, node.action ?? node.systemAction].filter(Boolean).join(' · ');
    case 'person':
    case 'callback-check':
    case 'inform':
    case 'request':
    case 'notify-external':
    case 'external':
      return node.performerName ?? '';
    case 'wait-event':
      return str(f.event);
    case 'time-limit':
      return node.slaHours > 0 ? `After ${node.slaHours} h${str(f.goesTo) ? `, to ${str(f.goesTo)}` : ''}` : '';
    case 'schedule':
      return [str(f.every) && `Every ${str(f.every)}`, str(f.day), str(f.time)].filter(Boolean).join(' · ');
    case 'start':
      return '';
    case 'note':
      return node.description;
    case 'subflow':
      return node.objectId?.startsWith('ready-') ? 'Drops as connected objects' : str(f.flow);
    case 'control':
      return str(f.controlName);
    default:
      return null;
  }
}

export function boxKicker(node: S2PStageNode): string {
  const fromObject = objectKicker(node);
  if (fromObject !== null) return fromObject;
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
  const fromObject = objectSubline(node);
  if (fromObject !== null) return fromObject;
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
  const checks = useFlowChecksValue();
  const live = !preview && !ghost && checks;
  const warnings = live ? checks.result.nodeWarnings[node.id] ?? [] : [];
  const notEnabled = Boolean(live && checks.result.notEnabledNodeIds.includes(node.id));
  const hasErrors = Boolean(errors && errors.length);
  const hasWarnings = !hasErrors && warnings.length > 0;
  const isPill = shape === 'pill';
  const outcomes = !node.compact && !isPill && node.objectKind && node.outcomes && node.outcomes.length > 0 ? node.outcomes : [];
  // FE-02: a box dropped from "Objects" settles with a short ease (it mounts with its title in edit mode).
  const [entering] = useState(Boolean(editingTitle));
  const boost = textBoost(useStore(zoomOf));
  const badged = Boolean(errors && errors.length) || warnings.length > 0;
  const style: React.CSSProperties & { '--fe-tb': number } = { minHeight: minH ?? boxMinHeight(node), '--fe-tb': boost };

  const className = [
    'fe-box',
    `fe-box-${shape}`,
    node.nodeKind === 'invoke-digital' ? 'fe-box-digital' : '',
    selected ? 'is-selected' : '',
    hasErrors ? 'has-errors' : '',
    hasWarnings ? 'has-warnings' : '',
    notEnabled ? 'is-not-enabled' : '',
    node.objectKind ? `fe-obj-kind-${node.objectKind}` : '',
    ghost ? 'is-ghost' : '',
    preview ? 'is-preview' : '',
    entering ? 'is-entering' : '',
    node.compact ? 'is-compact' : '',
    badged ? 'has-badge' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      style={style}
      data-tour={preview ? undefined : node.tourAnchorId}
    >
      {shape === 'decision' && (
        <svg className="fe-box-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="9,0 91,0 100,50 91,100 9,100 0,50" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {notEnabled && (
        <div className="fe-box-band" role="note">
          Not enabled · this step will not run
        </div>
      )}
      <div className="fe-box-body">
        {!node.compact && !isPill && kicker && <div className="fe-box-kicker">{kicker}</div>}
        {editingTitle && onCommitTitle ? (
          <TitleEditor initial={node.title} onCommit={onCommitTitle} onCancel={onCancelTitle} />
        ) : (
          <div className="fe-box-title">{node.title || 'Untitled step'}</div>
        )}
        {!node.compact && !isPill && subline && <div className="fe-box-subline">{subline}</div>}
        {outcomes.length > 0 && (
          <div className="fe-box-outcomes" aria-label={`Outcomes: ${outcomes.join(', ')}`}>
            {outcomes.map((o) => (
              <span key={o} className="fe-box-outcome">
                {o}
              </span>
            ))}
          </div>
        )}
      </div>
      {hasErrors && (
        <span className="fe-box-badge" title={errors!.join(' ')} aria-label={`${errors!.length} to fix: ${errors!.join(' ')}`}>
          {errors!.length > 1 ? errors!.length : '!'}
        </span>
      )}
      {hasWarnings && (
        <span className="fe-box-badge is-warning" title={warnings.join(' ')} aria-label={`${warnings.length} to read: ${warnings.join(' ')}`}>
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
