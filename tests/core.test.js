import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

Object.assign(process.env, {
  ANTHROPIC_API_KEY: 'x', SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_KEY: 'x',
  SESSION_SECRET: 'test-secret-test-secret', ADMIN_PASSWORD: 'pw-test',
});
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { sign, verify, hashPin, checkPin, newPin, safeEqual } = await import('../src/auth.js');
const { buildSystem } = await import('../src/brain.js');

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

test('server: auth walls, validation, static safety', async () => {
  const port = 3999;
  const srv = spawn(process.execPath, ['src/server.js'], { cwd: root, env: { ...process.env, PORT: String(port) } });
  await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
  const base = `http://127.0.0.1:${port}`;
  const j = (u, o) => fetch(base + u, o).then(async (r) => ({ s: r.status, b: await r.text() }));
  try {
    assert.equal((await j('/api/test')).s, 200);
    assert.equal((await j('/api/admin/clients')).s, 401);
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
