import { config } from '../config.js';

// Nepal SMS gateway (Sparrow SMS v2: form-encoded POST, 10-digit local numbers).
// SMS is the bridge that actually reaches a Nepali owner in seconds without WhatsApp Business API.

export function smsConfigured() {
  return !!(config.smsToken && config.smsFrom);
}

// Accepts 98xxxxxxxx, 098xxxxxxxx, +97798xxxxxxxx or 97798xxxxxxxx. Returns 10 digits or null.
export function normalizeNepaliPhone(input) {
  let d = String(input || '').replace(/[^\d]/g, '');
  if (d.startsWith('977') && d.length === 13) d = d.slice(3);
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  return /^9\d{9}$/.test(d) ? d : null;
}

export async function sendSms(to, text) {
  if (!smsConfigured()) return false;
  const digits = normalizeNepaliPhone(to);
  if (!digits) return false;
  const body = new URLSearchParams({
    token: config.smsToken,
    from: config.smsFrom,
    to: digits,
    text: String(text || '').slice(0, 320),
  });
  const res = await fetch(config.smsApiUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`SMS ${res.status}: ${raw.slice(0, 160)}`);
  let data = null;
  try { data = JSON.parse(raw); } catch { /* gateway sometimes returns plain text */ }
  if (data && data.response_code && data.response_code !== 200) throw new Error(`SMS rejected ${data.response_code}: ${data.response}`);
  return true;
}
