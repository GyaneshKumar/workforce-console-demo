// Number formatting shared by the supply chain scenarios. Whole dollars, thousands separators.

export function money(n: number): string {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function num(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function pct(n: number, digits = 0): string {
  return `${n.toFixed(digits)}%`;
}

/** Rounds up to a whole number of packs. */
export function roundUpToPack(qty: number, pack: number): number {
  return Math.ceil(qty / pack) * pack;
}
