import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { allSecondSource, OPEN_LINES, recover, withSlip } from './model';

export const SUPPLIER_COLLABORATION_ASN: ScenarioDefinition = {
  processId: 'supplier-collaboration-asn',
  inputs: [{ id: 'slip', label: 'Days Halvorsen confirms late on PO-44120', min: 0, max: 12, step: 1, defaultValue: 6, unit: ' days' }],
  build: (values): ProcessScenario => {
    const lines = withSlip(OPEN_LINES, 'PO-44120', values.slip);
    const plans = lines.map(recover);
    const total = plans.reduce((s, p) => s + p.cost, 0);
    const reflex = allSecondSource(plans);
    const slipped = plans.filter((p) => p.line.slipDays && p.line.slipDays > 0);
    const silent = plans.filter((p) => p.recovery === 'Chase confirmation');
    const slipText = (d: number | null) => (d === null ? 'No confirmation' : d === 0 ? 'On time' : `${d} days late`);

    return {
      processId: 'supplier-collaboration-asn',
      caseRef: 'SC-5-0442',
      title: `Open POs this week: ${slipped.length} slipped, ${silent.length} not confirmed`,
      problem: 'Confirmations come back by email, slips are found when the truck does not arrive, and every slip is fixed the most expensive way.',
      agents: [
        { code: 'DP-3', name: 'Supplier confirmation tracker', does: 'Reads PO confirmations and ASNs, compares them with need dates and chases suppliers who have not replied.' },
        { code: 'DP-4', name: 'Recovery planner', does: 'Costs each way to recover a slip and picks the cheapest one that closes it.' },
      ],
      beats: [
        { kind: 'trigger', actor: 'Supplier portal', title: 'Confirmations and ASNs in', lines: [`${lines.length} open PO lines due in the next two weeks`] },
        {
          kind: 'analyze',
          actor: 'Supplier confirmation tracker',
          title: 'Against need dates',
          lines: plans.map((p) => `${p.line.po} ${p.line.supplier}: ${slipText(p.line.slipDays)}`),
        },
        {
          kind: 'analyze',
          actor: 'Recovery planner',
          title: 'Cheapest recovery',
          lines: slipped.length
            ? slipped.map((p) => `${p.line.po}: ${p.recovery.toLowerCase()}${p.cost ? `, ${money(p.cost)}` : ', no cost'}`)
            : ['Nothing has slipped'],
        },
        {
          kind: 'recommend',
          actor: 'Recovery planner',
          title: 'Recovery plan',
          lines: [`Total recovery cost ${money(total)}, against ${money(reflex)} if every slip went to the second source`, ...silent.map((p) => `Chase ${p.line.supplier} for ${p.line.po}`)],
        },
      ],
      tables: [
        {
          caption: 'Open PO lines',
          columns: ['PO', 'Supplier', 'Item', 'Quantity', 'Confirmation', 'ASN', 'Recovery', 'Cost'],
          rows: plans.map((p) => [
            p.line.po,
            p.line.supplier,
            p.line.item,
            `${num(p.line.qty)} ${p.line.unit}`,
            slipText(p.line.slipDays),
            p.line.asn,
            p.recovery,
            p.cost ? money(p.cost) : '',
          ]),
          flaggedRows: plans.map((p, i) => (p.recovery === 'On track' ? -1 : i)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'buyer-planner-lead',
        question: 'Approve this week\'s recovery plan?',
        recommendedOptionId: 'approve',
        reason: `It closes every slip for ${money(total)}; the second source for everything would cost ${money(reflex)}.`,
        options: [
          {
            id: 'approve',
            label: 'Approve the cheapest recovery',
            consequence: `${money(total)} spent; every slipped line still lands before production needs it.`,
            actLines: ['Books the air freight and second-source orders', 'Moves the production sequence where float covers the slip', 'Chases suppliers without a confirmation'],
            outcome: 'Slips are closed the day they are confirmed, at the lowest cost.',
          },
          {
            id: 'second-source',
            label: 'Send every slip to the second source',
            consequence: `${money(reflex)} spent; no reliance on air freight.`,
            actLines: ['Raises second-source orders for every slipped line', 'Chases suppliers without a confirmation'],
            outcome: 'Supply is protected at a higher cost.',
          },
          {
            id: 'wait',
            label: 'Wait for the ASNs',
            consequence: 'No cost now; production may stop if the slips hold.',
            actLines: ['Watches the ASNs daily', 'Raises the plan again if a slip grows'],
            outcome: 'Cash is kept, risk is carried.',
          },
        ],
      },
      kpis: [
        { label: 'Slip found', value: 'At confirmation (was at the dock)' },
        { label: 'Lines confirmed within 48 hours', value: '95%' },
        { label: 'Premium freight', value: '-35%' },
        { label: 'Recovery cost this week', value: money(total) },
      ],
      dataUsed: ['Open purchase orders', 'Supplier confirmations', 'Advance shipping notices', 'Production sequence and float', 'Freight rates and second-source prices'],
    };
  },
};
