import { describe, expect, it } from 'vitest';
import {
  createFromObject,
  employeeStageIndexes,
  objectGroups,
  objectKindOf,
  searchObjects,
  type FlowObjectContext,
} from './flowObjects';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { emptyStage, testContext } from './flowTestKit';
import { createDefaultS2PStageWorkflows, savedVersionsMatchProcess } from './s2pStageWorkflows';
import { S2P_STAGE_NAMES } from './s2pFlowData';
import { emptyConnectors } from '../workspace/connectors';

const names = (ctx: FlowObjectContext) => objectGroups(ctx).map((g) => [g.name, g.objects.map((o) => o.name), g.unavailable.map((o) => `${o.name} (${o.unavailableReason})`)]);

describe('the "Objects" list (Rohan 15.1)', () => {
  it('has the groups in Rohan\'s order, with their objects', () => {
    expect(names(testContext())).toEqual([
      ['Start and end', ['Start', 'End', 'Stage'], []],
      ['Work done by people', ['Step by a person', 'Decision by a person', 'Second approval', 'Call-back check', 'Step by an outside party'], []],
      [
        'Digital employees',
        ['Trade compliance analyst', 'Onboarding specialist', 'Exceptions analyst'],
        [
          'Sourcing analyst (Designed, not live)',
          'Buying assistant (Designed, not live)',
          'Payments & close analyst (Designed, not live)',
          'Requisition assistant (Designed, not live)',
          'Receiving assistant (Designed, not live)',
        ],
      ],
      ['Checks and rules', ['Condition', 'Amount limit', 'Three-way match', 'Duplicate check', 'Screening check', 'Evidence gate', 'Conflict check'], []],
      [
        'System actions',
        ['ERP: read', 'ERP: write', 'Supplier portal', 'E-signature', 'Bank: status', 'Bank: send payment file'],
        ['Customs broker (Not connected)', 'Screening service (Not connected)'],
      ],
      ['Waiting and time', ['Wait for an event', 'Wait for a time', 'Time limit', 'Schedule'], []],
      ['Telling people', ['Inform a role', 'Request to a role', 'Message to an outside party'], []],
      ['Structure', ['Branch', 'Do at the same time', 'Sub-flow', 'Ongoing work', 'Note', 'Control marker'], []],
      [
        'Ready-made groups',
        ['Approval above a limit', 'Three-way match with exceptions', 'Supplier bank change', 'New supplier', 'Payment run', 'Duty refund claim'],
        [],
      ],
    ]);
  });

  it('puts digital employees that are not enabled under "Not enabled for Norvik"', () => {
    const ctx = testContext({ isEnabled: (id) => id === 'emp-match-assistant' });
    const digital = objectGroups(ctx).find((g) => g.id === 'digital')!;
    expect(digital.unavailableHeading).toBe('Not enabled for Norvik');
    expect(digital.objects.map((o) => o.name)).toEqual(['Exceptions analyst']);
    expect(digital.unavailable.find((o) => o.name === 'Onboarding specialist')?.unavailableReason).toBe('Not enabled');
    // The Supervisor oversees the workforce and works in no stage: never in the list.
    expect([...digital.objects, ...digital.unavailable].some((o) => o.name === 'Supervisor')).toBe(false);
  });

  it('describes each digital employee from the roster: runs under, stages, case types', () => {
    const digital = objectGroups(testContext()).find((g) => g.id === 'digital')!;
    const exceptions = digital.objects.find((o) => o.name === 'Exceptions analyst')!;
    expect(exceptions).toMatchObject({
      description: 'Runs under AP lead',
      runsUnderRole: 'AP lead',
      fitsStageIndexes: [5],
      raisesCaseTypes: ['invoice-match-exception', 'duplicate-invoice'],
      icon: 'Sparkles',
      nodeKind: 'invoke-digital',
    });
    for (const p of DIGITAL_EMPLOYEES_ROSTER.filter((x) => x.department !== 'Oversight')) {
      expect(employeeStageIndexes(p).length, p.name).toBeGreaterThan(0);
    }
  });

  it('greys every system in a workspace with nothing connected', () => {
    const systems = objectGroups(testContext({ connectedSystems: emptyConnectors().systems })).find((g) => g.id === 'systems')!;
    expect(systems.objects).toEqual([]);
    expect(systems.unavailable).toHaveLength(8);
  });

  it('gives every object a line, an icon, a title and its arrows', () => {
    for (const g of objectGroups(testContext())) {
      for (const o of [...g.objects, ...g.unavailable]) {
        expect(o.description, o.id).toBeTruthy();
        expect(o.icon, o.id).toMatch(/^[A-Z][A-Za-z0-9]+$/);
        expect(o.defaultTitle, o.id).toBeTruthy();
        expect(o.arrowsOut.max === null || o.arrowsOut.max >= o.arrowsOut.min, o.id).toBe(true);
        if (o.outcomes) expect(o.arrowsOut, o.id).toEqual({ min: o.outcomes.length, max: o.id === 'approval-gate' ? null : o.outcomes.length });
      }
    }
  });
});

describe('createFromObject', () => {
  it('drops one box at the point, with its defaults, numbered in the stage', () => {
    const wf = createDefaultS2PStageWorkflows()[4];
    const made = createFromObject('match-check', { x: 120, y: 80 }, testContext({ workflow: wf }));
    expect(made.connectors).toEqual([]);
    expect(made.nodes).toHaveLength(1);
    expect(made.nodes[0]).toMatchObject({
      code: '5.5',
      stageIndex: 5,
      x: 120,
      y: 80,
      nodeKind: 'check',
      objectId: 'match-check',
      objectKind: 'match-check',
      title: 'Three-way match',
      outcomes: ['matched', 'not matched', 'waiting for a receipt'],
      live: false,
    });
    expect(made.nodes[0].id).toMatch(/^node-/);
  });

  it('keeps a saved flow with dropped objects valid to load', () => {
    const workflows = createDefaultS2PStageWorkflows();
    const made = createFromObject('ready-payment-run', { x: 0, y: 400, stageIndex: 6 }, testContext({ workflow: workflows[5] }));
    workflows[5].nodes.push(...made.nodes);
    workflows[5].connectors.push(...made.connectors);
    const version = { version: 2, savedBy: 'Morgan Ellis', savedAt: 'now', stageIndex: 6, summary: '', workflows };
    expect(savedVersionsMatchProcess(JSON.parse(JSON.stringify([version])))).toBe(true);
  });

  it('sets a digital employee step from the roster, in proposes only', () => {
    const made = createFromObject('digital:emp-match-assistant', { x: 0, y: 0, stageIndex: 5 }, testContext());
    expect(made.nodes[0]).toMatchObject({
      nodeKind: 'invoke-digital',
      digitalEmployee: 'Exceptions analyst',
      digitalEmployeeId: 'emp-match-assistant',
      runsUnderRole: 'AP lead',
      mode: 'proposes-only',
      caseType: 'invoice-match-exception',
    });
    expect(objectKindOf(made.nodes[0])).toBe('digital');
  });

  it('refuses a digital employee that is not enabled, or dropped in a stage it does not work in', () => {
    const ctx = testContext();
    expect(createFromObject('digital:emp-sourcing-analyst', { x: 0, y: 0, stageIndex: 2 }, ctx)).toEqual({
      nodes: [],
      connectors: [],
      refused: 'Sourcing analyst is not enabled for Norvik.',
    });
    expect(createFromObject('digital:emp-match-assistant', { x: 0, y: 0, stageIndex: 6 }, ctx).refused).toBe('Exceptions analyst does not work in Pay.');
    expect(createFromObject('system-customs-broker', { x: 0, y: 0, stageIndex: 5 }, ctx).refused).toBe('Customs broker feed is not connected.');
  });

  it('expands a ready-made group into several boxes and arrows, placed relative to the drop point', () => {
    const made = createFromObject('ready-supplier-bank-change', { x: 1000, y: 500, stageIndex: 2 }, testContext());
    expect(made.nodes.map((n) => [n.objectKind, n.x - 1000, n.y - 500])).toEqual([
      ['digital', 0, 0],
      ['callback-check', 300, 0],
      ['approval-gate', 600, 0],
      ['second-approval', 900, 0],
      ['system', 1200, 0],
    ]);
    expect(made.nodes.map((n) => n.code)).toEqual(['2.1', '2.2', '2.3', '2.4', '2.5']);
    expect(made.connectors.map((c) => c.outcome ?? '-')).toEqual(['-', 'confirmed', 'approved', 'approved']);
    const ids = new Set(made.nodes.map((n) => n.id));
    expect(made.connectors.every((c) => ids.has(c.sourceId) && ids.has(c.targetId))).toBe(true);
  });

  it('uses a person step in a ready-made group when its digital employee is not enabled', () => {
    const made = createFromObject('ready-payment-run', { x: 0, y: 0, stageIndex: 6 }, testContext());
    const proposal = made.nodes[1];
    expect(proposal).toMatchObject({ objectKind: 'person', title: 'Prepare the payment proposal', performerName: 'AP lead' });
    expect(proposal.caseType).toBeUndefined();
    const timer = createFromObject('ready-approval-above-limit', { x: 0, y: 0, stageIndex: 3 }, testContext()).nodes.find((n) => n.objectKind === 'time-limit');
    expect(timer?.attachedTo).toMatch(/^node-/);
  });
});

describe('searchObjects', () => {
  it('finds by name first, then by line and keywords', () => {
    const found = searchObjects('match', testContext()).map((o) => o.name);
    expect(found[0]).toBe('Three-way match');
    expect(found).toContain('Three-way match with exceptions');
    expect(searchObjects('invoice', testContext()).map((o) => o.name)).toContain('Duplicate check');
  });

  it('finds a digital employee by the role it runs under, and includes ones that are not enabled', () => {
    expect(searchObjects('ap lead', testContext()).map((o) => o.name)).toContain('Exceptions analyst');
    const buying = searchObjects('buying', testContext())[0];
    expect(buying).toMatchObject({ name: 'Buying assistant', available: false });
  });

  it('returns the whole list for an empty query and nothing for a word nowhere in it', () => {
    expect(searchObjects('  ', testContext()).length).toBe(objectGroups(testContext()).reduce((n, g) => n + g.objects.length + g.unavailable.length, 0));
    expect(searchObjects('zebra', testContext())).toEqual([]);
  });

  it('every stage name finds the Stage object', () => {
    for (const s of S2P_STAGE_NAMES) expect(searchObjects(s, testContext()).map((o) => o.name), s).toContain('Stage');
  });

  it('reads a step drawn before the list as an object', () => {
    const wf = createDefaultS2PStageWorkflows();
    const kinds = Object.fromEntries(wf.flatMap((w) => w.nodes).map((n) => [n.id, objectKindOf(n)]));
    expect(kinds).toMatchObject({ '1.1': 'person', '1.3': 'approval-gate', '2.4': 'external', '5.2': 'digital', '6.3': 'system' });
  });

  it('empty stage helper has no nodes', () => {
    expect(emptyStage(1).nodes).toEqual([]);
  });
});
