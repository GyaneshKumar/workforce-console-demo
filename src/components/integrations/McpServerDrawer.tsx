import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  AccessLevel,
  DigitalEmployeeRecord,
  McpLifecycleStatus,
  McpServerRecord,
} from '../../types/console';
import { AccessLevelPill, McpStatusBadge } from './IntegrationsShared';
import { useModalFocus } from '../useModalFocus';

interface McpServerDrawerProps {
  server: McpServerRecord | null;
  /** From can(person, 'integrations.manage'): may the person change this connector's status? */
  canManage: boolean;
  /** The reason from can() when the person may not; shown in place of the actions. */
  manageReason: string;
  employees: DigitalEmployeeRecord[];
  accessMatrix: Record<string, Record<string, AccessLevel>>;
  onClose: () => void;
  onLifecycleAction: (
    serverId: string,
    nextStatus: McpLifecycleStatus,
    actionLabel: string,
    reason: string
  ) => void;
  /** K9: the open proposal for this connector, if one waits for its approver. */
  openProposal: string | null;
}

type DrawerTab = 'Overview' | 'Tools' | 'Access' | 'Approval history';

export const McpServerDrawer: React.FC<McpServerDrawerProps> = ({
  server,
  canManage,
  manageReason,
  employees,
  accessMatrix,
  onClose,
  onLifecycleAction,
  openProposal,
}) => {
  const [tab, setTab] = useState<DrawerTab>('Overview');
  const [pendingAction, setPendingAction] = useState<{
    nextStatus: McpLifecycleStatus;
    label: string;
  } | null>(null);
  const [reason, setReason] = useState('');

  // Escape closes the drawer, like every other dialog.
  const open = Boolean(server);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(server));

  if (!server) return null;

  const confirmAction = () => {
    if (!pendingAction || !reason.trim()) return;
    onLifecycleAction(server.id, pendingAction.nextStatus, pendingAction.label, reason.trim());
    setPendingAction(null);
    setReason('');
    setTab('Approval history');
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${server.name} details`}
    >
      <div
        className="fixed inset-0"
        style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
        onClick={onClose}
      />

      <aside
        className="relative z-10 w-full max-w-xl h-full overflow-y-auto p-4 sm:p-6 flex flex-col gap-5"
        style={{
          backgroundColor: 'var(--wc-card)',
          borderLeft: '1px solid var(--wc-border-strong)',
          boxShadow: 'var(--wc-shadow-drawer)',
        }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[24px] font-medium leading-tight">{server.name}</h2>
              <McpStatusBadge status={server.status} />
            </div>
            <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              {server.ownerTeam} · {server.transport} · {server.version}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close connector drawer"
            className="p-2 wc-btn-outline cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div
          className="inline-flex flex-wrap p-1 wc-control gap-1 self-start max-w-full"
          style={{ border: '1px solid var(--wc-border)' }}
        >
          {(['Overview', 'Tools', 'Access', 'Approval history'] as DrawerTab[]).map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className="px-3 py-1.5 text-[13px] font-medium wc-control cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                  color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                }}
              >
                {t}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 space-y-4 min-w-0">
          {tab === 'Overview' && (
            <div className="space-y-4 text-[14px]">
              <div className="p-4 wc-control space-y-2 min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
                <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Purpose
                </div>
                <p className="text-[15px] leading-relaxed wc-wrap-anywhere">{server.purpose}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 wc-control min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Endpoint
                  </div>
                  <div className="text-[13px] font-medium wc-wrap-anywhere mt-0.5">{server.endpoint}</div>
                </div>
                <div className="p-3.5 wc-control" style={{ border: '1px solid var(--wc-border)' }}>
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Data classification
                  </div>
                  <div className="text-[14px] font-medium mt-0.5">{server.dataClassification}</div>
                </div>
                <div className="p-3.5 wc-control" style={{ border: '1px solid var(--wc-border)' }}>
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Personal data
                  </div>
                  <div className="text-[14px] font-medium mt-0.5">
                    {server.personalData ? 'Yes (controlled)' : 'No'}
                  </div>
                </div>
                <div className="p-3.5 wc-control" style={{ border: '1px solid var(--wc-border)' }}>
                  <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Segregation check
                  </div>
                  <div className="text-[14px] font-medium mt-0.5">
                    {server.sodChecked ? 'Verified' : 'Pending'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'Tools' && (
            <div className="space-y-3">
              {server.tools.map((tool) => (
                <div
                  key={tool.id}
                  className="p-4 wc-control space-y-1.5"
                  style={{ border: '1px solid var(--wc-border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14px] font-medium min-w-0">{tool.name}</span>
                    {tool.mode === 'write' ? (
                      <span className="wc-badge shrink-0">
                        <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                        <span>write</span>
                      </span>
                    ) : (
                      <span className="wc-badge-data shrink-0">read</span>
                    )}
                  </div>
                  <p className="text-[14px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {tool.description}
                  </p>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    Risk note: {tool.riskNote}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'Access' && (
            <div className="space-y-2.5">
              <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                Current digital employee access levels on this connector:
              </div>
              {employees.map((emp) => {
                const level = accessMatrix[emp.id]?.[server.id] ?? 'None';
                return (
                  <div
                    key={emp.id}
                    className="p-3.5 wc-control flex items-center justify-between gap-3"
                    style={{ border: '1px solid var(--wc-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium wc-wrap-anywhere">{emp.name}</div>
                      <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        {emp.role} · {emp.department}
                      </div>
                    </div>
                    <AccessLevelPill level={level} />
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'Approval history' && (
            <div className="space-y-2.5">
              {server.approvalHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 wc-control space-y-1"
                  style={{ border: '1px solid var(--wc-border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span className="font-medium wc-wrap-anywhere">{item.action}</span>
                    <span style={{ color: 'var(--wc-navy-muted)' }}>{item.timestamp}</span>
                  </div>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    By {item.actor}
                  </div>
                  <div className="text-[14px] wc-wrap-anywhere">{item.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lifecycle actions: integrations.manage only (access spec section 8, K3) */}
        {!canManage && manageReason && (
          <p
            className="pt-4 text-[13px] wc-wrap-anywhere"
            style={{ borderTop: '1px solid var(--wc-border)', color: 'var(--wc-navy-muted)' }}
          >
            {manageReason}
          </p>
        )}
        {canManage && (
          <div className="pt-4 space-y-3" style={{ borderTop: '1px solid var(--wc-border)' }}>
            <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              Lifecycle actions
            </div>
            <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              Each action is a proposal. It takes effect only when the owner of the role this connector serves approves it.
            </p>

            {openProposal ? (
              <p role="status" className="text-[13.5px] wc-wrap-anywhere">
                {openProposal}
              </p>
            ) : pendingAction ? (
              <div
                className="p-4 wc-control space-y-3"
                style={{
                  backgroundColor: 'var(--wc-surface-subtle)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              >
                <div className="text-[14px] font-medium wc-wrap-anywhere">
                  Propose: {pendingAction.label.toLowerCase()} “{server.name}”. A one-line reason is required.
                </div>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter reason for audit log and approval history..."
                  className="w-full px-3 py-2 text-[13px] wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAction(null);
                      setReason('');
                    }}
                    className="px-3.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!reason.trim()}
                    onClick={confirmAction}
                    className="px-4 py-1.5 text-[13px] font-medium wc-btn-primary cursor-pointer disabled:opacity-45"
                  >
                    Propose {pendingAction.label.toLowerCase()}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPendingAction({ nextStatus: 'Approved', label: 'Approve' })}
                  className="px-3.5 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction({ nextStatus: 'In review', label: 'Send back' })}
                  className="px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
                >
                  Send back
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction({ nextStatus: 'Disabled', label: 'Disable' })}
                  className="px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
                >
                  Disable
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction({ nextStatus: 'Deprecated', label: 'Deprecate' })}
                  className="px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
                >
                  Deprecate
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
