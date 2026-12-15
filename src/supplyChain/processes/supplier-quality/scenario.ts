import { money, num, pct } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { inspect, LOT, RTV_THRESHOLD_PCT, skipLotEligible } from './model';

export const SUPPLIER_QUALITY: ScenarioDefinition = {
  processId: 'supplier-quality',
  inputs: [{ id: 'defects', label: 'Defects found in the sample', min: 0, max: 10, step: 1, defaultValue: 6 }],
  build: (values): ProcessScenario => {
    const r = inspect(LOT, values.defects);
    const wasSkipLot = skipLotEligible(LOT.history);
    const recommended = r.passed ? 'accept' : r.defectRatePct > RTV_THRESHOLD_PCT ? 'rtv' : 'sort';

    return {
      processId: 'supplier-quality',
      caseRef: 'SC-7-0871',
      title: `${LOT.lot}: ${num(LOT.qty)} ${LOT.item} panels from ${LOT.supplier}`,
      problem: 'Every lot gets the same inspection whatever the supplier\'s record, and failed lots wait days for a claim to be written up.',
      agents: [
        { code: 'DP-5', name: 'Incoming inspection planner', does: 'Sets the inspection for each lot from the supplier\'s record: skip-lot or a full AQL sample.' },
        { code: 'SQ-1', name: 'Supplier quality claims writer', does: 'Writes the rejection, the return and the claim, and resets the supplier\'s inspection level.' },
      ],
      beats: [
        { kind: 'trigger', actor: 'Receiving', title: 'Lot at the dock', lines: [`${LOT.lot}, ${num(LOT.qty)} panels, ${money(LOT.qty * LOT.unitPrice)}`] },
        {
          kind: 'analyze',
          actor: 'Incoming inspection planner',
          title: 'Inspection level',
          lines: [
            wasSkipLot ? `${LOT.supplier} is on skip-lot after ${LOT.history.length} accepted lots; this lot is the one in three inspected` : 'Full inspection',
            `AQL 0.65 plan: sample ${r.sample}, accept up to ${r.accept} defects`,
          ],
        },
        {
          kind: 'analyze',
          actor: 'Incoming inspection planner',
          title: 'Result',
          lines: [`${r.defects} defects in ${r.sample} (${pct(r.defectRatePct, 1)}): ${r.passed ? 'lot accepted' : 'lot rejected'}`, r.passed ? 'Skip-lot continues' : `About ${num(r.expectedDefective)} bad panels expected in the lot`],
        },
        {
          kind: 'recommend',
          actor: 'Supplier quality claims writer',
          title: recommended === 'accept' ? 'Accept' : recommended === 'rtv' ? 'Return to vendor' : 'Sort at the supplier\'s cost',
          lines:
            recommended === 'accept'
              ? ['Release the lot to stock']
              : recommended === 'rtv'
                ? [`Return the lot and claim ${money(r.rtvClaim)}`, 'Take the supplier off skip-lot']
                : [`Have the supplier sort the lot at its cost (${money(r.sortCost)})`, 'Take the supplier off skip-lot'],
        },
      ],
      tables: [
        {
          caption: `${LOT.supplier}: last lots and this one`,
          columns: ['Lot', 'Result'],
          rows: [[LOT.lot, r.passed ? 'Accepted' : 'Rejected'], ...LOT.history.slice(0, 5).map((h, i) => [`HS-26-0${870 - i * 3}`, h])],
          flaggedRows: r.passed ? [] : [0],
        },
      ],
      decision: {
        deciderRoleId: 'quality-engineer',
        question: `What happens to lot ${LOT.lot}?`,
        recommendedOptionId: recommended,
        reason:
          recommended === 'accept'
            ? 'The sample is within the acceptance number.'
            : recommended === 'rtv'
              ? `A ${pct(r.defectRatePct, 1)} defect rate is above the ${RTV_THRESHOLD_PCT}% line where a sort is worth it.`
              : `At ${pct(r.defectRatePct, 1)} a sort recovers most of the lot without waiting for a replacement.`,
        options: [
          {
            id: 'rtv',
            label: 'Return to vendor and claim',
            consequence: `${money(r.rtvClaim)} claimed; the lot goes back and a replacement is ordered.`,
            actLines: ['Raises the return authorisation and the debit note', 'Sends the inspection report and photos', 'Sets the supplier to full inspection for the next five lots'],
            outcome: 'The cost of bad material is the supplier\'s, not ours.',
          },
          {
            id: 'sort',
            label: 'Sort at the supplier\'s cost',
            consequence: `The supplier sorts the lot here; ${money(r.sortCost)} charged back.`,
            actLines: ['Quarantines the lot for the sort', 'Charges the sort back to the supplier', 'Sets the supplier to full inspection for the next five lots'],
            outcome: 'Good panels reach the line sooner than a replacement lot would.',
          },
          {
            id: 'accept',
            label: 'Accept the lot',
            consequence: r.passed ? 'The lot goes to stock.' : 'The lot goes to stock under a deviation with known defects.',
            actLines: ['Releases the lot to stock', r.passed ? 'Keeps the supplier on skip-lot' : 'Records the deviation'],
            outcome: r.passed ? 'No delay.' : 'Defects may reach the line.',
          },
        ],
      },
      kpis: [
        { label: 'Inspection effort', value: '-45% with skip-lot' },
        { label: 'Failed lot to claim', value: 'Same day (was 6 days)' },
        { label: 'Claims recovered', value: r.passed ? money(0) : money(recommended === 'rtv' ? r.rtvClaim : r.sortCost) },
        { label: 'Incoming defects reaching the line', value: '-50%' },
      ],
      dataUsed: ['Supplier lot history', 'AQL sampling tables', 'Inspection results', 'Purchase price', 'Supplier quality agreement'],
    };
  },
};
