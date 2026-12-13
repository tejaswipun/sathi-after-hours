import { config } from './config.js';

// Two external services can be dead while the server still says "running" — an expired
// Anthropic key and a missing mail provider. Both used to fail silently: the bot returned a
// polite apology and nobody noticed. This checks them at boot and exposes the result on /health.
let last = { at: 0, anthropic: null, email: null };

async function checkAnthropic() {
  try {
    // /v1/models validates the key and costs nothing (no tokens are billed)
    const res = await fetch('https://api.anthropic.com/v1/models?limit=1', {
      headers: { 'x-api-key': config.anthropicKey, 'anthropic-version': '2023-06-01' },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true };
    const body = await res.text();
    return { ok: false, status: res.status, detail: body.slice(0, 160) };
  } catch (e) {
    return { ok: false, status: 0, detail: e.message };
  }
}

function checkEmail() {
  if (!config.resendKey || !config.alertFrom) {
    return { ok: false, detail: 'RESEND_API_KEY / LEAD_ALERT_FROM_EMAIL not set — leads are saved but nobody is emailed' };
  }
  return { ok: true };
}

export async function preflight({ force = false } = {}) {
  if (!force && last.anthropic && Date.now() - last.at < 60_000) return last;
  last = { at: Date.now(), anthropic: await checkAnthropic(), email: checkEmail() };
  return last;
}

export async function reportPreflight() {
  const r = await preflight({ force: true });
  if (r.anthropic.ok) console.log('✅ Anthropic key valid');
  else console.error(`❌ Anthropic key REJECTED (${r.anthropic.status}). Every chat will fail. ${r.anthropic.detail}`);
  if (r.email.ok) console.log('✅ Email alerts configured');
  else console.error(`❌ Email alerts OFF. ${r.email.detail}`);
  return r;
}
