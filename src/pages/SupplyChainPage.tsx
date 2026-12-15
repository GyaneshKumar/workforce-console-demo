import React from 'react';
import { ArrowLeft, Bot, User } from 'lucide-react';
import { ProcessWorkbench } from '../components/supplyChain/ProcessWorkbench';
import { findSupplyChainProcess, processesInGroup, SUPPLY_CHAIN_GROUPS } from '../supplyChain/catalog';
import { findScenario, processStatus } from '../supplyChain/registry';
import type { ProcessStatus, SupplyChainProcess } from '../supplyChain/types';

// Supply chain offering for manufacturing and semiconductors: five groups, twenty processes.
// A Working process opens its case screen; a Planned one opens a placeholder with its agents.

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

const STATUS_CHIP: Record<ProcessStatus, string> = {
  Working: 'wc-chip wc-chip-ok',
  Planned: 'wc-chip wc-chip-neutral',
};

const ProcessCard: React.FC<{ process: SupplyChainProcess; onOpen: () => void }> = ({ process, onOpen }) => {
  const status = processStatus(process.id);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="wc-card p-4 text-left space-y-2 min-w-0 w-full cursor-pointer"
      data-process-id={process.id}
    >
      <h3 className="text-[14.5px] font-medium leading-snug wc-wrap-anywhere">
        <span className="tabular-nums" style={muted}>
          {process.number}.
        </span>{' '}
        {process.name}
      </h3>
      <p className="text-[12.5px] wc-wrap-anywhere" style={muted}>
        {process.summary}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <span className={STATUS_CHIP[status]}>{status}</span>
        {process.core && <span className="wc-chip wc-chip-primary">Core six</span>}
      </div>
    </button>
  );
};

const PlannedProcess: React.FC<{ process: SupplyChainProcess; onBack: () => void }> = ({ process, onBack }) => (
  <div className="space-y-5">
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[13.5px] font-medium cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
      <ArrowLeft size={15} aria-hidden="true" /> All supply chain processes
    </button>
    <section className="wc-card p-6 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-[24px] font-medium wc-wrap-anywhere">
          {process.number}. {process.name}
        </h2>
        <span className="wc-chip wc-chip-neutral shrink-0">Planned</span>
      </div>
      <p className="text-[14px] wc-wrap-anywhere">{process.summary}</p>
      <p className="text-[13px] flex items-center gap-1.5" style={muted}>
        <Bot size={15} aria-hidden="true" /> Digital employees planned: {process.agentCodes.length}
      </p>
      <p className="text-[13px] flex items-center gap-1.5" style={muted}>
        <User size={15} aria-hidden="true" /> {process.personDecides}
      </p>
      <p className="text-[13px]" style={muted}>
        This process is designed but not built yet. Its case screen appears here when it is.
      </p>
    </section>
  </div>
);

interface SupplyChainPageProps {
  processId: string | null;
  onOpenProcess: (processId: string | null) => void;
}

export const SupplyChainPage: React.FC<SupplyChainPageProps> = ({ processId, onOpenProcess }) => {
  const process = processId ? findSupplyChainProcess(processId) : undefined;
  if (process) {
    const definition = findScenario(process.id);
    return definition ? (
      <ProcessWorkbench key={process.id} process={process} definition={definition} onBack={() => onOpenProcess(null)} />
    ) : (
      <PlannedProcess process={process} onBack={() => onOpenProcess(null)} />
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-[14px] max-w-3xl" style={muted}>
        Twenty processes across planning, direct procurement, inventory, trade compliance and the sell side, for
        manufacturing and semiconductor companies. Working processes open a live case you can decide; planned ones show
        who will staff them and who decides.
      </p>
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))' }}>
        {SUPPLY_CHAIN_GROUPS.map((group) => (
          <section key={group.id} className="space-y-3 min-w-0" aria-label={group.name}>
            <header>
              <h2 className="font-display text-[20px] font-medium">{group.name}</h2>
              <p className="text-[12.5px]" style={muted}>
                {group.summary}
              </p>
            </header>
            {processesInGroup(group.id).map((p) => (
              <ProcessCard key={p.id} process={p} onOpen={() => onOpenProcess(p.id)} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
};
