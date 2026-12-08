import { approverLabel, type ConfigChange } from '../domain/changeControl';
import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Bot, Check, Plug, ShieldCheck, User, X } from 'lucide-react';
import { canUseControl } from '../access/screens';
import { ALL_S2P_STEPS } from '../data/s2pFlowData';
import {
  LIBRARY_AGENTS,
  WORKFLOW_STATUS_NOTE,
  WORKFLOW_TEMPLATES,
  agentForStep,
  findLibraryAgent,
  workflowsForAgent,
  type LibraryAgent,
  type WorkflowStatus,
  type WorkflowTemplate,
} from '../data/workflowLibrary';
import type { PersonProfile, RouteId } from '../types/console';

interface WorkflowsPageProps {
  currentUser: PersonProfile;
  tourTargetId?: string;
  onNavigate: (route: RouteId) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
  /** Review item M3: agent activations are proposals; they take effect when approved on Changes. */
  changes?: ConfigChange[];
  approvedAgentIds?: string[];
  onProposeAgent?: (agentId: string) => void;
}

type Tab = 'workflows' | 'agents';

const STATUS_CHIP: Record<WorkflowStatus, string> = {
  Live: 'wc-chip wc-chip-ok',
  Preview: 'wc-chip wc-chip-primary',
  Template: 'wc-chip wc-chip-neutral',
};

const muted: React.CSSProperties = { color: 'var(--wc-navy-muted)' };

function stepTitle(code: string): string {
  return ALL_S2P_STEPS.find((s) => s.code === code)?.title ?? code;
}

/** Who does a step no agent staffs: a person, the supplier or a system job. */
function nonAgentActor(code: string): string {
  const kind = ALL_S2P_STEPS.find((s) => s.code === code)?.actorKind;
  if (kind === 'external') return 'Supplier';
  if (kind === 'system') return 'System job';
  return 'Person';
}

const KpiRow: React.FC<{ kpis: { label: string; value: string }[] }> = ({ kpis }) => (
  <dl className="grid grid-cols-2 gap-3">
    {kpis.map((k) => (
      <div key={k.label} className="min-w-0">
        <dt className="text-[12px] wc-wrap-anywhere" style={muted}>
          {k.label}
        </dt>
        <dd className="text-[15px] font-medium tabular-nums wc-wrap-anywhere">{k.value}</dd>
      </div>
    ))}
  </dl>
);

const WorkflowCard: React.FC<{
  workflow: WorkflowTemplate;
  selected: boolean;
  onSelect: () => void;
}> = ({ workflow, selected, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    aria-pressed={selected}
    className="wc-card p-5 text-left space-y-3 min-w-0 w-full flex flex-col justify-start"
    style={selected ? { outline: '2px solid var(--wc-navy)', outlineOffset: '2px' } : undefined}
  >
    <div className="flex items-start justify-between gap-3">
      <h3 className="font-display text-[19px] font-medium leading-snug wc-wrap-anywhere">{workflow.name}</h3>
      <span className={`${STATUS_CHIP[workflow.status]} shrink-0`}>{workflow.status}</span>
    </div>
    <p className="text-[13.5px] wc-wrap-anywhere">{workflow.summary}</p>
    <p className="text-[12.5px] flex items-start gap-1.5 wc-wrap-anywhere" style={muted}>
      <User size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
      <span>{workflow.personDecides}</span>
    </p>
    <KpiRow kpis={workflow.kpis} />
    <p className="text-[12px]" style={muted}>
      Steps {workflow.stepCodes.join(', ')} · {WORKFLOW_STATUS_NOTE[workflow.status]} · figures illustrative
    </p>
  </button>
);

const WorkflowDetail: React.FC<{
  workflow: WorkflowTemplate;
  activeAgentIds: Set<string>;
  onOpenAgent: (agentId: string) => void;
  onNavigate: (route: RouteId) => void;
}> = ({ workflow, activeAgentIds, onOpenAgent, onNavigate }) => (
  <section id="workflow-detail" className="wc-card p-5 sm:p-6 space-y-4" aria-label={`${workflow.name} steps`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-display text-[22px] font-medium wc-wrap-anywhere">{workflow.name}</h2>
        <p className="text-[13px] wc-wrap-anywhere" style={muted}>
          {WORKFLOW_STATUS_NOTE[workflow.status]}. Click an agent to see what it may and may not do.
        </p>
      </div>
      {workflow.status === 'Live' && (
        <button type="button" className="wc-btn-outline inline-flex items-center gap-1.5 px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer whitespace-nowrap" onClick={() => onNavigate('s2p-flow')}>
          Open on the Flow page <ArrowUpRight size={15} aria-hidden="true" />
        </button>
      )}
    </div>
    <ol className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
      {workflow.stepCodes.map((code) => {
        const agent = agentForStep(workflow, code);
        return (
          <li key={code} className="rounded-lg p-3.5 space-y-2 min-w-0" style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}>
            <div className="text-[12px] font-medium tabular-nums" style={muted}>
              Step {code}
            </div>
            <div className="text-[13.5px] wc-wrap-anywhere">{stepTitle(code)}</div>
            {agent ? (
              <button
                type="button"
                onClick={() => onOpenAgent(agent.id)}
                className="wc-chip wc-chip-primary inline-flex items-center gap-1"
                aria-label={`Open the ${agent.name} agent`}
              >
                <Bot size={13} aria-hidden="true" />
                {agent.name}
                {!activeAgentIds.has(agent.id) && <span style={muted}> · not active</span>}
              </button>
            ) : (
              <span className="wc-chip wc-chip-neutral inline-flex items-center gap-1">
                <User size={13} aria-hidden="true" /> {nonAgentActor(code)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  </section>
);

const AgentPanel: React.FC<{
  agent: LibraryAgent;
  active: boolean;
  /** "Waiting for the Controller to approve (CHG-202)" while a proposal is open. */
  pendingNote: string | null;
  canActivate: boolean;
  activateReason: string;
  onActivate: () => void;
  onClose: () => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}> = ({ agent, active, pendingNote, canActivate, activateReason, onActivate, onClose, onOpenEmployeeProfile }) => (
  <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={`${agent.name} agent`}>
    <button type="button" aria-label="Close" className="absolute inset-0" style={{ backgroundColor: 'rgba(30, 60, 83, 0.25)' }} onClick={onClose} />
    <aside className="relative h-full w-full max-w-[460px] overflow-y-auto p-6 space-y-5" style={{ backgroundColor: 'var(--wc-ground)', borderLeft: '1px solid var(--wc-line-strong)' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[12px] font-medium" style={muted}>
            Agent
          </div>
          <h2 className="font-display text-[24px] font-medium wc-wrap-anywhere">{agent.name}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close the agent panel" className="p-1.5 rounded-md">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="text-[14px] wc-wrap-anywhere">{agent.purpose}</p>

      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <span className="wc-chip wc-chip-ok inline-flex items-center gap-1">
            <Check size={13} aria-hidden="true" /> Active
          </span>
        ) : pendingNote ? (
          <span className="wc-chip wc-chip-amber">{pendingNote}</span>
        ) : (
          <span className="wc-chip wc-chip-neutral">Available</span>
        )}
        {agent.rosterEmployeeId && (
          <button type="button" className="text-[13px] underline" onClick={() => onOpenEmployeeProfile(agent.rosterEmployeeId!)}>
            Open the digital employee profile
          </button>
        )}
      </div>

      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">Works on</h3>
        <ul className="space-y-1">
          {agent.stepCodes.map((code) => (
            <li key={code} className="text-[13.5px] wc-wrap-anywhere">
              <span className="tabular-nums" style={muted}>
                {code}
              </span>{' '}
              {stepTitle(code)}
            </li>
          ))}
        </ul>
        <p className="text-[12.5px]" style={muted}>
          In {workflowsForAgent(agent.id).map((w) => w.name).join(', ')}.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold flex items-center gap-1.5">
          <Plug size={14} aria-hidden="true" /> Connectors
        </h3>
        <ul className="space-y-1.5">
          {agent.connectors.map((c) => (
            <li key={c.name} className="flex items-start justify-between gap-3 text-[13.5px]">
              <span className="wc-wrap-anywhere">{c.name}</span>
              <span className={`${c.readiness === 'Connected' ? 'wc-chip wc-chip-ok' : 'wc-chip wc-chip-neutral'} shrink-0`}>{c.readiness}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold flex items-center gap-1.5">
          <ShieldCheck size={14} aria-hidden="true" /> Guardrails
        </h3>
        <ul className="list-disc pl-5 space-y-1">
          {agent.guardrails.map((g) => (
            <li key={g} className="text-[13.5px] wc-wrap-anywhere">
              {g}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">What it delivers (illustrative)</h3>
        <KpiRow kpis={agent.kpis} />
      </section>

      {!active && !pendingNote && (
        <div className="space-y-1.5">
          <button type="button" className="wc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-[13.5px] font-semibold cursor-pointer whitespace-nowrap" disabled={!canActivate} onClick={onActivate}>
            Propose activation
          </button>
          <p className="text-[12.5px] wc-wrap-anywhere" style={muted}>
            {canActivate
              ? 'The agent joins a draft of the workflow. Nothing changes until the owner of the role it runs under approves it on Changes.'
              : activateReason || 'Only an admin can propose an agent activation.'}
          </p>
        </div>
      )}
    </aside>
  </div>
);

export const WorkflowsPage: React.FC<WorkflowsPageProps> = ({
  currentUser,
  tourTargetId,
  onNavigate,
  onOpenEmployeeProfile,
  changes = [],
  approvedAgentIds = [],
  onProposeAgent,
}) => {
  const [tab, setTab] = useState<Tab>('workflows');
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(WORKFLOW_TEMPLATES[0].id);
  const [openAgentId, setOpenAgentId] = useState<string | null>(null);

  const activation = canUseControl(currentUser, 'editFlow');
  const activeAgentIds = useMemo(
    () => new Set([...LIBRARY_AGENTS.filter((a) => a.activeAtStart).map((a) => a.id), ...approvedAgentIds]),
    [approvedAgentIds]
  );
  const pendingNoteFor = (agentId: string): string | null => {
    const open = changes.find((c) => c.kind === 'agent' && c.agentId === agentId && c.status === 'Waiting for approval');
    return open ? `Waiting for the ${approverLabel(open.approverRoleId)} (${open.id})` : null;
  };
  const selectedWorkflow = WORKFLOW_TEMPLATES.find((w) => w.id === selectedWorkflowId) ?? WORKFLOW_TEMPLATES[0];
  const openAgent = openAgentId ? findLibraryAgent(openAgentId) : undefined;

  const highlightStyle =
    tourTargetId === 'workflows-region' ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' } : undefined;

  const tabButton = (id: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className="px-3.5 py-1.5 rounded-full text-[13px] font-medium"
      style={
        tab === id
          ? { backgroundColor: 'var(--wc-navy)', color: 'var(--wc-card)' }
          : { backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-line-strong)', color: 'var(--wc-ink)' }
      }
    >
      {label}
    </button>
  );

  return (
    <div id="workflows-region" data-tour="workflows-region" style={highlightStyle} className="space-y-5">
      <section className="space-y-3">
        <p className="text-[14px] max-w-3xl wc-wrap-anywhere">
          Pick the workflows you want run. Each one is staffed by agents that work within set limits, and a named
          person makes every decision that needs one.
        </p>
        <div role="tablist" aria-label="Library" className="flex gap-2">
          {tabButton('workflows', `Workflows (${WORKFLOW_TEMPLATES.length})`)}
          {tabButton('agents', `Agent library (${LIBRARY_AGENTS.length})`)}
        </div>
      </section>

      {tab === 'workflows' ? (
        <>
          <section className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {WORKFLOW_TEMPLATES.map((w) => (
              <WorkflowCard key={w.id} workflow={w} selected={w.id === selectedWorkflow.id} onSelect={() => {
                  setSelectedWorkflowId(w.id);
                  requestAnimationFrame(() =>
                    document.getElementById('workflow-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                  );
                }}
              />
            ))}
          </section>
          <WorkflowDetail workflow={selectedWorkflow} activeAgentIds={activeAgentIds} onOpenAgent={setOpenAgentId} onNavigate={onNavigate} />
        </>
      ) : (
        <section className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {LIBRARY_AGENTS.map((a) => (
            <button key={a.id} type="button" onClick={() => setOpenAgentId(a.id)} className="wc-card p-5 text-left space-y-3 min-w-0 w-full flex flex-col justify-start">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-[19px] font-medium flex items-center gap-2 wc-wrap-anywhere">
                  <Bot size={18} aria-hidden="true" className="shrink-0" /> {a.name}
                </h3>
                <span className={`${activeAgentIds.has(a.id) ? 'wc-chip wc-chip-ok' : 'wc-chip wc-chip-neutral'} shrink-0`}>
                  {activeAgentIds.has(a.id) ? 'Active' : pendingNoteFor(a.id) ? 'Waiting for approval' : 'Available'}
                </span>
              </div>
              <p className="text-[13.5px] wc-wrap-anywhere">{a.purpose}</p>
              <p className="text-[12.5px] wc-wrap-anywhere" style={muted}>
                Steps {a.stepCodes.join(', ')} · {a.connectors.length} connectors · {a.guardrails.length} guardrails
              </p>
              <KpiRow kpis={a.kpis} />
            </button>
          ))}
        </section>
      )}

      {openAgent && (
        <AgentPanel
          agent={openAgent}
          active={activeAgentIds.has(openAgent.id)}
          pendingNote={pendingNoteFor(openAgent.id)}
          canActivate={activation.allowed}
          activateReason={activation.reason}
          onActivate={() => onProposeAgent?.(openAgent.id)}
          onClose={() => setOpenAgentId(null)}
          onOpenEmployeeProfile={(id) => {
            setOpenAgentId(null);
            onOpenEmployeeProfile(id);
          }}
        />
      )}
    </div>
  );
};
