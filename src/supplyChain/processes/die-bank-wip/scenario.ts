import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { checkDieBank, HOLD_ESCALATE_DAYS, PRODUCTS, STAGES, totalWip } from './model';

export const DIE_BANK_WIP: ScenarioDefinition = {
  processId: 'die-bank-wip',
  inputs: [{ id: 'weeks', label: 'Die bank target', min: 2, max: 8, step: 1, defaultValue: 4, unit: ' weeks of demand' }],
  build: (values): ProcessScenario => {
    const checks = PRODUCTS.map((p) => checkDieBank(p, values.weeks));
    const wip = totalWip(PRODUCTS);
    const moves = checks.filter((c) => c.action !== 'On target');
    const stale = checks.flatMap((c) => c.staleHolds.map((h) => ({ product: c.product, ...h })));
    const agedValue = checks.reduce((s, c) => s + c.agedValue, 0);
    const excessValue = checks.reduce((s, c, i) => s + (c.gap > 0 ? c.gap * PRODUCTS[i].valuePerWafer : 0), 0);

    return {
      processId: 'die-bank-wip',
      caseRef: 'SC-12-0050',
      title: `Weekly die bank review: ${moves.length} products off target, ${stale.length} holds over ${HOLD_ESCALATE_DAYS} days`,
      problem: 'WIP is reported stage by stage in separate systems, holds are forgotten, and die bank targets were set years ago.',
      agents: [
        { code: 'INV-1', name: 'WIP visibility analyst', does: 'Builds one view of wafers by stage, with holds and ageing.' },
        { code: 'INV-3', name: 'Die bank target planner', does: 'Sets die bank targets in weeks of demand and says where wafer starts should change.' },
      ],
      beats: [
        { kind: 'trigger', actor: 'Weekly schedule', title: 'Die bank review', lines: [`${num(Object.values(wip).reduce((s, n) => s + n, 0))} wafers across ${STAGES.length} stages`] },
        {
          kind: 'analyze',
          actor: 'WIP visibility analyst',
          title: 'Holds and ageing',
          lines: [
            ...stale.map((h) => `${h.product}: ${h.wafers} wafers on ${h.reason.toLowerCase()} for ${h.days} days`),
            agedValue ? `${money(agedValue)} of die bank stock is older than 180 days` : 'No aged stock',
          ],
        },
        {
          kind: 'analyze',
          actor: 'Die bank target planner',
          title: `Against a ${values.weeks}-week target`,
          lines: checks.map((c) => `${c.product}: ${c.weeksOnHand} weeks on hand, ${c.action.toLowerCase()}`),
        },
        {
          kind: 'recommend',
          actor: 'Die bank target planner',
          title: 'Starts and holds',
          lines: [
            ...moves.map((c) => `${c.product}: ${c.action.toLowerCase()} by ${num(Math.abs(c.gap))} wafers`),
            ...stale.map((h) => `${h.product}: decide the ${h.reason.toLowerCase()}`),
          ],
        },
      ],
      tables: [
        {
          caption: 'Wafers by stage',
          columns: ['Product', ...STAGES, 'On hold'],
          rows: PRODUCTS.map((p) => [p.product, ...STAGES.map((s) => num(p.wafers[s])), num(p.holds.reduce((s, h) => s + h.wafers, 0))]),
        },
        {
          caption: `Die bank against a ${values.weeks}-week target`,
          columns: ['Product', 'Available', 'Target', 'Gap', 'Weeks on hand', 'Action'],
          rows: checks.map((c) => [c.product, num(c.available), num(c.target), `${c.gap > 0 ? '+' : ''}${num(c.gap)}`, String(c.weeksOnHand), c.action]),
          flaggedRows: checks.map((c, i) => (c.action === 'On target' ? -1 : i)).filter((i) => i >= 0),
        },
      ],
      decision: {
        deciderRoleId: 'inventory-lead',
        question: `Set die bank targets at ${values.weeks} weeks and change starts?`,
        recommendedOptionId: 'apply',
        reason: excessValue ? `${money(excessValue)} sits above target while another product runs short.` : 'Starts follow demand, and the old holds need an owner.',
        options: [
          {
            id: 'apply',
            label: 'Set targets and change starts',
            consequence: `${moves.length} products get new wafer starts; ${stale.length} holds go to their owners.`,
            actLines: ['Writes the targets to the planning system', 'Sends start changes to the fab schedule', 'Escalates old holds to quality and engineering', 'Flags aged stock to the controller'],
            outcome: 'The die bank holds what demand needs, not what was started.',
          },
          {
            id: 'holds-only',
            label: 'Escalate the holds only',
            consequence: 'Starts stay as they are; the old holds get decided.',
            actLines: ['Escalates old holds to quality and engineering'],
            outcome: 'Frees held wafers without changing the fab schedule.',
          },
          {
            id: 'keep',
            label: 'Keep current targets',
            consequence: 'No change this week.',
            actLines: ['Logs the review'],
            outcome: 'The gaps show again next week.',
          },
        ],
      },
      kpis: [
        { label: 'WIP view', value: 'One screen (was five reports)' },
        { label: 'Holds over 30 days', value: '-75%' },
        { label: 'Die bank above target', value: money(excessValue) },
        { label: 'Aged die bank stock', value: money(agedValue) },
      ],
      dataUsed: ['Fab and probe WIP', 'Die bank stock', 'Assembly and test WIP', 'Holds with reasons and dates', 'Weekly demand'],
    };
  },
};
