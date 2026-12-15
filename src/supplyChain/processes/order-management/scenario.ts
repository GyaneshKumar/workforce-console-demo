import { money, num, pct } from '../../format';
import type { DecisionOption, ProcessScenario, ScenarioDefinition } from '../../types';
import { allocate, ORDERS, RULE_LABEL, summarise, SUPPLY, type AllocationRule, type OrderPromise } from './model';

const linesText = (p: OrderPromise) => (p.lines.length ? p.lines.map((l) => `${num(l.qty)} wk ${l.week}`).join(', ') : '');

export const ORDER_MANAGEMENT: ScenarioDefinition = {
  processId: 'order-management',
  inputs: [
    { id: 'week2', label: 'Supply landing in week 2', min: 0, max: 1200, step: 50, defaultValue: 600, unit: ' units' },
    { id: 'halvard', label: 'Halvard Networks order (strategic)', min: 200, max: 1200, step: 50, defaultValue: 800, unit: ' units' },
  ],
  build: (values): ProcessScenario => {
    const supply = SUPPLY.map((b) => (b.week === 2 ? { ...b, qty: values.week2 } : b));
    const orders = ORDERS.map((o) => (o.order === 'SO-7801' ? { ...o, qty: values.halvard } : o));
    const rules: AllocationRule[] = ['tier', 'first-come', 'pro-rata'];
    const results = Object.fromEntries(rules.map((r) => [r, allocate(orders, supply, r)])) as Record<AllocationRule, OrderPromise[]>;
    const sums = Object.fromEntries(rules.map((r) => [r, summarise(results[r], supply)])) as Record<AllocationRule, ReturnType<typeof summarise>>;
    const tier = sums.tier;
    const shortage = tier.demand > supply.filter((b) => b.week <= 2).reduce((s, b) => s + b.qty, 0);
    const held = orders.filter((o) => o.tradeHold);

    const option = (rule: AllocationRule): DecisionOption => {
      const s = sums[rule];
      const late = results[rule].filter((p) => p.status !== 'On time' && p.status !== 'Held');
      return {
        id: rule,
        label: RULE_LABEL[rule],
        consequence: `${money(s.onTimeRevenue)} ships on time; strategic customers ${pct(s.strategicOnTimePct)} on time.`,
        actLines: [
          `Confirms promise dates to ${results[rule].filter((p) => p.status !== 'Held').length} customers`,
          late.length ? `Tells ${late.map((p) => p.order.customer).join(', ')} the new dates, with the reason` : 'Every order ships when requested',
          ...held.map((h) => `Keeps ${h.order} unpromised: ${h.tradeHold?.toLowerCase()}`),
          'Rechecks every promise when supply or an order changes',
        ],
        outcome: `${money(s.onTimeRevenue)} of revenue ships on time${s.notPromisedQty ? `; ${num(s.notPromisedQty)} units cannot be promised in the next four weeks` : ''}.`,
      };
    };

    return {
      processId: 'order-management',
      caseRef: 'SC-17-0342',
      title: shortage ? `NX-800 demand above supply for weeks 1 and 2` : 'NX-800 orders promised against supply',
      problem:
        'Orders are promised from a spreadsheet, scarce stock goes to whoever shouts loudest, and customers hear about a slip when the truck does not arrive.',
      agents: [
        { code: 'OM-1', name: 'Order promising analyst', does: 'Promises each order against real supply by week, never against a trade hold.' },
        { code: 'OM-2', name: 'Allocation planner', does: 'Shares scarce supply by the agreed rule and shows what each rule costs.' },
      ],
      beats: [
        {
          kind: 'trigger',
          actor: 'Order intake',
          title: `${orders.length} open orders for NX-800`,
          lines: [`${num(tier.demand)} units to promise (trade holds left out), ${num(supply.filter((b) => b.week <= 2).reduce((s, b) => s + b.qty, 0))} available in weeks 1 and 2`],
        },
        {
          kind: 'analyze',
          actor: 'Order promising analyst',
          title: 'Available to promise',
          lines: [
            ...supply.map((b) => `Week ${b.week}: ${num(b.qty)} units`),
            ...held.map((h) => `${h.order} excluded: ${h.tradeHold?.toLowerCase()}`),
          ],
        },
        {
          kind: 'analyze',
          actor: 'Allocation planner',
          title: 'Rules compared',
          lines: rules.map((r) => `${RULE_LABEL[r]}: ${money(sums[r].onTimeRevenue)} on time`),
        },
        {
          kind: 'recommend',
          actor: 'Allocation planner',
          title: 'Proposal',
          lines: [`Allocate ${RULE_LABEL.tier.toLowerCase()}`, `Strategic customers ${pct(tier.strategicOnTimePct)} on time`, `${tier.lateOrders} orders get a new date today`],
        },
      ],
      tables: [
        {
          caption: `Promises under the recommended rule: ${RULE_LABEL.tier.toLowerCase()}`,
          columns: ['Order', 'Customer', 'Tier', 'Ordered', 'Wanted', 'Promised', 'Status'],
          rows: results.tier.map((p) => [p.order.order, p.order.customer, p.order.tier, num(p.order.qty), `Week ${p.order.requestedWeek}`, linesText(p) || '-', p.status]),
          flaggedRows: results.tier.map((p, i) => (p.status === 'On time' ? -1 : i)).filter((i) => i >= 0),
        },
        {
          caption: 'What each rule means',
          columns: ['Rule', 'On-time revenue', 'Strategic on time', 'Orders with a new date', 'Units not promised'],
          rows: rules.map((r) => [RULE_LABEL[r], money(sums[r].onTimeRevenue), pct(sums[r].strategicOnTimePct), num(sums[r].lateOrders), num(sums[r].notPromisedQty)]),
        },
      ],
      decision: {
        deciderRoleId: 'order-management-lead',
        question: 'Which rule allocates NX-800 this week?',
        recommendedOptionId: 'tier',
        reason: 'It follows the customer agreements and earns the most on-time revenue; every other customer gets a firm new date today.',
        options: rules.map(option),
      },
      kpis: [
        { label: 'Orders promised the day they arrive', value: '95% (was 40%)' },
        { label: 'Promise dates met', value: '92% (was 71%)' },
        { label: 'Strategic customers on time in shortage', value: pct(tier.strategicOnTimePct) },
        { label: 'Orders promised under a trade hold', value: '0' },
      ],
      dataUsed: ['Open sales orders and customer tiers', 'Stock and inbound supply by week', 'Allocation rules in customer agreements', 'Trade holds from screening'],
    };
  },
};
