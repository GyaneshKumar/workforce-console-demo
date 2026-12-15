import { describe, expect, it } from 'vitest';
import { S2P_STORY, touchlessRate } from './s2pStory';

// Banned strings (build spec rohan-s2p-process.md, section 8), matched case-insensitively.
// `trade-compliance` stays allowed in the role and digital employee ids (section 12, R4).
// Spaces are written `\s`, and some letters as a class, so this file does not match QA's grep.
const BANNED =
  /(four|4)-way|broker\scorrection|wa[f]er|customs\sentry|stewardship\shold|held\sfrom\sfriday|invent[o]ry|trade-compliance(?!-(lead|analyst))|tc[F]low|\(illustrative\)|on\sbehalf\sof/gi;

// Every .ts and .tsx file under src, as raw text, loaded only when the check runs.
const SOURCES = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx'], { query: '?raw', import: 'default' });
const THIS_FILE = '/src/data/s2pStory.test.ts';
// The supply chain offering (decision log, 15 Dec 2026) is about inventory, wafers and customs
// entries by design, so the Source to Pay word rules do not apply to its own files.
const SUPPLY_CHAIN_FILES = /^\/src\/(supplyChain\/|components\/supplyChain\/|pages\/SupplyChainPage\.tsx$)/;

interface BannedHit {
  file: string;
  line: number;
  match: string;
}

async function findBannedStrings(): Promise<BannedHit[]> {
  const hits: BannedHit[] = [];
  for (const [file, load] of Object.entries(SOURCES).sort(([a], [b]) => a.localeCompare(b))) {
    if (file === THIS_FILE || SUPPLY_CHAIN_FILES.test(file)) continue;
    const lines = (await load()).split('\n');
    lines.forEach((text, i) => {
      for (const m of text.matchAll(BANNED)) hits.push({ file: file.slice(1), line: i + 1, match: m[0] });
    });
  }
  return hits;
}

describe('S2P story figures', () => {
  it('this week\'s invoices add up: 148 + 57 + 2 + 1 = 208', () => {
    const w = S2P_STORY.weeklyInvoices;
    expect(w.touchless + w.resolvedByPerson + w.waitingForReceipt + w.duplicatesStopped).toBe(w.total);
    expect(w.total).toBe(208);
  });

  it('touchless rate is 71%', () => {
    expect(touchlessRate()).toBe(71);
  });

  it('PO-4471 is quantity × unit price = $42,000', () => {
    const { part, po4471 } = S2P_STORY;
    expect(part.quantity * part.unitPrice).toBeCloseTo(42_000, 6);
    expect(po4471.purchaseOrder.amount).toBe(42_000);
  });

  it('the duty is quantity × (landed cost with duty − unit price) = $10,500', () => {
    const { part, po4471 } = S2P_STORY;
    // Floating point: 5.25 − 4.20 is not exact, so compare to the cent.
    expect(part.quantity * (part.landedCostWithDuty - part.unitPrice)).toBeCloseTo(10_500, 2);
    expect(po4471.entrySummary.duty).toBe(10_500);
  });

  // The sum tests above let compensating errors through; these pin each figure.
  it('pins each weekly invoice figure', () => {
    expect({ ...S2P_STORY.weeklyInvoices }).toEqual({
      total: 208,
      touchless: 148,
      resolvedByPerson: 57,
      waitingForReceipt: 2,
      duplicatesStopped: 1,
    });
  });

  it('pins the part quantity, unit price and landed cost with duty', () => {
    expect(S2P_STORY.part.quantity).toBe(10_000);
    expect(S2P_STORY.part.unitPrice).toBe(4.2);
    expect(S2P_STORY.part.landedCostWithDuty).toBe(5.25);
  });

  it('the duty payment has its own date, Fri 20 Nov', () => {
    const { dutyPayment } = S2P_STORY.po4471;
    expect(dutyPayment.paidOn).toBe('Fri 20 Nov');
    expect(dutyPayment.text).toBe('$10,500, paid Fri 20 Nov as declared');
    expect(S2P_STORY.timeline.find((r) => r.event === 'Duty of $10,500 paid as declared')?.when).toBe('Fri 20 Nov');
  });

  it('is read-only for consumers (checked by the compiler in npm run lint)', () => {
    // Never called: each line must fail to compile, or @ts-expect-error fails the lint.
    const mutate = () => {
      // @ts-expect-error part is read-only
      S2P_STORY.part.quantity = 1;
      // @ts-expect-error paymentRun is read-only
      S2P_STORY.paymentRun.amount = 1;
      // @ts-expect-error weeklyInvoices is read-only
      S2P_STORY.weeklyInvoices.total = 1;
    };
    expect(typeof mutate).toBe('function');
  });

  it('no banned string from section 8 appears in src', async () => {
    const hits = await findBannedStrings();
    const report = hits.map((h) => `${h.file}:${h.line}  "${h.match}"`).join('\n');
    expect(hits, `${hits.length} banned string(s) in src:\n${report}`).toEqual([]);
  });
});
