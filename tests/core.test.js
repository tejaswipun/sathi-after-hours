import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

Object.assign(process.env, {
  ANTHROPIC_API_KEY: 'x', SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_KEY: 'x',
  SESSION_SECRET: 'test-secret-test-secret', ADMIN_PASSWORD: 'pw-test',
  PREFLIGHT: 'false', ENABLE_DIGEST: 'false',
  FB_VERIFY_TOKEN: 'verify-me', FB_APP_SECRET: 'test-secret',
});
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { sign, verify, hashPin, checkPin, newPin, safeEqual } = await import('../src/auth.js');
const { buildSystem, buildSystemBlocks } = await import('../src/brain.js');
const { planOf, PLANS } = await import('../src/config.js');
const { usageCost } = await import('../src/llm.js');
const { normalizeUrl, isPrivateHost, htmlToText, extractLinks, sanitizeProfile } = await import('../src/services/extract.js');
const { normalizeNepaliPhone } = await import('../src/services/sms.js');
const { leadSms } = await import('../src/services/alerts.js');
const { validSignature } = await import('../src/routes/messenger.js');

test('signed tokens verify, tamper and expiry fail', () => {
  const t = sign({ role: 'owner', cid: 'a1' }, 60);
  assert.equal(verify(t).cid, 'a1');
  assert.equal(verify(t.slice(0, -2) + 'xx'), null);
  assert.equal(verify(sign({ role: 'admin' }, -5)), null);
  assert.equal(verify('garbage'), null);
});

test('pin hashing + 6-digit pins', async () => {
  const h = await hashPin('123456');
  assert.ok(await checkPin('123456', h));
  assert.ok(!(await checkPin('123457', h)));
  assert.match(newPin(), /^\d{6}$/);
  assert.ok(safeEqual('a', 'a') && !safeEqual('a', 'b'));
});

test('brain: profile filled, no leftover placeholders, injection not re-expanded', () => {
  const p = buildSystem({
    business_name: 'Himalayan Treks', assistant_name: 'Anjali', vertical: 'trekking', services: 'EBC',
    pricing: 'EBC — NPR 85,000 {{profile}} {{vertical_brain}}', brain_dump: 'Guide is Ram',
  }, [{ question: 'Manaslu permit?', answer: 'Team confirms' }]);
  assert.match(p, /Himalayan Treks/);
  assert.match(p, /NPR 85,000 \{\{profile\}\}/); // owner text stays literal
  assert.match(p, /Q: Manaslu permit\?/);
  assert.match(p, /Trekking and tour agency/);
  assert.ok(!/\{\{(assistant_name|business_name|learned_answers|today)\}\}/.test(p));
  assert.match(p, /You are an AI assistant/);
});

test('brain: system prompt is cacheable and unchanged as a string', () => {
  const client = { business_name: 'Himalayan Treks', assistant_name: 'Anjali', vertical: 'trekking', services: 'EBC' };
  const blocks = buildSystemBlocks(client, []);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'text');
  assert.deepEqual(blocks[0].cache_control, { type: 'ephemeral' });
  assert.equal(blocks[0].text, buildSystem(client, []));
});

test('plans: a plan always carries its own cap', () => {
  assert.equal(planOf('starter').cap, 1000);
  assert.equal(planOf('growth').cap, 3000);
  assert.equal(planOf('pro').cap, 3000);
  assert.equal(planOf('nonsense').cap, PLANS.growth.cap); // unknown plan never yields a free cap
});

test('cost: a reply is priced, and caching must lower it', () => {
  const plain = usageCost({ input_tokens: 8000, output_tokens: 400 });
  const cached = usageCost({ input_tokens: 1000, cache_read_input_tokens: 7000, output_tokens: 400 });
  assert.ok(plain > cached, 'cache read must be cheaper than raw input');
  assert.ok(Math.abs(plain - 0.01) < 0.001, `expected ~$0.010 per reply, got ${plain}`);
  assert.ok(cached < plain * 0.5, 'caching should at least halve the input cost');
});

test('extract: urls are normalised and private hosts are blocked', () => {
  assert.equal(normalizeUrl('himalayantreks.com'), 'https://himalayantreks.com/');
  assert.equal(normalizeUrl('http://example.com/a'), 'http://example.com/a');
  assert.equal(normalizeUrl('ftp://example.com'), null);
  assert.equal(normalizeUrl(''), null);
  for (const h of ['localhost', '127.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1', '169.254.169.254', '::1', 'foo.local']) {
    assert.equal(isPrivateHost(h), true, `${h} must be blocked`);
  }
  for (const h of ['himalayantreks.com', '8.8.8.8', '172.32.0.1']) {
    assert.equal(isPrivateHost(h), false, `${h} must be allowed`);
  }
});

test('extract: html becomes text, links stay on the same host', () => {
  const html = `<html><head><title>T</title><style>.a{color:red}</style></head>
    <body><nav>Home</nav><script>alert(1)</script><h1>Everest Base Camp</h1><p>From USD&nbsp;1,450</p>
    <a href="/treks/ebc">EBC</a><a href="https://other.com/trek">x</a><a href="/logo.png">img</a></body></html>`;
  const text = htmlToText(html);
  assert.ok(text.includes('Everest Base Camp'));
  assert.ok(text.includes('USD 1,450'));
  assert.ok(!text.includes('alert(1)'));
  assert.ok(!text.includes('color:red'));
  const links = extractLinks(html, 'https://site.com/');
  assert.deepEqual(links, ['https://site.com/treks/ebc']);
});

test('extract: profile is sanitised and unknown verticals fall back to generic', () => {
  const p = sanitizeProfile({ business_name: ' X ', vertical: 'spaceship', services: 'a'.repeat(9000), missing: ['pricing', 5] });
  assert.equal(p.business_name, 'X');
  assert.equal(p.vertical, 'generic');
  assert.equal(p.services.length, 3000);
  assert.deepEqual(p.missing, ['pricing']);
  assert.equal(sanitizeProfile({}).vertical, 'generic');
});

test('sms: phone formats normalise to 10 digits; the alert fits one segment', () => {
  for (const n of ['9801234567', '09801234567', '+9779801234567', '9779801234567', '980-123-4567']) {
    assert.equal(normalizeNepaliPhone(n), '9801234567', `${n} should normalise`);
  }
  assert.equal(normalizeNepaliPhone('12345'), null);
  assert.equal(normalizeNepaliPhone(''), null);
  const msg = leadSms({ business_name: 'Himalayan Treks' }, {
    name: 'Anna Schmidt', phone: '+49 151 12345678', service: 'Everest Base Camp 14 days', preferred_dates: '12 March',
  });
  assert.ok(msg.length <= 160, `sms too long: ${msg.length}`);
  assert.ok(msg.includes('Anna Schmidt'));
  assert.ok(msg.includes('wa.me/4915112345678'));
});

test('messenger: webhook signature must match the raw body', () => {
  const raw = Buffer.from('{"object":"page"}');
  const sig = 'sha256=' + crypto.createHmac('sha256', 'test-secret').update(raw).digest('hex');
  assert.equal(validSignature(raw, sig), true);
  assert.equal(validSignature(raw, sig.replace(/.$/, '0')), false);
  assert.equal(validSignature(raw, ''), false);
  assert.equal(validSignature(raw, 'sha256=deadbeef'), false);
});

test('server: auth walls, validation, static safety', async () => {
  const port = 3999;
  const srv = spawn(process.execPath, ['src/server.js'], { cwd: root, env: { ...process.env, PORT: String(port) } });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
  const base = `http://127.0.0.1:${port}`;
  const j = (u, o) => fetch(base + u, o).then(async (r) => ({ s: r.status, b: await r.text() }));
  try {
    assert.equal((await j('/api/test')).s, 200);
    assert.equal((await j('/health')).s, 200);
    assert.equal((await j('/widget.js')).s, 200);
    // landing page is the public front door
    const landing = await j('/');
    assert.equal(landing.s, 200);
    assert.ok(landing.b.includes('after-hours'), 'landing page carries the repositioned category');
    // messenger webhook: handshake + signature gate
    assert.equal((await j('/webhook/messenger?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=x')).s, 403);
    const hs = await j('/webhook/messenger?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=abc123');
    assert.equal(hs.s, 200);
    assert.equal(hs.b, 'abc123');
    const unsigned = await fetch(`${base}/webhook/messenger`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"object":"page"}' });
    assert.equal(unsigned.status, 403);
    assert.equal((await j('/api/admin/clients')).s, 401);
    assert.equal((await j('/api/admin/paid/abc', { method: 'POST' })).s, 401);
    assert.equal((await j('/api/admin/plan/abc', { method: 'POST' })).s, 401);
    assert.equal((await j('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"nope"}' })).s, 401);
    const ok = await j('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"pw-test"}' });
    assert.equal(ok.s, 200);
    assert.equal((await j('/api/owner/abc/me')).s, 401);
    assert.equal((await j('/api/chat/abc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"message":""}' })).s, 400);
    assert.equal((await j('/api/onboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"business_name":"x"}' })).s, 400);
    for (const f of ['/server.js.js', '/.env', '/src/config.js', '/package.json', '/brains/core.md', '/db/schema.sql', '/CLAUDE.md']) {
      const r = await j(f);
      assert.ok(!(r.s === 200 && !r.b.includes('<!DOCTYPE')) , `${f} must not be served`);
      assert.notEqual(r.s, 200, `${f} must not be served`);
    }
    for (const f of ['/chat/abc', '/edit/abc', '/onboarding', '/admin']) assert.equal((await j(f)).s, 200);
    // rate limit: admin login capped at 8 per 15 min per IP
    let last; for (let i = 0; i < 10; i++) last = await j('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"bad"}' });
    assert.equal(last.s, 429);
  } finally { srv.kill(); }
});
