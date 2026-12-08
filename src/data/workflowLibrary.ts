// Workflow and agent library (decision log, 8 Dec 2026).
// Workflows are the unit the CFO switches on and is measured by; agents are the digital
// employees that staff their steps. Step codes use the redesign's numbering (three-way match = 5.2).
// Every figure here is illustrative.

export type WorkflowStatus = 'Live' | 'Preview' | 'Template';

export interface LibraryKpi {
  label: string;
  value: string;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  /** One sentence the CFO reads on the card. */
  summary: string;
  status: WorkflowStatus;
  /** Steps on the Source to Pay flow this workflow covers, in order. */
  stepCodes: string[];
  /** Agents that staff the workflow's steps. */
  agentIds: string[];
  /** Who makes the decision a person must make in this workflow. */
  personDecides: string;
  kpis: LibraryKpi[];
}

export type ConnectorReadiness = 'Connected' | 'Planned';

export interface LibraryConnector {
  name: string;
  /** Id in the Integrations page's connector list, when the connector is shown there. */
  connectorId?: string;
  readiness: ConnectorReadiness;
}

export interface LibraryAgent {
  id: string;
  name: string;
  /** What the agent does, in one sentence. */
  purpose: string;
  /** The digital employee on the Digital employees page this agent is, when there is one. */
  rosterEmployeeId?: string;
  /** Steps the agent staffs or prepares. */
  stepCodes: string[];
  connectors: LibraryConnector[];
  /** Plain sentences: what the agent never does, or must hand to a person. */
  guardrails: string[];
  kpis: LibraryKpi[];
  /** Already working on a live workflow when the demo starts. */
  activeAtStart: boolean;
}

export const WORKFLOW_STATUS_NOTE: Record<WorkflowStatus, string> = {
  Live: 'Runs today on seeded cases',
  Preview: 'Opens read-only with sample cases',
  Template: 'Ready to set up; not running yet',
};

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'wf-supplier-onboarding',
    name: 'Supplier onboarding',
    summary: 'New suppliers are documented, screened and bank-verified before the first order or payment.',
    status: 'Live',
    stepCodes: ['2.3', '2.4', '2.5', '2.6', '2.7'],
    agentIds: ['agent-supplier-onboarding'],
    personDecides: 'Supplier master lead activates the supplier after the bank call-back',
    kpis: [
      { label: 'Onboarding time', value: '4 days (was 11)' },
      { label: 'Unverified bank accounts paid', value: '0' },
    ],
  },
  {
    id: 'wf-invoice-match',
    name: 'Invoice to three-way match',
    summary: 'Invoices are captured, duplicates stopped and matched to the order and receipt before payment.',
    status: 'Live',
    stepCodes: ['5.1', '5.2', '5.3'],
    agentIds: ['agent-invoice-capture', 'agent-three-way-match'],
    personDecides: 'AP lead decides match exceptions outside tolerance',
    kpis: [
      { label: 'Touchless invoices', value: '71% (was 38%)' },
      { label: 'Duty caught before payment', value: '$10,500' },
    ],
  },
  {
    id: 'wf-request-to-po',
    name: 'Purchase request to PO',
    summary: 'Approved requests become purchase orders at contract prices, with the buyer limit enforced.',
    status: 'Preview',
    stepCodes: ['1.1', '1.2', '1.3', '3.1', '3.2'],
    agentIds: ['agent-po-creation'],
    personDecides: 'Budget owner approves the spend; Procurement operations lead approves POs above $25,000',
    kpis: [
      { label: 'Request to PO', value: '1 day (was 3)' },
      { label: 'POs at contract price', value: '98%' },
    ],
  },
  {
    id: 'wf-bank-change',
    name: 'Supplier bank detail change',
    summary: 'A bank change takes effect only after a call-back and a second approver.',
    status: 'Preview',
    stepCodes: ['2.9'],
    agentIds: ['agent-supplier-onboarding', 'agent-vendor-query'],
    personDecides: 'Supplier master lead, then the Controller as second approver',
    kpis: [
      { label: 'Changes verified by call-back', value: '100%' },
      { label: 'Fraudulent changes paid', value: '0' },
    ],
  },
  {
    id: 'wf-payment-run',
    name: 'Payment run',
    summary: 'Only matched, approved invoices reach the weekly run, and Treasury releases it.',
    status: 'Preview',
    stepCodes: ['6.1', '6.2', '6.3', '6.4'],
    agentIds: ['agent-three-way-match'],
    personDecides: 'Controller releases the payment run',
    kpis: [
      { label: 'Invoices held for a reason', value: '3 of 186' },
      { label: 'Early-payment discount taken', value: '$6,200 a quarter' },
    ],
  },
  {
    id: 'wf-sourcing-award',
    name: 'Sourcing and award',
    summary: 'Quotes are compared against spend history and contracts before a supplier is awarded.',
    status: 'Template',
    stepCodes: ['2.1', '2.2'],
    agentIds: ['agent-spend-insight'],
    personDecides: 'Category manager awards the supplier',
    kpis: [
      { label: 'Off-contract spend flagged', value: '$42,000 a year' },
      { label: 'Second source found', value: '3.2 days sooner' },
    ],
  },
  {
    id: 'wf-supplier-rescreening',
    name: 'Weekly supplier re-screening',
    summary: 'Every active supplier is checked against sanctions lists each week.',
    status: 'Template',
    stepCodes: ['2.8'],
    agentIds: ['agent-supplier-onboarding'],
    personDecides: 'Trade compliance lead clears any match',
    kpis: [
      { label: 'Active suppliers screened weekly', value: '100%' },
      { label: 'Time to clear a match', value: '1 day' },
    ],
  },
];

export const LIBRARY_AGENTS: LibraryAgent[] = [
  {
    id: 'agent-supplier-onboarding',
    name: 'Supplier Onboarding',
    purpose: 'Collects supplier documents, runs tax ID and sanctions checks, and prepares the bank call-back.',
    rosterEmployeeId: 'emp-onboarding-assistant',
    stepCodes: ['2.3', '2.5', '2.7', '2.8', '2.9'],
    connectors: [
      { name: 'Norvik Supplier Portal', connectorId: 'conn-supplier-portal', readiness: 'Connected' },
      { name: 'Norvik Core ERP Ledger (supplier master)', connectorId: 'conn-erp-ledger', readiness: 'Connected' },
      { name: 'Corporate Clearing Bank Gateway (account check)', connectorId: 'conn-clearing-bank', readiness: 'Connected' },
      { name: 'Sanctions screening list', readiness: 'Planned' },
    ],
    guardrails: [
      'Never activates a supplier; the Supplier master lead does.',
      'Never changes bank details; a person runs the call-back.',
      'Keeps the payment block on until the bank account is verified.',
    ],
    kpis: [
      { label: 'Onboarding time', value: '4 days (was 11)' },
      { label: 'Dossiers complete first time', value: '94%' },
    ],
    activeAtStart: true,
  },
  {
    id: 'agent-invoice-capture',
    name: 'Invoice Capture',
    purpose: 'Reads supplier invoices from the AP mailbox, fills the fields and stops likely duplicates.',
    stepCodes: ['5.1'],
    connectors: [
      { name: 'AP mailbox', readiness: 'Planned' },
      { name: 'Norvik Core ERP Ledger (invoices)', connectorId: 'conn-erp-ledger', readiness: 'Connected' },
    ],
    guardrails: [
      'Holds any invoice that looks like a duplicate for the AP lead.',
      'Never posts an invoice without a purchase order to match.',
    ],
    kpis: [
      { label: 'Invoices captured a week', value: '148' },
      { label: 'Fields right first time', value: '99%' },
    ],
    activeAtStart: false,
  },
  {
    id: 'agent-three-way-match',
    name: 'Three-way Match',
    purpose: 'Matches each invoice to its purchase order and goods receipt, and checks the payment proposal.',
    rosterEmployeeId: 'emp-match-assistant',
    stepCodes: ['5.2', '6.1'],
    connectors: [
      { name: 'Norvik Core ERP Ledger (orders, receipts, invoices)', connectorId: 'conn-erp-ledger', readiness: 'Connected' },
      { name: 'Customs entry summaries', readiness: 'Planned' },
    ],
    guardrails: [
      'Matches on its own only within 1% or $25 of the order.',
      'Sends every other difference to the AP lead with the evidence.',
      'Prepares the payment proposal; the AP lead approves it and never the agent.',
      'Never releases a payment.',
    ],
    kpis: [
      { label: 'Touchless invoices', value: '71% (was 38%)' },
      { label: 'Duty caught before payment', value: '$10,500' },
    ],
    activeAtStart: true,
  },
  {
    id: 'agent-po-creation',
    name: 'PO Creation',
    purpose: 'Turns approved requests into purchase orders at contract prices and checks the budget.',
    rosterEmployeeId: 'emp-buying-assistant',
    stepCodes: ['1.2', '3.1', '3.2'],
    connectors: [
      { name: 'Norvik Core ERP Ledger (requisitions, budgets)', connectorId: 'conn-erp-ledger', readiness: 'Connected' },
      { name: 'Norvik Supplier Portal (order confirmation)', connectorId: 'conn-supplier-portal', readiness: 'Connected' },
    ],
    guardrails: [
      'Drafts orders only at contract prices.',
      'A person (the buyer) confirms every order before it is issued.',
      'Sends any order above the $25,000 buyer limit to the Procurement operations lead.',
      'Never changes or cancels an order already issued.',
    ],
    kpis: [
      { label: 'Request to PO', value: '1 day (was 3)' },
      { label: 'Admin effort saved', value: '$18,000 a year' },
    ],
    activeAtStart: false,
  },
  {
    id: 'agent-spend-insight',
    name: 'Spend and Contract Insight',
    purpose: 'Reads spend and contracts to flag off-contract buying and suggest second sources.',
    rosterEmployeeId: 'emp-sourcing-analyst',
    stepCodes: ['2.1', '2.2'],
    connectors: [
      { name: 'Norvik Core ERP Ledger (spend)', connectorId: 'conn-erp-ledger', readiness: 'Connected' },
      { name: 'Enterprise Agreement Sign Vault (contracts)', connectorId: 'conn-sign-vault', readiness: 'Connected' },
    ],
    guardrails: [
      'Read-only: it recommends, and a person (the Category manager) awards.',
      'Shows the records behind every recommendation.',
    ],
    kpis: [
      { label: 'Off-contract spend flagged', value: '$42,000 a year' },
      { label: 'Second source found', value: '3.2 days sooner' },
    ],
    activeAtStart: false,
  },
  {
    id: 'agent-vendor-query',
    name: 'Vendor Query',
    purpose: 'Answers supplier questions about orders, invoices and payment status from the records.',
    stepCodes: ['2.9', '6.3'],
    connectors: [
      { name: 'Norvik Supplier Portal', connectorId: 'conn-supplier-portal', readiness: 'Connected' },
      { name: 'Norvik Core ERP Ledger (payment status)', connectorId: 'conn-erp-ledger', readiness: 'Connected' },
    ],
    guardrails: [
      'Answers only from records; never promises a payment date.',
      'Never changes bank details or terms; it routes those requests to a person.',
    ],
    kpis: [
      { label: 'Questions answered without AP', value: '70%' },
      { label: 'Average answer time', value: '4 minutes' },
    ],
    activeAtStart: false,
  },
];

export function findWorkflowTemplate(id: string): WorkflowTemplate | undefined {
  return WORKFLOW_TEMPLATES.find((w) => w.id === id);
}

export function findLibraryAgent(id: string): LibraryAgent | undefined {
  return LIBRARY_AGENTS.find((a) => a.id === id);
}

/** The agent that staffs a step within a workflow, if any. */
export function agentForStep(workflow: WorkflowTemplate, stepCode: string): LibraryAgent | undefined {
  return workflow.agentIds
    .map(findLibraryAgent)
    .find((agent): agent is LibraryAgent => !!agent && agent.stepCodes.includes(stepCode));
}

/** Workflows an agent works in. */
export function workflowsForAgent(agentId: string): WorkflowTemplate[] {
  return WORKFLOW_TEMPLATES.filter((w) => w.agentIds.includes(agentId));
}
