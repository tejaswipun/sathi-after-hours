import { config } from '../config.js';
import { callClaude } from '../llm.js';

// URL → draft client profile. One model call per site, so quality matters more than cents here.
// Hard rule: if a fact is not in the page text it comes back empty. A guessed price is worse than
// no price — the owner reviews the draft, the bot never sees an invented number.

const MAX_BYTES = 2_000_000;
const MAX_PAGES = 5;
const MAX_TOTAL_CHARS = 30_000;
const UA = 'Mozilla/5.0 (compatible; SathiBot/1.0; +https://getsathi.com)';

const LINK_HINTS = /(trek|tour|package|price|cost|rate|service|about|contact|itinerary|course|program|room|stay|faq|include)/i;

export function normalizeUrl(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    if (!/^https?:\/\//i.test(s)) return null; // ftp://, file://, javascript: and friends
  } else {
    s = 'https://' + s;
  }
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (u.hostname.includes('..')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Server-side fetch of a user-supplied URL is an SSRF surface: block loopback, private ranges and
// cloud metadata endpoints, and re-check on every redirect hop.
export function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h === '0.0.0.0' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
    if (a >= 224) return true;
  }
  return false;
}

async function readCapped(res) {
  const reader = res.body?.getReader?.();
  if (!reader) return (await res.text()).slice(0, MAX_BYTES);
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES) { chunks.push(value.slice(0, MAX_BYTES - (total - value.length))); break; }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function safeFetch(url, { timeout = 12_000 } = {}) {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(current);
    if (isPrivateHost(u.hostname)) throw new Error('blocked host');
    const res = await fetch(current, {
      redirect: 'manual',
      headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(timeout),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('redirect without location');
      current = new URL(loc, current).toString();
      continue;
    }
    if (!res.ok) throw new Error(`site returned ${res.status}`);
    const type = res.headers.get('content-type') || '';
    if (!/html|xml|text/i.test(type)) throw new Error('not an HTML page');
    return { html: await readCapped(res), finalUrl: current };
  }
  throw new Error('too many redirects');
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: '-', mdash: '-', hellip: '...' };

export function decodeEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENTITIES ? ENTITIES[n.toLowerCase()] : m));
}

export function htmlToText(html) {
  let s = String(html);
  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<\/(p|div|section|article|li|tr|h[1-6]|br)\s*>/gi, '\n');
  s = s.replace(/<(br|hr)\s*\/?>/gi, '\n');
  s = s.replace(/<\/t[dh]\s*>/gi, ' | ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s);
  return s.split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n');
}

export function extractLinks(html, baseUrl) {
  const base = new URL(baseUrl);
  const out = new Set();
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(html)) && out.size < 40) {
    let abs;
    try { abs = new URL(decodeEntities(m[1]), base).toString(); } catch { continue; }
    const u = new URL(abs);
    if (u.hostname !== base.hostname) continue;
    if (!/^https?:$/.test(u.protocol)) continue;
    if (/\.(pdf|jpg|jpeg|png|gif|zip|docx?|xlsx?|mp4|webp)$/i.test(u.pathname)) continue;
    if (u.pathname === base.pathname && u.search === base.search) continue;
    if (!LINK_HINTS.test(u.pathname + u.search)) continue;
    out.add(u.origin + u.pathname + u.search);
  }
  return [...out].slice(0, MAX_PAGES - 1);
}

const SYSTEM = `You extract a business profile from website text for an AI customer assistant.

Rules:
- Use ONLY facts present in the text. Never invent a price, a policy, a phone number or an address.
- If a field is not in the text, return an empty string for it and list its name in "missing".
- Copy prices exactly as written, with the currency. Never convert or estimate.
- "services" is one item per line. If prices are listed next to a service, keep them on the same line: "Name — duration — price".
- "brain_dump" holds other useful facts: inclusions, permits, guides, seasonality, pickup, meals, anything a customer would ask.
- "vertical" is one of: trekking (treks, tours, travel), education (study abroad, IELTS, consultancy, college admissions), hotel (hotel, guesthouse, lodge, homestay, rooms), generic (anything else).
- Keep the owner's original wording where it matters. Do not market it up.
- Reply with the save_profile tool only.`;

const SCHEMA = {
  type: 'object',
  properties: {
    business_name: { type: 'string' },
    vertical: { type: 'string', enum: ['trekking', 'education', 'hotel', 'generic'] },
    services: { type: 'string' },
    pricing: { type: 'string' },
    location: { type: 'string' },
    hours: { type: 'string' },
    payment: { type: 'string' },
    cancellation: { type: 'string' },
    brain_dump: { type: 'string' },
    whatsapp: { type: 'string' },
    missing: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
  },
  required: ['business_name', 'vertical', 'services', 'pricing', 'missing'],
};

const EXTRACT_TOOL = [{ name: 'save_profile', description: 'Return the extracted profile', input_schema: SCHEMA }];

const LIMITS = { business_name: 100, services: 3000, pricing: 3000, location: 300, hours: 300, payment: 500, cancellation: 1000, brain_dump: 5000, whatsapp: 40, summary: 200 };
const VERTICALS = new Set(['trekking', 'education', 'hotel', 'generic']);

export function sanitizeProfile(raw) {
  const out = {};
  for (const [k, n] of Object.entries(LIMITS)) {
    out[k] = typeof raw?.[k] === 'string' ? raw[k].trim().slice(0, n) : '';
  }
  out.vertical = VERTICALS.has(raw?.vertical) ? raw.vertical : 'generic';
  out.missing = Array.isArray(raw?.missing) ? raw.missing.filter((x) => typeof x === 'string').slice(0, 12) : [];
  return out;
}

export async function extractProfile(inputUrl) {
  const url = normalizeUrl(inputUrl);
  if (!url) throw Object.assign(new Error('That does not look like a website address'), { status: 400 });

  const home = await safeFetch(url);
  const pages = [{ url: home.finalUrl, html: home.html }];

  // Home pages rarely carry prices; follow the obvious money pages.
  const links = extractLinks(home.html, home.finalUrl);
  const fetched = await Promise.allSettled(links.slice(0, MAX_PAGES - 1).map((u) => safeFetch(u).then((r) => ({ url: r.finalUrl, html: r.html }))));
  for (const r of fetched) if (r.status === 'fulfilled') pages.push(r.value);

  const title = (home.html.match(/<title[^>]*>([\s\S]{0,200}?)<\/title>/i) || [])[1] || '';
  const desc = (home.html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,300})["']/i) || [])[1] || '';

  let corpus = '';
  for (const p of pages) {
    const text = htmlToText(p.html);
    if (!text) continue;
    const block = `\n\n=== PAGE: ${p.url} ===\n${text}`;
    if (corpus.length + block.length > MAX_TOTAL_CHARS) {
      corpus += block.slice(0, Math.max(0, MAX_TOTAL_CHARS - corpus.length));
      break;
    }
    corpus += block;
  }

  if (corpus.replace(/=== PAGE:[^=]+===/g, '').trim().length < 120) {
    throw Object.assign(new Error('We could not read enough text from that site. It may be image-based or blocking visitors.'), { status: 422 });
  }

  const r = await callClaude({
    system: SYSTEM,
    messages: [{
      role: 'user',
      content: `Website: ${home.finalUrl}\nTitle: ${decodeEntities(title).trim()}\nDescription: ${decodeEntities(desc).trim()}\n\n${corpus}`,
    }],
    tools: EXTRACT_TOOL,
    toolChoice: { type: 'tool', name: 'save_profile' },
    maxTokens: 2000,
    model: config.extractModel,
  });

  const use = (r.content || []).find((b) => b.type === 'tool_use' && b.name === 'save_profile');
  if (!use?.input) throw Object.assign(new Error('The model did not return a profile'), { status: 502 });

  const profile = sanitizeProfile(use.input);
  if (!profile.business_name) profile.business_name = decodeEntities(title).trim().slice(0, 100) || new URL(home.finalUrl).hostname.replace(/^www\./, '');

  return { profile, pages_read: pages.length, source_url: home.finalUrl };
}
