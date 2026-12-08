import React, { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import {
  Department,
  McpDataClassification,
  McpServerRecord,
  McpToolItem,
  McpTransport,
  ProcessScope,
} from '../../types/console';

interface RegisterMcpModalProps {
  open: boolean;
  currentUserName: string;
  onClose: () => void;
  onSubmit: (server: McpServerRecord) => void;
}

const STEPS = ['Basics', 'Tools', 'Data and risk', 'Review'] as const;

export const RegisterMcpModal: React.FC<RegisterMcpModalProps> = ({
  open,
  currentUserName,
  onClose,
  onSubmit,
}) => {
  const [step, setStep] = useState<number>(0);

  // Step 1: Basics
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [ownerTeam, setOwnerTeam] = useState('Procurement Systems');
  const [transport, setTransport] = useState<McpTransport>('remote');
  const [endpoint, setEndpoint] = useState('https://connectors.internal/');
  const [process, setProcess] = useState<ProcessScope>('source-to-pay');
  const [department, setDepartment] = useState<Department>('Procurement');

  // Step 2: Tools
  const [tools, setTools] = useState<McpToolItem[]>([
    {
      id: 'new-t-1',
      name: 'lookup_record',
      mode: 'read',
      description: 'Reads verified record metadata from target system.',
      riskNote: 'Read-only check; no state mutation.',
    },
  ]);
  const [newToolName, setNewToolName] = useState('');
  const [newToolMode, setNewToolMode] = useState<'read' | 'write'>('read');
  const [newToolDesc, setNewToolDesc] = useState('');
  const [newToolRisk, setNewToolRisk] = useState('');

  // Step 3: Data & Risk
  const [dataClassification, setDataClassification] = useState<McpDataClassification>('Internal');
  const [personalData, setPersonalData] = useState<boolean>(false);
  const [sodChecked, setSodChecked] = useState<boolean>(true);
  const [sodNote, setSodNote] = useState<string>(
    'Confirmed no conflicting proposal and release permissions.'
  );

  if (!open) return null;

  const canProceedBasics = name.trim().length > 1 && purpose.trim().length > 4 && endpoint.trim().length > 3;
  const canProceedTools = tools.length > 0;
  const canProceedRisk = sodChecked;

  const handleAddTool = () => {
    if (!newToolName.trim()) return;
    setTools((prev) => [
      ...prev,
      {
        id: `new-t-${Date.now()}`,
        name: newToolName.trim().toLowerCase().replace(/\s+/g, '_'),
        mode: newToolMode,
        description: newToolDesc.trim() || 'Discovered tool endpoint',
        riskNote:
          newToolRisk.trim() ||
          (newToolMode === 'write'
            ? 'Requires human or supervisor guardrail before commit.'
            : 'Read-only lookup.'),
      },
    ]);
    setNewToolName('');
    setNewToolDesc('');
    setNewToolRisk('');
  };

  const handleSubmit = () => {
    const cleanName = name.trim().toLowerCase().replace(/\s+/g, '-');
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const record: McpServerRecord = {
      id: `mcp-${cleanName}-${Date.now()}`,
      name: cleanName,
      purpose: purpose.trim(),
      ownerTeam: ownerTeam.trim(),
      transport,
      endpoint: endpoint.trim(),
      tools,
      dataClassification,
      personalData,
      sodChecked,
      status: 'Proposed',
      version: 'v0.1.0',
      lastUsed: 'Never',
      process,
      department,
      approvalHistory: [
        {
          id: `ah-${Date.now()}`,
          action: 'Proposed',
          actor: currentUserName,
          reason: `Registered via wizard. SoD check: ${sodNote}`,
          timestamp: `Today · ${nowTime}`,
        },
      ],
      uptimeSeries: [0, 0, 0, 0, 0, 0, 0],
      errorRate: '—',
      callsToday: 0,
      lastError: 'Pending approval',
    };
    onSubmit(record);
    // Reset form
    setStep(0);
    setName('');
    setPurpose('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Register native connector"
    >
      <div
        className="fixed inset-0"
        style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-2xl wc-card p-4 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--wc-card)', boxShadow: 'var(--wc-shadow-hover)' }}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">Register native connector</h2>
            <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              New connectors land in Proposed status until an admin reviews and approves them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration wizard"
            className="p-1.5 wc-btn-outline cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stepper Indicator */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((label, idx) => {
            const active = idx === step;
            const done = idx < step;
            return (
              <div
                key={label}
                className="px-3 py-2 wc-control text-[13px] flex items-center gap-2 min-w-0"
                style={{
                  backgroundColor: active ? 'var(--wc-surface-subtle)' : 'transparent',
                  border: active
                    ? '1.5px solid var(--wc-primary)'
                    : '1px solid var(--wc-border)',
                  color: active || done ? 'var(--wc-navy)' : 'var(--wc-navy-muted)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                <span className="tabular-nums shrink-0">
                  {done ? <Check size={14} /> : `${idx + 1}.`}
                </span>
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>

        {/* Step 1: Basics */}
        {step === 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Connector name
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. contract-archive"
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Owner team
                </span>
                <input
                  type="text"
                  value={ownerTeam}
                  onChange={(e) => setOwnerTeam(e.target.value)}
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Purpose
              </span>
              <textarea
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Describe what digital employees may read or propose with this connector."
                className="w-full px-3 py-2 text-[14px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Transport
                </span>
                <select
                  value={transport}
                  onChange={(e) => setTransport(e.target.value as McpTransport)}
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                >
                  <option value="remote">remote</option>
                  <option value="local">local</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Endpoint
                </span>
                <input
                  type="text"
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Process scope
                </span>
                <select
                  value={process}
                  onChange={(e) => setProcess(e.target.value as ProcessScope)}
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                >
                  <option value="source-to-pay">Source to Pay</option>
                  <option value="inventory">Inventory</option>
                  <option value="trade-compliance">Trade compliance</option>
                  <option value="all">All processes</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Department
                </span>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as Department)}
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                >
                  <option value="Procurement">Procurement</option>
                  <option value="Finance">Finance</option>
                  <option value="Trade compliance">Trade compliance</option>
                  <option value="Operations">Operations</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Step 2: Tools */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              {tools.map((tool) => (
                <div
                  key={tool.id}
                  className="p-3.5 wc-control flex flex-wrap items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border)',
                  }}
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="text-[14px] font-medium wc-wrap-anywhere">{tool.name}</div>
                    <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      {tool.description} · Risk: {tool.riskNote}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setTools((prev) =>
                          prev.map((t) =>
                            t.id === tool.id
                              ? { ...t, mode: t.mode === 'read' ? 'write' : 'read' }
                              : t
                          )
                        )
                      }
                      className="px-2.5 py-1 text-[13px] font-medium wc-btn-outline cursor-pointer"
                    >
                      {tool.mode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTools((prev) => prev.filter((t) => t.id !== tool.id))}
                      aria-label={`Remove ${tool.name}`}
                      className="p-1.5 wc-btn-outline cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div
              className="p-4 wc-control space-y-3"
              style={{
                backgroundColor: 'var(--wc-surface-subtle)',
                border: '1px solid var(--wc-border)',
              }}
            >
              <div className="text-[13px] font-medium">Add discovered tool</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newToolName}
                  onChange={(e) => setNewToolName(e.target.value)}
                  placeholder="tool_name"
                  className="px-3 py-2 text-[13px] wc-control min-w-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
                <select
                  value={newToolMode}
                  onChange={(e) => setNewToolMode(e.target.value as 'read' | 'write')}
                  className="px-3 py-2 text-[13px] wc-control min-w-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                >
                  <option value="read">read</option>
                  <option value="write">write</option>
                </select>
                <input
                  type="text"
                  value={newToolRisk}
                  onChange={(e) => setNewToolRisk(e.target.value)}
                  placeholder="Risk note"
                  className="px-3 py-2 text-[13px] wc-control min-w-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  value={newToolDesc}
                  onChange={(e) => setNewToolDesc(e.target.value)}
                  placeholder="Short description of what this tool does"
                  className="flex-1 min-w-0 px-3 py-2 text-[13px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddTool}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0"
                >
                  <Plus size={15} />
                  <span>Add tool</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Data and risk */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Data classification
                </span>
                <select
                  value={dataClassification}
                  onChange={(e) => setDataClassification(e.target.value as McpDataClassification)}
                  className="w-full px-3 py-2 text-[14px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                >
                  <option value="Public">Public</option>
                  <option value="Internal">Internal</option>
                  <option value="Confidential">Confidential</option>
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-[13px] font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Personal data processed
                </span>
                <div className="flex items-center gap-2 pt-1">
                  {[
                    { label: 'No', val: false },
                    { label: 'Yes', val: true },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setPersonalData(opt.val)}
                      className="px-4 py-2 text-[13px] font-medium wc-control cursor-pointer"
                      style={{
                        backgroundColor: personalData === opt.val ? 'var(--wc-primary)' : 'transparent',
                        color: personalData === opt.val ? 'var(--wc-card)' : 'var(--wc-navy)',
                        border: '1px solid var(--wc-border)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              className="p-4 wc-control space-y-2.5"
              style={{ border: '1px solid var(--wc-border)' }}
            >
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sodChecked}
                  onChange={(e) => setSodChecked(e.target.checked)}
                  className="mt-1"
                />
                <div>
                  <div className="text-[14px] font-medium">Segregation-of-duties check completed</div>
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Confirm this connector does not combine conflicting proposal and release or master-write privileges.
                  </div>
                </div>
              </label>
              <input
                type="text"
                value={sodNote}
                onChange={(e) => setSodNote(e.target.value)}
                className="w-full px-3 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </div>
          </div>
        )}

        {/* Step 4: Review */}
        {step === 3 && (
          <div className="space-y-3 text-[14px]">
            <div className="p-4 wc-control space-y-2" style={{ border: '1px solid var(--wc-border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[15px] wc-wrap-anywhere">{name.trim().toLowerCase().replace(/\s+/g, '-')}</span>
                <span className="wc-badge-data">
                  Status on submit: Proposed
                </span>
              </div>
              <p className="wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>{purpose}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13px] pt-1">
                <div className="wc-wrap-anywhere">Owner team: <span className="font-medium">{ownerTeam}</span></div>
                <div className="wc-wrap-anywhere">Transport: <span className="font-medium">{transport}</span></div>
                <div className="break-all">Endpoint: <span className="font-medium">{endpoint}</span></div>
                <div className="wc-wrap-anywhere">Department: <span className="font-medium">{department}</span></div>
                <div className="wc-wrap-anywhere">Classification: <span className="font-medium">{dataClassification}</span></div>
                <div className="wc-wrap-anywhere">Personal data: <span className="font-medium">{personalData ? 'Yes' : 'No'}</span></div>
              </div>
            </div>

            <div className="p-4 wc-control space-y-1.5" style={{ border: '1px solid var(--wc-border)' }}>
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Discovered tools ({tools.length})
              </div>
              {tools.map((t) => (
                <div key={t.id} className="text-[13px] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium wc-wrap-anywhere">{t.name}</span>
                  <span className="wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>{t.mode} · {t.riskNote}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stepper Footer */}
        <div
          className="pt-4 flex items-center justify-between gap-3"
          style={{ borderTop: '1px solid var(--wc-border)' }}
        >
          <button
            type="button"
            onClick={() => (step === 0 ? onClose() : setStep((s) => s - 1))}
            className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={
                (step === 0 && !canProceedBasics) ||
                (step === 1 && !canProceedTools) ||
                (step === 2 && !canProceedRisk)
              }
              onClick={() => setStep((s) => s + 1)}
              className="px-5 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer disabled:opacity-45"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer"
            >
              Submit for approval
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
