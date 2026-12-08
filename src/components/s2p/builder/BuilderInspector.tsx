import React from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { S2P_STAGES } from '../../../data/s2pFlowData';
import {
  BuilderNodeKind,
  S2PFlowEdge,
  S2PFlowNode,
  S2PGraphNodeData,
} from '../../../data/s2pWorkflowGraph';

interface BuilderInspectorProps {
  selectedNode: S2PFlowNode | null;
  selectedEdge: S2PFlowEdge | null;
  allNodes: S2PFlowNode[];
  allEdges: S2PFlowEdge[];
  versionBadge: string;
  onUpdateNode: (nodeId: string, patch: Partial<S2PGraphNodeData>) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpdateEdge: (edgeId: string, patch: { label?: string; dashed?: boolean }) => void;
  onDeleteEdge: (edgeId: string) => void;
}

const NODE_KINDS: Array<{ value: BuilderNodeKind; label: string }> = [
  { value: 'digital', label: 'Digital employee' },
  { value: 'person', label: 'Person' },
  { value: 'system', label: 'System job' },
  { value: 'external', label: 'External party' },
  { value: 'approval-gate', label: 'Approval gate' },
  { value: 'condition', label: 'Condition' },
  { value: 'start', label: 'Start' },
  { value: 'end', label: 'End' },
];

export const BuilderInspector: React.FC<BuilderInspectorProps> = ({
  selectedNode,
  selectedEdge,
  allNodes,
  allEdges,
  versionBadge,
  onUpdateNode,
  onDuplicateNode,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
}) => {
  const getNodeLabel = (id: string) => {
    const found = allNodes.find((n) => n.id === id);
    return found ? `${found.data.stepNumber} ${found.data.title}` : id;
  };

  return (
    <aside
      aria-label="Properties inspector"
      className="w-full lg:w-[320px] shrink-0 max-h-64 lg:max-h-none lg:h-full overflow-y-auto p-4 sm:p-5 space-y-4 border-t lg:border-t-0 lg:border-l"
      style={{
        backgroundColor: 'var(--wc-card)',
        borderColor: 'var(--wc-border)',
      }}
    >
      {/* NODE INSPECTOR */}
      {selectedNode && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Selected step
              </div>
              <h2 className="font-display text-[20px] font-medium">
                {selectedNode.data.stepNumber}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDuplicateNode(selectedNode.id)}
                title="Duplicate node"
                className="p-2 wc-btn-outline cursor-pointer"
              >
                <Copy size={16} />
              </button>
              <button
                type="button"
                onClick={() => onDeleteNode(selectedNode.id)}
                title="Delete node"
                className="p-2 wc-btn-outline cursor-pointer"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Title
            </span>
            <input
              type="text"
              value={selectedNode.data.title}
              onChange={(e) => onUpdateNode(selectedNode.id, { title: e.target.value })}
              className="w-full px-3 py-2 text-[13px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Step number
              </span>
              <input
                type="text"
                value={selectedNode.data.stepNumber}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { stepNumber: e.target.value })
                }
                className="w-full px-3 py-2 text-[13px] tabular-nums wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </label>

            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Move (stage)
              </span>
              <select
                value={selectedNode.data.stageIndex}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    stageIndex: Number(e.target.value),
                  })
                }
                className="w-full px-2.5 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              >
                {S2P_STAGES.map((st) => (
                  <option key={st.index} value={st.index}>
                    {st.index}. {st.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Type
              </span>
              <select
                value={selectedNode.data.kind}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    kind: e.target.value as BuilderNodeKind,
                  })
                }
                className="w-full px-2.5 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              >
                {NODE_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Status
              </span>
              <select
                value={selectedNode.data.status}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    status: e.target.value as 'Live' | 'Not onboarded',
                  })
                }
                className="w-full px-2.5 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              >
                <option value="Live">Live</option>
                <option value="Not onboarded">Not onboarded</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Job title or role
            </span>
            <input
              type="text"
              value={selectedNode.data.jobTitle}
              onChange={(e) => onUpdateNode(selectedNode.id, { jobTitle: e.target.value })}
              className="w-full px-3 py-2 text-[13px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          {selectedNode.data.kind === 'approval-gate' && (
            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Decides above (amount)
              </span>
              <input
                type="text"
                value={selectedNode.data.gateAmount ?? ''}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { gateAmount: e.target.value })
                }
                placeholder="$5,000 illustrative"
                className="w-full px-3 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </label>
          )}

          {selectedNode.data.kind === 'condition' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1 text-[13px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Output A
                </span>
                <input
                  type="text"
                  value={selectedNode.data.branchOutputs?.[0] ?? 'within tolerance'}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      branchOutputs: [
                        e.target.value,
                        selectedNode.data.branchOutputs?.[1] ?? 'outside tolerance',
                      ],
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
              </label>
              <label className="block space-y-1 text-[13px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Output B
                </span>
                <input
                  type="text"
                  value={selectedNode.data.branchOutputs?.[1] ?? 'outside tolerance'}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      branchOutputs: [
                        selectedNode.data.branchOutputs?.[0] ?? 'within tolerance',
                        e.target.value,
                      ],
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                System
              </span>
              <input
                type="text"
                value={selectedNode.data.systemName}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { systemName: e.target.value })
                }
                className="w-full px-3 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </label>

            <label className="block space-y-1 text-[13px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Owner
              </span>
              <input
                type="text"
                value={selectedNode.data.owner}
                onChange={(e) => onUpdateNode(selectedNode.id, { owner: e.target.value })}
                className="w-full px-3 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </label>
          </div>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Reads
            </span>
            <input
              type="text"
              value={selectedNode.data.reads}
              onChange={(e) => onUpdateNode(selectedNode.id, { reads: e.target.value })}
              className="w-full px-3 py-2 text-[13px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Produces
            </span>
            <input
              type="text"
              value={selectedNode.data.produces}
              onChange={(e) => onUpdateNode(selectedNode.id, { produces: e.target.value })}
              className="w-full px-3 py-2 text-[13px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              May do alone (limit)
            </span>
            <textarea
              rows={2}
              value={selectedNode.data.mayDoAlone}
              onChange={(e) =>
                onUpdateNode(selectedNode.id, { mayDoAlone: e.target.value })
              }
              placeholder="e.g. approve up to 5,000 illustrative"
              className="w-full px-3 py-2 text-[13px] wc-control resize-none"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Needs a person when
            </span>
            <textarea
              rows={2}
              value={selectedNode.data.needsPersonWhen}
              onChange={(e) =>
                onUpdateNode(selectedNode.id, { needsPersonWhen: e.target.value })
              }
              className="w-full px-3 py-2 text-[13px] wc-control resize-none"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>
        </div>
      )}

      {/* EDGE INSPECTOR */}
      {!selectedNode && selectedEdge && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Selected arrow
              </div>
              <h2 className="font-display text-[20px] font-medium">Hand-off</h2>
            </div>
            <button
              type="button"
              onClick={() => onDeleteEdge(selectedEdge.id)}
              title="Delete arrow"
              className="p-2 wc-btn-outline cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          </div>

          <label className="block space-y-1 text-[13px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Label (what is handed over)
            </span>
            <input
              type="text"
              value={selectedEdge.data?.label ?? ''}
              onChange={(e) =>
                onUpdateEdge(selectedEdge.id, { label: e.target.value })
              }
              placeholder="e.g. approved supplier"
              className="w-full px-3 py-2 text-[13px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
          </label>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(selectedEdge.data?.dashed)}
            onClick={() =>
              onUpdateEdge(selectedEdge.id, {
                dashed: !selectedEdge.data?.dashed,
              })
            }
            className="w-full flex items-center justify-between p-3 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <span>Dashed: back or next cycle</span>
            <span
              className="w-9 h-5 rounded-full p-0.5 flex items-center transition-colors"
              style={{
                backgroundColor: selectedEdge.data?.dashed
                  ? 'var(--wc-primary)'
                  : 'var(--wc-border-strong)',
                justifyContent: selectedEdge.data?.dashed
                  ? 'flex-end'
                  : 'flex-start',
              }}
            >
              <span
                className="w-4 h-4 rounded-full"
                style={{ backgroundColor: 'var(--wc-card)' }}
              />
            </span>
          </button>

          <div className="space-y-2.5 pt-1">
            <div className="wc-tile-cream p-3 text-[13px] min-w-0">
              <div className="font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                From
              </div>
              <div className="font-medium mt-0.5 wc-wrap-anywhere">{getNodeLabel(selectedEdge.source)}</div>
            </div>
            <div className="wc-tile-cream p-3 text-[13px] min-w-0">
              <div className="font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                To
              </div>
              <div className="font-medium mt-0.5 wc-wrap-anywhere">{getNodeLabel(selectedEdge.target)}</div>
            </div>
          </div>
        </div>
      )}

      {/* WORKFLOW SUMMARY WHEN NOTHING SELECTED */}
      {!selectedNode && !selectedEdge && (
        <div className="space-y-4">
          <div className="min-w-0">
            <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              Workflow properties
            </div>
            <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">Source to Pay</h2>
            <p className="text-[13px] mt-1 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Norvik Technologies · {versionBadge}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="wc-tile-cream p-3.5 min-w-0">
              <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                Steps
              </div>
              <div className="font-display text-2xl font-medium tabular-nums">
                {
                  allNodes.filter(
                    (n) => n.data.kind !== 'start' && n.data.kind !== 'end'
                  ).length
                }
              </div>
            </div>
            <div className="wc-tile-cream p-3.5 min-w-0">
              <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                Arrows
              </div>
              <div className="font-display text-2xl font-medium tabular-nums">
                {allEdges.length}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
            <h3 className="font-display text-[20px] font-medium">Drag-and-drop gestures</h3>
            <ul className="space-y-2 text-[13px] leading-snug">
              <li className="wc-tile-cream p-3">
                Drag any component from the left palette into a stage band to auto-number it.
              </li>
              <li className="wc-tile-cream p-3">
                Move a step across stage bands to renumber it into that move.
              </li>
              <li className="wc-tile-cream p-3">
                Drag from a node&apos;s right handle to another node&apos;s left handle to connect.
              </li>
              <li className="wc-tile-cream p-3">
                Double-click an arrow label to edit it inline, or click to toggle dashed loops.
              </li>
              <li className="wc-tile-cream p-3">
                Drag-box or Shift-click to multi-select; press Delete to remove, Ctrl/Cmd+C &amp; V to copy/paste.
              </li>
            </ul>
          </div>
        </div>
      )}
    </aside>
  );
};
