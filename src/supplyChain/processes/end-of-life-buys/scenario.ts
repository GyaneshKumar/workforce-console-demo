import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { lastBuy, NOTICE, redesign } from './model';

export const END_OF_LIFE_BUYS: ScenarioDefinition = {
  processId: 'end-of-life-buys',
  inputs: [{ id: 'months', label: 'Months our product stays in production', min: 12, max: 48, step: 6, defaultValue: 24, unit: ' months' }],
  build: (values): ProcessScenario => {
    const ltb = lastBuy(NOTICE, values.months);
    const rd = redesign(NOTICE, values.months);
    const best = ltb.total <= rd.total ? ltb : rd;
    const need = values.months * NOTICE.monthlyUsage;

    return {
      processId: 'end-of-life-buys',
      caseRef: 'SC-8-0012',
      title: `${NOTICE.maker} discontinues the ${NOTICE.part}`,
      problem: 'End-of-life notices sit in a buyer\'s inbox, and last buys are sized by gut feel, leaving either a write-off or a line stop.',
      agents: [{ code: 'DP-7', name: 'End-of-life analyst', does: 'Reads discontinuation notices, finds where the part is used, sizes the last buy and costs it against a redesign.' }],
      beats: [
        { kind: 'trigger', actor: 'Maker notice', title: 'Discontinuation notice', lines: [`Last order date ${NOTICE.lastOrderDate}`] },
        {
          kind: 'analyze',
          actor: 'End-of-life analyst',
          title: 'Need over the product\'s life',
          lines: [
            `${num(NOTICE.monthlyUsage)} a month for ${values.months} months is ${num(need)}, plus a ${NOTICE.buffer * 100}% buffer`,
            `${num(NOTICE.onHand)} in stock and ${num(NOTICE.onOrder)} on order`,
            ltb.qty ? `Last buy: ${num(ltb.qty)} in reels of ${num(NOTICE.reel)}` : 'Stock and open orders already cover the need',
          ],
        },
        {
          kind: 'analyze',
          actor: 'End-of-life analyst',
          title: 'Last buy against redesign',
          lines: [`Last buy: ${money(ltb.total)} including carrying cost`, `Redesign: ${money(rd.total)} including a ${NOTICE.redesign.qualificationMonths}-month bridge buy`],
        },
        {
          kind: 'recommend',
          actor: 'End-of-life analyst',
          title: best.id === 'last-buy' ? 'Place the last buy' : 'Redesign',
          lines: [best.id === 'last-buy' ? `Buy ${num(ltb.qty)} before ${NOTICE.lastOrderDate}` : `Start the redesign and buy a ${num(rd.qty)} bridge`, `${money(Math.abs(ltb.total - rd.total))} cheaper than the other path`],
        },
      ],
      tables: [
        {
          caption: 'Two paths compared (illustrative)',
          columns: ['Path', 'Units bought', 'Purchase', 'Carrying cost', 'Redesign cost', 'Total'],
          rows: [ltb, rd].map((o) => [o.id === 'last-buy' ? 'Last-time buy' : 'Redesign with a bridge buy', num(o.qty), money(o.buyCost), money(o.carryCost), o.otherCost ? money(o.otherCost) : '', money(o.total)]),
          flaggedRows: [best === ltb ? 0 : 1],
        },
      ],
      decision: {
        deciderRoleId: 'buyer-planner-lead',
        question: `How do we cover the ${NOTICE.part} after ${NOTICE.lastOrderDate}?`,
        recommendedOptionId: best.id,
        reason: `It is the cheaper path over ${values.months} months, carrying cost included.`,
        options: [
          {
            id: 'last-buy',
            label: `Buy ${num(ltb.qty)} now`,
            consequence: `${money(ltb.buyCost)} committed before ${NOTICE.lastOrderDate}.`,
            actLines: ['Raises the last-time buy order', 'Books the stock to a dedicated location', 'Sets a usage watch to flag excess early'],
            outcome: 'Supply is secured for the product\'s life.',
          },
          {
            id: 'redesign',
            label: 'Redesign and buy a bridge',
            consequence: `${money(rd.otherCost)} engineering cost; ${num(rd.qty)} bought to cover qualification.`,
            actLines: ['Raises the bridge order', 'Opens the engineering change for the replacement part', 'Tracks qualification against the bridge stock'],
            outcome: 'Less cash in stock, with a replacement part for the long term.',
          },
        ],
      },
      kpis: [
        { label: 'Notice to decision', value: '2 days (was 5 weeks)' },
        { label: 'Products checked for the part', value: '100%' },
        { label: 'Excess end-of-life stock written off', value: '-60%' },
        { label: 'Cost of the chosen path', value: money(best.total) },
      ],
      dataUsed: ['Maker discontinuation notices', 'Where-used and bills of materials', 'Usage forecast', 'Stock and open orders', 'Carrying cost rate'],
    };
  },
};
