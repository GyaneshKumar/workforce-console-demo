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

  it('has fourteen steps with the titles of the script, numbered 1 to 14', () => {
    expect(cfo.steps.map((s) => s.title)).toEqual([
      'Where the work is today',
      // Access spec section 10.3 a: five open decisions with the Supervisor incident S2P-6103.
      'Five decisions, none of them yours',
      'The CFO can see the case and cannot decide it',
      // rohan-digital-employees.md section 6, 3a: the switch to Priya happens on her Inbox.
      'It is in her Inbox',
      'The duty is paid either way',
      'She waits for the evidence',
      'Her Inbox is empty',
      'The evidence arrives',
      'Back in her Inbox',
      'Now she can file the claim',
      'Open until the money is back',
      // Mridul's rule: after a decision the tour returns to the Inbox.
      'Her Inbox is empty again',
      'Back to the CFO',
      'Who did what, under which role',
    ]);
    expect(cfo.steps.map((s) => s.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(cfo.steps[4].body).toContain(duty);
  });

  it('starts as Elena Marsh, switches to Priya Raman on her Inbox at step 4 and back to Elena Marsh at step 13', () => {
    const who = cfo.steps.map((s) => s.personaId ?? cfo.personaId);
    expect(who.slice(0, 3)).toEqual(['elena-marsh', 'elena-marsh', 'elena-marsh']);
    expect(who.slice(3, 12)).toEqual(Array(9).fill('priya-raman'));
    expect(who.slice(12)).toEqual(['elena-marsh', 'elena-marsh']);
    for (const id of who) expect(PEOPLE.some((p) => p.id === id)).toBe(true);
  });

  it('passes through Priya Raman\'s Inbox at 3a, 5a, 6a and after filing, and opens the case from the row', () => {
    const inbox = cfo.steps.filter((s) => s.route === 'inbox');
    expect(inbox.map((s) => s.stepNumber)).toEqual([4, 7, 9, 12]);
    for (const s of inbox) {
      expect(s.personaId).toBe('priya-raman');
      expect(s.targetId).toBe('tour-inbox-duty-decision');
      // Next on an Inbox step never decides: the case page decides.
      expect(s.action).toBeUndefined();
    }
    // 3a: one item at the opening state, read from her queue.
    expect(cfo.steps[3].body).toContain('Priya has one item');
    // The step after 3a and 6a is the case page the Inbox row opens.
    expect(cfo.steps[4].caseId).toBe(caseId);
    expect(cfo.steps[9].caseId).toBe(caseId);
  });

  it('follows the duty case, waits at step 6, receives the evidence at step 8 and files at step 10', () => {
    for (const i of [2, 4, 5, 7, 9, 10]) expect(cfo.steps[i].caseId).toBe(caseId);
    expect(cfo.steps.map((s) => s.action ?? null)).toEqual([
      null, null, null, null, null, 'wait-for-evidence', null, 'evidence-received', null, 'file-refund-claim', null, null, null, null,
    ]);
    expect(cfo.steps[5].prefill?.choiceId).toBe('wait-for-evidence');
    expect(cfo.steps[7].demoControlsOpen).toBe(true);
    expect(cfo.steps[7].targetId).toBe('tour-demo-evidence');
    expect(cfo.steps[12].route).toBe('home');
    expect(cfo.steps[12].targetId).toBe('tour-home-next-step');
    expect(cfo.steps[13].route).toBe('logs');
  });

  it('restarts from a reset demo, because its steps change the demo', () => {
    expect(tourChangesDemo(cfo)).toBe(true);
    expect(tourChangesDemo(track('admin-workflow'))).toBe(false);
  });
});

describe('Admin tour', () => {
  const admin = track('admin-workflow');

  it('has seven cards in order, signed in as Morgan Ellis: the five it had and two that show the new editor', () => {
    expect(admin.personaId).toBe('morgan-ellis');
    expect(admin.steps.map((s) => s.targetId)).toEqual([
      'tour-s2p-edit-btn',
      'tour-s2p-editor-palette',
      'tour-s2p-decision-props',
      'tour-s2p-decision-props',
      'fe-auto-arrange',
      'tour-s2p-approval-props',
      'tour-s2p-decision-props',
    ]);
    expect(admin.steps.map((s) => s.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(admin.steps.map((s) => s.title)).toEqual([
      'Only admins can edit',
      'Everything you can add is in Objects',
      'Drag an object onto the canvas',
      'Draw a connector from a side dot',
      'Auto arrange lays the stage out',
      'Who decides, and when',
      'Publish once nothing is left to fix',
    ]);
  });

  it("uses the flow editor's own words, not the old palette's (QA polish)", () => {
    const text = admin.steps.map((s) => `${s.title} ${s.body} ${s.targetLabel}`).join(' ');
    for (const word of ['Objects', 'Publish', 'side dot', 'Auto arrange', 'things to fix', 'Insert here']) expect(text).toContain(word);
    expect(text).not.toMatch(/\bConnectors\b|\bpalette\b|\bSave\b|\bsaving\b/);
    expect(`${admin.description} ${admin.completionBody}`).not.toMatch(/\bsave/i);
  });

  it('is self-guided: each card says what to do on the screen, or what Next does', () => {
    for (const s of admin.steps) expect(s.body).toMatch(/\b(Try it|Press Next|press Next|The tour)\b/);
  });

  it('the Objects-and-canvas cards highlight the palette and the canvas together (answer 6, 8 December)', () => {
    // The flow editor (9 December) draws "Objects", the canvas and "Properties"; the page opens it in edit mode.
    const page = readFileSync(join(__dirname, '../pages/SourceToPayFlowPage.tsx'), 'utf8');
    expect(page).toContain('<FlowEditor');
    const src = readFileSync(join(__dirname, '../components/s2p/flowEditor/FlowEditor.tsx'), 'utf8');
    const at = src.indexOf('data-tour="tour-s2p-decision-props"');
    expect(at).toBeGreaterThan(-1);
    const wrapped = src.slice(at, src.indexOf('</div>', src.indexOf('<FlowCanvas', at)));
    expect(wrapped).toContain('<FlowObjectsPanel');
    expect(wrapped).toContain('<FlowCanvas');
    expect(wrapped).not.toContain('Properties');
    expect(wrapped).not.toContain('{properties}');
  });
});

describe('Every tour', () => {
  const steps = TOUR_TRACKS.flatMap((t) => t.steps.map((s) => ({ track: t, step: s })));
  const src = sourceText();

  it('points every step at an element that exists on a screen', () => {
    for (const { track: t, step } of steps) {
      // A step may name its target by the heading of its card (`targetHeadings`), as on a case page.
      // A target held in a constant counts when that constant is used in a data-tour attribute.
      const constName = new RegExp(`const (\\w+) = '${step.targetId}';`).exec(src)?.[1];
      const present =
        src.includes(`data-tour="${step.targetId}"`) ||
        // The flow editor's toolbar menus take it as a prop (ToolbarMenu renders it as data-tour).
        src.includes(`dataTour="${step.targetId}"`) ||
        src.includes(`id="${step.targetId}"`) ||
        (step.targetHeadings ?? []).some((h) => new RegExp(`>\\s*${h}\\s*</h[123]>`).test(src)) ||
        (constName !== undefined && new RegExp(`data-tour=\\{[^}]*\\b${constName}\\b`).test(src));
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
