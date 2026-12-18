/** Provider diagnostics are for administrators. Keep prices and freshness intact. */
export function publicFeedData(value, user) {
  if (user?.role === 'superadmin') return value;
  if (Array.isArray(value)) return value.map(item => publicFeedData(item, user));
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (['finnhub', 'streams', 'pollMs', 'historyErrors'].includes(key)) continue;
    if (key === 'provider') { out.provider = { id: 'market', label: 'Market data' }; continue; }
    if (key === 'source' && typeof item === 'string') { out.source = 'market'; continue; }
    if ((key === 'error' || key === 'quoteError') && item) { out[key] = 'Market data temporarily unavailable.'; continue; }
    out[key] = publicFeedData(item, user);
  }
  return out;
}
