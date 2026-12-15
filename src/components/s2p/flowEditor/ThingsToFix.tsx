import React, { useState } from 'react';
import { AlertTriangle, CircleAlert, History } from 'lucide-react';
import { stepName } from '../../../data/flowObjects';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { EditorStore } from './editorStore';
import type { CheckedIssue, FlowCheckResult } from './flowChecks';
import { changeToManualStep, replacementsFor, giveToEmployee } from './notEnabledFixes';
import { stageNameOf } from '../../../data/flowObjects';

/** Where an issue sits, in words: "Step 5.2 Three-way match", "Connector from 5.1 to 5.2", "This stage". */
export function issuePlace(issue: CheckedIssue, stage: S2PStageWorkflow): string {
  if (issue.nodeId) {
    const n = stage.nodes.find((x) => x.id === issue.nodeId);
    if (!n) return 'This stage';
    return /^\d+\.\d+$/.test(n.code) ? `Step ${stepName(n)}` : n.title;
  }
  if (issue.connectorId) {
    const c = stage.connectors.find((x) => x.id === issue.connectorId);
    const a = c && stage.nodes.find((n) => n.id === c.sourceId);
    const b = c && stage.nodes.find((n) => n.id === c.targetId);
    return a && b ? `Connector from ${a.code || a.title} to ${b.code || b.title}` : 'Connector';
  }
  return 'This stage';
}

/** FE-06 fixes for a step whose digital employee is not enabled: "Choose another", "Change to a manual step". */
export const NotEnabledFixes: React.FC<{
  editor: EditorStore;
  nodeId: string;
  isEnabled: (employeeId: string) => boolean;
  onDone?: () => void;
}> = ({ editor, nodeId, isEnabled, onDone }) => {
  const [choosing, setChoosing] = useState(false);
  const node = editor.getState().stage.nodes.find((n) => n.id === nodeId);
  if (!node) return null;
  const others = replacementsFor(node, isEnabled);
  return (
    <div className="fe-fix-actions">
      <div className="fe-fix-buttons">
        <button type="button" className="fe-fix-btn" aria-expanded={choosing} onClick={() => setChoosing((v) => !v)}>
          Choose another
        </button>
        <button
          type="button"
          className="fe-fix-btn"
          onClick={() => {
            editor.apply(`change "${node.title}" to a manual step`, (s) => changeToManualStep(s, nodeId), {
              select: { nodeIds: [nodeId], connectorIds: [] },
            });
            onDone?.();
          }}
        >
          Change to a manual step
        </button>
      </div>
      {choosing && (
        <div className="fe-fix-choices" role="group" aria-label="Choose another digital employee">
          {others.length === 0 ? (
            <p className="fe-fix-none">No other enabled digital employee works in {stageNameOf(node.stageIndex)}.</p>
          ) : (
            others.map((p) => (
              <button
                key={p.id}
                type="button"
                className="fe-fix-choice"
                onClick={() => {
                  editor.apply(`give "${node.title}" to the ${p.name}`, (s) => giveToEmployee(s, nodeId, p), {
                    select: { nodeIds: [nodeId], connectorIds: [] },
                  });
                  onDone?.();
                }}
              >
                {p.name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};

interface ThingsToFixProps {
  result: FlowCheckResult;
  stage: S2PStageWorkflow;
  editor: EditorStore;
  isEnabled: (employeeId: string) => boolean;
  onPick: (issue: CheckedIssue) => void;
}

const Section: React.FC<{
  title: string;
  note?: string;
  tone: 'bad' | 'amber' | 'muted';
  issues: CheckedIssue[];
  props: ThingsToFixProps;
}> = ({ title, note, tone, issues, props }) => {
  if (!issues.length) return null;
  // One object's problems sit together, in the order the boxes were made.
  const order = (i: CheckedIssue) =>
    i.nodeId
      ? props.stage.nodes.findIndex((n) => n.id === i.nodeId)
      : i.connectorId
        ? props.stage.nodes.length + props.stage.connectors.findIndex((c) => c.id === i.connectorId)
        : -1;
  const sorted = issues.map((issue, at) => ({ issue, at })).sort((a, b) => order(a.issue) - order(b.issue) || a.at - b.at).map((x) => x.issue);
  const Icon = tone === 'bad' ? CircleAlert : tone === 'amber' ? AlertTriangle : History;
  return (
    <section className="fe-ttf-section">
      <h4 className="fe-ttf-heading">
        <span>{title}</span>
        <span className="tabular-nums">{issues.length}</span>
      </h4>
      {note && <p className="fe-ttf-note">{note}</p>}
      <ul className="fe-ttf-list">
        {sorted.map((issue) => (
          <li key={issue.key} className={`fe-ttf-row is-${tone}`}>
            <button type="button" className="fe-ttf-pick" onClick={() => props.onPick(issue)}>
              <Icon size={15} aria-hidden="true" className="fe-ttf-icon" />
              <span className="fe-ttf-text">
                <span className="fe-ttf-message">{issue.message}</span>
                <span className="fe-ttf-place">{issuePlace(issue, props.stage)}</span>
              </span>
            </button>
            {issue.notEnabled && issue.nodeId && (
              <NotEnabledFixes editor={props.editor} nodeId={issue.nodeId} isEnabled={props.isEnabled} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

/** FE-05 "Things to fix": errors first, then warnings, then what the published version already had. */
export const ThingsToFix: React.FC<ThingsToFixProps> = (props) => {
  const { result } = props;
  const nothing = result.issues.length === 0;
  return (
    <div className="fe-ttf-body">
      {nothing && <p className="fe-ttf-empty">Nothing to fix. This draft is ready to publish.</p>}
      {!nothing && result.blocking.length === 0 && (
        <p className="fe-ttf-ready">Nothing blocks publishing. The items below are worth a look.</p>
      )}
      <Section title="To fix before publishing" tone="bad" issues={result.blocking} props={props} />
      <Section title="Warnings" note="Warnings do not block publishing." tone="amber" issues={result.warnings} props={props} />
      <Section
        title="Already in the published version"
        note="These were there before this draft and are unchanged. They do not block publishing."
        tone="muted"
        issues={result.inPublished}
        props={props}
      />
    </div>
  );
};
