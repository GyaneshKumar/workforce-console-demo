import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PEOPLE, TOUR_TRACKS } from './mockData';
import { S2P_STORY, money } from './s2pStory';
import { tourChangesDemo, tourKeyAction } from '../utils/tourKeys';

const track = (id: string) => {
  const t = TOUR_TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`missing track ${id}`);
  return t;
};

/** Every source file except the tour definitions themselves. */
function sourceText(): string {
  const root = join(__dirname, '..');
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !path.endsWith('mockData.ts')) {
        out.push(readFileSync(path, 'utf8'));
      }
    }
  };
  walk(root);
  return out.join('\n');
}

describe('CFO tour (rohan-s2p-process.md section 5, iris UI-08)', () => {
  const cfo = track('source-to-pay');
  const caseId = S2P_STORY.evidenceArrival.caseId;
  const duty = money(S2P_STORY.po4471.entrySummary.duty);

  it('has ten steps with the titles of the script, numbered 1 to 10', () => {
    expect(cfo.steps.map((s) => s.title)).toEqual([
      'Where the work is today',
      // Access spec section 10.3 a: five open decisions with the Supervisor incident S2P-6103.
      'Five decisions, none of them yours',
      'The CFO can see the case and cannot decide it',
      'The duty is paid either way',
      'She waits for the evidence',
      'The evidence arrives',
      'Now she can file the claim',
      'Open until the money is back',
      'Back to the CFO',
      'Who did what, under which role',
    ]);
    expect(cfo.steps.map((s) => s.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(cfo.steps[3].body).toContain(duty);
  });

  it('starts as Elena Marsh, switches to Priya Raman at step 4 and back to Elena Marsh at step 9', () => {
    const who = cfo.steps.map((s) => s.personaId ?? cfo.personaId);
    expect(who.slice(0, 3)).toEqual(['elena-marsh', 'elena-marsh', 'elena-marsh']);
    expect(who.slice(3, 8)).toEqual(Array(5).fill('priya-raman'));
    expect(who.slice(8)).toEqual(['elena-marsh', 'elena-marsh']);
    for (const id of who) expect(PEOPLE.some((p) => p.id === id)).toBe(true);
  });

  it('follows the duty case, waits at step 5, receives the evidence at step 6 and files at step 7', () => {
    for (const i of [2, 3, 4, 5, 6, 7]) expect(cfo.steps[i].caseId).toBe(caseId);
    expect(cfo.steps.map((s) => s.action ?? null)).toEqual([
      null, null, null, null, 'wait-for-evidence', 'evidence-received', 'file-refund-claim', null, null, null,
    ]);
    expect(cfo.steps[4].prefill?.choiceId).toBe('wait-for-evidence');
    expect(cfo.steps[5].demoControlsOpen).toBe(true);
    expect(cfo.steps[5].targetId).toBe('tour-demo-evidence');
    expect(cfo.steps[8].route).toBe('home');
    expect(cfo.steps[8].targetId).toBe('tour-home-next-step');
    expect(cfo.steps[9].route).toBe('logs');
  });

  it('restarts from a reset demo, because its steps change the demo', () => {
    expect(tourChangesDemo(cfo)).toBe(true);
    expect(tourChangesDemo(track('admin-workflow'))).toBe(false);
  });
});

describe('Admin tour', () => {
  const admin = track('admin-workflow');

  it('keeps its five steps in order, signed in as Morgan Ellis', () => {
    expect(admin.personaId).toBe('morgan-ellis');
    expect(admin.steps.map((s) => s.targetId)).toEqual([
      'tour-s2p-edit-btn',
      'tour-s2p-editor-palette',
      'tour-s2p-decision-props',
      'tour-s2p-approval-props',
      'tour-s2p-save-version',
    ]);
  });

  it('step 3 highlights the palette and the canvas together and keeps its caption (answer 6, 8 December)', () => {
    const src = readFileSync(join(__dirname, '../pages/SourceToPayFlowPage.tsx'), 'utf8');
    const at = src.indexOf('data-tour="tour-s2p-decision-props"');
    expect(at).toBeGreaterThan(-1);
    const wrapped = src.slice(at, src.indexOf('</div>', src.indexOf('<S2PStageCanvas', at)));
    expect(wrapped).toContain('<S2PEditorPalette');
    expect(wrapped).toContain('<S2PStageCanvas');
    expect(wrapped).not.toContain('<S2PEditorProperties');
    expect(admin.steps[2].title).toBe('Rules are conditions, not code');
  });
});

describe('Every tour', () => {
  const steps = TOUR_TRACKS.flatMap((t) => t.steps.map((s) => ({ track: t, step: s })));
  const src = sourceText();

  it('points every step at an element that exists on a screen', () => {
    for (const { track: t, step } of steps) {
      // A step may name its target by the heading of its card (`targetHeadings`), as on a case page.
      const present =
        src.includes(`data-tour="${step.targetId}"`) ||
        src.includes(`id="${step.targetId}"`) ||
        (step.targetHeadings ?? []).some((h) => new RegExp(`>\\s*${h}\\s*</h[123]>`).test(src));
      expect(present, `${t.id} step ${step.stepNumber}: ${step.targetId}`).toBe(true);
    }
  });

  it('uses the wording rules in all tour copy', () => {
    const banned = /—|–|\bagent\b|\bbot\b|\bLLM\b|use case|(four|4)[-\s]way|on\s+behalf\s+of|\bI\b/i;
    for (const t of TOUR_TRACKS) {
      const copy = [t.name, t.description, t.completionTitle, t.completionBody,
        ...t.steps.flatMap((s) => [s.title, s.body, s.targetLabel])];
      for (const text of copy) expect(text, `${t.id}: ${text}`).not.toMatch(banned);
    }
  });

  it('numbers its steps 1 to n', () => {
    for (const t of TOUR_TRACKS) {
      expect(t.steps.map((s) => s.stepNumber)).toEqual(t.steps.map((_, i) => i + 1));
    }
  });
});

describe('tour keyboard', () => {
  it('Arrow Right is Next, Arrow Left is Back, Escape ends the tour', () => {
    expect(tourKeyAction({ key: 'ArrowRight', targetTag: 'BUTTON' })).toBe('next');
    expect(tourKeyAction({ key: 'ArrowLeft', targetTag: 'BODY' })).toBe('back');
    expect(tourKeyAction({ key: 'Escape', targetTag: 'BUTTON' })).toBe('end');
    expect(tourKeyAction({ key: 'Enter', targetTag: 'BODY' })).toBeNull();
  });

  it('leaves keys to the page while typing, with a modifier, or inside an arrow-key widget', () => {
    expect(tourKeyAction({ key: 'ArrowRight', targetTag: 'TEXTAREA' })).toBeNull();
    expect(tourKeyAction({ key: 'Escape', targetTag: 'INPUT' })).toBeNull();
    expect(tourKeyAction({ key: 'ArrowLeft', altKey: true })).toBeNull();
    expect(tourKeyAction({ key: 'ArrowRight', targetTag: 'BUTTON', targetInArrowWidget: true })).toBeNull();
    expect(tourKeyAction({ key: 'Escape', targetTag: 'BUTTON', targetInArrowWidget: true })).toBe('end');
  });
});
