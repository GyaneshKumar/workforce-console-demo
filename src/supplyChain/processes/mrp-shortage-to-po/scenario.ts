import { money, num, pct } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { heldQty, proposeSplit, releaseCheck, releasedNow, SEED, withShortage } from './model';

export const MRP_SHORTAGE_TO_PO: ScenarioDefinition = {
  processId: 'mrp-shortage-to-po',
  inputs: [
    { id: 'shortage', label: 'Substrates short in MRP', min: 1200, max: 4000, step: 40, defaultValue: 2400 },
    { id: 'onTime', label: 'Calvera on time this quarter', min: 50, max: 100, step: 1, defaultValue: 78, unit: '%' },
  ],
  build: (values): ProcessScenario => {
    const input = withShortage(
      { ...SEED, primary: { ...SEED.primary, onTimePct: values.onTime } },
      values.shortage
    );
    const split = proposeSplit(input);
    const [primaryBuy, secondaryBuy] = split.buys;
    const lines = releaseCheck(input, split);
    const released = releasedNow(lines);
    const held = heldQty(lines);
    const taiwan = lines.find((l) => l.siteName === 'Calvera Taiwan');
    const singleSourceCost = split.shortage * input.secondary.contractPrice - (primaryBuy.value + secondaryBuy.value);

    return {
      processId: 'mrp-shortage-to-po',
      caseRef: 'SC-4-0412',
      title: `${num(split.shortage)} substrates short for weeks 14 to 16`,
      problem:
        'Planners rebuild buys by hand from hundreds of MRP messages a week, agreed supplier splits get missed, and the trade check happens after the order has gone out.',
      agents: [
        { code: 'DP-1', name: 'Direct buy planner', does: 'Turns planned orders into buys at contract price on the agreed supplier split.' },
        { code: 'DP-2', name: 'Purchase order release clerk', does: 'Checks every line for site approval and trade holds before release.' },
      ],
      beats: [
        {
          kind: 'trigger',
          actor: 'MRP run',
          title: 'Shortage signal',
          lines: [
            `${num(split.shortage)} × ${input.partName} short`,
            `${input.plannedOrders.length} planned orders, weeks 14 to 16`,
          ],
        },
        {
          kind: 'analyze',
          actor: 'Direct buy planner',
          title: 'Source and split',
          lines: [
            `${input.primary.name} ${money(input.primary.contractPrice)}, ${input.secondary.name} ${money(input.secondary.contractPrice)} a unit`,
            `Agreed split ${pct(input.primary.quotaShare * 100)} / ${pct(input.secondary.quotaShare * 100)}`,
            split.adjustment ?? `${input.primary.name} on time ${pct(input.primary.onTimePct)}: split kept`,
          ],
        },
        {
          kind: 'analyze',
          actor: 'Purchase order release clerk',
          title: 'Pre-release check',
          lines: [
            'Tariff code, licence and restricted parties: clear',
            held > 0 ? `${input.primary.sites[0].name} is not an approved site yet` : 'Every ship-from site is approved',
          ],
        },
        {
          kind: 'recommend',
          actor: 'Direct buy planner',
          title: 'Buy proposal',
          lines: [
            `${num(primaryBuy.qty)} to ${primaryBuy.sourceName}, ${num(secondaryBuy.qty)} to ${secondaryBuy.sourceName}`,
            `The split costs ${money(split.splitPremium)} more than single-sourcing ${input.primary.name}`,
            held > 0
              ? `Release ${num(released)} today${taiwan ? `, ${num(taiwan.qty)} of them from Calvera Taiwan` : ''}; hold ${num(held)} until the Penang audit`
              : `Release all ${num(released)} today`,
          ],
        },
      ],
      tables: [
        {
          caption: 'Buys proposed by the Direct buy planner',
          columns: ['Supplier', 'Quantity', 'Contract price', 'Value'],
          rows: split.buys.map((b) => [b.sourceName, num(b.qty), money(b.unitPrice), money(b.value)]),
        },
        {
          caption: 'Release check, line by line, by the Purchase order release clerk',
          columns: ['Supplier', 'Ship from', 'Quantity', 'Check', 'Reason'],
          rows: lines.map((l) => [l.sourceName, l.siteName, num(l.qty), l.check, l.reason]),
          flaggedRows: lines.map((l, i) => (l.check === 'Blocked' ? i : -1)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'buyer-planner',
        question: held > 0 ? `Approve the split and release ${num(released)} today?` : 'Approve the split and release both buys?',
        recommendedOptionId: 'approve-split',
        reason:
          held > 0
            ? `It covers the need from approved sites now and keeps the ${num(held)} blocked units waiting for the audit rather than sending them to an unapproved site.`
            : 'Both sources are used as agreed and every line is clear.',
        options: [
          {
            id: 'approve-split',
            label: held > 0 ? 'Approve split, release approved lines' : 'Approve the split',
            consequence: held > 0 ? `${num(released)} released today; ${num(held)} held with the reason logged.` : `${num(released)} released today on the agreed split.`,
            actLines: [
              `Releases ${lines.filter((l) => l.check === 'Clear').length} order lines at contract price`,
              held > 0 ? `Holds ${num(held)} for the Penang audit and tracks the audit date` : 'Logs the reason for the split',
              `Asks ${input.secondary.name} to confirm capacity for ${num(secondaryBuy.qty)}`,
            ],
            outcome: 'Both sources used as agreed, no line sent to an unapproved site, and the buyer decided only the exception.',
          },
          {
            id: 'single-source-oshiro',
            label: `Buy everything from ${input.secondary.name}`,
            consequence: `Costs ${money(singleSourceCost)} more and leaves no second source if Oshiro slips.`,
            actLines: [`Releases ${num(split.shortage)} to ${input.secondary.name}`, 'Logs the quota deviation for the buyer-planner lead'],
            outcome: `Shortage covered from one source at ${money(singleSourceCost)} above the proposal.`,
          },
          ...(held === 0 ? [] : [{
            id: 'wait-for-audit',
            label: 'Wait for the Penang audit',
            consequence: 'Nothing ships from Calvera for three weeks; line 3 builds short in week 14.',
            actLines: ['Holds every Calvera line', 'Raises the week 14 shortage with the supply planner'],
            outcome: 'Compliance risk avoided, but the line builds short until the audit clears.',
          }]),
        ],
      },
      kpis: [
        { label: 'Buys at contract price', value: '98% (was 81%)' },
        { label: 'Lines released with an open hold', value: '0' },
        { label: 'Shortage to released PO', value: 'Same day (was 4 days)' },
        { label: 'Planner hours a week', value: '6 (was 22)' },
      ],
      dataUsed: ['MRP planned orders and need dates', 'Approved supplier and site list', 'Contracts and quota agreements', 'Supplier delivery history', 'Trade system codes, holds and licences'],
    };
  },
};
