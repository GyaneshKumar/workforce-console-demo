import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { checkLot, CONTRACT, LOTS, withYield } from './model';

export const OUTSIDE_PROCESSING: ScenarioDefinition = {
  processId: 'outside-processing',
  inputs: [{ id: 'yield', label: 'Yield reported on lot K-118', min: 85, max: 99, step: 0.5, defaultValue: 91, unit: '%' }],
  build: (values): ProcessScenario => {
    const checks = withYield(LOTS, 'K-118', values.yield).map((l) => checkLot(l));
    const claims = checks.filter((c) => c.claim > 0);
    const total = claims.reduce((s, c) => s + c.claim, 0);
    const low = checks.filter((c) => c.shortfallDie > 0);

    return {
      processId: 'outside-processing',
      caseRef: 'SC-6-0093',
      title: `${CONTRACT.subcontractor}: four lots back from bump and test`,
      problem: 'Wafers sent out for processing are tracked in a spreadsheet, yields are taken on trust and claims are rarely filed.',
      agents: [{ code: 'OSP-1', name: 'Subcontract reconciler', does: 'Reconciles wafers sent and returned, checks yield against the contract and drafts claims.' }],
      beats: [
        { kind: 'trigger', actor: 'Subcontractor report', title: 'Lots returned', lines: [`${checks.length} lots back on ${CONTRACT.po}`] },
        {
          kind: 'analyze',
          actor: 'Subcontract reconciler',
          title: 'Wafers in and out',
          lines: checks.map((c) => `${c.lot}: ${c.wafersSent} sent, ${c.wafersReturned} returned${c.missingWafers ? ' (one missing)' : ''}`),
        },
        {
          kind: 'analyze',
          actor: 'Subcontract reconciler',
          title: `Yield against the ${CONTRACT.contractYieldPct}% contract`,
          lines: low.length ? low.map((c) => `${c.lot} at ${c.yieldPct}%: ${num(c.shortfallDie)} die short`) : ['Every lot met the contract yield'],
        },
        {
          kind: 'recommend',
          actor: 'Subcontract reconciler',
          title: total ? 'File a claim' : 'Close the lots',
          lines: total ? [`Claim ${money(total)} on ${claims.map((c) => c.lot).join(' and ')}`, 'Ask for a failure analysis on the low-yield lot'] : ['No claim; release the lots to stock'],
        },
      ],
      tables: [
        {
          caption: `${CONTRACT.po}, ${num(CONTRACT.grossDiePerWafer)} gross die a wafer at ${money(CONTRACT.dieValue)} each`,
          columns: ['Lot', 'Sent', 'Returned', 'Yield', 'Die short', 'Claim'],
          rows: checks.map((c) => [c.lot, String(c.wafersSent), String(c.wafersReturned), `${c.yieldPct}%`, c.shortfallDie ? num(c.shortfallDie) : '', c.claim ? money(c.claim) : '']),
          flaggedRows: checks.map((c, i) => (c.claim > 0 ? i : -1)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'buyer-planner',
        question: `File the claim with ${CONTRACT.subcontractor}?`,
        recommendedOptionId: total ? 'claim' : 'accept',
        reason: total ? 'The contract yield and the missing wafer are both on file, and the claim is inside the contract cap.' : 'Every lot met the contract.',
        options: [
          {
            id: 'claim',
            label: 'File the claim',
            consequence: `${money(total)} claimed as a debit note against the next invoice.`,
            actLines: ['Sends the claim with the yield reports and the wafer count', 'Raises a debit note for accounts payable', 'Asks for a failure analysis'],
            outcome: 'Value lost at the subcontractor comes back as a credit.',
          },
          {
            id: 'claim-hold',
            label: 'File the claim and hold new lots',
            consequence: 'The claim is filed and no new wafers ship until the failure analysis is in.',
            actLines: ['Sends the claim', 'Holds the next two lots in the die bank', 'Tells supply planning about the delay'],
            outcome: 'Stops more value being lost while the cause is found.',
          },
          {
            id: 'accept',
            label: 'Accept the lots',
            consequence: 'The lots go to stock and nothing is claimed.',
            actLines: ['Releases the lots to stock', 'Logs the yield for the quarterly review'],
            outcome: 'No dispute with the subcontractor.',
          },
        ],
      },
      kpis: [
        { label: 'Lots reconciled', value: '100% (was sampled)' },
        { label: 'Claims recovered', value: money(total) },
        { label: 'Consigned wafers unaccounted for', value: '0' },
        { label: 'Reconciliation time', value: '-80%' },
      ],
      dataUsed: ['Subcontract purchase orders and contract yield', 'Shipping and receiving records', 'Subcontractor yield reports', 'Die value'],
    };
  },
};
