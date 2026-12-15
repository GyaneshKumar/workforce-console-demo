// MRP shortage to PO (process 4). DP-1 turns MRP planned orders into buy proposals on the
// agreed supplier split; DP-2 checks every line against trade and site approval before release.
// Seeded with Norvik's silicon carbide substrate shortage from the semiconductors process-flow deck.
// Fictional suppliers and illustrative figures.

import { roundUpToPack } from '../../format';

export interface PlannedOrder {
  id: string;
  qty: number;
  needWeek: number;
}

export interface SupplierSite {
  id: string;
  name: string;
  /** On the approved supplier list for this part. */
  approved: boolean;
  /** Units the site can ship by the need date. */
  capacity: number;
}

export interface Source {
  id: string;
  name: string;
  contractPrice: number;
  /** Share of the part agreed in the quota, 0 to 1. */
  quotaShare: number;
  /** On-time delivery this quarter, 0 to 100. */
  onTimePct: number;
  /** The site the supplier proposes to ship from, then the others it has. */
  sites: SupplierSite[];
}

export interface ShortageInput {
  part: string;
  partName: string;
  packSize: number;
  plannedOrders: PlannedOrder[];
  primary: Source;
  secondary: Source;
  /** Below this on-time rate the planner moves quota to the second source. */
  onTimeFloorPct: number;
  /** Quota points moved to the second source when the primary is below the floor. */
  quotaShiftPoints: number;
  /** Open holds from the trade system, by site id. */
  tradeHolds: Record<string, string>;
}

export const SEED: ShortageInput = {
  part: 'SUB-150',
  partName: '150mm silicon carbide substrate',
  packSize: 40,
  plannedOrders: [
    { id: 'PLO-3301', qty: 220, needWeek: 14 },
    { id: 'PLO-3302', qty: 180, needWeek: 14 },
    { id: 'PLO-3303', qty: 160, needWeek: 14 },
    { id: 'PLO-3304', qty: 200, needWeek: 14 },
    { id: 'PLO-3305', qty: 140, needWeek: 15 },
    { id: 'PLO-3306', qty: 160, needWeek: 15 },
    { id: 'PLO-3307', qty: 180, needWeek: 15 },
    { id: 'PLO-3308', qty: 120, needWeek: 15 },
    { id: 'PLO-3309', qty: 200, needWeek: 16 },
    { id: 'PLO-3310', qty: 160, needWeek: 16 },
    { id: 'PLO-3311', qty: 180, needWeek: 16 },
    { id: 'PLO-3312', qty: 140, needWeek: 16 },
    { id: 'PLO-3313', qty: 200, needWeek: 16 },
    { id: 'PLO-3314', qty: 160, needWeek: 16 },
  ],
  primary: {
    id: 'calvera',
    name: 'Calvera Semiconductor',
    contractPrice: 410,
    quotaShare: 0.7,
    onTimePct: 78,
    sites: [
      { id: 'calvera-penang', name: 'Calvera Penang (new site)', approved: false, capacity: 2400 },
      { id: 'calvera-taiwan', name: 'Calvera Taiwan', approved: true, capacity: 1000 },
    ],
  },
  secondary: {
    id: 'oshiro',
    name: 'Oshiro Materials',
    contractPrice: 425,
    quotaShare: 0.3,
    onTimePct: 96,
    sites: [{ id: 'oshiro-osaka', name: 'Oshiro Osaka', approved: true, capacity: 1200 }],
  },
  onTimeFloorPct: 70,
  quotaShiftPoints: 10,
  tradeHolds: {},
};

export function totalShortage(input: ShortageInput): number {
  return input.plannedOrders.reduce((s, o) => s + o.qty, 0);
}

/** Planned orders scaled so they add up to a new shortage, keeping their weeks. */
export function withShortage(input: ShortageInput, shortage: number): ShortageInput {
  const base = totalShortage(input);
  const scaled = input.plannedOrders.map((o) => ({ ...o, qty: Math.round((o.qty * shortage) / base) }));
  const diff = shortage - scaled.reduce((s, o) => s + o.qty, 0);
  scaled[scaled.length - 1] = { ...scaled[scaled.length - 1], qty: scaled[scaled.length - 1].qty + diff };
  return { ...input, plannedOrders: scaled };
}

export interface BuyProposal {
  sourceId: string;
  sourceName: string;
  qty: number;
  unitPrice: number;
  value: number;
  /** Planned orders grouped into this buy. */
  plannedOrderIds: string[];
}

export interface SplitResult {
  shortage: number;
  primaryShare: number;
  /** Why the split differs from the quota, or null when it does not. */
  adjustment: string | null;
  buys: [BuyProposal, BuyProposal];
  /** What the split costs above buying everything from the cheaper primary source. */
  splitPremium: number;
}

/** DP-1: groups planned orders into one buy per source on the agreed split, rounded to packs. */
export function proposeSplit(input: ShortageInput): SplitResult {
  const shortage = totalShortage(input);
  let primaryShare = input.primary.quotaShare;
  let adjustment: string | null = null;
  if (input.primary.onTimePct < input.onTimeFloorPct) {
    primaryShare = Math.max(0, primaryShare - input.quotaShiftPoints / 100);
    adjustment = `${input.primary.name} is on time ${input.primary.onTimePct}%, below the ${input.onTimeFloorPct}% floor, so ${input.quotaShiftPoints} points of quota move to ${input.secondary.name}`;
  }
  const primaryQty = roundUpToPack(shortage * primaryShare, input.packSize);
  const secondaryQty = Math.max(0, roundUpToPack(shortage - primaryQty, input.packSize));
  const ids = input.plannedOrders.map((o) => o.id);
  const buy = (s: Source, qty: number): BuyProposal => ({
    sourceId: s.id,
    sourceName: s.name,
    qty,
    unitPrice: s.contractPrice,
    value: qty * s.contractPrice,
    plannedOrderIds: ids,
  });
  return {
    shortage,
    primaryShare,
    adjustment,
    buys: [buy(input.primary, primaryQty), buy(input.secondary, secondaryQty)],
    splitPremium: secondaryQty * (input.secondary.contractPrice - input.primary.contractPrice),
  };
}

export type LineCheck = 'Clear' | 'Blocked';

export interface ReleaseLine {
  sourceName: string;
  siteName: string;
  qty: number;
  check: LineCheck;
  reason: string;
}

/**
 * DP-2: checks each buy against site approval and open trade holds before release. A blocked buy
 * is split: whatever an approved site of the same supplier can ship is released now, the rest held.
 */
export function releaseCheck(input: ShortageInput, split: SplitResult): ReleaseLine[] {
  const lines: ReleaseLine[] = [];
  const sources = [input.primary, input.secondary];
  split.buys.forEach((buy, i) => {
    if (buy.qty === 0) return;
    const source = sources[i];
    const proposed = source.sites[0];
    const hold = input.tradeHolds[proposed.id];
    if (proposed.approved && !hold) {
      lines.push({ sourceName: source.name, siteName: proposed.name, qty: buy.qty, check: 'Clear', reason: 'Code, licence, parties and site all clear' });
      return;
    }
    let remaining = buy.qty;
    for (const alt of source.sites.slice(1)) {
      if (!alt.approved || input.tradeHolds[alt.id] || remaining === 0) continue;
      const qty = Math.min(remaining, alt.capacity);
      lines.push({ sourceName: source.name, siteName: alt.name, qty, check: 'Clear', reason: 'Approved site with capacity by the need date' });
      remaining -= qty;
    }
    if (remaining > 0) {
      lines.push({
        sourceName: source.name,
        siteName: proposed.name,
        qty: remaining,
        check: 'Blocked',
        reason: hold ?? 'Site not on the approved supplier list for this part',
      });
    }
  });
  return lines;
}

export function releasedNow(lines: ReleaseLine[]): number {
  return lines.filter((l) => l.check === 'Clear').reduce((s, l) => s + l.qty, 0);
}

export function heldQty(lines: ReleaseLine[]): number {
  return lines.filter((l) => l.check === 'Blocked').reduce((s, l) => s + l.qty, 0);
}
