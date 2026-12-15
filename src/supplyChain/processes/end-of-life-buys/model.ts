// End-of-life buys: sizing a last-time buy for a part the maker is discontinuing, and costing it
// against a redesign. Fictional maker and illustrative figures.

import { roundUpToPack } from '../../format';

export const NOTICE = {
  maker: 'Kinsell Semiconductor',
  part: 'KS-64F 64Mb serial flash',
  lastOrderDate: '31 Mar 2027',
  unitPrice: 1.85,
  reel: 2500,
  monthlyUsage: 4000,
  buffer: 0.1,
  onHand: 18_000,
  onOrder: 10_000,
  /** Carrying cost a year, as a share of the value held. */
  carryingRate: 0.2,
  redesign: { nre: 180_000, qualificationMonths: 9 },
};

export type Notice = typeof NOTICE;

/** Units to buy to cover the given months, after stock and open orders, in whole reels. */
export function lastBuyQty(n: Notice, months: number): number {
  const need = months * n.monthlyUsage * (1 + n.buffer) - n.onHand - n.onOrder;
  return need > 0 ? roundUpToPack(need, n.reel) : 0;
}

export interface Option {
  id: 'last-buy' | 'redesign';
  qty: number;
  buyCost: number;
  carryCost: number;
  otherCost: number;
  total: number;
}

/** Stock runs down evenly, so on average half the buy is held over the period. */
function carry(n: Notice, value: number, months: number): number {
  return Math.round((value * n.carryingRate * (months / 12)) / 2);
}

export function lastBuy(n: Notice, months: number): Option {
  const qty = lastBuyQty(n, months);
  const buyCost = Math.round(qty * n.unitPrice);
  const carryCost = carry(n, buyCost, months);
  return { id: 'last-buy', qty, buyCost, carryCost, otherCost: 0, total: buyCost + carryCost };
}

/** Buy only a bridge to cover qualification of the replacement, then pay for the redesign. */
export function redesign(n: Notice, months: number): Option {
  const bridgeMonths = Math.min(months, n.redesign.qualificationMonths);
  const qty = lastBuyQty(n, bridgeMonths);
  const buyCost = Math.round(qty * n.unitPrice);
  const carryCost = carry(n, buyCost, bridgeMonths);
  const otherCost = months > n.redesign.qualificationMonths ? n.redesign.nre : 0;
  return { id: 'redesign', qty, buyCost, carryCost, otherCost, total: buyCost + carryCost + otherCost };
}
