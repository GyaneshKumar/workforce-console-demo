export type S2PActorKind = 'digital' | 'person' | 'system' | 'external';

export type StepRunPhase = 'idle' | 'pending' | 'running' | 'done' | 'failed' | 'blocked';

export interface S2PStep {
  id: string;
  code: string;
  stageIndex: number;
  title: string;
  actorKind: S2PActorKind;
  jobTitle: string;
  secondaryRole?: string;
  live: boolean;
  /** Hand-off label shown above the arrow leaving this step to the next step in the stage */
  forwardHandOff?: string;
  /** Plain one-sentence explanation shown in the step detail panel */
  plainSentence: string;
  reads: string;
  produces: string;
  authorityLabel: 'May do alone' | 'Decision made here';
  authorityDetail: string;
  workings: string;
  countBeforeRun: string;
  countAfterRun: string;
  doneHeadline: string;
  postRunPhase?: 'done' | 'failed' | 'blocked';
  pendingDecisionsAfterRun?: number;
  blockedReason?: string;
}

export interface S2PBackArrow {
  id: string;
  fromStepId: string;
  toStepId: string;
  label: string;
}

export interface S2PStage {
  index: number;
  name: string;
  resultBeforeRun: string;
  resultAfterRun: string;
  incomingChip?: string;
  outgoingChip?: string;
  steps: S2PStep[];
  backArrows: S2PBackArrow[];
}

export const S2P_MISSION =
  'Buy what Norvik Technologies needs for AI data-centre hardware, from approved suppliers, and pay it right the first time.';

export const S2P_STAGE_STRIP_NOTE =
  'What we buy in step 1 changes how every step after it works.';

export const S2P_STAGES: S2PStage[] = [
  {
    index: 1,
    name: 'Need',
    resultBeforeRun: 'Manual today · 12 reqs',
    resultAfterRun: '12 needs · NVK-IC-2207 shortage req · 2 pending',
    incomingChip: 'From Inventory Act: shortage requisition (10,000 × NVK-IC-2207)',
    outgoingChip: 'To stage 2: approved requisition',
    steps: [
      {
        id: '1.1',
        code: '1.1',
        stageIndex: 1,
        title: 'Raise purchase request',
        actorKind: 'person',
        jobTitle: 'Requester',
        live: true,
        forwardHandOff: 'shortage need',
        plainSentence:
          'A requester or plant planner specifies the bought-in part, quantity, delivery plant, and target date — e.g. 10,000 × NVK-IC-2207 driver chips for NX-800 module assembly at Plant North.',
        reads: 'NX-800 module bill of materials, Plant North schedule, Inventory shortage alert',
        produces: 'Draft purchase request',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Requester confirms operational need and 3-week delivery target.',
        workings: 'Captures SKU (NVK-IC-2207), 10,000 units, cost centre, and Plant North assembly schedule.',
        countBeforeRun: '0 requests today',
        countAfterRun: '12 requests raised',
        doneHeadline: '12 requests raised',
        pendingDecisionsAfterRun: 0,
      },
      {
        id: '1.2',
        code: '1.2',
        stageIndex: 1,
        title: 'Create requisition, check budget',
        actorKind: 'digital',
        jobTitle: 'Buying assistant',
        secondaryRole: 'Buying assistant prepares · Owen Carter (Procurement operations lead) oversees',
        live: false,
        forwardHandOff: 'budget-checked requisition',
        plainSentence:
          'Buying assistant receives shortage requisitions (including Inventory 3.1 NVK-IC-2207 for 10,000 units), checks cost-centre budget ($42,000 illustrative), and prepares submission.',
        reads: 'Draft purchase request, shortage hand-off, department budget ledger',
        produces: 'Validated requisition packet',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Prepares coding and flags budget overruns; reports to Owen Carter (Procurement operations lead).',
        workings: 'Not onboarded yet. Will verify GL code and quarterly hardware component budget.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: 'Manual submission (not onboarded)',
        doneHeadline: 'Manual hand-off',
      },
      {
        id: '1.3',
        code: '1.3',
        stageIndex: 1,
        title: 'Approve budget and need',
        actorKind: 'person',
        jobTitle: 'Approvers',
        live: true,
        plainSentence:
          'Designated budget approvers sign off the spend commitment before sourcing begins.',
        reads: 'Validated requisition packet, delegation matrix',
        produces: 'Approved requisition',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Approvers authorise budget spend above $500.',
        workings: 'Routes sequentially by plant cost centre and spend tier (e.g. $42,000 illustrative NVK-IC-2207 req).',
        countBeforeRun: '0 pending decisions',
        countAfterRun: '10 approved · 2 pending',
        doneHeadline: '2 pending decisions',
        pendingDecisionsAfterRun: 2,
      },
    ],
    backArrows: [
      {
        id: 'b-1',
        fromStepId: '1.3',
        toStepId: '1.1',
        label: 'returned for scope clarification',
      },
    ],
  },
  {
    index: 2,
    name: 'Source',
    resultBeforeRun: 'Ran today 08:10 · 1 hold',
    resultAfterRun: 'Tembusu Microdevices onboarded (payment blocked) · 3 cleared',
    incomingChip: 'From stage 1: approved requisition',
    outgoingChip: 'To stage 3: approved supplier',
    steps: [
      {
        id: '2.1',
        code: '2.1',
        stageIndex: 2,
        title: 'Pick supplier, check contract and price',
        actorKind: 'digital',
        jobTitle: 'Sourcing analyst',
        secondaryRole: 'Sourcing analyst recommends · Hannah Brooks (Category manager) decides',
        live: false,
        forwardHandOff: 'selected supplier',
        plainSentence:
          'Sourcing analyst evaluates second-source options when the incumbent is on allocation and recommends Tembusu Microdevices Sdn Bhd (Penang, Malaysia) for NVK-IC-2207.',
        reads: 'Approved requisition, active contracts, qualified semiconductor price books',
        produces: 'Supplier recommendation (Tembusu Microdevices Sdn Bhd)',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Hannah Brooks (Category manager) selects supplier when qualifying a new second source.',
        workings: 'Not onboarded yet. Evaluates Tembusu Microdevices quote ($4.20/unit × 10,000 = $42,000 illustrative) vs allocation lead times.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: 'Manual selection (not onboarded)',
        doneHeadline: 'Tembusu Microdevices recommended',
      },
      {
        id: '2.2',
        code: '2.2',
        stageIndex: 2,
        title: 'Send documents and risk form',
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        live: false,
        forwardHandOff: 'onboarding invite',
        plainSentence:
          'Onboarding specialist sends the onboarding pack, tax declaration, risk questionnaire, and country-of-origin form to Tembusu Microdevices Sdn Bhd.',
        reads: 'Supplier contact record, category risk tier',
        produces: 'Dispatched onboarding pack',
        authorityLabel: 'May do alone',
        authorityDetail: 'Dispatches standard pack automatically once supplier is chosen.',
        workings: 'Not onboarded yet. Triggered manually by procurement operations.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: 'Manual dispatch (not onboarded)',
        doneHeadline: 'Manual dispatch',
      },
      {
        id: '2.3',
        code: '2.3',
        stageIndex: 2,
        title: 'Complete risk and origin form',
        actorKind: 'external',
        jobTitle: 'Supplier',
        live: true,
        forwardHandOff: 'completed pack',
        plainSentence:
          'The external supplier uploads bank proof, tax ID, insurance, ownership disclosures, and a country-of-origin declaration (Tembusu Microdevices declared: Malaysia).',
        reads: 'Onboarding invite, supplier corporate & origin documents',
        produces: 'Completed risk, bank & origin form',
        authorityLabel: 'Decision made here',
        authorityDetail: 'External supplier attests accuracy of bank, ownership, and origin declarations.',
        workings: 'Submitted through supplier portal with mandatory document attachments.',
        countBeforeRun: '0 forms returned',
        countAfterRun: '4 supplier packs submitted',
        doneHeadline: '4 packs submitted',
      },
      {
        id: '2.4',
        code: '2.4',
        stageIndex: 2,
        title: 'Run onboarding compliance checks',
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        secondaryRole: 'Onboarding specialist (6 checks)',
        live: true,
        forwardHandOff: 'trade & origin check',
        plainSentence:
          'Onboarding specialist runs sanctions, bank, tax, duplicate, insurance, and risk checks ahead of Trade compliance analyst screening.',
        reads: 'Completed risk & origin form, sanctions & tax registries',
        produces: 'Onboarding check results',
        authorityLabel: 'May do alone',
        authorityDetail: 'Runs read-only registry checks; escalates mismatches to Rafael Costa (Supplier master lead).',
        workings: 'Sanctions, bank, tax, duplicate, insurance, risk verification.',
        countBeforeRun: '0 packs checked',
        countAfterRun: '4 packs checked',
        doneHeadline: '4 packs checked',
      },
      {
        id: '2.4-tc',
        code: '2.4',
        stageIndex: 2,
        title: 'Screen ownership and country of origin',
        actorKind: 'digital',
        jobTitle: 'Trade compliance analyst',
        secondaryRole: 'Trade compliance analyst · Priya Raman (Trade compliance lead)',
        live: true,
        forwardHandOff: 'verified dossier',
        plainSentence:
          'Trade compliance analyst screens new suppliers’ owners against restricted-party lists and checks country-of-origin declarations (Tembusu Microdevices declared: Malaysia).',
        reads: 'Supplier master, ownership disclosures, restricted-party lists, origin form',
        produces: 'Ownership & origin compliance clearance',
        authorityLabel: 'May do alone',
        authorityDetail: 'Requests missing declarations and re-screens watchlists; escalates supplier holds to Priya Raman.',
        workings: 'Live trade check: screens beneficial owners and Malaysia origin declaration before 2.7 activation.',
        countBeforeRun: '0 screened today',
        countAfterRun: '4 screened · Tembusu Microdevices cleared',
        doneHeadline: '4 screened',
      },
      {
        id: '2.5',
        code: '2.5',
        stageIndex: 2,
        title: 'Send contract to sign',
        actorKind: 'person',
        jobTitle: 'Procurement operations',
        live: true,
        forwardHandOff: 'unsigned contract',
        plainSentence:
          'Procurement operations issues the standard Norvik Technologies supply terms for signature.',
        reads: 'Verification dossier, legal template library',
        produces: 'Contract envelope',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Confirms commercial terms match category approval.',
        workings: 'Uses Norvik standard component supply terms unless legal redlines exist.',
        countBeforeRun: '0 pending decisions',
        countAfterRun: '3 sent · 1 pending review',
        doneHeadline: '1 pending decision',
        pendingDecisionsAfterRun: 1,
      },
      {
        id: '2.6',
        code: '2.6',
        stageIndex: 2,
        title: 'Review and sign contract',
        actorKind: 'external',
        jobTitle: 'Supplier',
        live: true,
        forwardHandOff: 'signed contract',
        plainSentence:
          'The supplier reviews terms and applies an authorised company signature.',
        reads: 'Contract envelope',
        produces: 'Countersigned contract',
        authorityLabel: 'Decision made here',
        authorityDetail: 'External supplier accepts Norvik Technologies supply terms.',
        workings: 'E-signature timestamp recorded in vendor file.',
        countBeforeRun: '0 signed today',
        countAfterRun: '3 contracts signed',
        doneHeadline: '3 contracts signed',
      },
      {
        id: '2.7',
        code: '2.7',
        stageIndex: 2,
        title: 'Approve and onboard supplier into the ERP, payment blocked until bank verified',
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        secondaryRole: 'Rafael Costa (Supplier master lead) approves · Onboarding specialist writes · Trade compliance analyst screens',
        live: true,
        plainSentence:
          'Rafael Costa (Supplier master lead) approves onboarding (e.g. Tembusu Microdevices Sdn Bhd); Onboarding specialist writes the ERP record with payment blocked until bank verification clears.',
        reads: 'Signed contract, verification dossier, trade checks, bank proof',
        produces: 'Active ERP supplier record (payment blocked pending bank verification)',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Onboarding specialist writes approved records; Rafael Costa (Supplier master lead) approves onboarding and bank-callback releases.',
        workings:
          'Live rule: checks sanctions, bank, tax, duplicate, insurance, risk + Trade compliance analyst ownership & Malaysia origin check; sets payment block until bank verified.',
        countBeforeRun: '0 suppliers today',
        countAfterRun: '4 checked · 3 cleared · Tembusu Microdevices payment blocked',
        doneHeadline: '3 cleared · 1 bank block',
        postRunPhase: 'done',
        blockedReason: 'Tembusu Microdevices Sdn Bhd payment blocked until bank verified',
      },
    ],
    backArrows: [
      {
        id: 'b-2',
        fromStepId: '2.4',
        toStepId: '2.3',
        label: 'missing docs / re-request',
      },
      {
        id: 'b-2b',
        fromStepId: '2.7',
        toStepId: '2.5',
        label: 'bank hold / next cycle',
      },
    ],
  },
  {
    index: 3,
    name: 'Order',
    resultBeforeRun: 'Manual today · PO-4471 open',
    resultAfterRun: 'PO-4471 issued ($42,000 · duty $0 illustrative)',
    incomingChip: 'From stage 2: approved supplier (Tembusu Microdevices)',
    outgoingChip: 'To stage 4: PO-4471 (10,000 × NVK-IC-2207)',
    steps: [
      {
        id: '3.1',
        code: '3.1',
        stageIndex: 3,
        title: 'Issue purchase order',
        actorKind: 'digital',
        jobTitle: 'Buying assistant',
        secondaryRole: 'Buying assistant below threshold · Owen Carter (Procurement operations lead) above',
        live: false,
        plainSentence:
          'Issues PO-4471 for 10,000 × NVK-IC-2207 at $4.20 = $42,000 (illustrative) to Tembusu Microdevices Sdn Bhd; landed cost model shows expected duty $0 (illustrative).',
        reads: 'Approved requisition, active ERP supplier record, landed cost model',
        produces: 'PO-4471 ($42,000 · expected duty $0 illustrative)',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Buying assistant auto-issues below $4,000; Owen Carter (Procurement operations lead) approves above.',
        workings:
          'Not onboarded yet. PO-4471 (10,000 × NVK-IC-2207 at $4.20 = $42,000 illustrative) carries $0 (illustrative) expected duty and routes to Owen Carter (Procurement operations lead) above $25,000.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: 'PO-4471 ($42,000 illustrative) dispatched',
        doneHeadline: 'PO-4471 ($42,000 illustrative)',
      },
    ],
    backArrows: [
      {
        id: 'b-3',
        fromStepId: '3.1',
        toStepId: '3.1',
        label: 'PO amendment / next cycle',
      },
    ],
  },
  {
    index: 4,
    name: 'Receive',
    resultBeforeRun: 'Manual today · lot L-2211',
    resultAfterRun: 'Lot L-2211 (10,000 units) at Plant North',
    incomingChip: 'From stage 3: PO-4471',
    outgoingChip: 'To Inventory: received lot with origin',
    steps: [
      {
        id: '4.1',
        code: '4.1',
        stageIndex: 4,
        title: 'Confirm receipt or service delivered',
        actorKind: 'person',
        jobTitle: 'Requester',
        secondaryRole: 'Plant North receiving · chased by Receiving & invoice clerk',
        live: true,
        plainSentence:
          'Confirms 10,000 units of NVK-IC-2207 received at Plant North (lot L-2211), carrying origin and tariff code HTS 8542.39 (illustrative), and hands off to Inventory.',
        reads: 'PO-4471, Plant North delivery docket, customs origin & HTS 8542.39 (illustrative)',
        produces: 'Goods receipt note (lot L-2211 · HTS 8542.39 illustrative)',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Receiving clerk confirms physical arrival, lot L-2211, and origin metadata at Plant North.',
        workings: 'Records 10,000 units in lot L-2211 with tariff code HTS 8542.39 (illustrative) and sends "To Inventory: received lot with origin".',
        countBeforeRun: '0 pending decisions',
        countAfterRun: 'Lot L-2211 (10,000 units) · 1 pending',
        doneHeadline: '10,000 units · L-2211',
        pendingDecisionsAfterRun: 1,
      },
    ],
    backArrows: [
      {
        id: 'b-4',
        fromStepId: '4.1',
        toStepId: '4.1',
        label: 'chased / next cycle',
      },
    ],
  },
  {
    index: 5,
    name: 'Invoice',
    resultBeforeRun: 'Manual today · 9 captured',
    resultAfterRun: '9 invoices + customs entry captured',
    incomingChip: 'From stage 4: lot L-2211 receipt + customs entry',
    outgoingChip: 'To stage 6: validated invoice & customs entry',
    steps: [
      {
        id: '5.1',
        code: '5.1',
        stageIndex: 5,
        title: 'Submit invoice',
        actorKind: 'external',
        jobTitle: 'Supplier',
        live: true,
        forwardHandOff: 'supplier invoice PDF',
        plainSentence:
          'Supplier submits the commercial invoice (e.g. $42,000 illustrative for 10,000 × NVK-IC-2207) referencing the Norvik purchase order number.',
        reads: 'PO-4471, dispatch record',
        produces: 'Submitted supplier invoice ($42,000 illustrative)',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Supplier bills against agreed PO line prices.',
        workings: 'Ingested from AP mailbox and supplier portal.',
        countBeforeRun: '0 invoices today',
        countAfterRun: '9 invoices submitted',
        doneHeadline: '9 submitted',
      },
      {
        id: '5.2',
        code: '5.2',
        stageIndex: 5,
        title: 'Capture and validate invoice',
        actorKind: 'digital',
        jobTitle: 'Receiving & invoice clerk',
        live: false,
        plainSentence:
          'Extracts invoice lines ($42,000 illustrative) and pairs the customs entry (HTS 8542.39 illustrative) ahead of four-way matching.',
        reads: 'Submitted supplier invoice, customs entry, supplier tax profile',
        produces: 'Structured invoice & customs packet',
        authorityLabel: 'May do alone',
        authorityDetail: 'Validates format and tax fields; rejects missing PO invoices.',
        workings: 'Not onboarded yet. Invoices and broker customs entries currently paired by AP.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: 'Manual capture (not onboarded)',
        doneHeadline: 'Manual capture',
      },
    ],
    backArrows: [
      {
        id: 'b-5',
        fromStepId: '5.2',
        toStepId: '5.1',
        label: 'invalid tax / missing PO',
      },
    ],
  },
  {
    index: 6,
    name: 'Pay',
    resultBeforeRun: 'Ran today 08:20 · 1 duty hold',
    resultAfterRun: 'Invoice released · $10,500 illustrative duty routed · 1 bank block',
    incomingChip: 'From stage 5: validated invoice & customs entry',
    steps: [
      {
        id: '6.1',
        code: '6.1',
        stageIndex: 6,
        title: 'Four-way match: PO, receipt, invoice, customs entry',
        actorKind: 'digital',
        jobTitle: 'Exceptions analyst',
        secondaryRole: 'Exceptions analyst · AP lead David Patel approves',
        live: true,
        forwardHandOff: 'duty variance review',
        plainSentence:
          'Matches PO ($42,000 illustrative), receipt (10,000 units), invoice ($42,000 illustrative), and customs entry ($10,500 illustrative additional duty vs $0 landed cost model); releases invoice and routes duty variance to Trade compliance analyst.',
        reads: 'PO-4471 ($42,000 illustrative), receipt L-2211 (10,000 units), invoice ($42,000 illustrative), customs entry',
        produces: 'Released supplier invoice + duty variance packet',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Exceptions analyst releases matching 3 lines ($42,000 illustrative); routes customs duty variance to Trade compliance analyst & AP lead.',
        workings:
          'Live rule: PO ($42k illustrative), receipt (10k units), invoice ($42k illustrative) match — supplier invoice released. $10,500 (illustrative) customs duty difference routed to Trade compliance analyst.',
        countBeforeRun: '0 invoices matched',
        countAfterRun: '7 matched · $42k released · $10,500 illustrative duty routed',
        doneHeadline: '4-way match · duty exception',
        postRunPhase: 'failed',
      },
      {
        id: '6.1-tc',
        code: '6.1',
        stageIndex: 6,
        title: 'Investigate customs duty and origin variance',
        actorKind: 'digital',
        jobTitle: 'Trade compliance analyst',
        secondaryRole: 'Trade compliance analyst · Priya Raman (Trade compliance lead)',
        live: true,
        forwardHandOff: 'approved match & duty ruling',
        plainSentence:
          'Matches customs entries against the PO landed cost model, investigates the $10,500 (illustrative) duty variance on lot L-2211 (China wafer origin vs Malaysia declaration), and proposes a broker correction.',
        reads: 'Customs entries, PO landed cost model ($0 duty), lot L-2211 origin dossier',
        produces: 'Wafer-origin evidence request + broker correction proposal',
        authorityLabel: 'May do alone',
        authorityDetail: 'Requests wafer-origin evidence and proposes broker correction for Priya Raman & David Patel.',
        workings:
          'Live trade rule: caught $10,500 (illustrative) duty variance on lot L-2211 before payment; routed to Priya Raman and AP lead.',
        countBeforeRun: '0 duty checks today',
        countAfterRun: '1 variance caught ($10,500 illustrative)',
        doneHeadline: '$10,500 duty caught',
        postRunPhase: 'done',
      },
      {
        id: '6.2',
        code: '6.2',
        stageIndex: 6,
        title: 'Create payment file',
        actorKind: 'digital',
        jobTitle: 'Payments & close analyst',
        live: false,
        forwardHandOff: 'payment batch file',
        plainSentence:
          'Assembles cleared invoices into a scheduled payment file while excluding suppliers with active bank blocks.',
        reads: 'Cleared invoices, supplier bank block flags',
        produces: 'Draft payment batch file',
        authorityLabel: 'May do alone',
        authorityDetail: 'Stages batch file only; cannot release funds.',
        workings: 'Not onboarded yet. Tembusu Microdevices payment held if Source 2.7 bank block remains active.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: '1 vendor blocked by bank hold',
        doneHeadline: 'Blocked: bank hold',
        postRunPhase: 'blocked',
        blockedReason: 'Payment blocked until bank verified (2.7) & duty adjustment approved (6.1)',
      },
      {
        id: '6.3',
        code: '6.3',
        stageIndex: 6,
        title: 'Release payment',
        actorKind: 'person',
        jobTitle: 'Controller',
        live: true,
        forwardHandOff: 'authorised bank transfer',
        plainSentence:
          'Controller (Claire Bennett) performs final dual-control sign-off to release the payment batch to the bank.',
        reads: 'Draft payment batch file, treasury cash position',
        produces: 'Released payment instruction',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Controller authorises cash release.',
        workings: 'Requires two-person sign-off above $25,000.',
        countBeforeRun: '0 pending decisions',
        countAfterRun: '1 batch pending release',
        doneHeadline: '1 pending decision',
        pendingDecisionsAfterRun: 1,
      },
      {
        id: '6.4',
        code: '6.4',
        stageIndex: 6,
        title: 'Sync payment status back',
        actorKind: 'system',
        jobTitle: 'System job',
        live: true,
        plainSentence:
          'Reconciles bank settlement confirmations back onto ERP vendor ledgers and closes open invoices.',
        reads: 'Bank settlement confirmation feed',
        produces: 'Closed invoice ledger status',
        authorityLabel: 'May do alone',
        authorityDetail: 'Automated nightly ERP ledger posting.',
        workings: 'Runs at 20:00 after bank clearing confirmation.',
        countBeforeRun: '0 synced today',
        countAfterRun: '7 invoices closed',
        doneHeadline: '7 invoices closed',
      },
    ],
    backArrows: [
      {
        id: 'b-6',
        fromStepId: '6.2',
        toStepId: '6.1',
        label: 'blocked / return for match or bank proof',
      },
      {
        id: 'b-6b',
        fromStepId: '6.4',
        toStepId: '6.1',
        label: 'next cycle reconciliation',
      },
    ],
  },
];

export const ALL_S2P_STEPS: S2PStep[] = S2P_STAGES.flatMap((stage) => stage.steps);
