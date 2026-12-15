import { describe, expect, it } from 'vitest';
import type { S2PStageConnector, S2PStageNode } from '../../../data/s2pStageWorkflows';
import { canvasTabOrder } from './useCanvasKeyboard';
import { announcementFor } from './FlowEditorStates';
import { boxAriaLabel } from './flowMapping';

const node = (id: string, extra: Partial<S2PStageNode> = {}): S2PStageNode => ({
  id,
  code: id,
  stageIndex: 5,
  nodeKind: 'process',
  title: id,
  description: '',
  owner: '',
  slaHours: 0,
  x: 0,
  y: 0,
  live: false,
  ...extra,
});
const conn = (id: string, sourceId: string, targetId: string, extra: Partial<S2PStageConnector> = {}): S2PStageConnector => ({
  id,
  sourceId,
  targetId,
  label: '',
  ...extra,
});

describe('FE-05 Tab order', () => {
  it('goes through boxes in flow order from Start, Yes before No, then the connectors', () => {
    const stage = {
      nodes: [node('no'), node('end', { objectId: 'end' }), node('d', { nodeKind: 'decision' }), node('yes'), node('start', { objectId: 'start', objectKind: 'start' })],
      connectors: [conn('c1', 'start', 'd'), conn('c3', 'd', 'no', { sourceBranch: 'no' }), conn('c2', 'd', 'yes', { sourceBranch: 'yes' }), conn('c4', 'yes', 'end')],
    };
    expect(canvasTabOrder(stage).map((o) => o.id)).toEqual(['start', 'd', 'yes', 'no', 'end', 'c1', 'c2', 'c3', 'c4']);
  });
});

describe('FE-05 screen reader wording', () => {
  it('announces a box as the spec says', () => {
    expect(boxAriaLabel(node('x', { code: '5.2', title: 'Three-way match', nodeKind: 'decision' }), 2, true)).toBe(
      'Step 5.2, Three-way match, decision, 2 connectors out, selected'
    );
  });
  it('announces changes in the past tense, and undo and redo', () => {
    expect(announcementFor({ kind: 'apply', label: 'connect "Three-way match" to "Raise exception"', revision: 1 })).toBe(
      'Connected Three-way match to Raise exception'
    );
    expect(announcementFor({ kind: 'apply', label: 'arrange left to right', revision: 2 })).toBe('Arranged left to right');
    expect(announcementFor({ kind: 'undo', label: 'move 3 objects', revision: 3 })).toBe('Undone: move 3 objects');
  });
});
