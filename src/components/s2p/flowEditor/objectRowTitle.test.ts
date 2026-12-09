import { describe, expect, it } from 'vitest';
import { objectRowTitle } from './FlowObjectsPanel';
import type { FlowObjectItem } from './objectTypes';

const base: FlowObjectItem = { id: 'person', kind: 'process', name: 'Step by a person', line: 'A person does something that is not a decision.' };

describe('"Objects" row tooltip: the whole name and description', () => {
  it('gives the full text and how to add it', () => {
    expect(objectRowTitle(base)).toBe('Step by a person: A person does something that is not a decision. Drag onto the canvas, or press Enter to add.');
  });

  it('says a ready-made group adds as a whole', () => {
    expect(objectRowTitle({ ...base, readyMade: true, hint: '4 objects, connected' })).toMatch(/4 objects, connected\. Drag onto the canvas, or press Enter to add the whole group\.$/);
  });

  it('gives a greyed row its reason after the text', () => {
    const t = objectRowTitle({ ...base, name: 'Exceptions analyst', line: 'Not enabled', disabled: true, disabledKind: 'not-enabled', disabledReason: 'Not enabled for this organisation. It cannot be used in a flow.' });
    expect(t).toBe('Exceptions analyst: Not enabled. Not enabled for this organisation. It cannot be used in a flow.');
  });
});
