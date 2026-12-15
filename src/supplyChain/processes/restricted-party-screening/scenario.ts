import { money, num } from '../../format';
import type { DecisionOption, ProcessScenario, ScenarioDefinition } from '../../types';
import { BATCH, CLEARED, NEW_CUSTOMER, ORDER, orderFlags, overallRisk, RESTRICTED_LIST, screenParty } from './model';

export const RESTRICTED_PARTY_SCREENING: ScenarioDefinition = {
  processId: 'restricted-party-screening',
  inputs: [
    { id: 'ownerShare', label: 'Corvane Holdings’ share of the new distributor', min: 0, max: 100, step: 5, defaultValue: 60, unit: '%' },
    { id: 'multiple', label: 'Order size against the customer’s forecast', min: 1, max: 5, step: 0.5, defaultValue: 2.5, unit: '×' },
  ],
  build: (values): ProcessScenario => {
    const rest = 100 - values.ownerShare;
    const party = {
      ...NEW_CUSTOMER,
      owners: [
        { name: 'Corvane Holdings Ltd', sharePct: values.ownerShare },
        { name: 'Tan Wei Ming', sharePct: Math.round(rest * 0.625) },
        { name: 'Lumen Bay Capital', sharePct: rest - Math.round(rest * 0.625) },
      ].filter((o) => o.sharePct > 0),
    };
    const qty = Math.round(ORDER.forecastQty * values.multiple);
    const order = { ...ORDER, qty, value: Math.round((ORDER.value / ORDER.qty) * qty) };
    const result = screenParty(party, RESTRICTED_LIST, CLEARED);
    const flags = orderFlags(order);
    const risk = overallRisk(result, flags);
    const batch = BATCH.map((p) => screenParty(p, RESTRICTED_LIST, CLEARED));
    const listedOwner = result.listedOwners[0];

    const hold: DecisionOption = {
      id: 'hold',
      label: 'Hold the order, ask for documents',
      consequence: `${order.order} (${money(order.value)}) waits; the customer is asked for ownership and end-use documents.`,
      actLines: [
        `Posts a hold on ${order.order} with the evidence`,
        'Asks the customer for an ownership chart and an end-use statement',
        `Tells finance ${money(order.value)} of revenue is held`,
        'Re-screens the customer and its owners when the documents arrive',
      ],
      outcome: 'The listed owner was found before anything shipped, and finance knew the revenue was at risk.',
    };
    const release: DecisionOption = {
      id: 'release',
      label: 'Release the order',
      consequence: risk === 'Low' ? 'Ships as planned.' : 'Ships to a party the screening rates high risk; the release and its reason are logged.',
      actLines: [`Releases ${order.order}`, 'Logs who released it and why'],
      outcome: risk === 'Low' ? 'The order ships the same day.' : 'The order ships; the decision is on record for the next audit.',
    };
    const reject: DecisionOption = {
      id: 'reject',
      label: 'Decline the customer',
      consequence: 'The order is cancelled and the customer blocked in the order system.',
      actLines: [`Cancels ${order.order}`, 'Blocks the customer record', 'Files the screening evidence'],
      outcome: 'No business with the restricted owner, and the evidence filed.',
    };

    return {
      processId: 'restricted-party-screening',
      caseRef: 'SC-14-0158',
      title: 'A new distributor whose owner is listed',
      problem: 'Screening checks names, not owners; false matches bury the real risk; and nobody looks at whether an order fits the customer.',
      agents: [{ code: 'TC-3', name: 'Party screening clerk', does: 'Screens parties and their owners, learns from cleared false matches, and flags unusual orders.' }],
      beats: [
        {
          kind: 'trigger',
          actor: 'Sales operations',
          title: 'New customer and first order',
          lines: [party.name, `${order.order}: ${num(order.qty)} transceivers, ${money(order.value)}`],
        },
        {
          kind: 'analyze',
          actor: 'Party screening clerk',
          title: 'Names and owners',
          lines: [
            result.nameHits.length ? `${result.nameHits.length} possible name match` : 'No match on the customer’s own name',
            listedOwner
              ? `${listedOwner.owner.name} owns ${listedOwner.owner.sharePct}% and is on the ${listedOwner.listed.list.replace(' (illustrative)', '')}`
              : 'No owner on any list',
          ],
        },
        {
          kind: 'analyze',
          actor: 'Party screening clerk',
          title: 'Order pattern',
          lines: flags.flags.length ? flags.flags : ['Order fits the customer’s forecast'],
        },
        {
          kind: 'recommend',
          actor: 'Party screening clerk',
          title: `Risk: ${risk}`,
          lines:
            risk === 'High'
              ? [result.status === 'Restricted by ownership' ? `Listed owners hold ${result.listedOwnershipPct}%, at or above the 50% rule` : 'Possible name match to review', 'Recommend: hold and ask for documents']
              : risk === 'Medium'
                ? ['No listing, but the order does not fit the pattern', 'Recommend: hold and ask for documents']
                : ['Nothing found', 'Recommend: release'],
        },
      ],
      tables: [
        {
          caption: `Owners of ${party.name}`,
          columns: ['Owner', 'Share', 'On a list'],
          rows: party.owners.map((o) => {
            const hit = result.listedOwners.find((l) => l.owner.name === o.name);
            return [o.name, `${o.sharePct}%`, hit ? `${hit.listed.list} (${hit.listed.id})` : 'No'];
          }),
          flaggedRows: party.owners.map((o, i) => (result.listedOwners.some((l) => l.owner.name === o.name) ? i : -1)).filter((i) => i >= 0),
        },
        {
          caption: 'Re-screen of existing parties after this week’s list update',
          columns: ['Party', 'Kind', 'Result', 'Note'],
          rows: batch.map((r) => [
            r.party.name,
            r.party.kind,
            r.status,
            r.status === 'False match suppressed'
              ? `Cleared before by ${CLEARED.find((c) => c.partyId === r.party.id)?.clearedBy}`
              : r.nameHits.length
                ? `Close to ${r.nameHits[0].listed.name}: for review`
                : '',
          ]),
          flaggedRows: batch.map((r, i) => (r.status === 'Possible name match' ? i : -1)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'export-compliance-manager',
        question: `Hold or release ${order.order} for ${party.name}?`,
        recommendedOptionId: risk === 'Low' ? 'release' : 'hold',
        reason:
          risk === 'Low'
            ? 'Neither the customer nor its owners are listed, and the order fits the forecast.'
            : 'Holding costs days; shipping to a restricted owner cannot be undone.',
        options: [hold, release, reject],
      },
      kpis: [
        { label: 'Parties screened with their owners', value: '100% (was names only)' },
        { label: 'False matches to review', value: '-70%' },
        { label: 'Re-screen after a list change', value: 'Same day (was quarterly)' },
        { label: 'Orders shipped to a restricted owner', value: '0' },
      ],
      dataUsed: ['Customer and supplier records', 'Ownership registries', 'Restricted party lists', 'Order history and forecasts', 'Past screening decisions'],
    };
  },
};
