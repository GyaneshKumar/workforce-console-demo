import React, { useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeProps,
  getSmoothStepPath,
  Handle,
  NodeProps,
  Position,
} from '@xyflow/react';
import {
  Bot,
  Cog,
  Flag,
  GitFork,
  Globe,
  Play,
  ShieldCheck,
  User,
} from 'lucide-react';
import { S2PFlowEdge, S2PFlowNode } from '../../../data/s2pWorkflowGraph';

export const S2PBuilderNode: React.FC<NodeProps<S2PFlowNode>> = ({ data, selected }) => {
  const kind = data.kind;
  const isDigital = kind === 'digital';
  const isPerson = kind === 'person';
  const isExternal = kind === 'external';
  const isSystem = kind === 'system';
  const isGate = kind === 'approval-gate';
  const isCondition = kind === 'condition';
  const isStart = kind === 'start';
  const isEnd = kind === 'end';
  const isNotOnboarded = isDigital && data.status !== 'Live';

  // Every box uses a pure white (#FFFFFF) fill; tell box types apart by outline weight, dash, and icon
  let borderStyle: 'solid' | 'dashed' = 'solid';
  let borderColor = 'var(--wc-border-strong)';
  let borderWidth = '1px';

  if (isDigital) {
    if (data.status === 'Live') {
      borderColor = 'var(--wc-navy)';
      borderStyle = 'solid';
      borderWidth = '2px';
    } else {
      borderColor = 'var(--wc-border-dashed)';
      borderStyle = 'dashed';
      borderWidth = '1.5px';
    }
  } else if (isPerson || isGate || isCondition || isStart || isEnd) {
    borderColor = 'var(--wc-navy)';
    borderStyle = 'solid';
    borderWidth = '1px';
  } else if (isSystem) {
    borderColor = 'var(--wc-border-strong)';
    borderStyle = 'solid';
    borderWidth = '1px';
  } else if (isExternal) {
    borderColor = 'var(--wc-border-dashed)';
    borderStyle = 'dashed';
    borderWidth = '1.5px';
  }

  const Icon = isDigital
    ? Bot
    : isPerson
      ? User
      : isExternal
        ? Globe
        : isGate
          ? ShieldCheck
          : isCondition
            ? GitFork
            : isStart
              ? Play
              : isEnd
                ? Flag
                : Cog;

  const branchA = data.branchOutputs?.[0] ?? 'within tolerance';
  const branchB = data.branchOutputs?.[1] ?? 'outside tolerance';

  return (
    <div
      className="w-[244px] p-3.5 transition-shadow"
      style={{
        borderRadius: '14px',
        backgroundColor: 'var(--wc-card)',
        color: isNotOnboarded ? 'var(--wc-navy-muted)' : 'var(--wc-navy)',
        borderWidth,
        borderStyle,
        borderColor,
        boxShadow: selected
          ? '0 0 0 2px var(--wc-navy), var(--wc-shadow-hover)'
          : 'var(--wc-shadow-card)',
      }}
    >
      {/* Left target handle */}
      {!isStart && (
        <Handle
          type="target"
          position={Position.Left}
          style={{
            width: 11,
            height: 11,
            backgroundColor: 'var(--wc-card)',
            border: '2px solid var(--wc-navy)',
          }}
        />
      )}

      {/* Header row */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium tabular-nums">
          <Icon size={16} aria-hidden="true" />
          <span>{data.stepNumber}</span>
        </span>

        {!isStart && !isEnd && (
          data.status === 'Live' ? (
            <span className="wc-badge leading-none">
              <span className="wc-dot wc-dot-sage" aria-hidden="true" />
              <span>Live</span>
            </span>
          ) : (
            <span
              className="wc-badge leading-none"
              style={{
                border: '1px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
                fontWeight: 400,
              }}
            >
              {data.status}
            </span>
          )
        )}
      </div>

      {/* Title */}
      <div className="text-[15px] font-medium leading-snug wc-wrap-anywhere">{data.title}</div>

      {/* Subtitle / Job title / Gate threshold */}
      <div
        className="text-[13px] mt-1 leading-snug wc-wrap-anywhere"
        style={{ color: 'var(--wc-navy-muted)' }}
      >
        {isGate && data.gateAmount
          ? `Decides above ${data.gateAmount}`
          : data.jobTitle}
      </div>

      {/* Condition two output labels */}
      {isCondition && (
        <div className="mt-2.5 space-y-1.5 pt-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
          <div className="relative flex items-center justify-end text-[13px] font-medium pr-2">
            <span>{branchA}</span>
            <Handle
              id="out-a"
              type="source"
              position={Position.Right}
              style={{
                right: -19,
                top: '50%',
                width: 11,
                height: 11,
                backgroundColor: 'var(--wc-card)',
                border: '2px solid var(--wc-navy)',
              }}
            />
          </div>
          <div className="relative flex items-center justify-end text-[13px] font-medium pr-2">
            <span>{branchB}</span>
            <Handle
              id="out-b"
              type="source"
              position={Position.Right}
              style={{
                right: -19,
                top: '50%',
                width: 11,
                height: 11,
                backgroundColor: 'var(--wc-card)',
                border: '2px solid var(--wc-border-strong)',
              }}
            />
          </div>
        </div>
      )}

      {/* Standard right source handle */}
      {!isEnd && !isCondition && (
        <Handle
          type="source"
          position={Position.Right}
          style={{
            width: 11,
            height: 11,
            backgroundColor: 'var(--wc-navy)',
            border: '2px solid var(--wc-card)',
          }}
        />
      )}
    </div>
  );
};

interface CustomEdgeCallbacks {
  onUpdateEdge?: (
    edgeId: string,
    patch: { label?: string; dashed?: boolean }
  ) => void;
}

export const S2PBuilderEdge: React.FC<
  EdgeProps<S2PFlowEdge> & { data?: S2PFlowEdge['data'] & CustomEdgeCallbacks }
> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(data?.label ?? '');

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const isDashed = Boolean(data?.dashed);
  const strokeColor = selected
    ? '#1E3C53'
    : isDashed
      ? 'rgba(30, 60, 83, 0.50)'
      : 'rgba(30, 60, 83, 0.45)';

  const commitLabel = () => {
    setEditing(false);
    if (data?.onUpdateEdge) {
      data.onUpdateEdge(id, { label: draftLabel.trim() || 'hand-off' });
    }
  };

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 2.4 : 1.6,
          strokeDasharray: isDashed ? '6 5' : undefined,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
        >
          {editing ? (
            <div
              className="flex items-center gap-1 p-1 wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px solid var(--wc-navy)',
                boxShadow: 'var(--wc-shadow-card)',
              }}
            >
              <input
                type="text"
                autoFocus
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                onBlur={commitLabel}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitLabel();
                  if (e.key === 'Escape') setEditing(false);
                }}
                className="px-2 py-0.5 text-[13px] w-36 outline-none"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  color: 'var(--wc-navy)',
                  borderRadius: '6px',
                }}
              />
            </div>
          ) : (
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[13px] font-medium wc-control cursor-pointer"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: selected
                  ? '1.5px solid var(--wc-navy)'
                  : '1px solid var(--wc-border)',
                color: 'var(--wc-navy)',
                boxShadow: 'var(--wc-shadow-card)',
              }}
              onDoubleClick={() => {
                setDraftLabel(data?.label ?? '');
                setEditing(true);
              }}
              title="Double-click to rename arrow"
            >
              <span>{data?.label || 'hand-off'}</span>
              {selected && data?.onUpdateEdge && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    data.onUpdateEdge?.(id, { dashed: !isDashed });
                  }}
                  className="px-1.5 py-0.5 text-[13px] font-medium rounded cursor-pointer"
                  style={{
                    backgroundColor: isDashed ? 'var(--wc-surface-subtle)' : 'var(--wc-card)',
                    border: '1px solid var(--wc-border)',
                    color: 'var(--wc-navy)',
                  }}
                  title="Toggle dashed: back or next cycle"
                >
                  {isDashed ? 'Dashed' : 'Solid'}
                </button>
              )}
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
