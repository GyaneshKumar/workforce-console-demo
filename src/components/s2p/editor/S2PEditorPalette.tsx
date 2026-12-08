import React from 'react';
import { ArrowRight, Bot, GitFork, Square, UserCheck } from 'lucide-react';
import { S2PNodeKind } from '../../../data/s2pStageWorkflows';

interface S2PEditorPaletteProps {
  connectMode: boolean;
  onToggleConnectMode: () => void;
  onQuickAddNode: (kind: S2PNodeKind) => void;
}

export const S2PEditorPalette: React.FC<S2PEditorPaletteProps> = ({
  connectMode,
  onToggleConnectMode,
  onQuickAddNode,
}) => {
  const handleDragStart = (e: React.DragEvent<HTMLElement>, kind: S2PNodeKind) => {
    e.dataTransfer.setData('application/s2p-node-kind', kind);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const nodeItems: Array<{
    kind: S2PNodeKind;
    label: string;
    hint: string;
    preview: React.ReactNode;
  }> = [
    {
      kind: 'process',
      label: 'Process step',
      hint: 'Rounded rectangle · Person, digital employee, or system job',
      preview: (
        <span
          className="w-7 h-5 rounded-[6px] flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1.5px solid var(--wc-navy)',
          }}
        >
          <Square size={11} />
        </span>
      ),
    },
    {
      kind: 'decision',
      label: 'Decision',
      hint: 'Diamond with Yes and No outputs',
      preview: (
        <span className="w-7 h-6 flex items-center justify-center shrink-0">
          <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">
            <polygon
              points="12,1 23,10 12,19 1,10"
              style={{ fill: 'var(--wc-card)' }}
              stroke="var(--wc-ink)"
              strokeWidth="1.5"
            />
          </svg>
        </span>
      ),
    },
    {
      kind: 'approval',
      label: 'Approval',
      hint: 'Rectangle with person sign-off & escalation',
      preview: (
        <span
          className="w-7 h-5 rounded-[3px] flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1.5px solid var(--wc-navy)',
          }}
        >
          <UserCheck size={12} />
        </span>
      ),
    },
    {
      kind: 'invoke-digital',
      label: 'Invoke digital employee',
      hint: 'Process step with digital employee icon',
      preview: (
        <span
          className="w-7 h-5 rounded-[6px] flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '2px solid var(--wc-navy)',
          }}
        >
          <Bot size={12} />
        </span>
      ),
    },
  ];

  return (
    <aside
      aria-label="Workflow palette"
      data-tour="tour-s2p-editor-palette"
      className="w-full lg:w-[232px] shrink-0 p-3.5 space-y-3 border-b lg:border-b-0 lg:border-r"
      style={{
        backgroundColor: 'var(--wc-card)',
        borderColor: 'var(--wc-border)',
      }}
    >
      <div>
        <div className="text-[14px] font-medium" style={{ color: 'var(--wc-navy)' }}>
          Palette
        </div>
        <p className="text-[12px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
          Drag onto the canvas or click to add.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
        {nodeItems.map((item) => (
          <button
            key={item.kind}
            type="button"
            draggable
            onDragStart={(e) => handleDragStart(e, item.kind)}
            onClick={() => onQuickAddNode(item.kind)}
            className="w-full text-left p-2.5 wc-control cursor-grab active:cursor-grabbing transition-colors hover:bg-[var(--wc-hover)] flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--wc-card)',
              border: '1px solid var(--wc-border-strong)',
              color: 'var(--wc-navy)',
            }}
          >
            <span className="mt-0.5">{item.preview}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium leading-snug">
                {item.label}
              </span>
              <span
                className="block text-[11.5px] leading-snug mt-0.5"
                style={{ color: 'var(--wc-navy-muted)' }}
              >
                {item.hint}
              </span>
            </span>
          </button>
        ))}

        {/* Connector */}
        <button
          type="button"
          onClick={onToggleConnectMode}
          className="w-full text-left p-2.5 wc-control cursor-pointer transition-colors flex items-start gap-2.5"
          style={{
            backgroundColor: connectMode ? 'var(--wc-nav-active-bg)' : 'var(--wc-card)',
            border: connectMode
              ? '2px solid var(--wc-primary)'
              : '1px dashed var(--wc-border-dashed)',
            color: 'var(--wc-navy)',
          }}
        >
          <span
            className="w-7 h-5 rounded-[4px] flex items-center justify-center shrink-0 mt-0.5"
            style={{
              backgroundColor: 'var(--wc-card)',
              border: '1px solid var(--wc-border-strong)',
            }}
          >
            {connectMode ? <GitFork size={12} /> : <ArrowRight size={12} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium leading-snug">
              Connector {connectMode ? '(Active)' : ''}
            </span>
            <span
              className="block text-[11.5px] leading-snug mt-0.5"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              Drag from a box&apos;s output handle to another box&apos;s input handle to draw an arrow.
            </span>
          </span>
        </button>
      </div>
    </aside>
  );
};
