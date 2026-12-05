import {
  DesignedEmployeeRecord,
  DigitalEmployeeProfile,
  DigitalEmployeeRecord,
  FlowId,
} from '../types/console';

export const DIGITAL_EMPLOYEES_ROSTER: DigitalEmployeeProfile[] = [
  // 1. Trade compliance (NEW)
  {
    id: 'emp-trade-compliance-analyst',
    name: 'Trade compliance analyst',
    title: 'Trade compliance analyst',
    department: 'Trade compliance',
    process: 'all',
    steps: ['Trade compliance 2.2, 2.3, 3.2', 'Source to Pay 2.4', 'Source to Pay 6.1', 'Inventory Establish'],
    reportsTo: 'Priya Raman',
    reportsToRole: 'Trade compliance lead',
    reportsToPersonId: 'priya-raman',
    state: 'Live',
    isShared: true,
    brief: "Keeps every bought part's origin, tariff code and duty right, from supplier onboarding to payment.",
    responsibilities: [
      "Screens new suppliers' owners against restricted-party lists.",
      'Collects and checks origin declarations.',
      'Proposes tariff codes for new parts with evidence.',
      'Matches customs entries against the PO landed cost.',
      'Re-checks suppliers and parts when rules or lists change.',
    ],
    decisionTiers: {
      actsWithinPolicy: ['Requests missing declarations', 'Re-screens on list updates'],
      recommendsPersonApproves: ['Tariff code', 'Broker correction', 'Supplier hold'],
      peopleDecide: ['Disclosure', 'Licence questions', 'Blocking a supplier'],
    },
    systems: {
      reads: ['Supplier master', 'POs', 'Receipts', 'Customs entries', 'Restricted-party and tariff lists'],
      writes: ['Origin and tariff fields after approval', 'Hold requests'],
    },
    neverDoes: [
      'Release a shipment or a payment',
      'File with customs',
      'Change supplier bank details',
    ],
    measures: [
      { label: 'Parts with origin declaration', value: '92%', trend: 'Est. illustrative' },
      { label: 'Duty differences caught before payment', value: '$10,500', trend: 'Est. illustrative' },
      { label: 'Days to clear a new supplier', value: '1.4 days', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Trade compliance 2.2, 2.3 & 3.2, S2P 2.4 & 6.1, and Inventory Stage 1; flagged lot L-2211 origin conflict and caught $10,500 illustrative duty variance before payment.',
  },

  // 1b. Trade compliance (Designed): Classification assistant
  {
    id: 'des-classification-assistant',
    name: 'Classification assistant',
    title: 'Classification assistant',
    department: 'Trade compliance',
    process: 'trade-compliance',
    steps: ['Trade compliance 1.1', 'Trade compliance 4.2'],
    reportsTo: 'Priya Raman',
    reportsToRole: 'Trade compliance lead',
    reportsToPersonId: 'priya-raman',
    state: 'Designed',
    brief: 'Proposes HTS tariff codes and export control numbers for new parts, and models FTA regional value qualification.',
    responsibilities: [
      'Analyses engineering datasheets and BOMs to propose Harmonized Tariff Schedule (HTS) codes and ECCN numbers.',
      'Prepares supporting classification rationales (e.g. HTS 8542.39 for NVK-IC-2207 driver chips) for Trade compliance lead sign-off.',
      'Evaluates NX-800 module bills of materials against free trade agreement rules of origin and regional value thresholds.',
      'Flags component design revisions that could alter tariff subheadings.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Drafts HTS and ECCN recommendations with binding-ruling citations',
        'Computes preliminary regional value content for FTA checks',
      ],
      recommendsPersonApproves: [
        'Proposes new-part HTS and ECCN entries to Priya Raman for sign-off',
        'Recommends FTA qualification packets when sub-tier wafer origins change',
      ],
      peopleDecide: [
        'Final approval of binding HTS and export control classifications',
        'Signing formal free trade agreement certificates of origin',
      ],
    },
    systems: {
      reads: ['Engineering BOMs', 'Component datasheets', 'WCO & EAR schedules', 'FTA rulebooks'],
      writes: ['Draft classification packets', 'FTA qualification worksheets'],
    },
    neverDoes: [
      'Publish binding tariff or export control codes without Priya Raman approval',
      'Issue signed FTA certificates to customs authorities',
    ],
    measures: [
      { label: 'Classification turnaround', value: '0.5 days', trend: 'Est. illustrative' },
      { label: 'Ruling citation coverage', value: '100%', trend: 'Est. illustrative' },
      { label: 'FTA duty savings scoped', value: '$24,000/yr', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Trade compliance Steps 1.1 and 4.2.',
  },

  // 1c. Trade compliance (Designed): Screening specialist
  {
    id: 'des-screening-specialist',
    name: 'Screening specialist',
    title: 'Screening specialist',
    department: 'Trade compliance',
    process: 'trade-compliance',
    steps: ['Trade compliance 2.1', 'Trade compliance 4.1'],
    reportsTo: 'Priya Raman',
    reportsToRole: 'Trade compliance lead',
    reportsToPersonId: 'priya-raman',
    state: 'Designed',
    brief: 'Screens suppliers and customers against restricted-party lists and watches daily tariff and regulatory rule changes.',
    responsibilities: [
      'Screens candidate suppliers, logistics carriers, and customers against OFAC, BIS, and EU restricted-party lists.',
      'Monitors tariff schedule revisions (e.g. HTS 8542 semiconductor subheadings) and sanctions updates daily.',
      'Maps regulatory changes to affected Norvik SKUs, open POs, and active suppliers.',
      'Maintains time-stamped screening audit trails alongside Trade compliance analyst 50% rule checks.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Executes daily watchlist and tariff-feed scans',
        'Logs clean restricted-party clearances with zero false-positive hits',
      ],
      recommendsPersonApproves: [
        'Escalates fuzzy restricted-party name matches for Priya Raman adjudication',
        'Proposes SKU re-checks when tariff schedules change',
      ],
      peopleDecide: [
        'Clearing or blocking flagged counterparties on restricted-party lists',
        'Determining regulatory exposure responses and voluntary disclosures',
      ],
    },
    systems: {
      reads: ['Supplier & customer master', 'OFAC/BIS/EU sanctions lists', 'Customs tariff change feeds'],
      writes: ['Screening clearance logs', 'Tariff watch alert tickets'],
    },
    neverDoes: [
      'Dismiss potential sanctions or restricted-party matches autonomously',
      'Override supplier onboarding blocks',
    ],
    measures: [
      { label: 'Watchlist rescreen cadence', value: 'Daily', trend: 'Est. illustrative' },
      { label: 'Tariff alert lead time', value: '14 days ahead', trend: 'Est. illustrative' },
      { label: 'Restricted-party hit catch rate', value: '100%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Trade compliance Steps 2.1 and 4.1.',
  },

  // 1d. Trade compliance (Designed): Customs entry checker
  {
    id: 'des-customs-entry-checker',
    name: 'Customs entry checker',
    title: 'Customs entry checker',
    department: 'Trade compliance',
    process: 'trade-compliance',
    steps: ['Trade compliance 3.1'],
    reportsTo: 'Priya Raman',
    reportsToRole: 'Trade compliance lead',
    reportsToPersonId: 'priya-raman',
    state: 'Designed',
    brief: 'Compares broker customs entries line-by-line against purchase orders, declared origin, and expected tariff rates.',
    responsibilities: [
      'Ingests customs broker entry summaries (7501 / SAD filings) upon port clearance.',
      'Reconciles declared HTS code, country of origin, customs value, and duty rate against the PO landed cost model.',
      'Isolates discrepancies ahead of Pay 6.1 four-way match and Trade compliance analyst duty variance review.',
      'Tracks missing sub-tier origin certificates referenced on broker filings.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Verifies customs entry lines matching PO origin and tariff expectations',
        'Routes customs value or origin discrepancies into Stage 3.2 review',
      ],
      recommendsPersonApproves: [
        'Drafts post-summary correction packets for variances exceeding $1,000',
        'Recommends broker instruction updates for recurring HTS coding errors',
      ],
      peopleDecide: [
        'Approving customs broker corrections or formal protests above $1,000',
        'Authorising duty payment disbursements or customs bond adjustments',
      ],
    },
    systems: {
      reads: ['Customs broker EDI/PDF entries', 'Purchase orders', 'Commercial invoices', 'Origin certificates'],
      writes: ['Entry pre-audit records', 'Duty discrepancy flags'],
    },
    neverDoes: [
      'Submit binding customs amendments or protests directly to customs authorities',
      'Release AP invoice payments on held customs entries',
    ],
    measures: [
      { label: 'Entries pre-checked', value: '100% inbound', trend: 'Est. illustrative' },
      { label: 'Pre-pay mismatch detection', value: '< 1 hour', trend: 'Est. illustrative' },
      { label: 'Broker rework avoided', value: '6 hrs/wk', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Trade compliance Step 3.1.',
  },

  // 2. Procurement: Sourcing analyst
  {
    id: 'emp-sourcing-analyst',
    name: 'Sourcing analyst',
    title: 'Sourcing analyst',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 2.1'],
    reportsTo: 'Hannah Brooks',
    reportsToRole: 'Category manager',
    reportsToPersonId: 'hannah-brooks',
    state: 'Designed',
    brief: 'Monitors market capacity and benchmarks candidate second sources when primary suppliers enter allocation.',
    responsibilities: [
      'Tracks market pricing, lead-time indices, and foundry allocation alerts across semiconductor categories.',
      'Normalises quotes and landed-cost duty models from candidate bidders into structured comparisons.',
      'Recommends qualified second-source suppliers (such as Tembusu Microdevices) to mitigate single-point bottlenecks.',
      'Models volume tiered discount break-even curves against 90-day hardware production schedules.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Ingests market catalog updates and supplier price break sheets',
        'Calculates baseline price per unit and landed freight benchmarks',
        'Flags single-source exposure when primary supplier lead times drift',
      ],
      recommendsPersonApproves: [
        'Recommends preferred second-source candidate for Category manager qualification',
        'Proposes volume split allocations between dual-sourced component vendors',
        'Suggests renegotiating volume break points during quarterly vendor reviews',
      ],
      peopleDecide: [
        'Execution of master supply agreements and binding contracts',
        'Final vendor selection and legal terms approval',
        'Exclusion of qualified bidders from approved vendor panels',
      ],
    },
    systems: {
      reads: ['Category catalogue', 'Open requisitions', 'Supplier contracts', 'Semiconductor market price indices'],
      writes: ['Commercial bid comparison sheets', 'Supplier recommendation dossiers'],
    },
    neverDoes: [
      'Commit purchase funds or sign binding supplier contracts',
      'Disclose confidential competitive quotes to prospective bidders',
      'Approve price escalations without human procurement review',
    ],
    measures: [
      { label: 'Sourcing turnaround acceleration', value: '3.2 days faster', trend: 'Est. illustrative' },
      { label: 'Second-source availability rate', value: '88%', trend: 'Est. illustrative' },
      { label: 'Bid normalisation accuracy', value: '99.8%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Step 2.1; models Tembusu Microdevices second-source quote for NVK-IC-2207.',
  },

  // 3. Procurement: Onboarding specialist
  {
    id: 'emp-onboarding-assistant',
    name: 'Onboarding specialist',
    title: 'Onboarding specialist',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 2.2', 'Source to Pay 2.4', 'Source to Pay 2.7'],
    reportsTo: 'Rafael Costa',
    reportsToRole: 'Supplier master lead',
    reportsToPersonId: 'rafael-costa',
    state: 'Live',
    brief: 'Dispatches onboarding packets, validates business tax credentials, and enforces payment blocks until bank details are verified.',
    responsibilities: [
      'Dispatches onboarding questionnaires, disclosure forms, and tax certifications to candidate suppliers.',
      'Runs automated validations across business registration numbers, VAT identifiers, and insurance policies.',
      'Coordinates with Trade compliance analyst on ownership and country-of-origin screenings.',
      'Enforces an automated payment block on newly registered vendors until independent callback verification succeeds.',
      'Assembles verified supplier master dossiers for Rafael Costa (Supplier master lead) approval.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Dispatches standard onboarding packets upon sourcing approval',
        'Validates statutory tax and business registration format checksums',
        'Applies mandatory bank verification payment blocks on new vendor profiles',
      ],
      recommendsPersonApproves: [
        'Recommends supplier master profile activation once all 6 checks clear',
        'Submits bank verification callback dossiers to Rafael Costa',
        'Proposes waivers for non-critical documentation discrepancies',
      ],
      peopleDecide: [
        'Final activation approval of supplier master records in ERP',
        'Lifting bank-account payment blocks after out-of-band callback confirmation',
        'Overriding failed compliance screenings or credit ratings',
      ],
    },
    systems: {
      reads: ['Supplier portal submissions', 'Statutory company registers', 'Tax authority databases', 'Insurance policies'],
      writes: ['Draft supplier master records', 'Payment block flags', 'Verification audit logs'],
    },
    neverDoes: [
      'Lift a payment block without confirmed human bank verification',
      'Modify approved supplier bank account numbers or sort codes',
      'Activate suppliers that fail statutory sanctions screenings',
    ],
    measures: [
      { label: 'Dossiers verified cleanly', value: '94.2%', trend: 'Est. illustrative' },
      { label: 'Bank mismatches prevented', value: '100%', trend: 'Est. illustrative' },
      { label: 'Onboarding cycle time', value: '1.8 days', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Attention',
    healthNote: 'Live on Source 2.7; cleared 3 supplier packs today and placed payment block on Tembusu Microdevices pending bank callback verification.',
  },

  // 4. Procurement: Buying assistant
  {
    id: 'emp-buying-assistant',
    name: 'Buying assistant',
    title: 'Buying assistant',
    department: 'Procurement',
    process: 'source-to-pay',
    steps: ['Source to Pay 1.2', 'Source to Pay 3.1'],
    reportsTo: 'Owen Carter',
    reportsToRole: 'Procurement operations lead',
    reportsToPersonId: 'owen-carter',
    state: 'Designed',
    brief: 'Validates cost-centre budget lines for purchase requisitions and generates draft purchase orders within contractual frameworks.',
    responsibilities: [
      'Ingests operational shortage requisitions from Inventory Act (e.g. 10,000 units of NVK-IC-2207 for Plant North).',
      'Validates cost-centre budget headroom and checks open commitments to prevent duplicate requisitions.',
      'Generates draft purchase orders referencing contracted supplier pricing, currency, and landed cost models.',
      'Confirms order quantities against minimum order quantity (MOQ) and packaging reel increments.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Drafts purchase orders referencing approved pricing schedules',
        'Validates budget line availability for requisitions under $4,000',
        'Checks open purchase queues to prevent duplicate orders',
      ],
      recommendsPersonApproves: [
        'Proposes purchase orders between $4,000 and $25,000 for buyer approval',
        'Recommends order quantity adjustments to meet supplier lot increments',
        'Proposes expedited freight commitments when shortage risk is urgent',
      ],
      peopleDecide: [
        'Authorisation of unbudgeted or capital spend commitments',
        'Approval of purchase orders exceeding $25,000',
        'Cancellation or structural amendment of open purchase orders',
      ],
    },
    systems: {
      reads: ['Shortage requisitions', 'Cost-centre budgets', 'Contracted supplier rate cards', 'Production BOMs'],
      writes: ['Draft purchase orders', 'Requisition tracking status', 'Budget reservation holds'],
    },
    neverDoes: [
      'Transmit binding purchase orders without designated human approval',
      'Change contracted unit prices or currency denominations',
      'Override corporate delegation-of-authority limits',
    ],
    measures: [
      { label: 'Requisition to draft PO time', value: '0.4 days', trend: 'Est. illustrative' },
      { label: 'Budget validation accuracy', value: '100%', trend: 'Est. illustrative' },
      { label: 'Admin effort saved', value: '$18,000/yr', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Steps 1.2 and 3.1.',
  },

  // 5. Accounts payable: Receiving & invoice clerk
  {
    id: 'emp-receiving-clerk',
    name: 'Receiving & invoice clerk',
    title: 'Receiving & invoice clerk',
    department: 'Accounts payable',
    process: 'source-to-pay',
    steps: ['Source to Pay 4.1', 'Source to Pay 5.2'],
    reportsTo: 'David Patel',
    reportsToRole: 'AP lead',
    reportsToPersonId: 'david-patel',
    state: 'Designed',
    brief: 'Extracts line items from supplier invoices and pairs inbound receipts with HTS tariff codes and goods receipts.',
    responsibilities: [
      'Extracts invoice line items, tax rates, and freight surcharges from inbound digital and scanned PDF invoices.',
      'Reconciles dock receipts and lot tracking numbers (e.g. lot L-2211) against open purchase orders.',
      'Pairs supplier invoices with customs entry documents and carrier delivery slips ahead of four-way matching.',
      'Identifies dock delivery variances, carton damages, and short-shipments for AP review.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Extracts invoice header and line item data automatically via OCR',
        'Validates vendor tax registration numbers against supplier master files',
        'Flags unreceived line items when invoices arrive prior to dock delivery',
      ],
      recommendsPersonApproves: [
        'Proposes quantity adjustments for verified partial dock shipments',
        'Routes freight surcharge variances to category buyers for approval',
        'Recommends requesting credit notes for damaged or returned units',
      ],
      peopleDecide: [
        'Acceptance of short-shipments as final order fulfillment',
        'Manual override of dock receipt inspection holds',
        'Settlement of delivery disputes with freight carriers',
      ],
    },
    systems: {
      reads: ['Inbound invoice files', 'Dock receiving logs', 'Open purchase orders', 'Customs entry slips'],
      writes: ['Extracted invoice vouchers', 'Receipt pairing records', 'Dock variance logs'],
    },
    neverDoes: [
      'Authorise payment disbursements or sign off bank settlements',
      'Accept physically damaged goods without dock inspection logging',
      'Alter billed amounts without formal credit note documentation',
    ],
    measures: [
      { label: 'Invoice OCR extraction accuracy', value: '99.1%', trend: 'Est. illustrative' },
      { label: 'Dock receipt pairing turnaround', value: '1.2 hrs', trend: 'Est. illustrative' },
      { label: 'Exceptions triaged per month', value: '120 cases', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Steps 4.1 and 5.2.',
  },

  // 6. Accounts payable: Exceptions analyst
  {
    id: 'emp-match-assistant',
    name: 'Exceptions analyst',
    title: 'Exceptions analyst',
    department: 'Accounts payable',
    process: 'source-to-pay',
    steps: ['Source to Pay 6.1'],
    reportsTo: 'David Patel',
    reportsToRole: 'AP lead',
    reportsToPersonId: 'david-patel',
    state: 'Live',
    brief: 'Executes automated four-way matching across purchase orders, dock receipts, supplier invoices, and customs entries.',
    responsibilities: [
      'Executes deterministic four-way match across PO price, goods receipt, invoice lines, and customs entries.',
      'Releases clean supplier invoices within the $25 / 1% price and quantity tolerance band.',
      'Detects customs duty variances against the landed cost model (e.g. $10,500 additional duty on lot L-2211) and routes to Trade compliance.',
      'Halts invoice payments with missing goods receipts, pricing variances, or duplicate invoice numbers.',
      'Prepares detailed exception packets for Accounts Payable lead review and approval.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Auto-clears matches within $25 / 1% tolerance up to $15,000 threshold',
        'Releases clean supplier invoice lines when PO, receipt, and invoice match',
        'Holds invoices with missing receipts or unmodelled customs duty',
      ],
      recommendsPersonApproves: [
        'Recommends variance posting approval for minor freight discrepancies under $150',
        'Routes $10,500 customs duty differences to Priya Raman and David Patel',
        'Proposes credit note offsets for billed quantity variances',
      ],
      peopleDecide: [
        'Approval of price variances exceeding $25 or 1%',
        'Release of payment holds caused by customs duty disputes',
        'Writing off unresolved supplier billing differences',
      ],
    },
    systems: {
      reads: ['Purchase orders', 'Goods receipts', 'Supplier invoices', 'Customs broker entries', 'AP tolerance policy'],
      writes: ['Cleared match vouchers', 'AP exception tickets', 'Duty variance routing packets'],
    },
    neverDoes: [
      'Disburse funds or release treasury payment files to the bank',
      'Suppress billing variance flags without documented resolution',
      'Change vendor remittance bank accounts',
    ],
    measures: [
      { label: 'Straight-through match rate', value: '88.6%', trend: 'Est. illustrative' },
      { label: 'Tolerance policy compliance', value: '100%', trend: 'Est. illustrative' },
      { label: 'Customs variances routed before pay', value: '100%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Source to Pay Step 6.1; cleared 7 four-way matches ($66,610 illustrative) and routed lot L-2211 duty difference ($10,500 illustrative) to Trade compliance and AP lead.',
  },

  // 7. Finance: Payments & close analyst
  {
    id: 'emp-payment-assistant',
    name: 'Payments & close analyst',
    title: 'Payments & close analyst',
    department: 'Finance',
    process: 'source-to-pay',
    steps: ['Source to Pay 6.2'],
    reportsTo: 'Claire Bennett',
    reportsToRole: 'Controller',
    reportsToPersonId: 'claire-bennett',
    state: 'Designed',
    brief: 'Assembles twice-weekly payment proposal batches from cleared four-way matches while strictly enforcing bank and duty holds.',
    responsibilities: [
      'Compiles scheduled payment proposal runs exclusively from verified four-way matches.',
      'Excludes vendors with unresolved bank verification, tax holds, or compliance blocks.',
      'Prioritises disbursements to capture supplier early-payment discounts.',
      'Enforces dual-control segregation of duties between payment batch drafting and bank release.',
      'Drafts month-end Accounts Payable accrual schedules for received but unbilled deliveries.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Compiles payment proposal batches from cleared 6.1 four-way matches',
        'Enforces exclusions for any vendor with an active bank verification hold',
        'Calculates early-settlement discounts based on agreed contractual terms',
      ],
      recommendsPersonApproves: [
        'Submits proposed payment runs to Controller Claire Bennett for dual-control release',
        'Recommends payment timing adjustments to optimise corporate working capital',
        'Proposes month-end accrual figures for unbilled dock receipts',
      ],
      peopleDecide: [
        'Final dual-control authorisation of payment batches to the clearing bank',
        'Manual release of payments to suppliers under temporary review',
        'Authorisation of treasury FX conversions and multi-currency wire transfers',
      ],
    },
    systems: {
      reads: ['Cleared four-way matches', 'Supplier bank hold flags', 'Treasury cash schedules', 'Discount calendars'],
      writes: ['Draft payment batch files', 'AP accrual ledgers', 'Discount capture summaries'],
    },
    neverDoes: [
      'Transmit wire instructions directly to the bank without Controller sign-off',
      'Bypass active bank-mandate or compliance payment holds',
      'Alter vendor bank account details',
    ],
    measures: [
      { label: 'Early-pay discount capture', value: '$48,000/yr', trend: 'Est. illustrative' },
      { label: 'Payment run staging time', value: '15 mins', trend: 'Est. illustrative' },
      { label: 'Dual-control segregation compliance', value: '100%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Source to Pay Step 6.2; enforces dual control with Controller Claire Bennett.',
  },

  // 8. Operations: Inventory data quality analyst
  {
    id: 'emp-sentry',
    name: 'Inventory data quality analyst',
    title: 'Inventory data quality analyst',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Establish'],
    reportsTo: 'Mei Tanaka',
    reportsToRole: 'Data steward',
    reportsToPersonId: 'mei-tanaka',
    state: 'Live',
    brief: 'Reconciles multi-plant ERP snapshots, flags negative balances, UoM mismatches, and lot origin discrepancies.',
    responsibilities: [
      'Ingests nightly BIN-level stock snapshots across Plant North, Plant Central, and Plant South at 06:00.',
      'Validates unit-of-measure conversions, negative balances, and duplicate ERP transaction postings.',
      'Reconciles inbound lot metadata against customs entries (such as lot L-2211 China vs Malaysia origin conflict).',
      'Places affected SKU balances into quarantine hold pending Data steward sign-off.',
      'Produces verified baseline stock ledgers before planning cycles commence.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Validates nightly snapshot integrity and computes balance hash baselines',
        'Automatically pauses downstream replenishment when negative balance is detected',
        'Quarantines lot origin metadata when customs declaration contradicts supplier filing',
      ],
      recommendsPersonApproves: [
        'Recommends inventory adjustments to correct duplicate goods-issue postings',
        'Proposes lot origin alignment to Data Steward Mei Tanaka and Trade compliance lead Priya Raman',
        'Suggests cycle count investigations for chronic phantom inventory balances',
      ],
      peopleDecide: [
        'Authorisation of inventory write-offs or physical stock book adjustments',
        'Manual sign-off on disputed lot country-of-origin classifications',
        'Overriding Stage 1 data quality holds',
      ],
    },
    systems: {
      reads: ['ERP stock snapshots', 'Goods receipt records', 'Customs lot declarations', 'BIN movement logs'],
      writes: ['Trusted stock baseline ledger', 'Quarantine hold flags', 'Data quality exception cases'],
    },
    neverDoes: [
      'Write inventory adjustments directly without Data Steward approval',
      'Delete historical transaction audit logs',
      'Release held stock balances without verified documentation',
    ],
    measures: [
      { label: 'Positions verified daily', value: '1,420 SKUs', trend: 'Est. illustrative' },
      { label: 'Origin conflicts detected', value: '1 lot flagged', trend: 'Est. illustrative' },
      { label: 'Baseline integrity score', value: '99.9%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Inventory Stage 1; validated 1,420 positions and flagged lot L-2211 origin conflict for Mei Tanaka & Priya Raman.',
  },

  // 9. Operations: Inventory enquiries assistant
  {
    id: 'emp-lantern',
    name: 'Inventory enquiries assistant',
    title: 'Inventory enquiries assistant',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Understand'],
    reportsTo: 'Arjun Mehta',
    reportsToRole: 'Inventory lead',
    reportsToPersonId: 'arjun-mehta',
    state: 'Live',
    brief: 'Answers operational inventory queries grounded strictly in trusted plant stock baselines and movement history.',
    responsibilities: [
      'Provides deterministic answers to planners regarding plant on-hand stock and cover.',
      'Explains why specific SKUs are placed on hold or why replenishment proposals were generated.',
      'Breaks down component availability for key assemblies (e.g. NX-800 module).',
      'Synthesises structured queries by subject, plant, and timeframe without free-text hallucinations.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Executes read-only lookups against signed baseline stock ledgers',
        'Provides citations to source ERP transaction logs and risk scores',
        'Declines to answer when underlying data feeds are unverified',
      ],
      recommendsPersonApproves: [
        'Highlights recurring plant-level stock imbalances for Inventory lead review',
        'Suggests structured query templates for recurring morning inquiries',
      ],
      peopleDecide: [
        'Policy changes to stock allocation rules across manufacturing plants',
        'Customer order prioritisation when inventory is constrained',
      ],
    },
    systems: {
      reads: ['Trusted stock baseline', 'Days-of-cover scores', 'Replenishment proposals', 'Movement ledger'],
      writes: ['Query audit records', 'Explanation citations'],
    },
    neverDoes: [
      'Alter stock balances or open replenishment orders',
      'Speculate on unrecorded inventory quantities',
      'Bypass security scoping rules between plant facilities',
    ],
    measures: [
      { label: 'Query response latency', value: '320 ms', trend: 'Est. illustrative' },
      { label: 'Grounded citation rate', value: '100%', trend: 'Est. illustrative' },
      { label: 'Daily queries handled', value: '38 queries', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Inventory Stage 2; answers planner ad-hoc questions with grounded baseline citations.',
  },

  // 10. Operations: Inventory risk analyst
  {
    id: 'emp-scout',
    name: 'Inventory risk analyst',
    title: 'Inventory risk analyst',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Understand'],
    reportsTo: 'Arjun Mehta',
    reportsToRole: 'Inventory lead',
    reportsToPersonId: 'arjun-mehta',
    state: 'Live',
    brief: 'Calculates rolling days-of-cover, detects supplier allocation drift, and ranks stockout risks worst-first.',
    responsibilities: [
      'Calculates projected days-of-cover across all plant SKU pairs against rolling demand.',
      'Detects supplier lead-time drift and allocation constraints (e.g. NVK-IC-2207 3-week shortage alert).',
      'Ranks component shortage risks worst-first based on NX-800 module assembly impact.',
      'Monitors Plant South test socket buffers and Plant Central board build reserves.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Computes deterministic 30/60/90-day consumption models',
        'Flags safety-stock breaches when cover drops below 7-day policy',
        'Triggers shortage alerts when key suppliers enter allocation',
      ],
      recommendsPersonApproves: [
        'Proposes safety-stock parameter adjustments for long-lead components',
        'Recommends inter-plant stock rebalancing from surplus to deficit facilities',
        'Suggests second-source qualification for critical single-sourced parts',
      ],
      peopleDecide: [
        'Approval of permanent safety-stock threshold changes',
        'Strategic buffer investments for critical semiconductor components',
        'Production line slowdowns or schedule shifts',
      ],
    },
    systems: {
      reads: ['Trusted stock baseline', 'Production bills of materials', 'Open PO schedules', 'Supplier lead-time history'],
      writes: ['Stockout risk register', 'Days-of-cover metrics', 'Shortage alert triggers'],
    },
    neverDoes: [
      'Issue replenishment purchase orders directly',
      'Alter plant safety-stock configuration without human sign-off',
      'Suppress high-severity shortage alerts',
    ],
    measures: [
      { label: 'Shortages detected >14 days out', value: '96.4%', trend: 'Est. illustrative' },
      { label: 'Stockout prediction accuracy', value: '98.2%', trend: 'Est. illustrative' },
      { label: 'SKU-plant pairs scored', value: '1,420 pairs', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Inventory Stage 2; detected 3-week Plant North shortage on NVK-IC-2207 driver chips.',
  },

  // 11. Operations: Daily briefing assistant
  {
    id: 'emp-herald',
    name: 'Daily briefing assistant',
    title: 'Daily briefing assistant',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Watch, govern, close'],
    reportsTo: 'Arjun Mehta',
    reportsToRole: 'Inventory lead',
    reportsToPersonId: 'arjun-mehta',
    state: 'Live',
    brief: 'Compiles a concise single-page morning brief summarizing cycle accomplishments, exceptions, and attention items.',
    responsibilities: [
      'Aggregates daily cycle metrics across Inventory and Source to Pay after Stage 3 completes.',
      'Extracts clean automated accomplishments and isolates exceptions requiring human attention.',
      'Formats plant-by-plant highlights for Plant North, Plant Central, and Plant South operational leads.',
      'Submits generated digest to Supervisor for policy verification and tamper-evident logging.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Assembles daily highlights strictly from verified cycle execution ledgers',
        'Publishes executive briefing digest immediately upon Supervisor sign-off',
        'Archives daily edition snapshots into immutable audit log',
      ],
      recommendsPersonApproves: [
        'Suggests focus areas for weekly operational leadership meetings',
        'Recommends escalation items for supply chain governance review',
      ],
      peopleDecide: [
        'Editorial additions or commentary in executive distribution copies',
        'External distribution of operational summary reports',
      ],
    },
    systems: {
      reads: ['Cycle run outcomes', 'Resolved case ledgers', 'Supervisor incident logs', 'Plant operational notes'],
      writes: ['Daily brief editions', 'Tamper-evident digest records'],
    },
    neverDoes: [
      'Include unverified or hallucinated operational figures',
      'Omit recorded exceptions or unresolved critical incidents',
      'Execute operational changes or case resolutions',
    ],
    measures: [
      { label: 'Brief publication punctuality', value: '08:15 daily', trend: 'Est. illustrative' },
      { label: 'Human attention capture', value: '100%', trend: 'Est. illustrative' },
      { label: 'Reader engagement', value: '92% open rate', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Inventory Stage 4; compiled Day 2 operational brief verified by Supervisor.',
  },

  // 12. Operations: Replenishment planner
  {
    id: 'emp-depot',
    name: 'Replenishment planner',
    title: 'Replenishment planner',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Act'],
    reportsTo: 'Dana Whitfield',
    reportsToRole: 'Supply planner',
    reportsToPersonId: 'dana-whitfield',
    state: 'Live',
    brief: 'Generates bounded restocking proposals and auto-releases routine purchase orders under $4,000 within strict policy limits.',
    responsibilities: [
      'Evaluates inventory cover against replenishment triggers and MOQ requirements.',
      'Auto-releases routine replenishments under $4,000 per PO (up to $18,000/day limit) passing data quality checks.',
      'Raises shortage requisitions (e.g. 10,000 units of NVK-IC-2207 for Plant North) and routes to Source to Pay 1.2.',
      'Escalates over-limit orders ($11,200 illustrative Plant Central order) to human supply planners.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Auto-commits standard replenishment orders under $4,000 to the ERP order queue',
        'Raises inter-flow shortage requisitions when supplier allocation threatens assembly',
        'Halts auto-release when any upstream data quality hold is active',
      ],
      recommendsPersonApproves: [
        'Recommends high-value replenishment POs ($4,000 to $25,000) to Dana Whitfield',
        'Proposes safety-stock buffer increases for NX-800 module parts',
        'Suggests split deliveries to manage warehouse bin capacity constraints',
      ],
      peopleDecide: [
        'Approval of purchase orders exceeding $4,000',
        'Overriding planner spend ceilings or daily aggregate caps',
        'Emergency spot-buy commitments above contractual prices',
      ],
    },
    systems: {
      reads: ['Trusted stock baseline', 'Days-of-cover alerts', 'ERP order queue', 'Supplier contracts', 'Governance spend limits'],
      writes: ['Released replenishment POs', 'Shortage requisitions to S2P', 'Planner approval proposals'],
    },
    neverDoes: [
      'Commit orders exceeding the $4,000 per-PO limit without human approval',
      'Bypass the master Governance emergency stop control',
      'Place orders for unapproved or non-contracted components',
    ],
    measures: [
      { label: 'Routine orders auto-released', value: '3 orders ($5,840)', trend: 'Est. illustrative' },
      { label: 'Governance cap compliance', value: '100%', trend: 'Est. illustrative' },
      { label: 'Shortage response lead time', value: 'Immediate', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Live on Inventory Stage 3; auto-released 3 orders ($5,840 illustrative) and raised NVK-IC-2207 shortage requisition ($42,000 illustrative) to S2P.',
  },

  // 13. Operations: Data steward assistant
  {
    id: 'des-mender',
    name: 'Data steward assistant',
    title: 'Data steward assistant',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Establish'],
    reportsTo: 'Mei Tanaka',
    reportsToRole: 'Data steward',
    reportsToPersonId: 'mei-tanaka',
    state: 'Designed',
    brief: 'Automates multi-system catalog deduplication, UoM conversions, and master-data field reconciliation.',
    responsibilities: [
      'Scans ERP and WMS databases for duplicate material master records and mismatched part numbers.',
      'Validates conversion factors between procurement units (e.g. reels of 2,500) and assembly units.',
      'Reconciles legacy part numbering across Plant North, Plant Central, and Plant South.',
      'Generates automated master-data cleanup scripts for Data steward approval.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Scans master records for missing mandatory attributes (tariff, origin, weight)',
        'Standardises manufacturer part number casing and formatting',
      ],
      recommendsPersonApproves: [
        'Proposes merging duplicate material master records',
        'Recommends default packaging unit conversion factors',
      ],
      peopleDecide: [
        'Final de-activation of redundant part numbers',
        'Approval of global master-data schema changes',
      ],
    },
    systems: {
      reads: ['Material master catalogue', 'Engineering BOMs', 'WMS unit conversion tables'],
      writes: ['Master-data correction proposals', 'Data quality audit logs'],
    },
    neverDoes: [
      'Delete active material master records',
      'Modify bill of materials definitions directly',
    ],
    measures: [
      { label: 'Deduplication accuracy', value: '99.7%', trend: 'Est. illustrative' },
      { label: 'Catalog hygiene index', value: '98.5%', trend: 'Est. illustrative' },
      { label: 'Stewardship effort saved', value: '$14,000/yr', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Inventory Stage 1.',
  },

  // 14. Operations: Cycle count clerk
  {
    id: 'des-tally',
    name: 'Cycle count clerk',
    title: 'Cycle count clerk',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Establish'],
    reportsTo: 'Arjun Mehta',
    reportsToRole: 'Inventory lead',
    reportsToPersonId: 'arjun-mehta',
    state: 'Designed',
    brief: 'Schedules ABC-stratified cycle counts and verifies physical inventory counts against warehouse ledgers.',
    responsibilities: [
      'Generates daily cycle counting schedules based on ABC value and velocity stratification.',
      'Compares physical barcode scanner logs against ERP BIN inventory records.',
      'Isolates variance root causes (e.g. unposted scrap, mislocated stock, timing delays).',
      'Submits small variance adjustment batches within tolerance for inventory lead review.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Generates blind counting sheets for warehouse staff',
        'Auto-reconciles counts with 0% variance against system balances',
      ],
      recommendsPersonApproves: [
        'Proposes book-to-physical inventory adjustments within $250',
        'Recommends recount sweeps for high-value NX-800 modules',
      ],
      peopleDecide: [
        'Approval of count write-offs exceeding $250',
        'Formal financial book inventory balance adjustments',
      ],
    },
    systems: {
      reads: ['BIN inventory balances', 'Scanner intake logs', 'ABC classification matrix'],
      writes: ['Cycle count assignments', 'Variance adjustment proposals'],
    },
    neverDoes: [
      'Write down physical inventory without human supervisory sign-off',
      'Exempt high-value SKUs from scheduled counting cycles',
    ],
    measures: [
      { label: 'Count coverage accuracy', value: '99.4%', trend: 'Est. illustrative' },
      { label: 'Variance discovery rate', value: '0.2%', trend: 'Est. illustrative' },
      { label: 'Annual count compliance', value: '100%', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Inventory Stage 1.',
  },

  // 15. Operations: Inventory policy planner
  {
    id: 'des-gauge',
    name: 'Inventory policy planner',
    title: 'Inventory policy planner',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Understand'],
    reportsTo: 'Arjun Mehta',
    reportsToRole: 'Inventory lead',
    reportsToPersonId: 'arjun-mehta',
    state: 'Designed',
    brief: 'Simulates safety-stock policies and models lead-time buffers across component classifications.',
    responsibilities: [
      'Models dynamic safety-stock targets based on supplier delivery variability and forecast variance.',
      'Simulates service-level tradeoffs for critical NX-800 module hardware components.',
      'Recommends seasonal lead-time buffer adjustments ahead of winter logistics peaks.',
      'Maintains optimal reorder points and economic order quantity (EOQ) parameters.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Calculates safety-stock math using statistical standard deviations',
        'Generates sensitivity curves for component holding costs vs stockout risk',
      ],
      recommendsPersonApproves: [
        'Proposes updating ERP safety-stock minimums and maximums',
        'Recommends lead-time buffer increases on overseas sea freight lanes',
      ],
      peopleDecide: [
        'Capital allocation for total company working capital inventory targets',
        'Service-level target adjustments for tier-1 customer deliverables',
      ],
    },
    systems: {
      reads: ['Historical demand logs', 'Supplier lead-time actuals', 'Inventory holding cost tables'],
      writes: ['Safety-stock policy recommendations', 'Working capital forecasts'],
    },
    neverDoes: [
      'Change ERP reorder parameters without Inventory lead approval',
      'Force capital commitments beyond budgetary policy',
    ],
    measures: [
      { label: 'Working capital optimization', value: '-$120,000', trend: 'Est. illustrative' },
      { label: 'Stockout mitigation', value: '+18%', trend: 'Est. illustrative' },
      { label: 'Policy modeling speed', value: 'Minutes', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Inventory Stage 2.',
  },

  // 16. Operations: Supplier follow-up specialist
  {
    id: 'des-liaison',
    name: 'Supplier follow-up specialist',
    title: 'Supplier follow-up specialist',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Act'],
    reportsTo: 'Dana Whitfield',
    reportsToRole: 'Supply planner',
    reportsToPersonId: 'dana-whitfield',
    state: 'Designed',
    brief: 'Tracks supplier PO acknowledgements, expedites delinquent shipments, and flags delivery delays.',
    responsibilities: [
      'Monitors supplier electronic acknowledgements for issued purchase orders.',
      'Tracks supplier shipping notices and advance shipping manifests (ASNs).',
      'Dispatches automated follow-up reminders when promised ship dates approach.',
      'Escalates delinquent shipments threatening Plant North or Plant Central assembly lines.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Sends automated delivery confirmation inquiries 5 days before promised date',
        'Updates open PO expected delivery dates when confirmed by supplier ASN',
      ],
      recommendsPersonApproves: [
        'Recommends expedited air freight rerouting for delayed critical components',
        'Proposes supplier performance penalty deductions under service level agreements',
      ],
      peopleDecide: [
        'Approving expedited freight costs above standard contractual allowances',
        'Cancelling purchase orders due to chronic supplier breach',
      ],
    },
    systems: {
      reads: ['Open purchase orders', 'Supplier ASN feeds', 'Plant production schedules'],
      writes: ['PO delivery status updates', 'Expedite request logs', 'Supplier SLA scorecards'],
    },
    neverDoes: [
      'Authorise carrier expedite surcharges without supply planner approval',
      'Cancel open vendor purchase orders',
    ],
    measures: [
      { label: 'On-time delivery tracking', value: '97.8%', trend: 'Est. illustrative' },
      { label: 'Delinquency early alert', value: '4.2 days ahead', trend: 'Est. illustrative' },
      { label: 'Planner follow-up hours saved', value: '14 hrs/wk', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Inventory Stage 3.',
  },

  // 17. Operations: Operations control specialist
  {
    id: 'des-beacon',
    name: 'Operations control specialist',
    title: 'Operations control specialist',
    department: 'Operations',
    process: 'inventory',
    steps: ['Inventory Understand'],
    reportsTo: 'Arjun Mehta',
    reportsToRole: 'Inventory lead',
    reportsToPersonId: 'arjun-mehta',
    state: 'Designed',
    brief: 'Monitors carrier transit milestones, port congestion, and customs clearance queues for inbound freight.',
    responsibilities: [
      'Tracks multi-modal shipment status from overseas semiconductor fabs to Norvik plants.',
      'Monitors seaport and airport customs dwell times and clearance hold status.',
      'Alerts the Inventory risk analyst when carrier transit delays threaten production schedules.',
      'Maintains real-time visibility over international container and air-cargo waybills.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Ingests GPS and carrier webhook milestones across active shipments',
        'Flags container customs inspection holds exceeding 48 hours',
      ],
      recommendsPersonApproves: [
        'Recommends customs broker escalation for delayed shipments',
        'Proposes emergency production sequence adjustments to plant managers',
      ],
      peopleDecide: [
        'Re-routing air-freight diversions to alternative regional airports',
        'Authorising port demurrage and detention charges',
      ],
    },
    systems: {
      reads: ['Carrier EDI feeds', 'Bill of lading manifests', 'Customs broker clearance statuses'],
      writes: ['Inbound transit milestones', 'Logistics delay alerts'],
    },
    neverDoes: [
      'Instruct freight forwarders to abandon or re-consign freight without authority',
      'Execute customs clearance bonds directly',
    ],
    measures: [
      { label: 'Inbound transit visibility', value: '99.1%', trend: 'Est. illustrative' },
      { label: 'Delay advance warning', value: '3.5 days', trend: 'Est. illustrative' },
      { label: 'Demurrage cost avoided', value: '$32,000/yr', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Designed capability staged for Inventory Stage 2.',
  },

  // 18. Oversight: Supervisor
  {
    id: 'emp-supervisor',
    name: 'Supervisor',
    title: 'Supervisor',
    department: 'Oversight',
    process: 'all',
    steps: ['All flows'],
    reportsTo: 'Morgan Ellis',
    reportsToRole: 'Governance board',
    reportsToPersonId: 'morgan-ellis',
    state: 'Live',
    brief: 'Oversees workforce boundaries, inspects run outcomes, halts policy violations, and enforces human sign-offs.',
    responsibilities: [
      'Verifies operational boundaries and governance spend limits before any digital employee writes.',
      'Monitors digital employee health, error rates, and failed run diagnostics across all flows.',
      'Enforces human escalation rules (SUP-01 through SUP-04) whenever actions exceed policy.',
      'Maintains tamper-evident cryptographic checksums for every automated and human decision.',
      'Controls master emergency stop mechanisms and feed delay watch routines.',
    ],
    decisionTiers: {
      actsWithinPolicy: [
        'Halts automated actions immediately when policy thresholds or spend caps are breached',
        'Raises incident banners upon ERP feed delays or failed execution runs',
        'Generates tamper-evident ledger checksum chains for all events',
      ],
      recommendsPersonApproves: [
        'Recommends adjusting escalation thresholds based on historical exception patterns',
        'Proposes promoting verified designed employees to live operational status',
      ],
      peopleDecide: [
        'Master emergency stop triggers and workforce resumption',
        'Modifications to hard spend ceilings and tolerance policies',
        'Approval of change requests and new native connector connections',
      ],
    },
    systems: {
      reads: ['Digital employee execution logs', 'Governance limit policies', 'Supervisor rules', 'Audit ledger'],
      writes: ['Incident alerts', 'Kill-switch state', 'Tamper-evident checksum chains'],
    },
    neverDoes: [
      'Commit business transactions or bypass human sign-off rules',
      'Alter historical tamper-evident audit logs',
      'Disable governance rules without documented human authorisation',
    ],
    measures: [
      { label: 'Rule enforcement fidelity', value: '100%', trend: 'Est. illustrative' },
      { label: 'Incident detection latency', value: '<1 sec', trend: 'Est. illustrative' },
      { label: 'Ledger integrity verification', value: 'Verified intact', trend: 'Est. illustrative' },
    ],
    healthStatus: 'Healthy',
    healthNote: 'Monitors all digital employee execution runs across Inventory, Source to Pay, and Trade compliance.',
  },
];

interface OperationalMeta {
  roleByFlow?: Partial<Record<FlowId, string>>;
  stageByFlow?: Partial<Record<FlowId, string>>;
  runsBase?: Partial<Record<FlowId, number>>;
  runsAfter?: Partial<Record<FlowId, number>>;
  releasedAfter?: Partial<Record<FlowId, number>>;
  sentAfter?: Partial<Record<FlowId, number>>;
  whoWorkGoesTo?: Partial<Record<FlowId, string>>;
  autonomy?: 'Acts within its limits' | 'Reports only';
  dailyLimit?: string;
  escalationThreshold?: string;
  projectedNote?: string;
}

const OPERATIONAL_META: Record<string, OperationalMeta> = {
  'emp-trade-compliance-analyst': {
    roleByFlow: {
      inventory: 'Origin & tariff screening (Stage 1)',
      'source-to-pay': 'Trade & customs compliance (2.4 & 6.1)',
      'trade-compliance': 'Ownership, origin & duty review (2.2, 2.3, 3.2)',
    },
    stageByFlow: {
      inventory: 'Establish a trusted position',
      'source-to-pay': 'Source 2.4 & Pay 6.1',
      'trade-compliance': 'Screen 2.2–2.3 & Import and duty 3.2',
    },
    runsBase: { inventory: 3, 'source-to-pay': 3, 'trade-compliance': 3 },
    runsAfter: { inventory: 3, 'source-to-pay': 3, 'trade-compliance': 3 },
    releasedAfter: { inventory: 2, 'source-to-pay': 2, 'trade-compliance': 2 },
    sentAfter: { inventory: 1, 'source-to-pay': 1, 'trade-compliance': 1 },
    whoWorkGoesTo: {
      inventory: 'Priya Raman & Mei Tanaka',
      'source-to-pay': 'Priya Raman (Trade compliance lead)',
      'trade-compliance': 'Priya Raman (Trade compliance lead)',
    },
    autonomy: 'Acts within its limits',
    dailyLimit: 'Requests missing declarations and re-screens watchlists; cannot release goods or approve > $1,000 duty corrections',
    escalationThreshold: 'Origin mismatch (lot L-2211), tariff reclassification, or broker correction > $1,000 ($10,500 illustrative)',
  },
  'emp-onboarding-assistant': {
    roleByFlow: { 'source-to-pay': 'Supplier onboarding (Source 2.2, 2.4, 2.7)' },
    stageByFlow: { 'source-to-pay': 'Source · Steps 2.2, 2.4, 2.7' },
    runsBase: { 'source-to-pay': 4 },
    runsAfter: { 'source-to-pay': 4 },
    releasedAfter: { 'source-to-pay': 3 },
    sentAfter: { 'source-to-pay': 1 },
    whoWorkGoesTo: { 'source-to-pay': 'Rafael Costa (Supplier master lead)' },
    autonomy: 'Acts within its limits',
    dailyLimit: 'Auto-clears standard suppliers with 100% verified docs and clean ownership/origin',
    escalationThreshold: 'Bank verification pending, origin conflict, or unverified beneficial owner',
  },
  'emp-match-assistant': {
    roleByFlow: { 'source-to-pay': 'Four-way match (Pay 6.1)' },
    stageByFlow: { 'source-to-pay': 'Pay · Step 6.1' },
    runsBase: { 'source-to-pay': 9 },
    runsAfter: { 'source-to-pay': 9 },
    releasedAfter: { 'source-to-pay': 7 },
    sentAfter: { 'source-to-pay': 2 },
    whoWorkGoesTo: { 'source-to-pay': 'David Patel (AP lead) & Priya Raman' },
    autonomy: 'Acts within its limits',
    dailyLimit: 'Auto-clears clean matches up to $15,000 within $25 / 1% tolerance',
    escalationThreshold: 'Price/qty variance > $25, missing receipt, or unmodelled customs duty',
  },
  'emp-sentry': {
    roleByFlow: { inventory: 'Stock & lot origin validation' },
    stageByFlow: { inventory: 'Establish a trusted position' },
    runsBase: { inventory: 3 },
    runsAfter: { inventory: 3 },
    releasedAfter: { inventory: 2 },
    sentAfter: { inventory: 1 },
    whoWorkGoesTo: { inventory: 'Mei Tanaka (Data steward)' },
    autonomy: 'Acts within its limits',
    dailyLimit: 'Auto-clears minor timestamp drift < 2 hrs; holds all origin or UoM mismatches',
    escalationThreshold: 'Origin conflict (lot L-2211), balance delta > 5%, or negative bin count',
  },
  'emp-lantern': {
    roleByFlow: { inventory: 'Grounded ledger queries' },
    stageByFlow: { inventory: 'Understand and prioritise' },
    runsBase: { inventory: 4 },
    runsAfter: { inventory: 4 },
    releasedAfter: { inventory: 4 },
    sentAfter: { inventory: 0 },
    whoWorkGoesTo: { inventory: 'Dana Whitfield & Luis Ortega' },
    autonomy: 'Reports only',
    dailyLimit: 'Read-only; zero write permissions',
    escalationThreshold: 'Flags stale data when Inventory data quality analyst hold is open',
  },
  'emp-scout': {
    roleByFlow: { inventory: 'Cover & lead-time risk' },
    stageByFlow: { inventory: 'Understand and prioritise' },
    runsBase: { inventory: 3 },
    runsAfter: { inventory: 3 },
    releasedAfter: { inventory: 1 },
    sentAfter: { inventory: 2 },
    whoWorkGoesTo: { inventory: 'Arjun Mehta (Inventory lead)' },
    autonomy: 'Reports only',
    dailyLimit: 'Advisory risk scoring only; cannot place orders',
    escalationThreshold: 'Cover < 3 weeks on NX-800 module components',
  },
  'emp-herald': {
    roleByFlow: { inventory: 'Morning digest compilation' },
    stageByFlow: { inventory: 'Watch / govern / close' },
    runsBase: { inventory: 1 },
    runsAfter: { inventory: 1 },
    releasedAfter: { inventory: 1 },
    sentAfter: { inventory: 0 },
    whoWorkGoesTo: { inventory: 'All Inventory roles' },
    autonomy: 'Reports only',
    dailyLimit: '1 daily digest publication per cycle',
    escalationThreshold: 'Withholds brief if Stage 1 position fails',
  },
  'emp-depot': {
    roleByFlow: { inventory: 'Order & shortage req drafting' },
    stageByFlow: { inventory: 'Act' },
    runsBase: { inventory: 5 },
    runsAfter: { inventory: 5 },
    releasedAfter: { inventory: 3 },
    sentAfter: { inventory: 2 },
    whoWorkGoesTo: { inventory: 'Dana Whitfield & Luis Ortega' },
    autonomy: 'Acts within its limits',
    dailyLimit: 'Auto-release up to $4,000 per PO; max $18,000/day',
    escalationThreshold: 'Order > $4,000, shortage req > 3-week risk, or lead-time > 14 days',
  },
  'emp-sourcing-analyst': {
    roleByFlow: { 'source-to-pay': 'Second-source benchmarking (Source 2.1)' },
    stageByFlow: { 'source-to-pay': 'Source · Step 2.1' },
    projectedNote: 'Est. 3.2 days faster sourcing turnaround (illustrative)',
  },
  'emp-buying-assistant': {
    roleByFlow: { 'source-to-pay': 'Requisition & PO drafting (1.2, 3.1)' },
    stageByFlow: { 'source-to-pay': 'Need 1.2 & Order 3.1' },
    projectedNote: 'Est. ~$18,000/yr admin effort saved (illustrative)',
  },
  'emp-receiving-clerk': {
    roleByFlow: { 'source-to-pay': 'Receipts & invoice capture (4.1, 5.2)' },
    stageByFlow: { 'source-to-pay': 'Receive 4.1 & Invoice 5.2' },
    projectedNote: 'Est. ~120 cases triaged/mo (illustrative)',
  },
  'emp-payment-assistant': {
    roleByFlow: { 'source-to-pay': 'Payment batching (Pay 6.2)' },
    stageByFlow: { 'source-to-pay': 'Pay · Step 6.2' },
    projectedNote: 'Est. ~$48,000/yr early-pay discount capture (illustrative)',
  },
  'des-mender': {
    roleByFlow: { inventory: 'Auto-reconciliation' },
    stageByFlow: { inventory: 'Establish a trusted position' },
    projectedNote: 'Est. $14,000/yr stewardship effort saved (illustrative)',
  },
  'des-tally': {
    roleByFlow: { inventory: 'Cycle count check' },
    stageByFlow: { inventory: 'Establish a trusted position' },
    projectedNote: 'Est. 99.4% count coverage accuracy target (illustrative)',
  },
  'des-gauge': {
    roleByFlow: { inventory: 'Safety-stock policy modelling' },
    stageByFlow: { inventory: 'Understand and prioritise' },
    projectedNote: 'Est. -$120,000 working capital optimization (illustrative)',
  },
  'des-beacon': {
    roleByFlow: { inventory: 'Inbound transit & customs radar' },
    stageByFlow: { inventory: 'Understand and prioritise' },
    projectedNote: 'Est. 3.5 days earlier delay warning (illustrative)',
  },
  'des-liaison': {
    roleByFlow: { inventory: 'Vendor expediting' },
    stageByFlow: { inventory: 'Act' },
    projectedNote: 'Est. 14 hrs/wk planner follow-up saved (illustrative)',
  },
  'des-classification-assistant': {
    roleByFlow: { 'trade-compliance': 'Part HTS & FTA qualification (1.1, 4.2)' },
    stageByFlow: { 'trade-compliance': 'Classify 1.1 & Watch 4.2' },
    projectedNote: 'Est. $24,000/yr FTA duty savings scoped (illustrative)',
  },
  'des-screening-specialist': {
    roleByFlow: { 'trade-compliance': 'Restricted-party & tariff watch (2.1, 4.1)' },
    stageByFlow: { 'trade-compliance': 'Screen 2.1 & Watch 4.1' },
    projectedNote: 'Est. 14 days earlier tariff-rule alert (illustrative)',
  },
  'des-customs-entry-checker': {
    roleByFlow: { 'trade-compliance': 'Customs entry vs PO pre-check (3.1)' },
    stageByFlow: { 'trade-compliance': 'Import and duty · Step 3.1' },
    projectedNote: 'Est. 6 hrs/wk broker rework avoided (illustrative)',
  },
};

function rosterMatchesFlow(profile: DigitalEmployeeProfile, flowId: FlowId): boolean {
  if (profile.department === 'Oversight') return false;
  if (profile.process === flowId) return true;
  if (profile.process === 'all') {
    const flowPrefix =
      flowId === 'inventory'
        ? 'Inventory'
        : flowId === 'source-to-pay'
          ? 'Source to Pay'
          : 'Trade compliance';
    return profile.steps.some((st) => st.startsWith(flowPrefix));
  }
  return false;
}

export function getRosterActiveEmployeesForFlow(flowId: FlowId): DigitalEmployeeRecord[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter(
    (p) => p.state === 'Live' && rosterMatchesFlow(p, flowId)
  ).map((p) => {
    const meta = OPERATIONAL_META[p.id] ?? {};
    return {
      id: p.id,
      profileId: p.id,
      name: p.title,
      role: meta.roleByFlow?.[flowId] ?? p.steps.join(', '),
      flowId,
      process: p.process,
      department: p.department,
      stageName: meta.stageByFlow?.[flowId] ?? p.steps[0] ?? '',
      oneLineJob: p.brief,
      runsTodayBase: meta.runsBase?.[flowId] ?? 0,
      runsTodayAfterCycle: meta.runsAfter?.[flowId] ?? 1,
      releasedWithoutPersonAfterCycle: meta.releasedAfter?.[flowId] ?? 0,
      sentToPeopleAfterCycle: meta.sentAfter?.[flowId] ?? 0,
      whoWorkGoesTo: meta.whoWorkGoesTo?.[flowId] ?? `${p.reportsTo} (${p.reportsToRole})`,
      reportsTo: `${p.reportsTo} (${p.reportsToRole})`,
      isShared: Boolean(p.isShared),
      status: 'Active',
      autonomy: meta.autonomy ?? 'Acts within its limits',
      healthNote: p.healthNote ?? p.brief,
      dailyLimit: meta.dailyLimit ?? p.decisionTiers.actsWithinPolicy[0] ?? '',
      escalationThreshold: meta.escalationThreshold ?? p.decisionTiers.peopleDecide[0] ?? '',
    };
  });
}

export function getRosterDesignedEmployeesForFlow(flowId: FlowId): DesignedEmployeeRecord[] {
  return DIGITAL_EMPLOYEES_ROSTER.filter(
    (p) => p.state === 'Designed' && rosterMatchesFlow(p, flowId)
  ).map((p) => {
    const meta = OPERATIONAL_META[p.id] ?? {};
    return {
      id: p.id,
      profileId: p.id,
      name: p.title,
      role: meta.roleByFlow?.[flowId] ?? p.steps.join(', '),
      flowId,
      process: p.process,
      department: p.department,
      stageName: meta.stageByFlow?.[flowId] ?? p.steps.join(', '),
      plannedJob: p.brief,
      projectedNote:
        meta.projectedNote ??
        (p.measures[0]
          ? `Est. ${p.measures[0].value} (${p.measures[0].label.toLowerCase()}, illustrative)`
          : 'Est. illustrative'),
      reportsTo: `${p.reportsTo} (${p.reportsToRole})`,
      isShared: Boolean(p.isShared),
    };
  });
}

export function getDigitalEmployeeProfile(id: string): DigitalEmployeeProfile | undefined {
  return DIGITAL_EMPLOYEES_ROSTER.find((e) => e.id === id);
}

export function getDigitalEmployeeProfileByTitle(title: string): DigitalEmployeeProfile | undefined {
  const norm = title.toLowerCase().trim().replace(/\band\b/g, '&');
  const exact = DIGITAL_EMPLOYEES_ROSTER.find(
    (e) =>
      e.id.toLowerCase() === norm ||
      e.name.toLowerCase() === norm ||
      e.title.toLowerCase() === norm
  );
  if (exact) return exact;
  return DIGITAL_EMPLOYEES_ROSTER.find(
    (e) => norm.includes(e.name.toLowerCase()) || norm.includes(e.title.toLowerCase())
  );
}
