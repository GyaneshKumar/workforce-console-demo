import { S2PStage, S2PStep } from './s2pFlowData';

export const TC_MISSION =
  'Classify every part accurately, screen suppliers and beneficial owners, verify origin and customs duty against PO landed cost, and watch tariff changes.';

export const TC_STAGE_STRIP_NOTE =
  'Steps 2.2, 2.3, and 3.2 are live today alongside Source to Pay 2.4, 2.7, and 6.1; the other eight steps are designed.';

export const TC_STAGES: S2PStage[] = [
  {
    index: 1,
    name: 'Classify',
    resultBeforeRun: 'Manual today · HTS 8542.39',
    resultAfterRun: 'HTS 8542.39 designed · 2 steps scoped',
    outgoingChip: 'To stage 2: classified part & ECCN',
    steps: [
      {
        id: '1.1',
        code: '1.1',
        stageIndex: 1,
        title: 'Classify new part',
        actorKind: 'digital',
        jobTitle: 'Classification assistant',
        secondaryRole: 'Designed · HTS code and export control number',
        live: false,
        forwardHandOff: 'draft HTS & ECCN',
        plainSentence:
          'Classification assistant proposes the Harmonized Tariff Schedule (HTS) code (e.g. HTS 8542.39 for NVK-IC-2207 driver chip) and export control classification number (ECCN) from engineering datasheets.',
        reads: 'Engineering BOM, component datasheet, WCO & EAR schedules',
        produces: 'Proposed HTS code and ECCN with rationale',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Drafts HTS and ECCN recommendations; cannot publish binding tariff codes without Trade compliance lead approval.',
        workings:
          'Designed step. Proposes HTS 8542.39 and export control classification for new NX-800 module components.',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Designed (manual lookup)',
        doneHeadline: 'HTS 8542.39 (Designed)',
      },
      {
        id: '1.2',
        code: '1.2',
        stageIndex: 1,
        title: 'Review classification change',
        actorKind: 'person',
        jobTitle: 'Priya Raman',
        secondaryRole: 'Trade compliance lead · Designed',
        live: false,
        plainSentence:
          'Priya Raman (Trade compliance lead) reviews and signs off new part classifications or supplier-initiated HTS changes before ERP master update.',
        reads: 'Proposed HTS code & ECCN, engineering spec, supplier ruling',
        produces: 'Approved part tariff & export classification',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Trade compliance lead holds final sign-off authority for customs & export classifications.',
        workings:
          'Designed step. Records classification sign-off for NVK-IC-2207 (HTS 8542.39 illustrative).',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Designed (manual sign-off)',
        doneHeadline: 'Priya Raman review (Designed)',
      },
    ],
    backArrows: [
      {
        id: 'tc-b-1',
        fromStepId: '1.2',
        toStepId: '1.1',
        label: 'request spec evidence',
      },
    ],
  },
  {
    index: 2,
    name: 'Screen',
    resultBeforeRun: 'Ran today 08:15 · 37 cleared',
    resultAfterRun: '37 screenings cleared · Tembusu Microdevices origin checked',
    incomingChip: 'Linked to Source to Pay 2.4 & 2.7',
    outgoingChip: 'To stage 3: screened supplier & origin dossier',
    steps: [
      {
        id: '2.1',
        code: '2.1',
        stageIndex: 2,
        title: 'Restricted-party screening of suppliers and customers',
        actorKind: 'digital',
        jobTitle: 'Screening specialist',
        secondaryRole: 'Designed · Denied party & sanctions lists',
        live: false,
        forwardHandOff: 'entity screening',
        plainSentence:
          'Screening specialist checks candidate suppliers and customers against global restricted-party, OFAC, BIS, and EU sanctions watchlists.',
        reads: 'Supplier & customer legal names, addresses, tax IDs, sanctions lists',
        produces: 'Entity restricted-party screening clearance',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Runs automated entity watchlist checks; escalates potential fuzzy matches to Priya Raman.',
        workings:
          'Designed step. Complements live 2.2 ownership screening across Source to Pay 2.4 & 2.7.',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Designed (paired with S2P 2.4)',
        doneHeadline: 'Entity screen (Designed)',
      },
      {
        id: '2.2',
        code: '2.2',
        stageIndex: 2,
        title: 'Ownership screening (50% rule)',
        actorKind: 'digital',
        jobTitle: 'Trade compliance analyst',
        secondaryRole: 'Live · Linked to Source to Pay 2.4 & 2.7',
        live: true,
        forwardHandOff: '50% rule cleared',
        plainSentence:
          'Trade compliance analyst traces beneficial ownership hierarchies to enforce the OFAC/BIS 50% rule ahead of Source to Pay 2.4 & 2.7 supplier activation.',
        reads: 'Beneficial ownership disclosures, corporate registry trees, sanctions lists',
        produces: '50% rule ownership clearance packet',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Re-screens ownership trees automatically; blocks onboarding and escalates hits to Priya Raman.',
        workings:
          'Live rule (links to S2P 2.4 & 2.7): cleared Tembusu Microdevices Sdn Bhd beneficial ownership hierarchy with 0 hits.',
        countBeforeRun: '0 ownership checks today',
        countAfterRun: '37 screenings · 0 hits',
        doneHeadline: '37 cleared · 0 hits',
        postRunPhase: 'done',
      },
      {
        id: '2.3',
        code: '2.3',
        stageIndex: 2,
        title: 'Country-of-origin declaration from supplier',
        actorKind: 'digital',
        jobTitle: 'Trade compliance analyst',
        secondaryRole: 'Live · Linked to Source to Pay 2.4 & 2.7',
        live: true,
        plainSentence:
          'Trade compliance analyst collects and verifies country-of-origin declarations from suppliers (e.g. Tembusu Microdevices declared Malaysia) and flags sub-tier wafer gaps.',
        reads: 'Supplier origin certificates, onboarding packs (S2P 2.4), part master',
        produces: 'Verified country-of-origin dossier & hold alerts',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Requests missing origin declarations automatically; escalates contradictions to Priya Raman.',
        workings:
          'Live rule (links to S2P 2.4 & 2.7): recorded Malaysia declaration from Tembusu Microdevices and requested sub-tier wafer certificate.',
        countBeforeRun: '0 declarations today',
        countAfterRun: '4 dossiers checked · L-2211 flagged',
        doneHeadline: 'L-2211 wafer gap flagged',
        postRunPhase: 'done',
      },
    ],
    backArrows: [
      {
        id: 'tc-b-2',
        fromStepId: '2.3',
        toStepId: '2.1',
        label: 'missing declaration / re-request',
      },
    ],
  },
  {
    index: 3,
    name: 'Import and duty',
    resultBeforeRun: 'Ran today 08:20 · 1 open item',
    resultAfterRun: '1 duty variance caught ($10,500 illustrative)',
    incomingChip: 'Linked to Source to Pay 6.1 four-way match',
    outgoingChip: 'To stage 4: settled entry & tariff audit',
    steps: [
      {
        id: '3.1',
        code: '3.1',
        stageIndex: 3,
        title: 'Check customs entry against PO and origin',
        actorKind: 'digital',
        jobTitle: 'Customs entry checker',
        secondaryRole: 'Designed · Broker entry pre-check',
        live: false,
        forwardHandOff: 'entry comparison',
        plainSentence:
          'Customs entry checker compares broker customs entry lines (HTS code, declared origin, customs value) against the Norvik purchase order and shipping invoice.',
        reads: 'Customs broker entry PDF/EDI, PO-4471, commercial invoice, lot origin file',
        produces: 'Customs entry vs PO variance report',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Reconciles entry data fields and flags mismatches prior to duty settlement.',
        workings:
          'Designed step. Automates pre-audit of broker filings ahead of live 3.2 duty variance review.',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Designed (paired with Pay 6.1)',
        doneHeadline: 'Entry pre-check (Designed)',
      },
      {
        id: '3.2',
        code: '3.2',
        stageIndex: 3,
        title: 'Duty variance review',
        actorKind: 'digital',
        jobTitle: 'Trade compliance analyst',
        secondaryRole: 'Live · Links to Source to Pay 6.1 four-way match',
        live: true,
        forwardHandOff: 'broker correction proposal',
        plainSentence:
          'Trade compliance analyst investigates customs duty differences surfaced in Source to Pay 6.1 (such as $10,500 illustrative additional duty on Lot L-2211) and drafts a broker correction.',
        reads: 'S2P 6.1 four-way match variance, PO-4471 landed cost ($0 duty), customs entry (China wafer origin)',
        produces: 'Wafer-origin evidence request & broker correction proposal',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Requests supplier origin proof and drafts broker corrections; cannot settle duty or approve above $1,000.',
        workings:
          'Live rule (links to S2P 6.1): caught $10,500 (illustrative) additional duty on Lot L-2211 (China wafer origin vs $0 Malaysia model) before payment.',
        countBeforeRun: '0 variances today',
        countAfterRun: '1 caught ($10,500 illustrative)',
        doneHeadline: '$10,500 duty caught',
        postRunPhase: 'failed',
      },
      {
        id: '3.3',
        code: '3.3',
        stageIndex: 3,
        title: 'Broker correction or protest',
        actorKind: 'person',
        jobTitle: 'Priya Raman',
        secondaryRole: 'Trade compliance lead · Person approves above $1,000',
        live: false,
        plainSentence:
          'Priya Raman (with AP lead David Patel) approves filing a customs broker post-summary correction or duty protest whenever the variance exceeds $1,000.',
        reads: 'Broker correction dossier, wafer-origin evidence, customs entry',
        produces: 'Approved broker correction or customs protest instruction',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Person approves above $1,000; only people authorise formal customs broker corrections or protests.',
        workings:
          'Designed step. Enforces human sign-off threshold above $1,000 (e.g. $10,500 illustrative on Lot L-2211).',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Person approves > $1,000',
        doneHeadline: 'Approve > $1,000 (Designed)',
      },
    ],
    backArrows: [
      {
        id: 'tc-b-3',
        fromStepId: '3.3',
        toStepId: '3.2',
        label: 'return for wafer-origin proof',
      },
    ],
  },
  {
    index: 4,
    name: 'Watch and report',
    resultBeforeRun: '1 tariff watch · Designed',
    resultAfterRun: '1 tariff watch item · brief scoped',
    incomingChip: 'From stage 3: customs & origin ledger',
    steps: [
      {
        id: '4.1',
        code: '4.1',
        stageIndex: 4,
        title: 'Rule and tariff change watch',
        actorKind: 'digital',
        jobTitle: 'Screening specialist',
        secondaryRole: 'Designed · Monitors HTS & sanctions updates',
        live: false,
        forwardHandOff: 'impacted SKUs & vendors',
        plainSentence:
          'Screening specialist watches tariff schedule revisions, Section 301 updates, and restricted-party list changes for impact on active Norvik parts.',
        reads: 'Customs tariff feeds, BIS/OFAC list updates, active part HTS codes',
        produces: 'Tariff & rule change watch alerts (e.g. HTS 8542)',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Scans regulatory feeds and flags impacted SKUs; escalates tariff exposures to Priya Raman.',
        workings:
          'Designed step. Tracks HTS 8542 semiconductor tariff rule updates affecting NX-800 module components.',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: '1 tariff watch item (Designed)',
        doneHeadline: 'HTS 8542 watch (Designed)',
      },
      {
        id: '4.2',
        code: '4.2',
        stageIndex: 4,
        title: 'Free trade agreement qualification',
        actorKind: 'digital',
        jobTitle: 'Classification assistant',
        secondaryRole: 'Designed · Rules of origin & regional value',
        live: false,
        forwardHandOff: 'FTA eligibility summary',
        plainSentence:
          'Classification assistant evaluates bills of materials against regional value content and tariff-shift rules to qualify NX-800 exports for preferential duty rates.',
        reads: 'NX-800 module BOM, supplier origin declarations, FTA rulebooks',
        produces: 'FTA qualification calculation & certificate draft',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Computes regional value content; Trade compliance lead signs final FTA certificates.',
        workings:
          'Designed step. Evaluates wafer-to-package transformation impact on preferential tariff eligibility.',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Designed (qualification model)',
        doneHeadline: 'FTA check (Designed)',
      },
      {
        id: '4.3',
        code: '4.3',
        stageIndex: 4,
        title: 'Monthly compliance brief',
        actorKind: 'system',
        jobTitle: 'System job',
        secondaryRole: 'Designed · Compiled for Priya Raman & CFO',
        live: false,
        plainSentence:
          'Assembles screening counts, duty variances caught, classification changes, and tariff watch items into a monthly trade compliance pack.',
        reads: 'Screenings ledger, duty variance log, tariff change register',
        produces: 'Monthly trade compliance brief',
        authorityLabel: 'May do alone',
        authorityDetail: 'Compiles read-only summary report from verified compliance ledgers.',
        workings:
          'Designed step. Summarises 37 screenings, 1 duty variance ($10,500 illustrative), 0 restricted-party hits, and 1 tariff watch item.',
        countBeforeRun: 'Designed (not live)',
        countAfterRun: 'Designed (summary packet)',
        doneHeadline: 'Monthly brief (Designed)',
      },
    ],
    backArrows: [
      {
        id: 'tc-b-4',
        fromStepId: '4.3',
        toStepId: '4.1',
        label: 'next cycle tariff watch',
      },
    ],
  },
];

export const ALL_TC_STEPS: S2PStep[] = TC_STAGES.flatMap((stage) => stage.steps);
