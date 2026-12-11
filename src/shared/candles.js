/** Visual no-gap candles: retain actual closes and encompass the previous close.
 * Never pass these display bars into market indicators or alerts. */
export function noGapCandle(bars, index) {
  const bar = bars[index];
  if (!bar) return bar;
  const previousClose = bars[index - 1]?.c;
  if (!Number.isFinite(previousClose)) return { ...bar };
  return { ...bar, o: previousClose, h: Math.max(bar.h, previousClose), l: Math.min(bar.l, previousClose) };
}
export function noGapCandles(bars) {
  return bars.map((_, index) => noGapCandle(bars, index));
}
