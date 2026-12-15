import { money, pct } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { drawback, DRAWBACK, FTA, ftaSaving } from './model';

export const DUTY_RECOVERY_FTA: ScenarioDefinition = {
  processId: 'duty-recovery-fta',
  inputs: [{ id: 'nonOrig', label: 'Share of the module\'s value from non-originating materials', min: 40, max: 75, step: 1, defaultValue: 55, unit: '%' }],
  build: (values): ProcessScenario => {
    const lines = drawback(DRAWBACK.entries);
    const claimable = lines.filter((l) => l.inWindow);
    const expired = lines.filter((l) => !l.inWindow);
    const refund = claimable.reduce((s, l) => s + l.refund, 0);
    const lost = expired.reduce((s, l) => s + l.refund, 0);
    const fta = ftaSaving(values.nonOrig);
    const urgent = claimable.filter((l) => l.monthsLeft <= 30);

    return {
      processId: 'duty-recovery-fta',
      caseRef: 'SC-16-0007',
      title: `Duty recovery review: ${money(refund)} refundable, ${fta.qualifies ? `${money(fta.saving)} a year in preferential duty` : 'module does not qualify for preference'}`,
      problem: 'Duty paid on imports that are later exported is rarely claimed back, and FTA qualification is checked once and never again.',
      agents: [{ code: 'TC-6', name: 'Duty recovery analyst', does: 'Matches import entries to exports, claims drawback inside the window, and checks regional value content for preference.' }],
      beats: [
        { kind: 'trigger', actor: 'Quarterly schedule', title: 'Duty recovery review', lines: [`${lines.length} import entries with exported content`] },
        {
          kind: 'analyze',
          actor: 'Duty recovery analyst',
          title: 'Drawback',
          lines: [
            `${claimable.length} entries inside the ${DRAWBACK.windowMonths}-month window: ${money(refund)} refundable`,
            ...expired.map((l) => `${l.entry} is ${l.monthsAgo} months old: ${money(l.refund)} can no longer be claimed`),
          ],
        },
        {
          kind: 'analyze',
          actor: 'Duty recovery analyst',
          title: 'Regional value content',
          lines: [
            `${FTA.product}: ${pct(fta.rvc)} regional value content against ${pct(FTA.rvcThreshold)} needed`,
            fta.qualifies ? `Preference saves ${pct(FTA.tariffRate * 100, 1)} duty on ${money(FTA.annualExports)} of exports` : 'Does not qualify: the full tariff applies',
          ],
        },
        {
          kind: 'recommend',
          actor: 'Duty recovery analyst',
          title: 'File and certify',
          lines: [`File drawback for ${money(refund)} now`, fta.qualifies ? 'Issue the origin certificate for the module' : 'Look at local sources for the largest non-originating parts'],
        },
      ],
      tables: [
        {
          caption: 'Import entries with exported content',
          columns: ['Entry', 'Part', 'Duty paid', 'Exported', 'Age', 'Refund', 'Status'],
          rows: lines.map((l) => [
            l.entry,
            l.part,
            money(l.dutyPaid),
            pct(l.exportedShare * 100),
            `${l.monthsAgo} months`,
            money(l.refund),
            l.inWindow ? (l.monthsLeft <= 30 ? `Claim: ${l.monthsLeft} months left` : 'Claim') : 'Window closed',
          ]),
          flaggedRows: lines.map((l, i) => (!l.inWindow ? i : -1)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'trade-compliance-lead',
        question: `File the ${money(refund)} drawback claim${fta.qualifies ? ' and certify the module\'s origin' : ''}?`,
        recommendedOptionId: 'file',
        reason: `Each month waited moves entries toward the window; ${money(lost)} has already been lost that way${urgent.length ? `, and ${urgent.length} more entries are past the halfway mark` : ''}.`,
        options: [
          {
            id: 'file',
            label: fta.qualifies ? 'File and certify' : 'File the drawback',
            consequence: `${money(refund)} claimed${fta.qualifies ? `; preference applied to ${money(FTA.annualExports)} of exports` : ''}.`,
            actLines: ['Prepares the drawback claim with the matched import and export records', fta.qualifies ? 'Issues the origin certificate with the cost build-up' : 'Lists the parts that keep the module from qualifying', 'Sets a reminder well inside each entry\'s window'],
            outcome: 'Duty paid becomes cash back.',
          },
          {
            id: 'file-later',
            label: 'File at year end',
            consequence: 'One claim at year end; entries near the window are at risk.',
            actLines: ['Holds the matched records for a year-end claim'],
            outcome: 'Less filing work, with a risk of losing more entries.',
          },
        ],
      },
      followUp: {
        afterOptionIds: ['file'],
        decision: {
          deciderRoleId: 'controller',
          question: `Book the ${money(refund)} drawback as a receivable?`,
          recommendedOptionId: 'book',
          reason: 'The claim is matched entry by entry, so the refund is probable and can be measured.',
          options: [
            {
              id: 'book',
              label: 'Book the receivable',
              consequence: `${money(refund)} receivable posted against duty expense.`,
              actLines: [`Posts the ${money(refund)} receivable for approval in the ledger`, 'Files the claim and the matched records in the close pack'],
              outcome: 'Cost of sales reflects the duty that comes back.',
            },
            {
              id: 'on-receipt',
              label: 'Book when the cash arrives',
              consequence: 'Nothing posted until the refund is paid.',
              actLines: ['Logs the claim for the cash team'],
              outcome: 'A prudent view, with the benefit landing in a later quarter.',
            },
          ],
        },
      },
      kpis: [
        { label: 'Duty refunded this review', value: money(refund) },
        { label: 'Claims lost to the window', value: `${money(lost)} → 0` },
        { label: 'Preferential duty saved a year', value: money(fta.saving) },
        { label: 'Origin checked', value: 'Every bill of materials change' },
      ],
      dataUsed: ['Import entries and duty paid', 'Export shipments', 'Bills of materials', 'Supplier origin declarations', 'Cost build-up of the module'],
    };
  },
};
