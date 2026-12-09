import React, { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { DIGITAL_EMPLOYEES_ROSTER } from '../../../data/employeeRoster';
import { PEOPLE } from '../../../data/mockData';
import {
  DecisionField,
  DecisionOperator,
  S2PPerformedBy,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
} from '../../../data/s2pStageWorkflows';
import { objectKindName } from '../../../data/flowObjects';
import { NotEnabledBand, ObjectFields } from '../flowEditor/ObjectFields';

const CONNECTOR_ROUTINGS: { id: 'curved' | 'right-angled' | 'straight'; label: string }[] = [
  { id: 'curved', label: 'Curved' },
  { id: 'right-angled', label: 'Right-angled' },
  { id: 'straight', label: 'Straight' },
];

interface S2PEditorPropertiesProps {
  stage: S2PStageWorkflow;
  selectedNode: S2PStageNode | null;
  selectedConnector: S2PStageConnector | null;
  selectedNodeErrors: string[];
  /** Boxes and connectors selected on the canvas; several show "4 objects selected". */
  selectedCount?: number;
  /** Shown for a multiple selection: the editor's align and arrange actions (SelectionProperties). */
  multiSelection?: React.ReactNode;
  tourTargetId?: string;
  onUpdateNode: (nodeId: string, patch: Partial<S2PStageNode>) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpdateConnector: (connectorId: string, patch: Partial<S2PStageConnector>) => void;
  onDeleteConnector: (connectorId: string) => void;
}

const DECISION_FIELDS: DecisionField[] = [
  'Invoice amount',
  'Variance %',
  'Duty variance $',
  'Supplier risk score',
  'Country of origin',
  'Bank verified',
];

const DECISION_OPERATORS: DecisionOperator[] = ['>', '>=', '<', '<=', '=', '!=', 'contains'];

const INVOKE_ACTIONS = [
  'Run three-way match',
  'Screen supplier',
  'Raise a duty difference',
  'Run onboarding compliance checks',
  'Onboard supplier with payment block',
  'Validate requisition budget',
  'Stage payment batch',
];

const PERSON_ROLES = [
  'AP lead',
  'Controller',
  'CFO',
  'Trade compliance lead',
  'Supplier master lead',
  'Procurement operations lead',
  'Category manager',
  'Requester',
];

const SYSTEM_JOBS = ['Norvik ERP', 'Bank Sync', 'e-sign', 'Supplier Portal', 'System job'];

export const S2PEditorProperties: React.FC<S2PEditorPropertiesProps> = ({
  stage,
  selectedNode,
  selectedConnector,
  selectedNodeErrors,
  selectedCount = 0,
  multiSelection,
  tourTargetId,
  onUpdateNode,
  onDeleteNode,
  onUpdateConnector,
  onDeleteConnector,
}) => {
  const asideRef = useRef<HTMLElement | null>(null);
  const approvalSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (tourTargetId === 'tour-s2p-approval-props' && approvalSectionRef.current) {
      approvalSectionRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (tourTargetId === 'tour-s2p-decision-props' && asideRef.current) {
      asideRef.current.scrollTop = asideRef.current.scrollHeight;
    }
  }, [tourTargetId, selectedNode?.id]);

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--wc-card)',
    border: '1px solid var(--wc-border-strong)',
    color: 'var(--wc-navy)',
  };

  const getNodeName = (id: string) => {
    const found = stage.nodes.find((n) => n.id === id);
    return found ? `${found.code} ${found.title}` : id;
  };

  const directoryNames = PEOPLE.map((p) => p.name);
  const digitalNames = DIGITAL_EMPLOYEES_ROSTER.map((d) => d.title);

  return (
    <aside
      ref={asideRef}
      aria-label="Node and connector properties"
      className="w-full px-4 pb-4 space-y-4"
      style={{ backgroundColor: 'var(--wc-card)' }}
    >
      {/* NODE SELECTED */}
      {selectedNode && (
        <div className="space-y-3.5">
          <div
            className="flex items-start justify-between gap-2 pb-2.5"
            style={{ borderBottom: '1px solid var(--wc-border)' }}
          >
            <div className="min-w-0">
              <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                {selectedNode.objectKind
                  ? objectKindName(selectedNode.objectKind)
                  : selectedNode.nodeKind === 'process'
                  ? 'Process step'
                  : selectedNode.nodeKind === 'decision'
                    ? 'Decision'
                    : selectedNode.nodeKind === 'approval'
                      ? 'Approval'
                      : 'Invoke digital employee'}
                {selectedNode.code ? ` · ${selectedNode.code}` : ''}
              </div>
              <h3 className="font-display text-[17px] font-medium leading-snug wc-wrap-anywhere">
                {selectedNode.title || 'Untitled step'}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => onDeleteNode(selectedNode.id)}
              title="Delete selected node"
              aria-label="Delete selected node"
              className="p-2 wc-btn-outline cursor-pointer shrink-0"
            >
              <Trash2 size={15} />
            </button>
          </div>

          {selectedNodeErrors.length > 0 && (
            <div
              className="p-2.5 text-[12px] space-y-1 wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px solid var(--wc-brick)',
                color: 'var(--wc-navy)',
              }}
            >
              {selectedNodeErrors.map((err) => (
                <div key={err} className="flex items-center gap-1.5 font-medium">
                  <span className="wc-dot wc-dot-brick shrink-0" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          <NotEnabledBand node={selectedNode} stage={stage} onUpdateNode={onUpdateNode} />

          {/* Common fields for ALL nodes: name, short description, owner, SLA */}
          <label className="block space-y-1 text-[12.5px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Name
            </span>
            <input
              type="text"
              value={selectedNode.title}
              onChange={(e) => onUpdateNode(selectedNode.id, { title: e.target.value })}
              className="w-full px-2.5 py-1.5 text-[13px] wc-control"
              style={inputStyle}
            />
          </label>

          <label className="block space-y-1 text-[12.5px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Short description
            </span>
            <textarea
              rows={2}
              value={selectedNode.description}
              onChange={(e) => onUpdateNode(selectedNode.id, { description: e.target.value })}
              className="w-full px-2.5 py-1.5 text-[13px] wc-control resize-none"
              style={inputStyle}
            />
          </label>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(selectedNode.compact)}
            onClick={() => onUpdateNode(selectedNode.id, { compact: !selectedNode.compact })}
            className="w-full flex items-center justify-between p-2.5 text-[12.5px] font-medium wc-btn-outline cursor-pointer"
          >
            <span>Compact</span>
            <span className="sr-only">{selectedNode.compact ? 'On: the box shows its title only' : 'Off'}</span>
            <span
              aria-hidden="true"
              className="w-9 h-5 rounded-full p-0.5 flex items-center transition-colors"
              style={{
                backgroundColor: selectedNode.compact ? 'var(--wc-primary)' : 'var(--wc-border-strong)',
                justifyContent: selectedNode.compact ? 'flex-end' : 'flex-start',
              }}
            >
              <span className="w-4 h-4 rounded-full" style={{ backgroundColor: 'var(--wc-card)' }} />
            </span>
          </button>

          {/* A box made from the "Objects" list asks for its own fields (Rohan 15.1); older boxes keep theirs. */}
          {selectedNode.objectKind && <ObjectFields node={selectedNode} stage={stage} onUpdateNode={onUpdateNode} />}

          {!selectedNode.objectKind && (
          <div className="grid grid-cols-3 gap-2">
            <label className="col-span-2 block space-y-1 text-[12.5px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Owner
              </span>
              <select
                value={selectedNode.owner}
                onChange={(e) => onUpdateNode(selectedNode.id, { owner: e.target.value })}
                className="w-full px-2 py-1.5 text-[13px] wc-control"
                style={inputStyle}
              >
                {!directoryNames.includes(selectedNode.owner) && selectedNode.owner && (
                  <option value={selectedNode.owner}>{selectedNode.owner}</option>
                )}
                {PEOPLE.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-[12.5px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                SLA (hrs)
              </span>
              <input
                type="number"
                min={1}
                value={selectedNode.slaHours}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    slaHours: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full px-2 py-1.5 text-[13px] tabular-nums wc-control"
                style={inputStyle}
              />
            </label>
          </div>
          )}

          {/* PROCESS STEP SPECIFIC */}
          {!selectedNode.objectKind && selectedNode.nodeKind === 'process' && (
            <div
              className="pt-2.5 space-y-3"
              style={{ borderTop: '1px solid var(--wc-border)' }}
            >
              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Performed by
                </span>
                <select
                  value={selectedNode.performedBy ?? 'Person'}
                  onChange={(e) => {
                    const nextType = e.target.value as S2PPerformedBy;
                    const defaultPerformer =
                      nextType === 'Digital employee'
                        ? digitalNames[0] ?? 'Buying assistant'
                        : nextType === 'System job'
                          ? 'System job'
                          : nextType === 'External'
                            ? 'Supplier'
                            : directoryNames[0] ?? 'Owen Carter';
                    onUpdateNode(selectedNode.id, {
                      performedBy: nextType,
                      performerName: defaultPerformer,
                    });
                  }}
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                >
                  <option value="Person">Person</option>
                  <option value="Digital employee">Digital employee</option>
                  <option value="System job">System job</option>
                  {selectedNode.performedBy === 'External' && (
                    <option value="External">External party</option>
                  )}
                </select>
              </label>

              {(selectedNode.performedBy ?? 'Person') === 'Person' && (
                <label className="block space-y-1 text-[12.5px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    Person or role
                  </span>
                  <select
                    value={selectedNode.performerName ?? ''}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { performerName: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                    style={inputStyle}
                  >
                    {selectedNode.performerName &&
                      !directoryNames.includes(selectedNode.performerName) &&
                      !PERSON_ROLES.includes(selectedNode.performerName) && (
                        <option value={selectedNode.performerName}>
                          {selectedNode.performerName}
                        </option>
                      )}
                    <optgroup label="People in the directory">
                      {PEOPLE.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name} ({p.role})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Roles">
                      {PERSON_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
              )}

              {selectedNode.performedBy === 'Digital employee' && (
                <label className="block space-y-1 text-[12.5px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    Digital employee (Directory)
                  </span>
                  <select
                    value={selectedNode.performerName ?? ''}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { performerName: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                    style={inputStyle}
                  >
                    {selectedNode.performerName &&
                      !digitalNames.includes(selectedNode.performerName) && (
                        <option value={selectedNode.performerName}>
                          {selectedNode.performerName}
                        </option>
                      )}
                    {DIGITAL_EMPLOYEES_ROSTER.map((emp) => (
                      <option key={emp.id} value={emp.title}>
                        {emp.title} ({emp.state})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {selectedNode.performedBy === 'System job' && (
                <label className="block space-y-1 text-[12.5px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    System job
                  </span>
                  <select
                    value={selectedNode.performerName ?? 'System job'}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { performerName: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                    style={inputStyle}
                  >
                    {SYSTEM_JOBS.map((sys) => (
                      <option key={sys} value={sys}>
                        {sys}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {/* INVOKE DIGITAL EMPLOYEE SPECIFIC */}
          {!selectedNode.objectKind && selectedNode.nodeKind === 'invoke-digital' && (
            <div
              className="pt-2.5 space-y-3"
              style={{ borderTop: '1px solid var(--wc-border)' }}
            >
              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Digital employee
                </span>
                <select
                  value={selectedNode.digitalEmployee ?? ''}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      digitalEmployee: e.target.value,
                      performerName: e.target.value,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                >
                  {selectedNode.digitalEmployee &&
                    !digitalNames.includes(selectedNode.digitalEmployee) && (
                      <option value={selectedNode.digitalEmployee}>
                        {selectedNode.digitalEmployee}
                      </option>
                    )}
                  {DIGITAL_EMPLOYEES_ROSTER.map((emp) => (
                    <option key={emp.id} value={emp.title}>
                      {emp.title} ({emp.state})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Action
                </span>
                <input
                  type="text"
                  list="s2p-invoke-actions"
                  value={selectedNode.action ?? ''}
                  onChange={(e) => onUpdateNode(selectedNode.id, { action: e.target.value })}
                  placeholder="e.g. Run three-way match"
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                />
                <datalist id="s2p-invoke-actions">
                  {INVOKE_ACTIONS.map((act) => (
                    <option key={act} value={act} />
                  ))}
                </datalist>
              </label>

              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  On failure
                </span>
                <textarea
                  rows={2}
                  value={selectedNode.onFailure ?? ''}
                  onChange={(e) => onUpdateNode(selectedNode.id, { onFailure: e.target.value })}
                  placeholder="e.g. Hold payment and route to AP lead"
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control resize-none"
                  style={inputStyle}
                />
              </label>
            </div>
          )}

          {/* DECISION SPECIFIC */}
          {!selectedNode.objectKind && selectedNode.nodeKind === 'decision' && (
            <div
              className="pt-2.5 space-y-3"
              style={{ borderTop: '1px solid var(--wc-border)' }}
            >
              <div className="text-[12.5px] font-medium" style={{ color: 'var(--wc-navy)' }}>
                Condition builder
              </div>

              <div className="space-y-2 p-2.5 wc-tile-cream">
                <label className="block space-y-1 text-[12px]">
                  <span style={{ color: 'var(--wc-navy-muted)' }}>Field</span>
                  <select
                    value={selectedNode.condition?.field ?? 'Duty variance $'}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, {
                        condition: {
                          field: e.target.value as DecisionField,
                          operator: selectedNode.condition?.operator ?? '>',
                          value: selectedNode.condition?.value ?? '25',
                          secondaryClause: selectedNode.condition?.secondaryClause,
                        },
                      })
                    }
                    className="w-full px-2 py-1.5 text-[12.5px] wc-control"
                    style={inputStyle}
                  >
                    {DECISION_FIELDS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-5 gap-1.5">
                  <label className="col-span-2 block space-y-1 text-[12px]">
                    <span style={{ color: 'var(--wc-navy-muted)' }}>Operator</span>
                    <select
                      value={selectedNode.condition?.operator ?? '>'}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, {
                          condition: {
                            field: selectedNode.condition?.field ?? 'Duty variance $',
                            operator: e.target.value as DecisionOperator,
                            value: selectedNode.condition?.value ?? '25',
                            secondaryClause: selectedNode.condition?.secondaryClause,
                          },
                        })
                      }
                      className="w-full px-2 py-1.5 text-[12.5px] wc-control"
                      style={inputStyle}
                    >
                      {DECISION_OPERATORS.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="col-span-3 block space-y-1 text-[12px]">
                    <span style={{ color: 'var(--wc-navy-muted)' }}>Value</span>
                    <input
                      type="text"
                      value={selectedNode.condition?.value ?? ''}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, {
                          condition: {
                            field: selectedNode.condition?.field ?? 'Duty variance $',
                            operator: selectedNode.condition?.operator ?? '>',
                            value: e.target.value,
                            secondaryClause: selectedNode.condition?.secondaryClause,
                          },
                        })
                      }
                      placeholder="e.g. 25"
                      className="w-full px-2 py-1.5 text-[12.5px] wc-control"
                      style={inputStyle}
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-[12px]">
                  <span style={{ color: 'var(--wc-navy-muted)' }}>Additional clause (optional)</span>
                  <input
                    type="text"
                    value={selectedNode.condition?.secondaryClause ?? ''}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, {
                        condition: {
                          field: selectedNode.condition?.field ?? 'Duty variance $',
                          operator: selectedNode.condition?.operator ?? '>',
                          value: selectedNode.condition?.value ?? '25',
                          secondaryClause: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g. or Variance % > 1%"
                    className="w-full px-2 py-1.5 text-[12px] wc-control"
                    style={inputStyle}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1 text-[12px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    Yes branch label
                  </span>
                  <input
                    type="text"
                    value={selectedNode.yesLabel ?? 'Yes'}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { yesLabel: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                    style={inputStyle}
                  />
                </label>

                <label className="block space-y-1 text-[12px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    No branch label
                  </span>
                  <input
                    type="text"
                    value={selectedNode.noLabel ?? 'No'}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { noLabel: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                    style={inputStyle}
                  />
                </label>
              </div>
            </div>
          )}

          {/* APPROVAL SPECIFIC */}
          {!selectedNode.objectKind && selectedNode.nodeKind === 'approval' && (
            <div
              ref={approvalSectionRef}
              data-tour="tour-s2p-approval-props"
              className="pt-2.5 space-y-3"
              style={{ borderTop: '1px solid var(--wc-border)' }}
            >
              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Approver (person or role)
                </span>
                <select
                  value={selectedNode.approver ?? ''}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      approver: e.target.value,
                      performerName: e.target.value,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                >
                  <option value="">Select approver</option>
                  {selectedNode.approver &&
                    !directoryNames.includes(selectedNode.approver) &&
                    !PERSON_ROLES.includes(selectedNode.approver) && (
                      <option value={selectedNode.approver}>{selectedNode.approver}</option>
                    )}
                  <optgroup label="People in the directory">
                    {PEOPLE.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name} ({p.role})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Roles">
                    {PERSON_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>

              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Approval limit
                </span>
                <input
                  type="text"
                  value={selectedNode.approvalLimit ?? ''}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { approvalLimit: e.target.value })
                  }
                  placeholder="e.g. $25,000"
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                />
              </label>

              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  Trigger condition
                </span>
                <input
                  type="text"
                  value={selectedNode.triggerCondition ?? ''}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { triggerCondition: e.target.value })
                  }
                  placeholder="e.g. only if duty variance > $25 or 1%"
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block space-y-1 text-[12.5px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    Escalate to
                  </span>
                  <select
                    value={selectedNode.escalateTo ?? 'Controller'}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { escalateTo: e.target.value })
                    }
                    className="w-full px-2 py-1.5 text-[13px] wc-control"
                    style={inputStyle}
                  >
                    {/* Seeded escalations name a role; keep any other seeded value selectable so the
                        field shows what is stored rather than the first person in the list. */}
                    {selectedNode.escalateTo &&
                      !directoryNames.includes(selectedNode.escalateTo) &&
                      !PERSON_ROLES.includes(selectedNode.escalateTo) && (
                        <option value={selectedNode.escalateTo}>{selectedNode.escalateTo}</option>
                      )}
                    <optgroup label="Roles">
                      {PERSON_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="People in the directory">
                      {PEOPLE.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name} ({p.role})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="block space-y-1 text-[12.5px]">
                  <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                    After (hrs)
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={selectedNode.escalateAfterHours ?? 24}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, {
                        escalateAfterHours: Math.max(1, Number(e.target.value) || 24),
                      })
                    }
                    className="w-full px-2 py-1.5 text-[13px] tabular-nums wc-control"
                    style={inputStyle}
                  />
                </label>
              </div>

              <label className="block space-y-1 text-[12.5px]">
                <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                  On-reject path
                </span>
                <input
                  type="text"
                  value={selectedNode.onRejectPath ?? ''}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { onRejectPath: e.target.value })
                  }
                  placeholder="e.g. Goes back to the Trade compliance analyst"
                  className="w-full px-2.5 py-1.5 text-[13px] wc-control"
                  style={inputStyle}
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* CONNECTOR SELECTED */}
      {!selectedNode && selectedConnector && (
        <div className="space-y-3.5">
          <div
            className="flex items-start justify-between gap-2 pb-2.5"
            style={{ borderBottom: '1px solid var(--wc-border)' }}
          >
            <div>
              <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Connector
              </div>
              <h3 className="font-display text-[17px] font-medium leading-snug">
                {selectedConnector.label || 'Hand-off arrow'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onDeleteConnector(selectedConnector.id)}
              title="Delete connector"
              aria-label="Delete connector"
              className="p-2 wc-btn-outline cursor-pointer shrink-0"
            >
              <Trash2 size={15} />
            </button>
          </div>

          <label className="block space-y-1 text-[12.5px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Label
            </span>
            <input
              type="text"
              value={selectedConnector.label}
              onChange={(e) =>
                onUpdateConnector(selectedConnector.id, { label: e.target.value })
              }
              placeholder="e.g. Yes, approved packet"
              className="w-full px-2.5 py-1.5 text-[13px] wc-control"
              style={inputStyle}
            />
          </label>

          {/* FE-03: this connector's routing, and "Straighten" to remove its bend points. */}
          <div className="space-y-1 text-[12.5px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Line
            </span>
            <div className="flex gap-1" role="radiogroup" aria-label="Line">
              {CONNECTOR_ROUTINGS.map((r) => {
                const on = (selectedConnector.routing ?? 'curved') === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onUpdateConnector(selectedConnector.id, { routing: r.id === 'curved' ? undefined : r.id })}
                    className={`flex-1 px-2 py-1.5 text-[12.5px] font-medium cursor-pointer wc-control ${on ? 'wc-btn-primary' : 'wc-btn-outline'}`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            {Boolean(selectedConnector.bends?.length) && (
              <button
                type="button"
                onClick={() => onUpdateConnector(selectedConnector.id, { bends: undefined })}
                className="w-full mt-1.5 px-2.5 py-1.5 text-[12.5px] font-medium wc-btn-outline cursor-pointer"
              >
                Straighten
              </button>
            )}
          </div>

          <label className="block space-y-1 text-[12.5px]">
            <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
              Condition (optional)
            </span>
            <input
              type="text"
              value={selectedConnector.condition ?? ''}
              onChange={(e) =>
                onUpdateConnector(selectedConnector.id, { condition: e.target.value })
              }
              placeholder="e.g. duty variance > $25 or 1%"
              className="w-full px-2.5 py-1.5 text-[13px] wc-control"
              style={inputStyle}
            />
          </label>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(selectedConnector.dashed)}
            onClick={() =>
              onUpdateConnector(selectedConnector.id, {
                dashed: !selectedConnector.dashed,
              })
            }
            className="w-full flex items-center justify-between p-2.5 text-[12.5px] font-medium wc-btn-outline cursor-pointer"
          >
            <span>Dashed return arrow</span>
            <span
              className="w-9 h-5 rounded-full p-0.5 flex items-center transition-colors"
              style={{
                backgroundColor: selectedConnector.dashed
                  ? 'var(--wc-primary)'
                  : 'var(--wc-border-strong)',
                justifyContent: selectedConnector.dashed ? 'flex-end' : 'flex-start',
              }}
            >
              <span
                className="w-4 h-4 rounded-full"
                style={{ backgroundColor: 'var(--wc-card)' }}
              />
            </span>
          </button>

          <div className="space-y-2 pt-1 text-[12.5px]">
            <div className="wc-tile-cream p-2.5">
              <div style={{ color: 'var(--wc-navy-muted)' }}>From</div>
              <div className="font-medium mt-0.5 wc-wrap-anywhere">
                {getNodeName(selectedConnector.sourceId)}
                {selectedConnector.sourceBranch && selectedConnector.sourceBranch !== 'out'
                  ? ` (${selectedConnector.sourceBranch})`
                  : ''}
              </div>
            </div>
            <div className="wc-tile-cream p-2.5">
              <div style={{ color: 'var(--wc-navy-muted)' }}>To</div>
              <div className="font-medium mt-0.5 wc-wrap-anywhere">
                {getNodeName(selectedConnector.targetId)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SEVERAL SELECTED */}
      {!selectedNode && !selectedConnector && selectedCount > 1 &&
        (multiSelection ?? (
          <div className="space-y-2">
            <h3 className="font-display text-[17px] font-medium">{selectedCount} objects selected</h3>
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--wc-navy-muted)' }}>
              Drag any of them to move them together. Duplicate or delete them from the bar above the selection, or press Delete.
            </p>
          </div>
        ))}

      {/* NOTHING SELECTED */}
      {!selectedNode && !selectedConnector && selectedCount <= 1 && (
        <div className="space-y-3">
          <div
            className="pb-2.5"
            style={{ borderBottom: '1px solid var(--wc-border)' }}
          >
            <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              This stage
            </div>
            <h3 className="font-display text-[17px] font-medium">
              Stage {stage.stageIndex} · {stage.name}
            </h3>
          </div>

          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--wc-navy-muted)' }}>
            Select a box or a connector on the canvas to edit its owner, service level, conditions or escalation.
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="wc-tile-cream p-3">
              <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                Nodes
              </div>
              <div className="font-display text-[22px] font-medium tabular-nums">
                {stage.nodes.length}
              </div>
            </div>
            <div className="wc-tile-cream p-3">
              <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                Connectors
              </div>
              <div className="font-display text-[22px] font-medium tabular-nums">
                {stage.connectors.length}
              </div>
            </div>
          </div>

          <div className="wc-tile-cream p-3 text-[12px] space-y-1.5" style={{ color: 'var(--wc-navy-muted)' }}>
            <div className="font-medium" style={{ color: 'var(--wc-navy)' }}>
              Quick tips
            </div>
            <div>• Drag an object from the left onto the canvas, or click it to add it.</div>
            <div>• Drag from a dot on any side of a box to another box to connect them.</div>
            <div>• Drag on empty canvas to select several. Ctrl+Z undoes, Delete removes.</div>
          </div>
        </div>
      )}
    </aside>
  );
};
