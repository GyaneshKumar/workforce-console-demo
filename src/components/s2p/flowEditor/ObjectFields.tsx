import React from 'react';
import { CASE_TYPE_LABELS } from '../../../data/access/caseTypeLabels';
import { ROLES_BY_ID } from '../../../data/access/roles';
import {
  DEFAULT_ORGANISATION_NAME,
  digitalObjectId,
  employeeOfNode,
  employeeStageIndexes,
  findFlowObject,
  flowWorkers,
  FLOW_ROLE_NAMES,
  objectKindName,
  stageNameOf,
  type FlowObjectField,
} from '../../../data/flowObjects';
import type { FlowFieldValue, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { CaseType } from '../../../types/access';
import { useFlowChecksValue } from './flowChecksContext';
import { fieldValue, missingNeededFields, neededWords } from './requiredFields';
import { changeToManualStep, replacementsFor, giveToEmployee } from './notEnabledFixes';

/**
 * Properties of a box made from the "Objects" list: the fields its object asks for when dropped
 * (Rohan 15.1 "Fields when dropped"), for example role, system, limit and time limit. Values go on
 * the node itself or in `node.fields`, as the catalogue says.
 */

const MODE_WORDS: Record<string, string> = { 'proposes-only': 'Proposes only', 'acts-within-limits': 'Acts within limits' };
const SKIP = new Set(['title', 'description']);

const inputStyle: React.CSSProperties = {
  backgroundColor: 'var(--wc-card)',
  border: '1px solid var(--wc-border-strong)',
  color: 'var(--wc-navy)',
};
const inputClass = 'w-full px-2.5 py-1.5 text-[13px] wc-control';

const Label: React.FC<{ text: string; required?: boolean; children: React.ReactNode }> = ({ text, required, children }) => (
  <label className="block space-y-1 text-[12.5px]">
    <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
      {text}
      {required ? '' : ' (optional)'}
    </span>
    {children}
  </label>
);

const valueOf = fieldValue;

function patchFor(node: S2PStageNode, field: FlowObjectField, value: FlowFieldValue | undefined): Partial<S2PStageNode> {
  if (field.store === 'fields') {
    const fields = { ...(node.fields ?? {}) };
    if (value === undefined || value === '') delete fields[field.key];
    else fields[field.key] = value;
    return { fields };
  }
  return { [field.key]: value === '' ? undefined : value } as Partial<S2PStageNode>;
}

const asText = (v: FlowFieldValue | undefined) => (v === undefined ? '' : Array.isArray(v) ? v.join(', ') : String(v));
const asList = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

interface ObjectFieldsProps {
  node: S2PStageNode;
  stage: S2PStageWorkflow;
  onUpdateNode: (nodeId: string, patch: Partial<S2PStageNode>) => void;
}

export const ObjectFields: React.FC<ObjectFieldsProps> = ({ node, stage, onUpdateNode }) => {
  const checks = useFlowChecksValue();
  const rootRef = React.useRef<HTMLDivElement>(null);
  // A box just dropped or chosen: Properties opens on its first empty required field. Focus stays
  // where it is (the new box's title is being typed), so the field is scrolled to, not focused.
  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      rootRef.current?.querySelector<HTMLElement>('[data-field-missing]')?.scrollIntoView({ block: 'center', behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [node.id]);
  const isEnabled = checks?.input.isEnabled ?? (() => true);
  const org = checks?.input.organisationName ?? DEFAULT_ORGANISATION_NAME;
  const obj = node.objectId
    ? findFlowObject(node.objectId, { isEnabled, connectedSystems: checks?.input.connectedSystems ?? [], organisationName: org, workflow: stage })
    : undefined;
  if (!obj) return null;
  const update = (field: FlowObjectField, value: FlowFieldValue | undefined) => onUpdateNode(node.id, patchFor(node, field, value));

  const fieldInput = (field: FlowObjectField) => {
    const v = valueOf(node, field);
    const id = `fe-field-${field.key}`;
    if (field.readOnly) {
      return (
        <Label key={field.key} text={field.label} required>
          <div className={inputClass} style={{ ...inputStyle, backgroundColor: 'var(--wc-ground)' }} id={id}>
            {asText(v) || 'Not set'}
          </div>
        </Label>
      );
    }
    switch (field.input) {
      case 'role': {
        const current = asText(v);
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <select className={inputClass} style={inputStyle} value={current} onChange={(e) => update(field, e.target.value)}>
              <option value="">Choose a role</option>
              {current && !FLOW_ROLE_NAMES.includes(current) && <option value={current}>{current}</option>}
              {FLOW_ROLE_NAMES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Label>
        );
      }
      case 'choice':
      case 'flow': {
        const current = asText(v);
        const options = field.options ?? [];
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <select className={inputClass} style={inputStyle} value={current} onChange={(e) => update(field, e.target.value)}>
              {!field.required && <option value="">None</option>}
              {current && !options.includes(current) && <option value={current}>{current}</option>}
              {options.map((o) => (
                <option key={o} value={o}>
                  {MODE_WORDS[o] ?? o.charAt(0).toUpperCase() + o.slice(1)}
                </option>
              ))}
            </select>
          </Label>
        );
      }
      case 'multi-choice': {
        const current = Array.isArray(v) ? v : [];
        return (
          <fieldset key={field.key} className="space-y-1 text-[12.5px]">
            <legend className="font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              {field.label}
            </legend>
            <div className="fe-prop-checks">
              {(field.options ?? []).map((o) => (
                <label key={o}>
                  <input
                    type="checkbox"
                    checked={current.includes(o)}
                    onChange={(e) => update(field, e.target.checked ? [...current, o] : current.filter((x) => x !== o))}
                  />
                  {o.charAt(0).toUpperCase() + o.slice(1)}
                </label>
              ))}
            </div>
          </fieldset>
        );
      }
      case 'case-type': {
        const current = asText(v);
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <select className={inputClass} style={inputStyle} value={current} onChange={(e) => update(field, (e.target.value || undefined) as CaseType | undefined)}>
              <option value="">Choose a case type</option>
              {(Object.keys(CASE_TYPE_LABELS) as CaseType[]).map((c) => (
                <option key={c} value={c}>
                  {CASE_TYPE_LABELS[c]}
                </option>
              ))}
            </select>
          </Label>
        );
      }
      case 'step': {
        const current = asText(v);
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <select className={inputClass} style={inputStyle} value={current} onChange={(e) => update(field, e.target.value)}>
              <option value="">Choose a step</option>
              {stage.nodes
                .filter((n) => /^\d+\.\d+$/.test(n.code) && n.id !== node.id)
                .map((n) => (
                  <option key={n.id} value={n.code}>
                    {n.code} {n.title}
                  </option>
                ))}
            </select>
          </Label>
        );
      }
      case 'amount':
      case 'hours':
      case 'working-days': {
        const unit = field.input === 'amount' ? 'USD' : field.input === 'hours' ? 'hours' : 'working days';
        return (
          <Label key={field.key} text={`${field.label} (${unit})`} required={field.required}>
            <input
              type="number"
              min={0}
              className={`${inputClass} tabular-nums`}
              style={inputStyle}
              value={typeof v === 'number' ? v : asText(v)}
              onChange={(e) => update(field, e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)))}
            />
          </Label>
        );
      }
      case 'time':
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <input type="time" className={inputClass} style={inputStyle} value={asText(v)} onChange={(e) => update(field, e.target.value)} />
          </Label>
        );
      case 'list':
      case 'outcomes':
        return (
          <Label key={field.key} text={`${field.label}, separated by commas`} required={field.required}>
            <input
              type="text"
              className={inputClass}
              style={inputStyle}
              defaultValue={asText(v)}
              key={`${node.id}-${field.key}`}
              onBlur={(e) => update(field, asList(e.target.value))}
            />
          </Label>
        );
      case 'long-text':
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <textarea rows={2} className={`${inputClass} resize-none`} style={inputStyle} value={asText(v)} onChange={(e) => update(field, e.target.value)} />
          </Label>
        );
      default:
        return (
          <Label key={field.key} text={field.label} required={field.required}>
            <input type="text" className={inputClass} style={inputStyle} value={asText(v)} onChange={(e) => update(field, e.target.value)} />
          </Label>
        );
    }
  };

  const isDigital = node.objectKind === 'digital';
  const employee = isDigital ? employeeOfNode(node) : undefined;
  const choices = isDigital
    ? flowWorkers().filter((p) => p.state === 'Live' && isEnabled(p.id) && employeeStageIndexes(p).includes(node.stageIndex))
    : [];

  const shown = obj.fields.filter((f) => !SKIP.has(f.key));
  const missing = new Set(missingNeededFields(node, obj).map((f) => f.key));
  if (!shown.length && !isDigital) return null;
  return (
    <div ref={rootRef} className="pt-2.5 space-y-3" style={{ borderTop: '1px solid var(--wc-border)' }}>
      <div className="text-[12px] font-semibold uppercase" style={{ color: 'var(--wc-navy-muted)', letterSpacing: '0.06em' }}>
        {obj.template ? 'Ready-made group' : objectKindName(obj.objectKind)}
      </div>
      {isDigital && (
        <div className="space-y-1">
          <Label text="Digital employee" required>
            <select
              className={inputClass}
              style={inputStyle}
              value={employee?.id ?? ''}
              onChange={(e) => {
                const p = choices.find((c) => c.id === e.target.value);
                if (!p) return;
                onUpdateNode(node.id, {
                  digitalEmployee: p.name,
                  digitalEmployeeId: p.id,
                  performerName: p.name,
                  runsUnderRole: ROLES_BY_ID[p.runsUnderRoleId].name,
                  mode: 'proposes-only',
                  objectId: digitalObjectId(p.id),
                });
              }}
            >
              {employee && !choices.some((c) => c.id === employee.id) && <option value={employee.id}>{employee.name} (not available)</option>}
              {choices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Label>
          <p className="fe-prop-hint">
            Only those enabled for {org} that work in {stageNameOf(node.stageIndex)} are listed.
          </p>
        </div>
      )}
      {shown.map((field) =>
        missing.has(field.key) ? (
          <div key={field.key} className="fe-field-missing" data-field-missing="">
            {fieldInput(field)}
            <p className="fe-field-missing-note">
              Needed: {field.input === 'role' ? 'choose' : 'enter'} {neededWords(field)} so this step can run.
            </p>
          </div>
        ) : (
          fieldInput(field)
        )
      )}
    </div>
  );
};

/** Every key of either node, with the value it has in `next` (undefined where `next` dropped it). */
function fullPatch(prev: S2PStageNode, next: S2PStageNode): Partial<S2PStageNode> {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]) as Set<keyof S2PStageNode>;
  const patch: Record<string, unknown> = {};
  keys.forEach((k) => {
    if (prev[k] !== next[k]) patch[k] = next[k];
  });
  return patch as Partial<S2PStageNode>;
}

/**
 * FE-06 in Properties: the amber band of a step whose digital employee is not enabled, with the
 * two fixes. Shown only when the checks say so.
 */
export const NotEnabledBand: React.FC<ObjectFieldsProps> = ({ node, stage, onUpdateNode }) => {
  const checks = useFlowChecksValue();
  const [choosing, setChoosing] = React.useState(false);
  if (!checks || !checks.result.notEnabledNodeIds.includes(node.id)) return null;
  const apply = (next: S2PStageWorkflow) => {
    const after = next.nodes.find((n) => n.id === node.id);
    if (after) onUpdateNode(node.id, fullPatch(node, after));
  };
  const others = replacementsFor(node, checks.input.isEnabled);
  return (
    <div className="fe-prop-band" role="note">
      <div className="font-semibold">Not enabled · this step will not run</div>
      <div className="mt-0.5">Give the step to another digital employee, or to a person.</div>
      <div className="fe-fix-actions">
        <div className="fe-fix-buttons">
          <button type="button" className="fe-fix-btn" aria-expanded={choosing} onClick={() => setChoosing((v) => !v)}>
            Choose another
          </button>
          <button type="button" className="fe-fix-btn" onClick={() => apply(changeToManualStep(stage, node.id))}>
            Change to a manual step
          </button>
        </div>
        {choosing && (
          <div className="fe-fix-choices" role="group" aria-label="Choose another digital employee">
            {others.length === 0 ? (
              <p className="fe-fix-none">No other enabled digital employee works in {stageNameOf(node.stageIndex)}.</p>
            ) : (
              others.map((p) => (
                <button key={p.id} type="button" className="fe-fix-choice" onClick={() => apply(giveToEmployee(stage, node.id, p))}>
                  {p.name}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
