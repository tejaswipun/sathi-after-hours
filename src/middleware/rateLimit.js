// Small in-memory limiter (single Render instance). Swap for Redis if we ever scale out.
const buckets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
}, 60_000).unref();

export function rateLimit({ windowMs, max, key = (req) => req.ip, message = 'Too many requests. Please try again shortly.' }) {
  return (req, res, next) => {
    const k = `${req.route?.path || req.path}:${key(req)}`;
    const now = Date.now();
    let b = buckets.get(k);
    if (!b || b.reset <= now) b = { count: 0, reset: now + windowMs };
    b.count += 1;
    buckets.set(k, b);
    if (b.count > max) {
      res.set('Retry-After', String(Math.ceil((b.reset - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
}
