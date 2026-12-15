import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { classify, COUNT, COUNTS_A_YEAR, countsPerYear, explain, ITEMS } from './model';

export const CYCLE_COUNTS: ScenarioDefinition = {
  processId: 'cycle-counts',
  inputs: [{ id: 'counted', label: 'NX-800 wafers counted in the die bank', min: 1300, max: 1450, step: 10, defaultValue: 1330, unit: ' wafers' }],
  build: (values): ProcessScenario => {
    const classes = classify(ITEMS);
    const v = explain(values.counted);
    const transfer = COUNT.inTransit[0];
    const recommended = v.unexplained === 0 ? 'close' : 'adjust';

    return {
      processId: 'cycle-counts',
      caseRef: 'SC-11-0418',
      title: `${COUNT.item}: count ${v.variance === 0 ? 'matches' : `${num(Math.abs(v.variance))} ${v.variance < 0 ? 'short' : 'over'}`}`,
      problem: 'Everything is counted on the same calendar, and a variance is usually adjusted away before anyone finds the cause.',
      agents: [{ code: 'INV-5', name: 'Cycle count analyst', does: 'Sets count frequency by ABC class, and explains each variance from open transfers, receipts and issues before stock is adjusted.' }],
      beats: [
        { kind: 'trigger', actor: 'Count schedule', title: 'A-item count due', lines: [`${COUNT.item} in ${COUNT.location}`] },
        {
          kind: 'analyze',
          actor: 'Cycle count analyst',
          title: 'Variance',
          lines: [`System ${num(COUNT.systemQty)}, counted ${num(values.counted)}: ${v.variance > 0 ? '+' : ''}${num(v.variance)} wafers (${money(Math.abs(v.variance) * COUNT.unitValue)})`],
        },
        {
          kind: 'analyze',
          actor: 'Cycle count analyst',
          title: 'Cause',
          lines: v.explainedBy.length
            ? [`${transfer.ref}: ${num(transfer.qty)} wafers shipped from ${transfer.from} ${transfer.shippedDaysAgo} days ago and not yet received here`, v.unexplained ? `${num(Math.abs(v.unexplained))} wafers still unexplained` : 'That explains the whole variance']
            : v.variance === 0
              ? ['No variance']
              : ['No open transfer, receipt or issue explains it'],
        },
        {
          kind: 'recommend',
          actor: 'Cycle count analyst',
          title: recommended === 'close' ? 'Receive the transfer, no adjustment' : 'Adjust the unexplained part',
          lines:
            recommended === 'close'
              ? [v.explainedBy.length ? `Receive ${transfer.ref} into ${COUNT.location}` : 'Close the count', 'No stock adjustment and no write-off']
              : [`Adjust ${num(Math.abs(v.unexplained))} wafers (${money(v.adjustmentValue)})`, v.explainedBy.length ? `Receive ${transfer.ref} for the rest` : 'Recount before posting if the lead asks'],
        },
      ],
      tables: [
        {
          caption: 'Count frequency by ABC class',
          columns: ['Item', 'Annual value', 'Cumulative share', 'Class', 'Counts a year'],
          rows: classes.map((i) => [i.item, money(i.annualValue), `${i.cumulativePct}%`, i.cls, String(COUNTS_A_YEAR[i.cls])]),
          flaggedRows: [classes.findIndex((i) => i.item === COUNT.item)],
        },
      ],
      decision: {
        deciderRoleId: 'inventory-lead',
        question: `How should the ${COUNT.item} count be closed?`,
        recommendedOptionId: recommended,
        reason:
          recommended === 'close'
            ? 'The wafers are not missing; they are on a transfer that has not been received.'
            : `${money(v.adjustmentValue)} is above the ${money(COUNT.approvalAbove)} line that needs your approval.`,
        options: [
          {
            id: 'close',
            label: v.explainedBy.length ? 'Receive the transfer and close' : 'Close the count',
            consequence: v.unexplained ? `${num(Math.abs(v.unexplained))} wafers stay out of balance.` : 'Stock agrees with the shelf; nothing is written off.',
            actLines: v.explainedBy.length ? [`Receives ${transfer.ref} into ${COUNT.location}`, 'Closes the count with the cause recorded'] : ['Closes the count'],
            outcome: 'The cause is fixed, not adjusted away.',
          },
          {
            id: 'adjust',
            label: 'Adjust stock',
            consequence: `${money(Math.abs(v.variance) * COUNT.unitValue)} posted as a stock adjustment for the whole variance.`,
            actLines: ['Posts the adjustment to the ledger with the count evidence', 'Receives any transfer that explains the rest'],
            outcome: 'Stock matches the count today.',
          },
          {
            id: 'recount',
            label: 'Recount',
            consequence: 'A second counter counts the cabinet tomorrow.',
            actLines: ['Schedules a blind recount', 'Holds the location for issues until then'],
            outcome: 'A day\'s delay for certainty.',
          },
        ],
      },
      kpis: [
        { label: 'Counts a year', value: `${countsPerYear(classes)} (was ${ITEMS.length * 12})` },
        { label: 'Variances explained before adjusting', value: '85%' },
        { label: 'Stock accuracy on A items', value: '99.5%' },
        { label: 'Write-offs avoided on this count', value: money(v.explainedQty * COUNT.unitValue) },
      ],
      dataUsed: ['Item master and annual usage value', 'Stock by location', 'Open transfers', 'Receipts and issues', 'Count results'],
    };
  },
};
