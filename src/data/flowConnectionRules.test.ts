import { describe, expect, it } from 'vitest';
import { ARROW_MEANINGS, arrowMeaningOf, canConnect, CONNECT_MESSAGES } from './flowConnectionRules';
import { createFromObject } from './flowObjects';
import { FlowBuilder, goodOrderFlow, SAMPLE_ENABLED } from './flowTestKit';
import { createDefaultS2PStageWorkflows } from './s2pStageWorkflows';

const isEnabled = (id: string) => SAMPLE_ENABLED.has(id);
const refusal = (r: ReturnType<typeof canConnect>) => (r.ok ? null : r.message);

describe('arrow meanings (Rohan 15.2)', () => {
  it('has four meanings, each with its line', () => {
    expect(Object.values(ARROW_MEANINGS).map((m) => [m.name, m.line])).toEqual([
      ['Forward', 'solid'],
      ['Back', 'dashed'],
      ['Outcome', 'solid'],
      ['Informs', 'dotted'],
    ]);
  });

  it('reads the meaning of an existing arrow', () => {
    const { b, back } = goodOrderFlow();
    const [toCreate, , within] = b.wf.connectors;
    expect(arrowMeaningOf(toCreate, b.wf)).toBe('forward');
    expect(arrowMeaningOf(within, b.wf)).toBe('outcome');
    expect(arrowMeaningOf(back, b.wf)).toBe('outcome');
    expect(arrowMeaningOf({ ...back, outcome: undefined, label: 'asked for documents' }, b.wf)).toBe('back');
    expect(arrowMeaningOf({ ...toCreate, informs: true }, b.wf)).toBe('informs');
  });

  it('reads the published flow: hand-offs forward, returns back', () => {
    const stage6 = createDefaultS2PStageWorkflows()[5];
    expect(stage6.connectors.map((c) => arrowMeaningOf(c, stage6))).toEqual(['forward', 'forward', 'forward', 'back']);
  });
});

describe('canConnect: allowed', () => {
  it('a forward arrow between two steps', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    const c = b.drop('person');
    expect(canConnect(a, c, b.wf)).toEqual({ ok: true, meaning: 'forward', outcome: undefined, label: '' });
  });

  it('an outcome arrow takes the first outcome without an arrow, or the one asked for', () => {
    const { b, limit, issue } = goodOrderFlow();
    b.wf.connectors = b.wf.connectors.filter((c) => c.sourceId !== limit.id);
    expect(canConnect(limit, issue, b.wf)).toEqual({ ok: true, meaning: 'outcome', outcome: 'within limit', label: 'within limit' });
    expect(canConnect(limit, issue, b.wf, { outcome: 'above limit' })).toMatchObject({ ok: true, outcome: 'above limit' });
  });

  it('a labelled back arrow from a decision', () => {
    const { b, decision, create, back } = goodOrderFlow();
    b.wf.connectors = b.wf.connectors.filter((c) => c.id !== back.id);
    expect(canConnect(decision, create, b.wf, { back: true, outcome: 'returned' })).toEqual({ ok: true, meaning: 'outcome', outcome: 'returned', label: 'returned' });
  });

  it('an informs arrow to "Inform a role" or a Note', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    const inform = b.drop('inform');
    const note = b.drop('note');
    expect(canConnect(a, inform, b.wf, { informs: true })).toMatchObject({ ok: true, meaning: 'informs' });
    expect(canConnect(a, note, b.wf, { informs: true })).toMatchObject({ ok: true, meaning: 'informs' });
  });
});

describe('canConnect: refused, with the message shown', () => {
  it('into Start or out of End', () => {
    const b = new FlowBuilder(3);
    const start = b.drop('start');
    const step = b.drop('person');
    const end = b.drop('end');
    expect(refusal(canConnect(step, start, b.wf))).toBe('Start has no way in.');
    expect(refusal(canConnect(end, step, b.wf))).toBe('An End cannot lead anywhere.');
    expect(refusal(canConnect(start, step, b.wf))).toBeNull();
  });

  it('a payment file sent without a person releasing the run', () => {
    const b = new FlowBuilder(6);
    const prep = b.drop('person', { title: 'Prepare the payment proposal' });
    const release = b.drop('approval-gate', { approver: 'Controller', caseType: 'payment-run-release' });
    const second = b.drop('second-approval', { approver: 'CFO' });
    const send = b.drop('system-bank-send-payment-file');
    expect(refusal(canConnect(prep, send, b.wf))).toBe('A payment file can be sent only after a person releases the run.');
    expect(refusal(canConnect(release, send, b.wf, { outcome: 'returned' }))).toBe('A payment file can be sent only after a person releases the run.');
    expect(refusal(canConnect(release, send, b.wf, { outcome: 'approved' }))).toBeNull();
    b.link(release, second, { outcome: 'approved' });
    expect(refusal(canConnect(second, send, b.wf, { outcome: 'approved' }))).toBeNull();
  });

  it('an ERP write with no approval and no limit before it', () => {
    const b = new FlowBuilder(3);
    const step = b.drop('person');
    const write = b.drop('system-erp-write');
    expect(refusal(canConnect(step, write, b.wf))).toBe('This write has no approval and no limit before it.');
    const de = b.drop('person', { objectKind: 'digital', nodeKind: 'invoke-digital', digitalEmployeeId: 'emp-match-assistant', mayDoAlone: 'Up to the tolerance' });
    b.link(de, step);
    expect(refusal(canConnect(step, write, b.wf))).toBeNull();
  });

  it('a digital employee on the "approved" side of a case it raised', () => {
    const b = new FlowBuilder(5);
    const de = b.drop('digital:emp-match-assistant');
    const next = b.drop('person');
    expect(refusal(canConnect(de, next, b.wf, { outcome: 'approved' }))).toBe('A digital employee cannot decide a case it raised.');
    expect(refusal(canConnect(de, next, b.wf))).toBeNull();
  });

  it('an arrow from a disabled digital employee', () => {
    const b = new FlowBuilder(5);
    const de = b.drop('digital:emp-match-assistant');
    const next = b.drop('person');
    expect(refusal(canConnect(de, next, b.wf, { isEnabled: () => false }))).toBe('Exceptions analyst is not enabled for Norvik.');
    expect(refusal(canConnect(de, next, b.wf, { isEnabled }))).toBeNull();
  });

  it('a back arrow from a step that is not a decision, a check or a wait', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    const c = b.drop('person');
    expect(refusal(canConnect(c, a, b.wf, { back: true }))).toBe(CONNECT_MESSAGES.backSource);
  });

  it('a forward arrow that closes a loop', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    const c = b.drop('person');
    b.link(a, c);
    expect(refusal(canConnect(c, a, b.wf))).toBe('This would make a loop. Only a decision, a check or a wait can return work to an earlier step.');
  });

  it('a second arrow between the same two boxes, the same way round (never refused silently)', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    const c = b.drop('person');
    const first = b.link(a, c);
    expect(refusal(canConnect(a, c, b.wf))).toBe('These two are already connected.');
    // Re-attaching that same arrow is not a duplicate of itself.
    expect(refusal(canConnect(a, c, b.wf, { ignoreConnectorId: first.id }))).toBeNull();
  });

  it('an outcome that already has its arrow, or a step whose way out is taken', () => {
    const { b, limit, decision, issue, create } = goodOrderFlow();
    expect(refusal(canConnect(limit, issue, b.wf, { outcome: 'above limit' }))).toBe(
      "3.2 Above the buyer limit? already has an arrow for 'above limit'. Drag that arrow's end to change where it goes."
    );
    expect(refusal(canConnect(decision, issue, b.wf))).toBe(
      'Every outcome of 3.3 Approve this? already has an arrow. Drag one of their ends to change where it goes.'
    );
    expect(refusal(canConnect(create, issue, b.wf))).toBe(
      "3.1 Create the purchase order already leads somewhere. Drag that arrow's end to change where it goes."
    );
  });

  it('an informs arrow to anything but "Inform a role" or a Note, and a plain arrow into a Note', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    const c = b.drop('person');
    const note = b.drop('note');
    expect(refusal(canConnect(a, c, b.wf, { informs: true }))).toBe('A dotted informs arrow can lead only to Inform a role or a Note.');
    expect(refusal(canConnect(a, note, b.wf))).toBe('A note cannot carry the work. Only a dotted informs arrow may lead to it.');
  });

  it('a second approval that does not follow a decision by a person', () => {
    const b = new FlowBuilder(6);
    const a = b.drop('person');
    const second = b.drop('second-approval');
    expect(refusal(canConnect(a, second, b.wf))).toBe('A second approval can only follow a Decision by a person.');
  });

  it('a box onto itself', () => {
    const b = new FlowBuilder(3);
    const a = b.drop('person');
    expect(refusal(canConnect(a, a, b.wf))).toBe('A step cannot lead to itself.');
  });
});

describe('ready-made groups are wired only with arrows canConnect allows', () => {
  it.each([
    ['ready-approval-above-limit', 3],
    ['ready-three-way-match', 5],
    ['ready-supplier-bank-change', 2],
    ['ready-new-supplier', 2],
    ['ready-payment-run', 6],
    ['ready-duty-refund-claim', 5],
  ])('%s', (id, stage) => {
    const b = new FlowBuilder(stage);
    const made = createFromObject(id, { x: 0, y: 0 }, b.ctx);
    b.wf.nodes.push(...made.nodes);
    for (const c of made.connectors) {
      const source = b.node(c.sourceId);
      const target = b.node(c.targetId);
      const r = canConnect(source, target, b.wf, { back: Boolean(c.dashed), outcome: c.outcome, isEnabled });
      expect(refusal(r), `${source.title} -> ${target.title}`).toBeNull();
      b.wf.connectors.push(c);
    }
  });
});
