import { num, pct } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { blendedForecast, forecastBias, net, SEED } from './model';

export const DEMAND_SUPPLY_PLANNING: ScenarioDefinition = {
  processId: 'demand-supply-planning',
  inputs: [
    { id: 'uplift', label: 'Customer signal above the statistical forecast', min: 0, max: 60, step: 5, defaultValue: 15, unit: '%' },
    { id: 'safety', label: 'Safety stock', min: 0, max: 800, step: 50, defaultValue: 400, unit: ' units' },
  ],
  build: (values): ProcessScenario => {
    const bias = forecastBias(SEED.history);
    const stat = blendedForecast(SEED, 0);
    const blended = blendedForecast(SEED, values.uplift);
    const before = net(SEED, stat, values.safety);
    const after = net(SEED, blended, values.safety);
    const expedites = after.orders.filter((o) => o.insideLeadTime);
    const extraUnits = after.orders.reduce((s, o) => s + o.qty, 0) - before.orders.reduce((s, o) => s + o.qty, 0);

    return {
      processId: 'demand-supply-planning',
      caseRef: 'SC-1-0118',
      title: `${SEED.item}: customer signals ${values.uplift}% above the forecast`,
      problem: 'Forecasts are refreshed monthly, customer signals sit in email, and shortages reach buyers only when MRP runs over the weekend.',
      agents: [
        { code: 'PL-1', name: 'Demand signal analyst', does: 'Blends the statistical forecast with customer signals and measures forecast bias.' },
        { code: 'PL-2', name: 'Supply netting planner', does: 'Nets the plan against stock and receipts each week and raises shortage signals.' },
      ],
      beats: [
        { kind: 'trigger', actor: 'Customer forecast feed', title: 'New customer signals', lines: [`Customers' forecasts for weeks 3 to 8 run ${values.uplift}% above plan`] },
        {
          kind: 'analyze',
          actor: 'Demand signal analyst',
          title: 'Bias check',
          lines: [`Actual demand ran ${pct(bias)} above the statistical forecast for six weeks`, 'The customer signal agrees with that bias'],
        },
        {
          kind: 'analyze',
          actor: 'Supply netting planner',
          title: 'Netting',
          lines: [
            `${after.orders.length} planned lots to hold ${num(values.safety)} units of safety stock`,
            expedites.length ? `${expedites.length} needed inside the ${SEED.leadTimeWeeks}-week lead time: expedite` : 'All lots can be released within lead time',
          ],
        },
        {
          kind: 'recommend',
          actor: 'Supply netting planner',
          title: 'Plan change',
          lines: [`Adopt the blended forecast from week 3`, `Release ${after.orders.length} planned lots (${num(extraUnits)} units more than the old plan)`],
        },
      ],
      tables: [
        {
          caption: `${SEED.item} week by week, on the blended forecast`,
          columns: ['Week', 'Forecast', 'Receipts', 'Planned lot', 'Projected stock'],
          rows: after.rows.map((r) => [`Week ${r.week}`, num(r.demand), r.receipt ? num(r.receipt) : '', r.plannedReceipt ? num(r.plannedReceipt) : '', num(r.projected)]),
          flaggedRows: after.rows.map((r, i) => (r.belowSafety ? i : -1)).filter((i) => i >= 0),
        },
        {
          caption: 'Shortage signals for the buyers',
          columns: ['Needed in', 'Release by', 'Quantity', 'Action'],
          rows: after.orders.map((o) => [`Week ${o.needWeek}`, o.insideLeadTime ? 'Already late' : `Week ${o.releaseWeek}`, num(o.qty), o.insideLeadTime ? 'Expedite' : 'Release planned order']),
          flaggedRows: after.orders.map((o, i) => (o.insideLeadTime ? i : -1)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'supply-planner',
        question: `Adopt the blended forecast for ${SEED.item} and release the planned lots?`,
        recommendedOptionId: values.uplift > 0 ? 'adopt' : 'keep',
        reason: values.uplift > 0 ? `Six weeks of history already ran ${pct(bias)} high, so the customer signal is not noise.` : 'Customers agree with the statistical forecast.',
        options: [
          {
            id: 'adopt',
            label: 'Adopt and release',
            consequence: `${after.orders.length} lots go to buyers as shortage signals today.`,
            actLines: ['Writes the blended forecast to the demand plan', `Sends ${after.orders.length} shortage signals to the Direct buy planner`, 'Measures the bias again next week'],
            outcome: 'Buyers see the shortage the day the signal arrives, not after the weekend MRP run.',
          },
          {
            id: 'keep',
            label: 'Keep the statistical forecast',
            consequence: `${before.orders.length} lots on the old plan; the signal is logged.`,
            actLines: ['Keeps the demand plan', 'Logs the customer signal for the next review'],
            outcome: 'The plan stays as it was; the gap shows again if demand keeps running high.',
          },
        ],
      },
      kpis: [
        { label: 'Signal to shortage alert', value: 'Same day (was 7 days)' },
        { label: 'Forecast bias', value: `${pct(bias)} → under 3%` },
        { label: 'Expedites', value: '-40%' },
        { label: 'Planner time on netting', value: '-70%' },
      ],
      dataUsed: ['Statistical forecast', 'Customer forecasts and EDI signals', 'Stock and scheduled receipts', 'Lot sizes and lead times', 'Demand history'],
    };
  },
};
