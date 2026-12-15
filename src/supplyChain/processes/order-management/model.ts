// Order management (process 17). OM-1 promises each order against real supply by week; OM-2
// allocates scarce supply by the agreed rule when demand is above it. Orders under a trade hold
// are never promised. Fictional customers; illustrative prices.

export type Tier = 'Strategic' | 'Contract' | 'Spot';

export const TIER_RANK: Record<Tier, number> = { Strategic: 0, Contract: 1, Spot: 2 };

export interface Order {
  order: string;
  customer: string;
  tier: Tier;
  qty: number;
  requestedWeek: number;
  unitPrice: number;
  /** Set when trade compliance holds the order. */
  tradeHold?: string;
}

export interface SupplyBucket {
  week: number;
  qty: number;
}

export const ORDERS: Order[] = [
  { order: 'SO-7801', customer: 'Halvard Networks', tier: 'Strategic', qty: 800, requestedWeek: 1, unitPrice: 1550 },
  { order: 'SO-7803', customer: 'Kestrel Data Systems', tier: 'Contract', qty: 500, requestedWeek: 1, unitPrice: 1550 },
  { order: 'SO-7806', customer: 'Tanjong Cloud', tier: 'Contract', qty: 400, requestedWeek: 2, unitPrice: 1580 },
  { order: 'SO-7809', customer: 'Meridia Telecom', tier: 'Spot', qty: 300, requestedWeek: 1, unitPrice: 1700 },
  { order: 'SO-7742', customer: 'Harbourline Distribution', tier: 'Spot', qty: 400, requestedWeek: 1, unitPrice: 1500, tradeHold: 'Held by trade compliance: listed owner' },
];

export const SUPPLY: SupplyBucket[] = [
  { week: 1, qty: 900 },
  { week: 2, qty: 600 },
  { week: 4, qty: 800 },
];

export type AllocationRule = 'tier' | 'first-come' | 'pro-rata';

export const RULE_LABEL: Record<AllocationRule, string> = {
  tier: 'By customer tier, then date',
  'first-come': 'First come, first served',
  'pro-rata': 'Fair share of each week',
};

export interface OrderPromise {
  order: Order;
  /** Units promised, by week. */
  lines: SupplyBucket[];
  promisedQty: number;
  onTimeQty: number;
  /** Week the last promised unit ships; null when nothing could be promised. */
  lastWeek: number | null;
  status: 'On time' | 'Partly late' | 'Late' | 'Not promised' | 'Held';
}

function sequence(orders: Order[], rule: AllocationRule): Order[] {
  const list = [...orders];
  if (rule === 'tier') list.sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || a.requestedWeek - b.requestedWeek);
  else list.sort((a, b) => a.requestedWeek - b.requestedWeek || a.order.localeCompare(b.order));
  return list;
}

function statusOf(order: Order, lines: SupplyBucket[], promised: number, onTime: number): OrderPromise['status'] {
  if (promised === 0) return 'Not promised';
  if (onTime === order.qty) return 'On time';
  if (onTime > 0) return 'Partly late';
  return 'Late';
}

/** OM-1 and OM-2: promise every order against the supply buckets under the chosen rule. */
export function allocate(orders: Order[], supply: SupplyBucket[], rule: AllocationRule): OrderPromise[] {
  const buckets = supply.map((b) => ({ ...b })).sort((a, b) => a.week - b.week);
  const eligible = orders.filter((o) => !o.tradeHold);
  const held: OrderPromise[] = orders
    .filter((o) => o.tradeHold)
    .map((o) => ({ order: o, lines: [], promisedQty: 0, onTimeQty: 0, lastWeek: null, status: 'Held' }));

  // Pro rata: each week's supply is shared in proportion to what is still open, earliest weeks first.
  if (rule === 'pro-rata') {
    const open = new Map(eligible.map((o) => [o.order, o.qty]));
    const lines = new Map<string, SupplyBucket[]>(eligible.map((o) => [o.order, []]));
    for (const b of buckets) {
      const wanting = eligible.filter((o) => (open.get(o.order) ?? 0) > 0);
      const totalOpen = wanting.reduce((s, o) => s + (open.get(o.order) ?? 0), 0);
      if (!totalOpen) break;
      let left = b.qty;
      wanting.forEach((o, i) => {
        const want = open.get(o.order) ?? 0;
        const share = i === wanting.length - 1 ? Math.min(want, left) : Math.min(want, Math.floor((b.qty * want) / totalOpen));
        if (share > 0) {
          lines.get(o.order)!.push({ week: b.week, qty: share });
          open.set(o.order, want - share);
          left -= share;
        }
      });
    }
    const promised = eligible.map((o) => {
      const ls = lines.get(o.order)!;
      const promisedQty = ls.reduce((s, l) => s + l.qty, 0);
      const onTimeQty = ls.filter((l) => l.week <= o.requestedWeek).reduce((s, l) => s + l.qty, 0);
      return { order: o, lines: ls, promisedQty, onTimeQty, lastWeek: ls.length ? ls[ls.length - 1].week : null, status: statusOf(o, ls, promisedQty, onTimeQty) };
    });
    return [...promised, ...held];
  }

  const promised = sequence(eligible, rule).map((o) => {
    let need = o.qty;
    const ls: SupplyBucket[] = [];
    for (const b of buckets) {
      if (!need) break;
      const take = Math.min(need, b.qty);
      if (take > 0) {
        ls.push({ week: b.week, qty: take });
        b.qty -= take;
        need -= take;
      }
    }
    const promisedQty = o.qty - need;
    const onTimeQty = ls.filter((l) => l.week <= o.requestedWeek).reduce((s, l) => s + l.qty, 0);
    return { order: o, lines: ls, promisedQty, onTimeQty, lastWeek: ls.length ? ls[ls.length - 1].week : null, status: statusOf(o, ls, promisedQty, onTimeQty) };
  });
  return [...promised, ...held];
}

export interface AllocationSummary {
  demand: number;
  supply: number;
  onTimeRevenue: number;
  /** On-time share of strategic customers' units, 0 to 100. */
  strategicOnTimePct: number;
  lateOrders: number;
  notPromisedQty: number;
}

export function summarise(promises: OrderPromise[], supply: SupplyBucket[]): AllocationSummary {
  const live = promises.filter((p) => p.status !== 'Held');
  const strategic = live.filter((p) => p.order.tier === 'Strategic');
  const stratQty = strategic.reduce((s, p) => s + p.order.qty, 0);
  return {
    demand: live.reduce((s, p) => s + p.order.qty, 0),
    supply: supply.reduce((s, b) => s + b.qty, 0),
    onTimeRevenue: live.reduce((s, p) => s + p.onTimeQty * p.order.unitPrice, 0),
    strategicOnTimePct: stratQty ? (100 * strategic.reduce((s, p) => s + p.onTimeQty, 0)) / stratQty : 100,
    lateOrders: live.filter((p) => p.status !== 'On time').length,
    notPromisedQty: live.reduce((s, p) => s + (p.order.qty - p.promisedQty), 0),
  };
}
