import { DataSource, NativeConnectorCategory, NativeConnectorRecord } from '../types/console';

export const NATIVE_CONNECTOR_CATEGORIES: NativeConnectorCategory[] = [
  'ERP',
  'Procurement and supplier',
  'Trade compliance',
  'Supply chain and inventory',
  'Data platforms',
  'Work and documents',
  'Banking and payments',
];

export const NATIVE_CONNECTORS: NativeConnectorRecord[] = [
  // ERP
  {
    id: 'nc-sap-s4',
    initials: 'S4',
    name: 'SAP S/4HANA',
    category: 'ERP',
    status: 'Native connector',
    usedFor: 'Material master, purchase orders, goods receipts and invoice ledger',
    reads: [
      'Material master, plant stock balances and MRP requirements',
      'Purchase orders, goods receipts and open vendor ledger items',
      'Vendor master and payment block indicators',
    ],
    writes: [
      'Purchase requisitions and draft POs within policy',
      'Three-way and four-way match proposals for AP release',
      'Payment batch proposals awaiting Treasury release',
    ],
    authMethod: 'OAuth 2.0 client credentials via SAP BTP Cloud Connector',
    digitalEmployees: [
      'Replenishment planner',
      'Onboarding specialist',
      'Receiving & invoice clerk',
      'Exceptions analyst',
      'Payments & close analyst',
    ],
  },
  {
    id: 'nc-oracle-ebs',
    initials: 'EBS',
    name: 'Oracle E-Business Suite',
    category: 'ERP',
    status: 'In the demo',
    usedFor: 'Norvik plant stock balances, supplier master, receipts and AP invoices',
    reads: [
      'On-hand stock and open supply across Plant North, Plant Central, and Plant South',
      'Supplier master, bank accounts and approved supplier list (ASL)',
      'Purchase orders, receiving transactions and AP invoice distributions',
    ],
    writes: [
      'Replenishment requisitions and draft POs for buyer sign-off',
      'Provisional supplier master records after Onboarding specialist checks',
      'Invoice hold releases and GL coding proposals',
    ],
    authMethod: 'Service account with scoped Oracle REST Data Services & mTLS',
    digitalEmployees: [
      'Inventory data quality analyst',
      'Replenishment planner',
      'Onboarding specialist',
      'Receiving & invoice clerk',
      'Exceptions analyst',
      'Payments & close analyst',
    ],
  },
  {
    id: 'nc-oracle-fusion',
    initials: 'OFC',
    name: 'Oracle Fusion Cloud ERP',
    category: 'ERP',
    status: 'Native connector',
    usedFor: 'Cloud purchasing, inventory balances and subledger payables',
    reads: [
      'Inventory organization balances and min-max thresholds',
      'Supplier site profiles, tax registrations and banking details',
      'Payables invoices, receipts and ledger period close status',
    ],
    writes: [
      'Draft purchase requisitions and change order requests',
      'Payables match recommendations and hold reason codes',
      'Journal accrual drafts for Controller review',
    ],
    authMethod: 'OAuth 2.0 JWT bearer assertion via Oracle IDCS',
    digitalEmployees: [
      'Replenishment planner',
      'Onboarding specialist',
      'Exceptions analyst',
      'Payments & close analyst',
    ],
  },
  {
    id: 'nc-netsuite',
    initials: 'NS',
    name: 'NetSuite',
    category: 'ERP',
    status: 'Native connector',
    usedFor: 'Subsidiary purchase orders, item receipts and vendor bills',
    reads: [
      'Item locations, reorder points and open transfer orders',
      'Vendor records, currency schedules and approval hierarchies',
      'Vendor bills, item receipts and open payables aging',
    ],
    writes: [
      'Pending approval purchase orders and vendor bill match drafts',
      'Exception case annotations linked to bill variance lines',
    ],
    authMethod: 'OAuth 2.0 M2M certificate authentication (RESTlets & SuiteTalk)',
    digitalEmployees: [
      'Buying assistant',
      'Receiving & invoice clerk',
      'Exceptions analyst',
    ],
  },
  {
    id: 'nc-dynamics-365',
    initials: 'D365',
    name: 'Microsoft Dynamics 365',
    category: 'ERP',
    status: 'Native connector',
    usedFor: 'Supply chain warehouse stock, vendor collaboration and AP journals',
    reads: [
      'On-hand inventory by site, warehouse and safety stock policy',
      'Confirmed purchase orders, product receipts and vendor invoices',
      'Vendor bank account workflows and financial dimensions',
    ],
    writes: [
      'Planned order firming proposals and draft vendor invoice journals',
      'Hold flags when three-way match tolerance is exceeded',
    ],
    authMethod: 'Microsoft Entra ID app registration with least-privilege RBAC',
    digitalEmployees: [
      'Inventory data quality analyst',
      'Replenishment planner',
      'Exceptions analyst',
    ],
  },
  {
    id: 'nc-infor',
    initials: 'INF',
    name: 'Infor',
    category: 'ERP',
    status: 'On request',
    usedFor: 'Discrete manufacturing BOM demand, shop receipts and supplier payables',
    reads: [
      'BOM component allocations, warehouse lots and work-order demand',
      'PO schedules, ASN receipts and supplier quality records',
    ],
    writes: [
      'Shortage requisition proposals and invoice variance flags',
    ],
    authMethod: 'ION API Gateway OAuth 2.0 service token',
    digitalEmployees: [
      'Replenishment planner',
      'Receiving & invoice clerk',
    ],
  },

  // Procurement and supplier
  {
    id: 'nc-ariba',
    initials: 'AR',
    name: 'SAP Ariba',
    category: 'Procurement and supplier',
    status: 'Native connector',
    usedFor: 'Supplier questionnaires, RFx bids, catalogs and ASN notices',
    reads: [
      'Supplier registration questionnaires, certificates and tax forms',
      'Sourcing event bid sheets, catalog pricing and contract terms',
      'Order confirmations and advance ship notices (ASNs)',
    ],
    writes: [
      'Structured supplier onboarding checklists and clarification requests',
      'Draft RFx award comparisons for Category manager review',
    ],
    authMethod: 'OAuth 2.0 API key + client secret via SAP Ariba Developer Portal',
    digitalEmployees: [
      'Sourcing analyst',
      'Onboarding specialist',
      'Buying assistant',
    ],
  },
  {
    id: 'nc-coupa',
    initials: 'CP',
    name: 'Coupa',
    category: 'Procurement and supplier',
    status: 'In the demo',
    usedFor: 'Shortage requisitions, supplier onboarding checks and PO dispatch',
    reads: [
      'Approved shortage requisitions, supplier risk profiles and contracts',
      'Supplier portal submissions (banking, tax ID and origin declarations)',
      'Contract price schedules for NX-800 module sourcing',
    ],
    writes: [
      'Supplier onboarding completion status and contract pricing lookups',
      'Draft POs queued for buyer release above daily limits',
      'Exception case links back to source requisition',
    ],
    authMethod: 'OAuth 2.0 client credentials stored in Console vault',
    digitalEmployees: [
      'Sourcing analyst',
      'Onboarding specialist',
      'Buying assistant',
      'Replenishment planner',
    ],
  },
  {
    id: 'nc-jaggaer',
    initials: 'JG',
    name: 'Jaggaer',
    category: 'Procurement and supplier',
    status: 'Native connector',
    usedFor: 'Direct material RFQ comparisons, supplier scoring and PO schedules',
    reads: [
      'Direct component supplier quotes, lead times and MOQ tiers',
      'Supplier compliance documents and quality audit dates',
    ],
    writes: [
      'Normalized bid comparison matrices and onboarding task updates',
    ],
    authMethod: 'Scoped OAuth 2.0 client token with IP allowlisting',
    digitalEmployees: [
      'Sourcing analyst',
      'Onboarding specialist',
    ],
  },
  {
    id: 'nc-ivalua',
    initials: 'IV',
    name: 'Ivalua',
    category: 'Procurement and supplier',
    status: 'On request',
    usedFor: 'Supplier lifecycle workflows, contract clauses and spend analytics',
    reads: [
      'Supplier qualification workflows, certificates and contract metadata',
      'Category spend baselines and preferred supplier rankings',
    ],
    writes: [
      'Draft qualification review summaries and escalation tasks',
    ],
    authMethod: 'OAuth 2.0 / OpenID Connect service principal',
    digitalEmployees: [
      'Sourcing analyst',
      'Onboarding specialist',
    ],
  },

  // Trade compliance
  {
    id: 'nc-oracle-gtm',
    initials: 'GTM',
    name: 'Oracle Global Trade Management',
    category: 'Trade compliance',
    status: 'In the demo',
    usedFor: 'Screening, classification and holds; approved suggestions written back',
    reads: [
      'Restricted party & sanctions screening results for new suppliers',
      'HS tariff classifications, ECCN codes and preferential origin rules',
      'Customs duty estimates and cross-border shipment holds',
    ],
    writes: [
      'Draft HS classification and origin review recommendations',
      'Compliance screening log entries and approved hold releases',
    ],
    authMethod: 'OAuth 2.0 service account with mTLS client certificate',
    digitalEmployees: [
      'Trade compliance analyst',
      'Onboarding specialist',
      'Exceptions analyst',
    ],
  },
  {
    id: 'nc-sap-gts',
    initials: 'GTS',
    name: 'SAP Global Trade Services',
    category: 'Trade compliance',
    status: 'Native connector',
    usedFor: 'Sanctioned party list screening, export licenses and customs declarations',
    reads: [
      'Sanctioned party screening hits, embargo checks and license balances',
      'Customs product classification and country-of-origin certificates',
    ],
    writes: [
      'Trade compliance officer review packets and approved release flags',
    ],
    authMethod: 'X.509 certificate authentication over SAP Cloud Connector',
    digitalEmployees: [
      'Trade compliance analyst',
      'Exceptions analyst',
    ],
  },
  {
    id: 'nc-descartes',
    initials: 'DS',
    name: 'Descartes',
    category: 'Trade compliance',
    status: 'Native connector',
    usedFor: 'Denied-party watchlist screening and tariff lookup for bought-in parts',
    reads: [
      'Global sanctions, PEP and export-control watchlists',
      'Harmonized tariff duty schedules by origin and destination',
    ],
    writes: [
      'Screening audit trail tokens and clearance status notes',
    ],
    authMethod: 'API key stored in vault + HMAC request signing',
    digitalEmployees: [
      'Trade compliance analyst',
      'Onboarding specialist',
    ],
  },
  {
    id: 'nc-onesource',
    initials: 'TR',
    name: 'Thomson Reuters ONESOURCE',
    category: 'Trade compliance',
    status: 'On request',
    usedFor: 'Indirect tax determination, FTA origin qualification and duty audit',
    reads: [
      'VAT/GST and import duty rate tables across manufacturing corridors',
      'Supplier FTA origin certificates and tariff shift determinations',
    ],
    writes: [
      'Invoice duty variance calculations and compliance workpapers',
    ],
    authMethod: 'OAuth 2.0 client credentials via ONESOURCE API Gateway',
    digitalEmployees: [
      'Trade compliance analyst',
      'Exceptions analyst',
    ],
  },

  // Supply chain and inventory
  {
    id: 'nc-kinaxis',
    initials: 'KX',
    name: 'Kinaxis',
    category: 'Supply chain and inventory',
    status: 'Native connector',
    usedFor: 'Multi-plant supply/demand pegging, lead-time alerts and shortage scenarios',
    reads: [
      'Multi-echelon component supply pegging and weeks-of-cover projections',
      'Supplier allocation constraints and plant build schedules',
    ],
    writes: [
      'Shortage risk annotations and replenishment scenario inputs',
    ],
    authMethod: 'OAuth 2.0 client credentials with scenario-scoped permissions',
    digitalEmployees: [
      'Inventory risk analyst',
      'Replenishment planner',
      'Daily briefing assistant',
    ],
  },
  {
    id: 'nc-blue-yonder',
    initials: 'BY',
    name: 'Blue Yonder',
    category: 'Supply chain and inventory',
    status: 'Native connector',
    usedFor: 'Demand forecasts, safety stock targets and warehouse dispatch status',
    reads: [
      'Statistical component demand forecasts and safety stock buffers',
      'Inbound shipment ETAs and warehouse put-away queues',
    ],
    writes: [
      'Replenishment order proposals within buyer autonomy limits',
    ],
    authMethod: 'Luminate Platform OAuth 2.0 service principal',
    digitalEmployees: [
      'Inventory risk analyst',
      'Replenishment planner',
    ],
  },
  {
    id: 'nc-o9',
    initials: 'o9',
    name: 'o9',
    category: 'Supply chain and inventory',
    status: 'On request',
    usedFor: 'Integrated business planning signals and supplier capacity risk flags',
    reads: [
      'S&OP component demand consensus and allocation gap alerts',
      'Alternative supplier qualification readiness signals',
    ],
    writes: [
      'Assessed shortage mitigation summaries for supply planners',
    ],
    authMethod: 'OAuth 2.0 bearer token scoped to planning tenant',
    digitalEmployees: [
      'Inventory risk analyst',
      'Daily briefing assistant',
    ],
  },
  {
    id: 'nc-manhattan',
    initials: 'MH',
    name: 'Manhattan',
    category: 'Supply chain and inventory',
    status: 'Native connector',
    usedFor: 'Bin-level warehouse counts, receiving docks and ASN exceptions',
    reads: [
      'Bin inventory balances, quarantine holds and cycle-count adjustments',
      'Receiving dock logs and short-shipped lot discrepancies',
    ],
    writes: [
      'Stock verification flags for Inventory data quality analyst review',
    ],
    authMethod: 'REST OAuth 2.0 service account scoped per plant',
    digitalEmployees: [
      'Inventory data quality analyst',
      'Receiving & invoice clerk',
    ],
  },

  // Data platforms
  {
    id: 'nc-databricks',
    initials: 'DB',
    name: 'Databricks',
    category: 'Data platforms',
    status: 'In the demo',
    usedFor: 'Trusted inventory snapshots, supplier risk tables and audit analytics',
    reads: [
      'Verified Plant North, Plant Central, and Plant South inventory position tables',
      'Lead-time variance, scrap rates and supplier on-time metrics',
      'Cross-process exception telemetry for daily executive briefs',
    ],
    writes: [
      'Trusted position checkpoint stamps and anomaly check flags',
      'Daily brief rollup snapshots after Stage 3 sign-off',
    ],
    authMethod: 'Service principal OAuth M2M token scoped to Unity Catalog',
    digitalEmployees: [
      'Inventory data quality analyst',
      'Inventory enquiries assistant',
      'Inventory risk analyst',
      'Daily briefing assistant',
      'Supervisor',
    ],
  },
  {
    id: 'nc-snowflake',
    initials: 'SF',
    name: 'Snowflake',
    category: 'Data platforms',
    status: 'Native connector',
    usedFor: 'Governed ERP snapshots, historical spend marts and SLA reporting',
    reads: [
      'Curated inventory, PO and invoice match history tables',
      'Supplier quality and delivery variance benchmarks',
    ],
    writes: [
      'Read-only audit query views and verified close metrics',
    ],
    authMethod: 'Key-pair RSA authentication with dedicated read role',
    digitalEmployees: [
      'Inventory enquiries assistant',
      'Daily briefing assistant',
      'Supervisor',
    ],
  },
  {
    id: 'nc-bigquery',
    initials: 'BQ',
    name: 'Google BigQuery',
    category: 'Data platforms',
    status: 'Native connector',
    usedFor: 'Cross-plant stock telemetry, invoice exception cohorts and KPI queries',
    reads: [
      'Partitioned stock ledger tables and procurement cycle-time marts',
      'Compliance hold analytics and variance trend datasets',
    ],
    writes: [
      'Structured brief digest rows and Supervisor metric summaries',
    ],
    authMethod: 'Workload Identity Federation service account with dataset IAM',
    digitalEmployees: [
      'Inventory enquiries assistant',
      'Daily briefing assistant',
    ],
  },

  // Work and documents
  {
    id: 'nc-servicenow',
    initials: 'SN',
    name: 'ServiceNow',
    category: 'Work and documents',
    status: 'Native connector',
    usedFor: 'Supplier onboarding tickets, access approvals and exception routing',
    reads: [
      'Open supplier onboarding tasks, SLA timers and assignment groups',
      'ERP feed incident tickets raised by Integration ops',
    ],
    writes: [
      'Pre-populated onboarding checklist notes and escalation incidents',
    ],
    authMethod: 'OAuth 2.0 client credentials with table-level ACLs',
    digitalEmployees: [
      'Onboarding specialist',
      'Supervisor',
    ],
  },
  {
    id: 'nc-jira',
    initials: 'JR',
    name: 'Jira',
    category: 'Work and documents',
    status: 'Native connector',
    usedFor: 'Governance change requests, connector rollouts and defect tracking',
    reads: [
      'Change request backlog items, staging test status and approvals',
    ],
    writes: [
      'Verification comments linked to Change request records',
    ],
    authMethod: 'OAuth 2.0 (3LO) / scoped API token stored in vault',
    digitalEmployees: [
      'Supervisor',
    ],
  },
  {
    id: 'nc-docusign',
    initials: 'DSG',
    name: 'DocuSign',
    category: 'Work and documents',
    status: 'Native connector',
    usedFor: 'Master supply agreements, NDAs and trade origin declarations',
    reads: [
      'Envelope signature status, executed PDFs and completion timestamps',
      'Counter-signature status for supplier banking addenda',
    ],
    writes: [
      'Draft NDA and supplier onboarding packet envelopes for human send',
    ],
    authMethod: 'OAuth 2.0 JWT Grant with RSA key in Console vault',
    digitalEmployees: [
      'Onboarding specialist',
      'Trade compliance analyst',
    ],
  },
  {
    id: 'nc-sharepoint',
    initials: 'SP',
    name: 'Microsoft SharePoint',
    category: 'Work and documents',
    status: 'Native connector',
    usedFor: 'Policy manuals, supplier certificates, customs rulings and briefs',
    reads: [
      'Procurement policies, CoO certificates and quality audit files',
      'Archived supplier tax & bank verification documents',
    ],
    writes: [
      'Published daily one-page briefs into governed operations libraries',
    ],
    authMethod: 'Microsoft Graph OAuth 2.0 app permissions (Sites.Selected)',
    digitalEmployees: [
      'Onboarding specialist',
      'Trade compliance analyst',
      'Daily briefing assistant',
    ],
  },
  {
    id: 'nc-slack',
    initials: 'SL',
    name: 'Slack',
    category: 'Work and documents',
    status: 'Native connector',
    usedFor: 'Daily operational briefs and human approval notifications',
    reads: [
      'Channel acknowledgements on escalated inbox case threads',
    ],
    writes: [
      'Daily one-page brief summaries and Supervisor incident alerts',
    ],
    authMethod: 'OAuth 2.0 Bot Token scoped to approved operations channels',
    digitalEmployees: [
      'Daily briefing assistant',
      'Inventory enquiries assistant',
      'Supervisor',
    ],
  },
  {
    id: 'nc-teams',
    initials: 'MT',
    name: 'Microsoft Teams',
    category: 'Work and documents',
    status: 'Native connector',
    usedFor: 'Plant daily briefs, buyer alerts and exception triage messages',
    reads: [
      'Reply threads in plant supply and finance review channels',
    ],
    writes: [
      'Morning brief cards and deep links to Console Inbox decisions',
    ],
    authMethod: 'Microsoft Graph OAuth 2.0 webhook & bot registration',
    digitalEmployees: [
      'Daily briefing assistant',
      'Supervisor',
    ],
  },

  // Banking and payments
  {
    id: 'nc-swift',
    initials: 'SW',
    name: 'SWIFT',
    category: 'Banking and payments',
    status: 'Native connector',
    usedFor: 'Bank BIC/IBAN validation and cross-border settlement confirmations',
    reads: [
      'SWIFT BIC directory checks, ISO 20022 status reports and MT940 statements',
      'Cleared wire settlement references for period-end reconciliation',
    ],
    writes: [
      'Read-only bank matching evidence attached to close packets (no release rights)',
    ],
    authMethod: 'SWIFT Alliance API mTLS hardware-backed certificate',
    digitalEmployees: [
      'Onboarding specialist',
      'Payments & close analyst',
    ],
  },
  {
    id: 'nc-kyriba',
    initials: 'KY',
    name: 'Kyriba',
    category: 'Banking and payments',
    status: 'Native connector',
    usedFor: 'Payment batch staging, bank cash positions and treasury reconciliation',
    reads: [
      'Daily bank cash positions, payment batch statuses and bank rejects',
      'Multi-currency settlement statements for AP close reconciliation',
    ],
    writes: [
      'Staged payment proposals awaiting Controller / Treasury two-person release',
    ],
    authMethod: 'OAuth 2.0 client credentials + PGP signed payload validation',
    digitalEmployees: [
      'Payments & close analyst',
    ],
  },
];

/**
 * Odoo Community, self-hosted, is Norvik's ERP and purchasing system in Live
 * sandbox mode (decision 5 Dec 2026). It reaches Odoo through the integration
 * gateway; the browser never holds a key.
 */
export const ODOO_LIVE_CONNECTOR: NativeConnectorRecord = {
  id: 'nc-odoo',
  initials: 'OD',
  name: 'Odoo Community',
  category: 'ERP',
  status: 'Live sandbox',
  usedFor: 'Norvik supplier master, purchase orders, receipts and supplier bills, live in a sandbox',
  reads: [
    'Supplier master and bank accounts, for duplicate and bank-reuse checks',
    'Purchase orders, received quantities and supplier bills, for three-way match',
    'Vendor price lists and purchase agreements',
  ],
  writes: [
    'One supplier record at activation, payment blocked until bank verification (from slice 2b)',
    'Bill posted within tolerance, or held with a reason (from slice 2c)',
  ],
  authMethod: 'API key held by the integration gateway (JSON-2 API), dedicated non-admin user, 90-day expiry',
  digitalEmployees: [
    'Sourcing analyst',
    'Onboarding specialist',
    'Buying assistant',
    'Receiving & invoice clerk',
    'Exceptions analyst',
    'Payments & close analyst',
  ],
};

/** Systems the seeded story names as Norvik's own; in Live sandbox mode Odoo takes their place. */
const SEEDED_STORY_SYSTEMS = new Set(['nc-oracle-ebs', 'nc-coupa']);

/**
 * The catalogue for the current data source. Seeded mode is unchanged. Live
 * sandbox mode adds Odoo first and shows Oracle E-Business Suite and Coupa as
 * planned connectors, so the page never claims a system is live when it isn't.
 */
export function getNativeConnectors(dataSource: DataSource): NativeConnectorRecord[] {
  if (dataSource === 'Seeded') return NATIVE_CONNECTORS;
  return [
    ODOO_LIVE_CONNECTOR,
    ...NATIVE_CONNECTORS.map((nc) =>
      SEEDED_STORY_SYSTEMS.has(nc.id) ? { ...nc, status: 'Planned' as const } : nc,
    ),
  ];
}
