// Duty recovery and free trade agreements: drawback on imported parts later exported, inside the
// claim window, and regional value content for preferential duty. Fictional entries and
// illustrative figures; rates and windows are simplified for the demo.

export interface ImportEntry {
  entry: string;
  part: string;
  dutyPaid: number;
  monthsAgo: number;
  /** Share of the imported quantity later exported in finished goods. */
  exportedShare: number;
}

export const DRAWBACK = {
  /** Share of the duty that can be refunded. */
  refundRate: 0.99,
  windowMonths: 60,
  entries: [
    { entry: 'E-2201', part: 'BT substrate, 12-layer', dutyPaid: 42_000, monthsAgo: 14, exportedShare: 0.8 },
    { entry: 'E-2207', part: 'Mold compound', dutyPaid: 18_500, monthsAgo: 30, exportedShare: 0.6 },
    { entry: 'E-1932', part: 'Leadframes, QFN-48', dutyPaid: 9800, monthsAgo: 62, exportedShare: 0.9 },
    { entry: 'E-2240', part: 'KS-64F serial flash', dutyPaid: 25_000, monthsAgo: 4, exportedShare: 0.3 },
  ] as ImportEntry[],
};

export interface DrawbackLine extends ImportEntry {
  refund: number;
  inWindow: boolean;
  monthsLeft: number;
}

export function drawback(entries: ImportEntry[], d = DRAWBACK): DrawbackLine[] {
  return entries.map((e) => {
    const inWindow = e.monthsAgo <= d.windowMonths;
    return { ...e, inWindow, monthsLeft: d.windowMonths - e.monthsAgo, refund: Math.round(e.dutyPaid * e.exportedShare * d.refundRate) };
  });
}

export const FTA = {
  agreement: 'Partner free trade agreement',
  product: 'NX-800 module',
  annualExports: 2_400_000,
  tariffRate: 0.065,
  /** Regional value content needed to qualify, build-down method. */
  rvcThreshold: 40,
};

/** Build-down: RVC = (value - non-originating materials) / value. */
export function rvc(nonOriginatingSharePct: number): number {
  return 100 - nonOriginatingSharePct;
}

export function ftaSaving(nonOriginatingSharePct: number, f = FTA): { rvc: number; qualifies: boolean; saving: number } {
  const r = rvc(nonOriginatingSharePct);
  const qualifies = r >= f.rvcThreshold;
  return { rvc: r, qualifies, saving: qualifies ? Math.round(f.annualExports * f.tariffRate) : 0 };
}
