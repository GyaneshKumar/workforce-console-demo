import { describe, expect, it } from 'vitest';
import { getCaseDetail } from './caseDetails';
import { PEOPLE, POST_CYCLE_CASES, ROUTE_PATHS } from './mockData';
import { S2P_ONGOING_STEP_IDS, S2P_STAGE_NAMES } from './s2pFlowData';
import { S2P_HISTORY_CASES } from './s2pCases';
import {
  hashOpensPartTimeline,
  PART_TIMELINE_QUERY,
  PART_TIMELINE_TITLE,
  partStageRows,
  withHistoryCase,
} from './s2pPartTimeline';
import { createDefaultS2PStageWorkflows, validateStageWorkflow } from './s2pStageWorkflows';
import { S2P_STORY } from './s2pStory';
import { createSeededV0Graph, validateWorkflowGraph } from './s2pWorkflowGraph';

const ELENA = PEOPLE.find((p) => p.id === 'elena-marsh')!;
const rows = () => partStageRows(ELENA, POST_CYCLE_CASES, S2P_HISTORY_CASES);

describe('Follow the part end to end (R10)', () => {
  it('is titled "NVK-IC-2207 on PO-4471"', () => {
    expect(PART_TIMELINE_TITLE).toBe('NVK-IC-2207 on PO-4471');
  });

  it('has six stage rows, in stage order, with the dates and names of section 3.3', () => {
    const r = rows();
    expect(r.map((x) => x.stage)).toEqual([...S2P_STAGE_NAMES]);
    expect(r.map((x) => x.when)).toEqual(['Mon 2 Nov', 'Tue 3 to Fri 6 Nov', 'Tue 10 Nov', 'Mon 16 Nov', 'Tue 17 Nov', 'Fri 20 Nov · Wed 16 Dec']);
    expect(r[1].who).toBe('Hannah Brooks, Onboarding specialist, Rafael Costa');
    expect(r[2].who).toContain('Owen Carter');
    expect(r[3].who).toBe('Tom Gallagher');
    expect(r[3].detail).toBe('Entry summary filed Fri 13 Nov');
    expect(r[4].who).toBe('Trade compliance analyst, Exceptions analyst, Priya Raman');
    expect(r[4].events.map((e) => e.time)).toEqual(['08:18', '08:20', '08:22', '08:24']);
  });

  it('takes every event from the story timeline, none retyped', () => {
    const shown = rows().flatMap((x) => [x.event, ...x.events.map((e) => e.event)]);
    for (const t of S2P_STORY.timeline.filter((x) => x.stage && x.stage !== 'Pay')) {
      expect(shown, t.when).toContain(t.event);
    }
  });

  it('has exactly one Open row, Invoice, linked to S2P-6105', () => {
    const open = rows().filter((x) => x.state === 'Open');
    expect(open).toHaveLength(1);
    expect(open[0].stage).toBe('Invoice');
    expect(open[0].caseId).toBe('S2P-6105');
    expect(open[0].events.find((e) => e.step === '5.2')?.state).toBe('Closed without a person');
  });

  it('links Source and onboard and Order to the closed history cases', () => {
    const r = rows();
    expect(r.map((x) => x.caseId)).toEqual([null, 'S2P-5980', 'S2P-3077', null, 'S2P-6105', null]);
    expect(r.slice(0, 4).map((x) => x.state)).toEqual(['Closed', 'Closed', 'Closed', 'Closed']);
  });

  it('reads the Pay row as the spec says, not yet due', () => {
    const pay = rows()[5];
    expect(pay.event).toBe('Duty of $10,500 paid Fri 20 Nov as declared · Tembusu invoice due 16 Dec');
    expect(pay.state).toBe('Not yet due');
  });

  it('closes the Invoice row once the duty case is resolved', () => {
    const resolved = POST_CYCLE_CASES.map((c) => (c.id === 'S2P-6105' ? { ...c, status: 'Resolved' as const } : c));
    const r = partStageRows(ELENA, resolved, S2P_HISTORY_CASES);
    expect(r.filter((x) => x.state === 'Open')).toHaveLength(0);
    expect(r[4].state).toBe('Closed');
  });

  it('opens from the Home address and only from it', () => {
    expect(hashOpensPartTimeline(`${ROUTE_PATHS['s2p-flow']}?${PART_TIMELINE_QUERY}`)).toBe(true);
    expect(hashOpensPartTimeline(ROUTE_PATHS['s2p-flow'])).toBe(false);
  });
});

describe('The closed history cases open read-only', () => {
  it('adds the history case to the case page records only when it is the open one', () => {
    expect(withHistoryCase(POST_CYCLE_CASES, 'S2P-6105')).toBe(POST_CYCLE_CASES);
    expect(withHistoryCase(POST_CYCLE_CASES, 'S2P-5980').map((c) => c.id)).toContain('S2P-5980');
    expect(withHistoryCase(POST_CYCLE_CASES, 'S2P-5980')).toHaveLength(POST_CYCLE_CASES.length + 1);
  });

  it.each([
    ['S2P-5980', 'Rafael Costa', 'Fri 6 Nov'],
    ['S2P-3077', 'Owen Carter', 'Tue 10 Nov'],
  ])('%s has the decider, the date, one Activity line and no outcome', (id, decider, date) => {
    const record = S2P_HISTORY_CASES.find((c) => c.id === id)!;
    expect(record.status).toBe('Resolved');
    const detail = getCaseDetail(id)!;
    expect(detail.panel?.sentence).toContain(decider);
    expect(detail.panel?.sentence).toContain(date);
    expect(detail.activity).toHaveLength(1);
    expect(detail.activity?.[0].at).toBe(date);
  });
});

describe('Default workflow graphs follow section 13.1', () => {
  it('the builder graph has the main path 1.3 to 3.1, the branch in and out, and no arrow at 2.8 or 2.9', () => {
    const { nodes, edges } = createSeededV0Graph();
    const pairs = edges.filter((e) => !e.data?.dashed).map((e) => `${e.source}>${e.target}`);
    expect(pairs).toContain('step-1.3>step-3.1');
    expect(pairs).toContain('step-1.3>step-2.1');
    expect(pairs).toContain('step-2.7>step-3.1');
    expect(pairs).not.toContain('step-2.9>step-3.1');
    for (const id of S2P_ONGOING_STEP_IDS) {
      expect(edges.some((e) => e.source === `step-${id}` || e.target === `step-${id}`), id).toBe(false);
    }
    expect(edges.find((e) => e.id === 'e-1.3-3.1')?.data?.label).toBe('supplier and price already agreed');
    expect(edges.some((e) => e.data?.dashed && e.source === 'step-2.7' && e.target === 'step-2.3')).toBe(true);
    expect(validateWorkflowGraph(nodes, edges).errors).toEqual([]);
  });

  it('validation lets an ongoing step stand alone but still flags any other unconnected step', () => {
    const { nodes, edges } = createSeededV0Graph();
    const without22 = edges.filter((e) => e.source !== 'step-2.2' && e.target !== 'step-2.2');
    const flagged = validateWorkflowGraph(nodes, without22).errors.map((e) => e.nodeId);
    expect(flagged).toContain('step-2.2');
    expect(flagged).not.toContain('step-2.8');
    expect(flagged).not.toContain('step-2.9');
  });

  it('the stage 2 editor default has no arrow at 2.8 or 2.9 and saves without errors', () => {
    const stage2 = createDefaultS2PStageWorkflows().find((w) => w.stageIndex === 2)!;
    for (const id of S2P_ONGOING_STEP_IDS) {
      expect(stage2.connectors.some((c) => c.sourceId === id || c.targetId === id), id).toBe(false);
    }
    expect(validateStageWorkflow(stage2)).toEqual({ stageErrors: [], nodeErrors: {} });
  });
});
