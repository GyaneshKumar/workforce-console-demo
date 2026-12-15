import React, { useMemo, useState } from 'react';
import { ArrowLeft, Bot, Check, RotateCcw, User } from 'lucide-react';
import { findSupplyChainRole } from '../../supplyChain/people';
import { defaultInputs } from '../../supplyChain/registry';
import type {
  BeatKind,
  DecisionOption,
  ScenarioDecision,
  ProcessScenario,
  ScenarioBeat,
  ScenarioDefinition,
  ScenarioInputValues,
  ScenarioTable,
  SupplyChainProcess,
} from '../../supplyChain/types';

// The shared case screen for every working supply chain process: inputs the presenter can
// change, the five beats, the evidence tables, one decision for a named person, and the
// write-back once that person decides. Each process only supplies a ScenarioDefinition.

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

export const BEAT_LABEL: Record<BeatKind, string> = {
  trigger: 'Trigger',
  analyze: 'Analyse',
  recommend: 'Recommend',
  decide: 'Decide',
  act: 'Act and learn',
};

const BeatCard: React.FC<{ beat: ScenarioBeat }> = ({ beat }) => (
  <li
    className="rounded-lg p-3.5 space-y-1.5 min-w-0"
    style={{ border: '1px solid var(--wc-line-strong)', backgroundColor: 'var(--wc-card)' }}
  >
    <div className="flex items-center justify-between gap-2 text-[12px]" style={muted}>
      <span className="font-medium">{BEAT_LABEL[beat.kind]}</span>
      <span className="truncate">{beat.actor}</span>
    </div>
    <div className="text-[14px] font-medium wc-wrap-anywhere">{beat.title}</div>
    <ul className="text-[13px] space-y-0.5 list-disc pl-4 wc-wrap-anywhere">
      {beat.lines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  </li>
);

const EvidenceTable: React.FC<{ table: ScenarioTable }> = ({ table }) => (
  <div className="wc-table-wrap">
    <table className="wc-table w-full text-[13px]">
      <caption className="text-left text-[13px] font-medium pb-2">{table.caption}</caption>
      <thead>
        <tr>
          {table.columns.map((c) => (
            <th key={c} scope="col" className="text-left">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, i) => {
          const flagged = table.flaggedRows?.includes(i);
          return (
            <tr key={row.join('|')} style={flagged ? { backgroundColor: 'var(--wc-accent-soft)' } : undefined}>
              {row.map((cell, j) => (
                <td key={`${j}-${cell}`} className="tabular-nums">
                  {cell}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

const DecisionStep: React.FC<{
  decision: ScenarioDecision;
  chosenId: string | null;
  onChoose: (id: string) => void;
}> = ({ decision, chosenId, onChoose }) => {
  const decider = findSupplyChainRole(decision.deciderRoleId);
  const recommended = decision.options.find((o) => o.id === decision.recommendedOptionId);
  return (
    <section className={`wc-card ${chosenId ? '' : 'wc-card-next '}p-5 space-y-3`} aria-label={`Decision for ${decider?.role ?? decision.deciderRoleId}`}>
      <div className="flex items-center gap-2 text-[13px]" style={muted}>
        <User size={15} aria-hidden="true" />
        Decision for {decider ? `${decider.personName}, ${decider.role}` : decision.deciderRoleId}
        {decider?.finance && <span className="wc-chip wc-chip-primary">Finance</span>}
      </div>
      <h3 className="text-[16px] font-medium wc-wrap-anywhere">{decision.question}</h3>
      <p className="text-[13px] wc-wrap-anywhere" style={muted}>
        Recommended: {recommended?.label}. {decision.reason}
      </p>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
        {decision.options.map((o) => {
          const selected = chosenId === o.id;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={selected}
              disabled={chosenId !== null && !selected}
              onClick={() => onChoose(o.id)}
              className="rounded-lg p-3.5 text-left space-y-1 min-w-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                border: selected ? '2px solid var(--wc-primary)' : '1px solid var(--wc-line-strong)',
                backgroundColor: 'var(--wc-card)',
              }}
            >
              {o.id === decision.recommendedOptionId && <span className="wc-chip wc-chip-ok">Recommended</span>}
              <div className="text-[14px] font-medium flex items-start gap-1.5 wc-wrap-anywhere">
                {selected && <Check size={15} className="shrink-0 mt-0.5" aria-hidden="true" />}
                <span>{o.label}</span>
              </div>
              <p className="text-[13px] wc-wrap-anywhere" style={muted}>
                {o.consequence}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};

const WriteBack: React.FC<{ option: DecisionOption; deciderRoleId: string; onReset: () => void }> = ({ option, deciderRoleId, onReset }) => {
  const decider = findSupplyChainRole(deciderRoleId);
  return (
    <section className="wc-card p-5 space-y-3" aria-label="Write-back" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-medium">Act and learn</h3>
        <button type="button" onClick={onReset} className="wc-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] cursor-pointer">
          <RotateCcw size={14} aria-hidden="true" /> Decide again
        </button>
      </div>
      <ul className="text-[13.5px] space-y-1 list-disc pl-4 wc-wrap-anywhere">
        {option.actLines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <p className="text-[14px] font-medium wc-wrap-anywhere">{option.outcome}</p>
      <p className="text-[12px]" style={muted}>
        Recorded: {decider?.role ?? 'Decider'} chose "{option.label}". The digital employee wrote back only after that decision.
      </p>
    </section>
  );
};

interface ProcessWorkbenchProps {
  process: SupplyChainProcess;
  definition: ScenarioDefinition;
  onBack: () => void;
}

export const ProcessWorkbench: React.FC<ProcessWorkbenchProps> = ({ process, definition, onBack }) => {
  const [values, setValues] = useState<ScenarioInputValues>(() => defaultInputs(definition));
  const [chosenOptionId, setChosenOptionId] = useState<string | null>(null);
  const scenario: ProcessScenario = useMemo(() => definition.build(values), [definition, values]);
  const chosen = scenario.decision.options.find((o) => o.id === chosenOptionId) ?? null;
  const [followUpId, setFollowUpId] = useState<string | null>(null);
  const followUp = chosen && scenario.followUp?.afterOptionIds.includes(chosen.id) ? scenario.followUp : null;
  const followUpChosen = followUp?.decision.options.find((o) => o.id === followUpId) ?? null;

  const setInput = (id: string, v: number) => {
    setValues((prev) => ({ ...prev, [id]: v }));
    setChosenOptionId(null);
    setFollowUpId(null);
  };

  const beforeDecision = scenario.beats.filter((b) => b.kind !== 'act');

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[13.5px] font-medium cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
        <ArrowLeft size={15} aria-hidden="true" /> All supply chain processes
      </button>

      <header className="space-y-1.5">
        <div className="text-[12.5px]" style={muted}>
          Process {process.number} · {scenario.caseRef}
        </div>
        <h2 className="font-display text-[24px] font-medium wc-wrap-anywhere">{scenario.title}</h2>
        <p className="text-[14px] wc-wrap-anywhere">{scenario.problem}</p>
      </header>

      <section className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }} aria-label="Digital employees on this case">
        {scenario.agents.map((a) => (
          <div key={a.code} className="wc-card p-4 space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[14px] font-medium">
              <Bot size={15} aria-hidden="true" /> {a.name}
            </div>
            <p className="text-[13px] wc-wrap-anywhere" style={muted}>
              {a.does}
            </p>
          </div>
        ))}
      </section>

      {definition.inputs.length > 0 && (
        <section className="wc-card p-5 space-y-3" aria-label="Scenario inputs">
          <h3 className="text-[15px] font-medium">Try it: change the inputs and the case is worked again</h3>
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {definition.inputs.map((input) => (
              <label key={input.id} className="space-y-1 text-[13px] min-w-0">
                <span className="flex justify-between gap-2">
                  <span className="wc-wrap-anywhere">{input.label}</span>
                  <span className="font-medium tabular-nums">
                    {values[input.id].toLocaleString('en-US')}
                    {input.unit ?? ''}
                  </span>
                </span>
                <input
                  type="range"
                  className="w-full"
                  min={input.min}
                  max={input.max}
                  step={input.step}
                  value={values[input.id]}
                  onChange={(e) => setInput(input.id, Number(e.target.value))}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      <section aria-label="How the case was worked">
        <ol className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {beforeDecision.map((b) => (
            <BeatCard key={`${b.kind}-${b.title}`} beat={b} />
          ))}
        </ol>
      </section>

      {scenario.tables.length > 0 && (
        <section className="wc-card p-5 space-y-5" aria-label="Evidence">
          {scenario.tables.map((t) => (
            <EvidenceTable key={t.caption} table={t} />
          ))}
        </section>
      )}

      <DecisionStep decision={scenario.decision} chosenId={chosenOptionId} onChoose={setChosenOptionId} />

      {chosen && <WriteBack option={chosen} deciderRoleId={scenario.decision.deciderRoleId} onReset={() => { setChosenOptionId(null); setFollowUpId(null); }} />}

      {followUp && (
        <>
          <DecisionStep decision={followUp.decision} chosenId={followUpId} onChoose={setFollowUpId} />
          {followUpChosen && <WriteBack option={followUpChosen} deciderRoleId={followUp.decision.deciderRoleId} onReset={() => setFollowUpId(null)} />}
        </>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="wc-card p-5 space-y-2">
          <h3 className="text-[15px] font-medium">What changes</h3>
          <dl className="grid grid-cols-2 gap-3">
            {scenario.kpis.map((k) => (
              <div key={k.label} className="min-w-0">
                <dt className="text-[12px] wc-wrap-anywhere" style={muted}>
                  {k.label}
                </dt>
                <dd className="text-[15px] font-medium tabular-nums wc-wrap-anywhere">{k.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[12px]" style={muted}>
            Figures are illustrative.
          </p>
        </div>
        <div className="wc-card p-5 space-y-2">
          <h3 className="text-[15px] font-medium">Data used</h3>
          <ul className="text-[13px] space-y-0.5 list-disc pl-4">
            {scenario.dataUsed.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
