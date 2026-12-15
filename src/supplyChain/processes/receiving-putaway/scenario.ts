import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { ASN, checkLine, withCount } from './model';

export const RECEIVING_PUTAWAY: ScenarioDefinition = {
  processId: 'receiving-putaway',
  inputs: [{ id: 'reels', label: 'Reels of flash counted at the dock (ASN says 10)', min: 8, max: 10, step: 1, defaultValue: 9, unit: ' reels' }],
  build: (values): ProcessScenario => {
    const checks = withCount(ASN.lines, 4, values.reels * 2500).map((l) => checkLine(l));
    const withIssues = checks.filter((c) => c.issues.length);
    const shortValue = checks.reduce((s, c) => s + c.shortValue, 0);
    const quarantined = checks.filter((c) => c.putaway.startsWith('Quarantine'));

    return {
      processId: 'receiving-putaway',
      caseRef: 'SC-9-0120',
      title: `${ASN.ref}: ${checks.length} lines at the dock`,
      problem: 'Receivers key counts from paper, origin and lot errors are found weeks later by trade compliance, and putaway is decided by whoever is free.',
      agents: [{ code: 'DP-5', name: 'Receiving checker', does: 'Matches the dock count, lot and origin to the ASN and PO, and directs each line to its putaway location.' }],
      beats: [
        { kind: 'trigger', actor: 'Dock scanner', title: 'Truck received', lines: [`${ASN.truck}, ${ASN.ref}`] },
        {
          kind: 'analyze',
          actor: 'Receiving checker',
          title: 'Count, lot and origin',
          lines: withIssues.length ? withIssues.map((c) => `Line ${c.line} ${c.item}: ${c.issues.join('; ')}`) : ['Every line matches the ASN and PO'],
        },
        {
          kind: 'analyze',
          actor: 'Receiving checker',
          title: 'Putaway',
          lines: checks.map((c) => `Line ${c.line}: ${c.putaway}`),
        },
        {
          kind: 'recommend',
          actor: 'Receiving checker',
          title: 'Receive as counted',
          lines: [
            shortValue ? `Receive what was counted and raise a ${money(shortValue)} shortage with the supplier` : 'Receive the ASN quantities',
            ...quarantined.map((c) => `Hold line ${c.line} in ${c.putaway.toLowerCase()}`),
          ],
        },
      ],
      tables: [
        {
          caption: `${ASN.ref} against the dock`,
          columns: ['Line', 'Item', 'ASN', 'Counted', 'Lot', 'Origin', 'Issues', 'Putaway'],
          rows: checks.map((c) => [
            String(c.line),
            c.item,
            `${num(c.asnQty)} ${c.unit}`,
            num(c.countedQty),
            c.lotOnLabel,
            c.originOnAsn,
            c.issues.join('; '),
            c.putaway,
          ]),
          flaggedRows: checks.map((c, i) => (c.issues.length ? i : -1)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'receiving-lead',
        question: `Post the receipt for ${ASN.ref}?`,
        recommendedOptionId: 'as-counted',
        reason: 'Stock and the supplier invoice should match what is on the shelf, and the origin must be settled before the duty is.',
        options: [
          {
            id: 'as-counted',
            label: 'Receive as counted',
            consequence: shortValue ? `Receipt posted at the dock count; ${money(shortValue)} shortage raised.` : 'Receipt posted at the dock count.',
            actLines: ['Posts the receipt at the counted quantities', 'Raises the shortage claim with the supplier', 'Sends the origin difference to trade compliance', 'Prints putaway labels by location'],
            outcome: 'Stock is right on day one, and the three-way match will pay only for what arrived.',
          },
          {
            id: 'as-asn',
            label: 'Receive the ASN quantities',
            consequence: 'Receipt posted at the supplier\'s quantities; differences found later at the count.',
            actLines: ['Posts the receipt at the ASN quantities', 'Prints putaway labels'],
            outcome: 'Faster at the dock, with a stock error carried forward.',
          },
          {
            id: 'refuse-line',
            label: 'Refuse the flash line',
            consequence: 'Line 4 goes back on the truck; the rest is received.',
            actLines: ['Posts the receipt for lines 1 to 3', 'Refuses line 4 and tells the buyer'],
            outcome: 'No origin risk taken; the flash is short until a new delivery.',
          },
        ],
      },
      kpis: [
        { label: 'Dock to stock', value: '2 hours (was 1 day)' },
        { label: 'Origin errors caught at the dock', value: '100%' },
        { label: 'Receiving errors in the three-way match', value: '-70%' },
        { label: 'Shortage raised today', value: money(shortValue) },
      ],
      dataUsed: ['Advance shipping notices', 'Purchase orders', 'Dock scans and label lots', 'Storage rules', 'Supplier inspection levels'],
    };
  },
};
