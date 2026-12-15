import { money, num } from '../../format';
import type { DecisionOption, ProcessScenario, ScenarioDefinition } from '../../types';
import { planSupply, proposeReserve, scoreRisk, SEED } from './model';

const months = (n: number) => (Number.isFinite(n) ? `${n.toFixed(1)} months` : 'no demand left');

export const INVENTORY_OPTIMIZATION: ScenarioDefinition = {
  processId: 'inventory-optimization',
  inputs: [
    { id: 'cut', label: 'Customer forecast cut', min: 0, max: 60, step: 5, defaultValue: 40, unit: '%' },
    { id: 'target', label: 'Target cover in the stock policy', min: 4, max: 9, step: 1, defaultValue: 6, unit: ' months' },
  ],
  build: (values): ProcessScenario => {
    const input = { ...SEED, targetCoverMonths: values.target };
    const risk = scoreRisk(input, values.cut);
    const plan = planSupply(input, risk);
    const reserve = proposeReserve(input, plan);
    const hasExcess = risk.excessWafers > 0;

    const approve: DecisionOption = {
      id: 'approve-plan',
      label: 'Approve the supply plan',
      consequence: `Cancel ${num(plan.cancelStarts)} and defer ${num(plan.deferStarts)} starts, move ${num(plan.moveToSister)} wafers of die to ${input.sister.item}.`,
      actLines: [
        `Updates open starts: ${num(plan.cancelStarts)} cancelled, ${num(plan.deferStarts)} deferred a quarter, no penalty`,
        plan.moveToSister > 0 ? `Flags the ${num(plan.moveToSister)}-wafer die move to ${input.sister.item} for planning and product engineering` : 'No die move needed',
        `Sends the ${money(reserve.amount)} reserve proposal to the Controller with the lot evidence`,
        'Rescores the item every day until cover is back on target',
      ],
      outcome: `${input.item} cover goes from ${months(risk.coverAfter)} to ${months(plan.coverAfterPlan)}, and ${money(plan.spendAvoided)} of wafer spend is not made this quarter.`,
    };
    const startsOnly: DecisionOption = {
      id: 'starts-only',
      label: 'Cut starts, keep the die',
      consequence: `Leaves ${num(plan.moveToSister)} wafers of die ageing in the die bank.`,
      actLines: [`Updates open starts: ${num(plan.cancelStarts)} cancelled, ${num(plan.deferStarts)} deferred`, 'Keeps the die bank as it is'],
      outcome: `${money(plan.moveToSister * input.waferCost)} of die stays at risk of write-down.`,
    };
    const wait: DecisionOption = {
      id: 'wait',
      label: 'Wait for next month’s review',
      consequence: `Starts keep running; ${money(risk.excessValue)} stays at risk until the monthly review.`,
      actLines: ['Keeps the plan as it is', 'Rescores tomorrow'],
      outcome: `The excess is found at quarter close as a surprise write-down of up to ${money(risk.excessValue)}.`,
    };
    const keep: DecisionOption = {
      id: 'keep-plan',
      label: 'Keep the plan',
      consequence: 'Cover is within the policy; nothing to change.',
      actLines: ['Keeps open starts as they are', 'Rescores tomorrow'],
      outcome: `${input.item} cover stays at ${months(risk.coverAfter)}, inside the ${input.targetCoverMonths}-month target.`,
    };
    const rebalance: DecisionOption = {
      id: 'tighten',
      label: 'Lower the target anyway',
      consequence: 'Ask for a tighter policy; the inventory lead must approve a policy change.',
      actLines: ['Raises a policy change request with the inventory lead'],
      outcome: 'The policy question goes to its owner; supply is unchanged meanwhile.',
    };

    return {
      processId: 'inventory-optimization',
      caseRef: 'SC-10-0287',
      title: hasExcess ? `${input.item}: ${money(risk.excessValue)} of excess after a forecast cut` : `${input.item}: cover within policy`,
      problem:
        'Risk is reviewed monthly in spreadsheets, starts keep running after demand drops, and excess is found at quarter close as a surprise write-down.',
      agents: [
        { code: 'INV-2', name: 'Inventory risk analyst', does: 'Rescores shortage and excess risk every day and names the drivers.' },
        { code: 'INV-4', name: 'Replenishment planner', does: 'Proposes cancelling or deferring open wafer starts, within foundry terms.' },
        { code: 'INV-3', name: 'Die bank planner', does: 'Finds sister products that can use the same die.' },
        { code: 'INV-6', name: 'Operations control specialist', does: 'Proposes reserves with evidence before close.' },
      ],
      beats: [
        {
          kind: 'trigger',
          actor: 'Customer forecast',
          title: `Forecast cut ${values.cut}%`,
          lines: [`${input.item} demand falls from ${num(input.monthlyDemand)} to ${num(risk.demandAfter)} wafers a month`],
        },
        {
          kind: 'analyze',
          actor: 'Inventory risk analyst',
          title: 'Excess risk',
          lines: [
            `Cover goes from ${months(risk.coverBefore)} to ${months(risk.coverAfter)}`,
            `${num(risk.excessWafers)} wafers above ${input.targetCoverMonths} months: ${money(risk.excessValue)}`,
            ...(risk.drivers.length ? [`Drivers: ${risk.drivers.join(', ')}`] : []),
          ],
        },
        {
          kind: 'analyze',
          actor: 'Replenishment and die bank planners',
          title: 'Options',
          lines: [
            `${num(input.cancellableFree)} starts can be cancelled and ${num(input.deferrableFree)} deferred with no penalty`,
            `${input.sister.item} uses the same die; its demand is up ${input.sister.demandChangePct}%`,
          ],
        },
        {
          kind: 'recommend',
          actor: 'Replenishment planner',
          title: hasExcess ? 'Supply plan' : 'No change',
          lines: hasExcess
            ? [
                `Cancel ${num(plan.cancelStarts)}, defer ${num(plan.deferStarts)}, move ${num(plan.moveToSister)} to ${input.sister.item}`,
                `Cover back to ${months(plan.coverAfterPlan)}`,
                `Reserve ${money(reserve.amount)} for aged lots, for the Controller`,
              ]
            : ['Cover is inside the policy target'],
        },
      ],
      tables: [
        {
          caption: `${input.item} supply against demand, in wafers`,
          columns: ['', 'Before the cut', 'After the cut', 'After the plan'],
          rows: [
            ['Monthly demand', num(input.monthlyDemand), num(risk.demandAfter), num(risk.demandAfter)],
            ['Die bank, WIP and open starts', num(input.dieBank + input.wip + input.openStarts), num(input.dieBank + input.wip + input.openStarts), num(input.dieBank + input.wip + input.openStarts - plan.cancelStarts - plan.deferStarts - plan.moveToSister)],
            ['Cover', months(risk.coverBefore), months(risk.coverAfter), months(plan.coverAfterPlan)],
            ['Excess above target', '0', num(risk.excessWafers), num(plan.residualExcess)],
          ],
          flaggedRows: hasExcess ? [3] : [],
        },
        {
          caption: 'Reserve proposal for the Controller',
          columns: ['Basis', 'Amount'],
          rows: [[reserve.basis, money(reserve.amount)]],
        },
      ],
      decision: {
        deciderRoleId: 'supply-planner',
        question: hasExcess ? `Approve the supply plan for ${input.item}?` : `Keep the ${input.item} plan as it is?`,
        recommendedOptionId: hasExcess ? 'approve-plan' : 'keep-plan',
        reason: hasExcess
          ? 'Only no-penalty actions, taken in order of least disruption, and only as far as the excess needs.'
          : 'Cover is inside the policy target, so no supply change is needed.',
        options: hasExcess ? [approve, startsOnly, wait] : [keep, rebalance],
      },
      followUp: {
        afterOptionIds: ['approve-plan', 'starts-only'],
        decision: {
          deciderRoleId: 'controller',
          question: `Book the ${money(reserve.amount)} inventory reserve for ${input.item} this month?`,
          recommendedOptionId: 'book',
          reason: 'The aged lots are on file with their dates, and booking in month two avoids a surprise at quarter close.',
          options: [
            {
              id: 'book',
              label: 'Book the reserve now',
              consequence: `${money(reserve.amount)} reserve posted this month with the lot evidence.`,
              actLines: [`Posts the ${money(reserve.amount)} reserve journal for approval in the ledger`, 'Files the proposal, evidence and approval in the close pack'],
              outcome: `A ${money(reserve.amount)} reserve booked in month two replaces a surprise write-down at quarter close.`,
            },
            {
              id: 'defer',
              label: 'Review again at quarter close',
              consequence: 'No reserve this month; the lots keep ageing.',
              actLines: ['Keeps the proposal open', 'Rescores the lots weekly'],
              outcome: 'The decision moves to close, with the evidence ready.',
            },
          ],
        },
      },
      kpis: [
        { label: 'Days from forecast change to plan', value: '1 (was 35)' },
        { label: 'Excess and obsolete write-downs', value: '-60%' },
        { label: 'Reserves booked before close', value: '100%' },
        { label: 'Wafer spend not made this quarter', value: money(plan.spendAvoided) },
      ],
      dataUsed: ['Customer forecasts and demand plan', 'Die bank, WIP and open wafer starts', 'Foundry commitments and penalties', 'Product-to-die mapping', 'Lot ageing and reserve policy'],
    };
  },
};
