import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { buildAhead, cheapest, constrain, demandWithGrowth, overtimeOnly, SEED, shortfall } from './model';

export const SALES_OPERATIONS_PLANNING: ScenarioDefinition = {
  processId: 'sales-operations-planning',
  inputs: [
    { id: 'growth', label: 'Demand growth from the sales review', min: 0, max: 40, step: 5, defaultValue: 20, unit: '%' },
  ],
  build: (values): ProcessScenario => {
    const demand = demandWithGrowth(SEED, values.growth);
    const gaps = shortfall(SEED, demand);
    const totalGap = gaps.reduce((s, g) => s + g, 0);
    const ahead = buildAhead(SEED, demand);
    const ot = overtimeOnly(SEED, demand);
    const cut = constrain(SEED, demand);
    const best = cheapest([ahead, ot, cut]);
    const label = { 'build-ahead': 'Build ahead, then overtime', overtime: 'Overtime only', constrain: 'Ship to capacity' } as const;

    return {
      processId: 'sales-operations-planning',
      caseRef: 'SC-2-0031',
      title: `${SEED.family}: sales plan ${values.growth}% above the last review`,
      problem: 'The monthly review argues over three spreadsheets, and the cost of each way to close a capacity gap is worked out after the meeting.',
      agents: [
        { code: 'PL-3', name: 'Demand and capacity balancer', does: 'Lines up the sales plan against fab capacity month by month and finds the gaps.' },
        { code: 'PL-4', name: 'Scenario costing analyst', does: 'Costs each way to close a gap in overtime, stock carried and margin lost.' },
      ],
      beats: [
        { kind: 'trigger', actor: 'Sales review', title: 'New sales plan', lines: [`Sales raised the six-month plan by ${values.growth}%`] },
        {
          kind: 'analyze',
          actor: 'Demand and capacity balancer',
          title: 'Gap against capacity',
          lines: [
            `Capacity is ${num(SEED.capacity)} units a month`,
            totalGap ? `${num(totalGap)} units short over six months, in ${gaps.filter((g) => g > 0).length} months` : 'No month is over capacity',
          ],
        },
        {
          kind: 'analyze',
          actor: 'Scenario costing analyst',
          title: 'Three costed scenarios',
          lines: [
            `Build ahead, then overtime: ${money(ahead.addedCost)} added cost, ${num(ahead.lostUnits)} units still short`,
            `Overtime only: ${money(ot.addedCost)} added cost, ${num(ot.lostUnits)} units still short`,
            `Ship to capacity: ${money(cut.lostMargin)} margin lost`,
          ],
        },
        { kind: 'recommend', actor: 'Scenario costing analyst', title: 'Lowest total cost', lines: [`${label[best.id]}: ${money(best.total)} in cost and lost margin`] },
      ],
      tables: [
        {
          caption: `${SEED.family}, units a month`,
          columns: ['Month', 'Sales plan', 'Capacity', 'Short', 'Built ahead (stock at month end)'],
          rows: SEED.months.map((m, i) => [m, num(demand[i]), num(SEED.capacity), gaps[i] ? num(gaps[i]) : '', ahead.endStock[i] ? num(ahead.endStock[i]) : '']),
          flaggedRows: gaps.map((g, i) => (g > 0 ? i : -1)).filter((i) => i >= 0),
        },
        {
          caption: 'Scenarios compared (illustrative)',
          columns: ['Scenario', 'Overtime units', 'Added cost', 'Units not shipped', 'Margin lost', 'Total'],
          rows: [ahead, ot, cut].map((r) => [label[r.id], num(r.overtimeUnits), money(r.addedCost), num(r.lostUnits), money(r.lostMargin), money(r.total)]),
          flaggedRows: [[ahead, ot, cut].indexOf(best)],
        },
      ],
      decision: {
        deciderRoleId: 'cfo',
        question: `Which plan should operations run for the ${SEED.family}?`,
        recommendedOptionId: best.id,
        reason:
          best.id === 'constrain'
            ? 'There is no gap to close.'
            : `Every unit not shipped costs ${money(SEED.marginPerUnit)} in margin, far more than ${money(SEED.overtimeCostPerUnit)} of overtime or ${money(SEED.holdingCostPerUnitMonth)} a month to hold stock.`,
        options: [
          {
            id: 'build-ahead',
            label: 'Build ahead, then overtime',
            consequence: `${money(ahead.addedCost)} added cost; ${num(ahead.lostUnits)} units still short.`,
            actLines: ['Raises the build plan in spare months', `Books ${num(ahead.overtimeUnits)} units of overtime`, 'Sends the agreed plan to supply planning'],
            outcome: 'One agreed plan leaves the meeting with its cost attached.',
          },
          {
            id: 'overtime',
            label: 'Overtime only',
            consequence: `${money(ot.addedCost)} added cost; ${num(ot.lostUnits)} units still short.`,
            actLines: [`Books ${num(ot.overtimeUnits)} units of overtime`, 'Sends the agreed plan to supply planning'],
            outcome: 'No stock is carried; overtime covers the gap where it can.',
          },
          {
            id: 'constrain',
            label: 'Ship to capacity',
            consequence: `${money(cut.lostMargin)} of margin is not earned.`,
            actLines: ['Caps the sales plan at capacity', 'Tells order management which customers get allocations'],
            outcome: 'No added cost; customers are put on allocation.',
          },
        ],
      },
      kpis: [
        { label: 'Plan agreed', value: 'In the meeting (was a week later)' },
        { label: 'Scenarios costed', value: '3 per review' },
        { label: 'Lowest-cost plan', value: money(best.total) },
        { label: 'Analyst time per review', value: '-60%' },
      ],
      dataUsed: ['Sales plan by month', 'Fab capacity and overtime limits', 'Standard cost and margin', 'Holding cost'],
    };
  },
};
