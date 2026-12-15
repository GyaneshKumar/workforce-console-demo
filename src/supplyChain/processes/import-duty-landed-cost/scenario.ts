import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { checkEntry, checkOrigin, DECLARATION, EVIDENCE, SHIPMENT, STANDARD_COST_PER_UNIT, type LandedCost } from './model';

const perUnit = (n: number) => `$${n.toFixed(2)}`;

export const IMPORT_DUTY_LANDED_COST: ScenarioDefinition = {
  processId: 'import-duty-landed-cost',
  inputs: [
    { id: 'extraChina', label: 'Additional duty on China origin for this heading', min: 0, max: 25, step: 2.5, defaultValue: 5, unit: '%' },
    { id: 'declAge', label: 'Age of Marlow’s origin declaration', min: 0, max: 36, step: 1, defaultValue: 24, unit: ' months' },
  ],
  build: (values): ProcessScenario => {
    const origin = checkOrigin({ ...DECLARATION, ageMonths: values.declAge }, EVIDENCE);
    const entry = checkEntry(SHIPMENT, 'China', origin, values.extraChina);
    const lc = entry.asSupported;
    const stdVariance = (lc.perUnit - STANDARD_COST_PER_UNIT) * SHIPMENT.qty;
    const row = (label: string, pick: (c: LandedCost) => number) => [label, money(pick(entry.asDrafted)), money(pick(entry.asSupported))];

    return {
      processId: 'import-duty-landed-cost',
      caseRef: 'SC-15-0631',
      title: `Catch the ${SHIPMENT.supplier} entry before it is filed`,
      problem:
        'The broker files origin from the commercial invoice, declarations go stale, and duty paid is never reconciled with the landed cost finance planned.',
      agents: [
        { code: 'TC-4', name: 'Origin specialist', does: 'Keeps origin declarations current and checks them against plant and invoice evidence.' },
        { code: 'TC-5', name: 'Customs entry analyst', does: 'Checks the broker’s draft entry before filing and gives finance the landed cost.' },
      ],
      beats: [
        {
          kind: 'trigger',
          actor: 'Customs broker',
          title: 'Draft entry received',
          lines: [`${SHIPMENT.po}: ${num(SHIPMENT.qty)} × ${SHIPMENT.part}`, `Broker's origin: ${entry.brokerOrigin}`],
        },
        {
          kind: 'analyze',
          actor: 'Origin specialist',
          title: 'Origin evidence',
          lines: [
            origin.declarationCurrent
              ? `Declaration is ${values.declAge} months old: current`
              : `Declaration is ${values.declAge} months old: older than 12, fresh one requested`,
            `Final assembly and test in Penang supports ${origin.supportedOrigin}`,
            ...origin.conflicts.map((c) => `${c}: ship-from, not origin`),
          ],
        },
        {
          kind: 'analyze',
          actor: 'Customs entry analyst',
          title: 'Pre-filing check',
          lines: [
            `PO and evidence: ${entry.supportedOrigin}; draft: ${entry.brokerOrigin}`,
            entry.dutyAtRisk > 0 ? `Filing as drafted adds ${money(entry.dutyAtRisk)} of duty` : 'No duty difference between the two origins',
          ],
        },
        {
          kind: 'recommend',
          actor: 'Customs entry analyst',
          title: 'Proposal',
          lines: [
            `File as ${entry.supportedOrigin}, with the plant record attached`,
            `Landed cost ${money(lc.total)}, ${perUnit(lc.perUnit)} a unit, to finance`,
          ],
        },
      ],
      tables: [
        {
          caption: 'Landed cost: as the broker drafted it, and as the evidence supports',
          columns: ['', `Filed as ${entry.brokerOrigin}`, `Filed as ${entry.supportedOrigin}`],
          rows: [
            row('Goods value', (c) => c.goodsValue),
            row('Freight', (c) => c.freight),
            row('Insurance', (c) => c.insurance),
            row('Duty', (c) => c.duty),
            row('Broker and processing fees', (c) => c.fees),
            row('Landed cost', (c) => c.total),
            ['Per unit', perUnit(entry.asDrafted.perUnit), perUnit(entry.asSupported.perUnit)],
          ],
          flaggedRows: entry.dutyAtRisk > 0 ? [3] : [],
        },
        {
          caption: 'Origin evidence on file',
          columns: ['Source', 'Origin'],
          rows: [[`Supplier declaration (${values.declAge} months old)`, DECLARATION.origin], ...EVIDENCE.map((e) => [e.source, e.origin])],
        },
      ],
      decision: {
        deciderRoleId: 'trade-compliance-lead',
        question: `File ${SHIPMENT.po} as ${entry.supportedOrigin} or as the broker drafted it?`,
        recommendedOptionId: 'file-supported',
        reason: `The plant record shows final assembly and test in ${entry.supportedOrigin}; the invoice only names the ship-from hub.`,
        options: [
          {
            id: 'file-supported',
            label: `File as ${entry.supportedOrigin}`,
            consequence: entry.dutyAtRisk > 0 ? `${money(entry.dutyAtRisk)} of duty is not paid; the broker files today.` : 'The broker files today.',
            actLines: [
              `Tells the broker to file as ${entry.supportedOrigin}, with the plant record attached`,
              'Keeps entry, receipt and origin proof in one case file',
              origin.declarationCurrent ? 'Sets the next declaration review date' : 'Chases Marlow for a fresh declaration, due in 10 days',
              `Sends the landed cost (${money(lc.total)}) to the Cost accountant`,
            ],
            outcome: `The entry is filed on evidence, and finance accrues ${money(lc.total)} rather than ${money(entry.asDrafted.total)}.`,
          },
          {
            id: 'file-as-drafted',
            label: `Let the broker file ${entry.brokerOrigin}`,
            consequence: `${money(entry.dutyAtRisk)} more duty is paid; a refund claim is possible later.`,
            actLines: ['Lets the draft go as it is', 'Opens a refund review for the duty recovery team'],
            outcome: `${money(entry.dutyAtRisk)} paid now, to be claimed back if the window allows.`,
          },
          {
            id: 'hold-for-declaration',
            label: 'Hold until Marlow sends a fresh declaration',
            consequence: 'The goods wait at the port; storage charges may apply.',
            actLines: ['Asks the broker to hold the entry', 'Chases Marlow for the declaration'],
            outcome: 'Filed later on a fresh declaration; storage costs instead of extra duty.',
          },
        ],
      },
      followUp: {
        afterOptionIds: ['file-supported', 'file-as-drafted'],
        decision: {
          deciderRoleId: 'cost-accountant',
          question: `Update the standard cost of the ${SHIPMENT.part} from ${perUnit(STANDARD_COST_PER_UNIT)} to ${perUnit(lc.perUnit)}?`,
          recommendedOptionId: Math.abs(stdVariance) > 1000 ? 'update' : 'keep',
          reason: `On this entry alone the difference is ${money(stdVariance)}. Freight and fees have moved since the standard was set; the origin has not.`,
          options: [
            {
              id: 'update',
              label: `Update to ${perUnit(lc.perUnit)}`,
              consequence: 'New receipts are costed at the true landed cost from the next period.',
              actLines: ['Queues the standard cost change for the next period', `Posts the ${money(stdVariance)} variance on this entry with its cause`],
              outcome: 'Product margins use the landed cost that was actually filed.',
            },
            {
              id: 'keep',
              label: 'Keep the standard; post the variance',
              consequence: 'The difference goes to purchase price variance each period.',
              actLines: [`Posts ${money(stdVariance)} to purchase price variance with its cause`],
              outcome: 'The standard stays; the variance is explained every week, not at month end.',
            },
          ],
        },
      },
      kpis: [
        { label: 'Entries checked before filing', value: '100% (was sampled)' },
        { label: 'Duty overpaid this quarter', value: '$0 (was $42,000)' },
        { label: 'Declarations older than 12 months', value: '0 (was 31)' },
        { label: 'Duty reconciled to landed cost', value: 'Weekly (was quarterly)' },
      ],
      dataUsed: ['Broker draft entries', 'Purchase orders and origin records', 'Plant and bill-of-material evidence', 'Duty rates by heading and origin', 'Standard costs'],
    };
  },
};
