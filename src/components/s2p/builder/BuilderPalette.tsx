import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Cog,
  Flag,
  GitFork,
  Globe,
  Play,
  Plus,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  BuilderNodeKind,
  PALETTE_DIGITAL_ROLES,
  PALETTE_PERSON_ROLES,
  PALETTE_SYSTEM_JOBS,
} from '../../../data/s2pWorkflowGraph';

export interface PaletteDragPayload {
  kind: BuilderNodeKind;
  title: string;
  jobTitle: string;
  systemName?: string;
  requiresPicker?: boolean;
  gateAmount?: string;
  branchOutputs?: [string, string];
}

interface BuilderPaletteProps {
  onQuickAdd: (payload: PaletteDragPayload) => void;
}

export const BuilderPalette: React.FC<BuilderPaletteProps> = ({ onQuickAdd }) => {
  const [digitalOpen, setDigitalOpen] = useState(true);
  const [personOpen, setPersonOpen] = useState(true);
  const [systemOpen, setSystemOpen] = useState(true);
  const [customDigitalTitle, setCustomDigitalTitle] = useState('');
  const [addingCustomDigital, setAddingCustomDigital] = useState(false);

  const handleDragStart = (
    e: React.DragEvent<HTMLElement>,
    payload: PaletteDragPayload
  ) => {
    e.dataTransfer.setData('application/s2p-node', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside
      aria-label="Workflow components palette"
      className="w-full lg:w-[260px] shrink-0 max-h-48 lg:max-h-none lg:h-full overflow-y-auto p-4 space-y-4 border-b lg:border-b-0 lg:border-r"
      style={{
        backgroundColor: 'var(--wc-card)',
        borderColor: 'var(--wc-border)',
      }}
    >
      <div>
        <h2 className="font-display text-[20px] font-medium">Components</h2>
        <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
          Drag onto any stage band or click to place.
        </p>
      </div>

      {/* Group 1: Digital employee (2px navy outline) */}
      <div className="space-y-1.5">
        <div
          draggable
          onDragStart={(e) =>
            handleDragStart(e, {
              kind: 'digital',
              title: 'Digital employee step',
              jobTitle: PALETTE_DIGITAL_ROLES[0],
              requiresPicker: true,
            })
          }
          className="p-2.5 wc-control cursor-grab active:cursor-grabbing"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '2px solid var(--wc-navy)',
          }}
        >
          <button
            type="button"
            onClick={() => setDigitalOpen((p) => !p)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[15px] font-medium">
              <Bot size={17} />
              <span>Digital employee</span>
            </span>
            {digitalOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          <p className="text-[13px] mt-1" style={{ color: 'var(--wc-navy-muted)' }}>
            Automated step with bounded authority. Pick a job title:
          </p>
        </div>

        {digitalOpen && (
          <div className="pl-2 space-y-1">
            {PALETTE_DIGITAL_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                draggable
                onDragStart={(e) =>
                  handleDragStart(e, {
                    kind: 'digital',
                    title: `${role} task`,
                    jobTitle: role,
                  })
                }
                onClick={() =>
                  onQuickAdd({
                    kind: 'digital',
                    title: `${role} task`,
                    jobTitle: role,
                  })
                }
                className="w-full text-left px-2.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-grab"
              >
                {role}
              </button>
            ))}

            {!addingCustomDigital ? (
              <button
                type="button"
                onClick={() => setAddingCustomDigital(true)}
                className="w-full inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-medium wc-control cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  border: '1px dashed var(--wc-border-dashed)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                <Plus size={15} />
                <span>New digital employee...</span>
              </button>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = customDigitalTitle.trim();
                  if (!title) return;
                  onQuickAdd({
                    kind: 'digital',
                    title: `${title} step`,
                    jobTitle: title,
                  });
                  setCustomDigitalTitle('');
                  setAddingCustomDigital(false);
                }}
                className="space-y-1.5 p-2 wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={customDigitalTitle}
                  onChange={(e) => setCustomDigitalTitle(e.target.value)}
                  placeholder="Job title (e.g. Tax analyst)"
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    className="flex-1 py-1 text-[13px] font-medium wc-btn-primary cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingCustomDigital(false)}
                    className="px-2.5 py-1 text-[13px] wc-btn-outline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Group 2: Person (1px navy outline) */}
      <div className="space-y-1.5">
        <div
          draggable
          onDragStart={(e) =>
            handleDragStart(e, {
              kind: 'person',
              title: 'Person decision',
              jobTitle: PALETTE_PERSON_ROLES[0],
              requiresPicker: true,
            })
          }
          className="p-2.5 wc-control cursor-grab active:cursor-grabbing"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-navy)',
          }}
        >
          <button
            type="button"
            onClick={() => setPersonOpen((p) => !p)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[15px] font-medium">
              <User size={17} />
              <span>Person</span>
            </span>
            {personOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          <p className="text-[13px] mt-1" style={{ color: 'var(--wc-navy-muted)' }}>
            Human judgment, sign-off, or receipt check.
          </p>
        </div>

        {personOpen && (
          <div className="pl-2 space-y-1">
            {PALETTE_PERSON_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                draggable
                onDragStart={(e) =>
                  handleDragStart(e, {
                    kind: 'person',
                    title: `${role} review`,
                    jobTitle: role,
                  })
                }
                onClick={() =>
                  onQuickAdd({
                    kind: 'person',
                    title: `${role} review`,
                    jobTitle: role,
                  })
                }
                className="w-full text-left px-2.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-grab"
              >
                {role}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Group 3: System job (muted outline + Cog) & External (dashed muted outline) */}
      <div className="space-y-2">
        <div
          draggable
          onDragStart={(e) =>
            handleDragStart(e, {
              kind: 'system',
              title: 'System sync',
              jobTitle: 'System job',
              systemName: 'ERP',
              requiresPicker: true,
            })
          }
          className="p-2.5 wc-control cursor-grab"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-border-strong)',
          }}
        >
          <button
            type="button"
            onClick={() => setSystemOpen((p) => !p)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[15px] font-medium">
              <Cog size={17} />
              <span>System job</span>
            </span>
            {systemOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          <p className="text-[13px] mt-1" style={{ color: 'var(--wc-navy-muted)' }}>
            Automated ERP, e-sign, portal, or bank sync.
          </p>
        </div>

        {systemOpen && (
          <div className="pl-2 grid grid-cols-2 gap-1">
            {PALETTE_SYSTEM_JOBS.map((sys) => (
              <button
                key={sys.label}
                type="button"
                draggable
                onDragStart={(e) =>
                  handleDragStart(e, {
                    kind: 'system',
                    title: `${sys.label} sync`,
                    jobTitle: 'System job',
                    systemName: sys.label,
                  })
                }
                onClick={() =>
                  onQuickAdd({
                    kind: 'system',
                    title: `${sys.label} sync`,
                    jobTitle: 'System job',
                    systemName: sys.label,
                  })
                }
                className="text-left px-2.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-grab"
              >
                {sys.label}
              </button>
            ))}
          </div>
        )}

        {/* External party */}
        <button
          type="button"
          draggable
          onDragStart={(e) =>
            handleDragStart(e, {
              kind: 'external',
              title: 'Supplier submission',
              jobTitle: 'Supplier',
              systemName: 'Supplier Portal',
            })
          }
          onClick={() =>
            onQuickAdd({
              kind: 'external',
              title: 'Supplier submission',
              jobTitle: 'Supplier',
              systemName: 'Supplier Portal',
            })
          }
          className="w-full text-left p-2.5 wc-control cursor-grab"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1.5px dashed var(--wc-border-dashed)',
          }}
        >
          <div className="flex items-center gap-2 text-[15px] font-medium">
            <Globe size={17} />
            <span>External party (Supplier)</span>
          </div>
          <p className="text-[13px] mt-1" style={{ color: 'var(--wc-navy-muted)' }}>
            Supplier portal action outside Norvik.
          </p>
        </button>
      </div>

      {/* Group 4: Flow control (Approval gate, Condition, Start, End) */}
      <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
        <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
          Gates &amp; routing
        </div>

        <button
          type="button"
          draggable
          onDragStart={(e) =>
            handleDragStart(e, {
              kind: 'approval-gate',
              title: 'Approval gate',
              jobTitle: 'Approver',
              gateAmount: '$5,000 illustrative',
            })
          }
          onClick={() =>
            onQuickAdd({
              kind: 'approval-gate',
              title: 'Approval gate',
              jobTitle: 'Approver',
              gateAmount: '$5,000 illustrative',
            })
          }
          className="w-full text-left p-2.5 wc-control cursor-grab"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-navy)',
          }}
        >
          <div className="flex items-center gap-2 text-[15px] font-medium">
            <ShieldCheck size={17} />
            <span>Approval gate</span>
          </div>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
            Decision with limit: decides above [amount].
          </p>
        </button>

        <button
          type="button"
          draggable
          onDragStart={(e) =>
            handleDragStart(e, {
              kind: 'condition',
              title: 'Tolerance check',
              jobTitle: 'Condition branch',
              branchOutputs: ['within tolerance', 'outside tolerance'],
            })
          }
          onClick={() =>
            onQuickAdd({
              kind: 'condition',
              title: 'Tolerance check',
              jobTitle: 'Condition branch',
              branchOutputs: ['within tolerance', 'outside tolerance'],
            })
          }
          className="w-full text-left p-2.5 wc-control cursor-grab"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-navy)',
          }}
        >
          <div className="flex items-center gap-2 text-[15px] font-medium">
            <GitFork size={17} />
            <span>Condition</span>
          </div>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
            Branch with two labelled outputs.
          </p>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            draggable
            onDragStart={(e) =>
              handleDragStart(e, {
                kind: 'start',
                title: 'Start',
                jobTitle: 'Workflow trigger',
              })
            }
            onClick={() =>
              onQuickAdd({
                kind: 'start',
                title: 'Start',
                jobTitle: 'Workflow trigger',
              })
            }
            className="text-left p-2.5 wc-control cursor-grab"
            style={{
              backgroundColor: 'var(--wc-card)',
              border: '1px solid var(--wc-navy)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[14px] font-medium">
              <Play size={16} />
              <span>Start</span>
            </div>
          </button>

          <button
            type="button"
            draggable
            onDragStart={(e) =>
              handleDragStart(e, {
                kind: 'end',
                title: 'End',
                jobTitle: 'Cycle complete',
              })
            }
            onClick={() =>
              onQuickAdd({
                kind: 'end',
                title: 'End',
                jobTitle: 'Cycle complete',
              })
            }
            className="text-left p-2.5 wc-control cursor-grab"
            style={{
              backgroundColor: 'var(--wc-card)',
              border: '1px solid var(--wc-navy)',
              color: 'var(--wc-navy)',
            }}
          >
            <div className="flex items-center gap-1.5 text-[14px] font-medium">
              <Flag size={16} />
              <span>End</span>
            </div>
          </button>
        </div>
      </div>
    </aside>
  );
};
