import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { annualSaving, RFQ, score, weights } from './model';

export const SUPPLIER_SOURCING_QUALIFICATION: ScenarioDefinition = {
  processId: 'supplier-sourcing-qualification',
  inputs: [{ id: 'priceWeight', label: 'Weight on price', min: 20, max: 70, step: 5, defaultValue: 55, unit: '%' }],
  build: (values): ProcessScenario => {
    const w = weights(values.priceWeight);
    const ranked = score(RFQ.bids, values.priceWeight);
    const top = ranked[0];
    const bestQualified = ranked.find((r) => r.qualified) ?? top;
    const conditional = !top.qualified;
    const openSteps = top.gaps.join(' and ').toLowerCase();
    const saving = annualSaving(RFQ.bids, top, RFQ.annualQty);
    const f1 = (n: number) => n.toFixed(1);

    return {
      processId: 'supplier-sourcing-qualification',
      caseRef: 'SC-3-0207',
      title: `${RFQ.ref}: ${RFQ.part}, ${num(RFQ.annualQty)} a year`,
      problem: 'Bids arrive in different formats, scoring is redone by hand for every RFQ, and qualification gaps surface after the award.',
      agents: [
        { code: 'SC-1', name: 'RFQ scoring analyst', does: 'Normalises the bids and scores them on price, quality, delivery and risk with agreed weights.' },
        { code: 'SC-2', name: 'Supplier qualification checker', does: 'Checks audits, samples and declarations, and lists what is missing before an award.' },
      ],
      beats: [
        { kind: 'trigger', actor: 'Sourcing event', title: 'RFQ closed', lines: [`${RFQ.bids.length} bids received for ${RFQ.part}`] },
        {
          kind: 'analyze',
          actor: 'RFQ scoring analyst',
          title: 'Weighted scoring',
          lines: [
            `Weights: price ${f1(w.price)}%, quality ${f1(w.quality)}%, delivery ${f1(w.delivery)}%, risk ${f1(w.risk)}%`,
            ranked.map((r) => `${r.supplier} ${f1(r.total)}`).join(', '),
          ],
        },
        {
          kind: 'analyze',
          actor: 'Supplier qualification checker',
          title: 'Qualification gaps',
          lines: ranked.map((r) => (r.gaps.length ? `${r.supplier}: ${r.gaps.join(', ')} open` : `${r.supplier}: fully qualified`)),
        },
        {
          kind: 'recommend',
          actor: 'RFQ scoring analyst',
          title: conditional ? 'Award subject to one step' : 'Award',
          lines: [
            conditional ? `Award to ${top.supplier} once the ${openSteps} is on file` : `Award to ${top.supplier}`,
            `Saves ${money(saving)} a year against the highest bid`,
          ],
        },
      ],
      tables: [
        {
          caption: 'Bids scored out of 100',
          columns: ['Supplier', 'Unit price', 'Defects (ppm)', 'On time', 'Risk', 'Score', 'Qualified'],
          rows: ranked.map((r) => [
            `${r.supplier} (${r.country})`,
            `$${r.unitPrice.toFixed(2)}`,
            num(r.ppm),
            `${r.onTimePct}%`,
            `${r.risk} of 5`,
            f1(r.total),
            r.qualified ? 'Yes' : 'No',
          ]),
          flaggedRows: ranked.map((r, i) => (r.qualified ? -1 : i)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'commodity-manager',
        question: `Award ${RFQ.ref} for ${RFQ.part}?`,
        recommendedOptionId: conditional ? 'conditional' : 'award',
        reason: conditional
          ? `${top.supplier} scores highest and its open step is a document, not a quality or capacity issue.`
          : `${top.supplier} scores highest and is fully qualified.`,
        options: [
          {
            id: 'conditional',
            label: `Award to ${top.supplier}, subject to qualification`,
            consequence: conditional ? `The award goes live when the ${openSteps} is on file.` : `${top.supplier} has no open steps, so this is a straight award.`,
            actLines: ['Drafts the award letter with the condition', 'Requests the open items from the supplier', 'Adds the supplier to the approved list when they arrive'],
            outcome: 'The best bid is awarded without skipping a qualification step.',
          },
          {
            id: 'award',
            label: `Award to ${bestQualified.supplier}`,
            consequence: `${bestQualified.supplier} at $${bestQualified.unitPrice.toFixed(2)} a unit, starting now.`,
            actLines: ['Sends the award and the contract for signature', 'Sets up the price in the purchasing system', 'Tells the other bidders'],
            outcome: 'The award is made today with a fully qualified supplier.',
          },
          {
            id: 'rebid',
            label: 'Ask for best and final offers',
            consequence: 'A one-week second round with the top two bidders.',
            actLines: ['Sends a best-and-final request to the top two', 'Rescores when the offers arrive'],
            outcome: 'The award waits a week for a possibly lower price.',
          },
        ],
      },
      kpis: [
        { label: 'RFQ to award', value: '5 days (was 3 weeks)' },
        { label: 'Bids scored the same way', value: '100%' },
        { label: 'Awards blocked after signing', value: '0' },
        { label: 'Annual saving on this RFQ', value: money(saving) },
      ],
      dataUsed: ['Bids', 'Supplier quality history (ppm)', 'Delivery performance', 'Supplier risk ratings', 'Audits, samples and declarations'],
    };
  },
};
