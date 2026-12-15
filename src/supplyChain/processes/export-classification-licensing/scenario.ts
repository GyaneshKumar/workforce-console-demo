import { money, num } from '../../format';
import type { ProcessScenario, ScenarioDefinition } from '../../types';
import { canShip, CLASS_LABEL, classify, determineLicences, GROUP_LABEL, NEW_PART, PRECEDENTS, SHIPMENTS, type Licence } from './model';

export const EXPORT_CLASSIFICATION_LICENSING: ScenarioDefinition = {
  processId: 'export-classification-licensing',
  inputs: [
    { id: 'keyBits', label: 'Encryption key length in the datasheet', min: 0, max: 256, step: 8, defaultValue: 256, unit: '-bit' },
    { id: 'balance', label: 'Balance left on licence LIC-22-017 ($)', min: 0, max: 800_000, step: 10_000, defaultValue: 400_000 },
  ],
  build: (values): ProcessScenario => {
    const spec = { ...NEW_PART, encryptionKeyBits: values.keyBits };
    const licence: Licence = { id: 'LIC-22-017', covers: ['B'], groups: [2], balance: values.balance };
    const c = classify(spec, PRECEDENTS);
    const checks = determineLicences(c.controlClass, SHIPMENTS, [licence]);
    const shippable = checks.filter(canShip);
    const held = checks.filter((x) => !canShip(x));
    const shipValue = shippable.reduce((s, x) => s + x.shipment.value, 0);
    const heldValue = held.reduce((s, x) => s + x.shipment.value, 0);

    return {
      processId: 'export-classification-licensing',
      caseRef: 'SC-13-0094',
      title: `Classify ${spec.part} before its first ${SHIPMENTS.length} shipments`,
      problem:
        'A new part waits days for a classification while its first shipments are planned, codes vary by analyst, and licence balances are checked by hand after orders are promised.',
      agents: [
        { code: 'TC-1', name: 'Classification analyst', does: 'Proposes the control class and tariff heading from the specification, citing what it used.' },
        { code: 'TC-2', name: 'Export control analyst', does: 'Checks each shipment for a licence and draws down the balance on file.' },
      ],
      beats: [
        {
          kind: 'trigger',
          actor: 'Engineering release',
          title: `${spec.part} released`,
          lines: [spec.name, `${SHIPMENTS.length} orders already promised, first ships in two weeks`],
        },
        {
          kind: 'analyze',
          actor: 'Classification analyst',
          title: 'Specification read',
          lines: [...c.reasons, `Precedents agreeing: ${c.agreeingPrecedents.length ? c.agreeingPrecedents.join(', ') : 'none'}`],
        },
        {
          kind: 'analyze',
          actor: 'Export control analyst',
          title: 'Licence check',
          lines: [
            `${shippable.length} of ${checks.length} shipments can go as classified`,
            held.length ? `${held.length} held: ${held.map((h) => h.shipment.order).join(', ')}` : 'None held',
          ],
        },
        {
          kind: 'recommend',
          actor: 'Classification analyst',
          title: 'Proposal',
          lines: [
            `${CLASS_LABEL[c.controlClass]}, tariff heading ${c.tariffHeading}`,
            `Confidence: ${c.confidence}`,
            `Ship ${money(shipValue)} now; hold ${money(heldValue)}`,
          ],
        },
      ],
      tables: [
        {
          caption: 'Licence determination by shipment',
          columns: ['Order', 'Customer', 'Destination', 'Value', 'Outcome', 'Licence balance after'],
          rows: checks.map((x) => [
            x.shipment.order,
            x.shipment.customer,
            `${x.shipment.region} (${GROUP_LABEL[x.shipment.group].split(':')[0]})`,
            money(x.shipment.value),
            x.outcome,
            x.balanceAfter === null ? '' : money(x.balanceAfter),
          ]),
          flaggedRows: checks.map((x, i) => (canShip(x) ? -1 : i)).filter((i) => i >= 0),
        },
        {
          caption: 'Precedents in the same family (classes are Norvik’s illustrative scheme)',
          columns: ['Part', 'Class', 'Tariff heading'],
          rows: PRECEDENTS.filter((p) => p.family === spec.family).map((p) => [p.part, CLASS_LABEL[p.controlClass], p.tariffHeading]),
        },
      ],
      decision: {
        deciderRoleId: 'export-compliance-manager',
        question: `Approve ${CLASS_LABEL[c.controlClass].split(':')[0]} for ${spec.part} and the shipment plan?`,
        recommendedOptionId: c.confidence === 'Low' ? 'ask-engineering' : 'approve',
        reason:
          c.confidence === 'Low'
            ? 'No precedent agrees with the proposed class, so engineering should confirm the specification first.'
            : `${c.agreeingPrecedents.length} earlier parts in the same family carry the same class, and every held shipment has a stated reason.`,
        options: [
          {
            id: 'approve',
            label: 'Approve code and shipment plan',
            consequence: `${num(shippable.length)} shipments released (${money(shipValue)}); ${num(held.length)} held with the reason.`,
            actLines: [
              `Writes ${CLASS_LABEL[c.controlClass].split(':')[0]} and heading ${c.tariffHeading} to the item master, with the reasoning`,
              `Releases ${shippable.map((s) => s.shipment.order).join(', ')}`,
              ...held.map((h) => (h.outcome === 'Prohibited' ? `Stops ${h.shipment.order}: embargoed destination, flagged to the export compliance manager` : `Holds ${h.shipment.order}: ${h.outcome.replace('Hold: ', '')}`)),
              `Tells finance ${money(heldValue)} of revenue is held`,
            ],
            outcome: `${spec.part} classified the day it was released, every shipment checked before it leaves, and the evidence filed for audit.`,
          },
          {
            id: 'approve-code-hold-all',
            label: 'Approve the code, hold every shipment',
            consequence: `All ${checks.length} shipments wait for a manual review; ${money(shipValue)} slips.`,
            actLines: ['Writes the code to the item master', 'Holds every order for manual review'],
            outcome: `Classification done, but ${money(shipValue)} of shippable revenue waits on a manual check.`,
          },
          {
            id: 'ask-engineering',
            label: 'Ask engineering to confirm the spec',
            consequence: 'Classification waits a day for engineering; nothing ships meanwhile.',
            actLines: ['Sends the open spec questions to engineering', 'Keeps every order on hold'],
            outcome: 'The proposal is re-run on the confirmed specification tomorrow.',
          },
        ],
      },
      kpis: [
        { label: 'New part to classification', value: '1 day (was 5)' },
        { label: 'Shipments screened before leaving', value: '100%' },
        { label: 'Licence over-draws', value: '0' },
        { label: 'Held revenue told to finance', value: 'Daily' },
      ],
      dataUsed: ['Datasheets and bills of material', 'Past classifications', 'Licences and balances', 'Orders and destinations', 'Country group table'],
    };
  },
};
