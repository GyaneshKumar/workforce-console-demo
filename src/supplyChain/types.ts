// Supply chain offering for manufacturing and semiconductors (decision log, 15 Dec 2026).
// Five groups, twenty processes. Every process has a placeholder card; a process becomes
// "Working" when its folder under processes/ registers a scenario in registry.ts.
// All companies, people and figures are fictional and illustrative.

export type SupplyChainGroupId = 'plan' | 'buy' | 'hold' | 'comply' | 'sell';

export interface SupplyChainGroup {
  id: SupplyChainGroupId;
  name: string;
  /** One line the CFO reads under the group name. */
  summary: string;
}

export interface SupplyChainProcess {
  id: string;
  /** 1 to 20, in the order of the offering's process list. */
  number: number;
  group: SupplyChainGroupId;
  name: string;
  summary: string;
  /** Agent codes from the semiconductors process-flow deck (DP, INV, TC) or new SC/OM codes. */
  agentCodes: string[];
  /** The person who makes the decision a digital employee may not make. */
  personDecides: string;
  /** One of the six processes built first. */
  core: boolean;
}

export type ProcessStatus = 'Working' | 'Planned';

/** The five beats every case follows, as in the process-flow deck. */
export type BeatKind = 'trigger' | 'analyze' | 'recommend' | 'decide' | 'act';

export interface ScenarioBeat {
  kind: BeatKind;
  /** Who acts: a digital employee (by code), a person (by role) or a system. */
  actor: string;
  title: string;
  lines: string[];
}

export interface ScenarioTable {
  caption: string;
  columns: string[];
  rows: string[][];
  /** Row indexes to highlight as the ones that need attention. */
  flaggedRows?: number[];
}

export interface DecisionOption {
  id: string;
  label: string;
  /** What happens if this option is chosen, in one sentence. */
  consequence: string;
  /** What the digital employee writes back after the decision. */
  actLines: string[];
  outcome: string;
}

export interface ScenarioDecision {
  /** Role from the supply chain roster who must decide. */
  deciderRoleId: string;
  question: string;
  options: DecisionOption[];
  recommendedOptionId: string;
  /** Why the digital employee recommends that option. */
  reason: string;
}

export interface ScenarioInput {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface ScenarioAgent {
  code: string;
  name: string;
  does: string;
}

export interface ProcessScenario {
  processId: string;
  caseRef: string;
  title: string;
  /** One-sentence problem in today's process. */
  problem: string;
  agents: ScenarioAgent[];
  beats: ScenarioBeat[];
  tables: ScenarioTable[];
  decision: ScenarioDecision;
  /** A second decision, by another person, shown once one of the given options is chosen. */
  followUp?: { afterOptionIds: string[]; decision: ScenarioDecision };
  kpis: { label: string; value: string }[];
  dataUsed: string[];
}

export type ScenarioInputValues = Record<string, number>;

export interface ScenarioDefinition {
  processId: string;
  /** Inputs the presenter can change; the scenario is rebuilt from them. */
  inputs: ScenarioInput[];
  build: (values: ScenarioInputValues) => ProcessScenario;
}
