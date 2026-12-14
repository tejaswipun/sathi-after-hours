import { config } from '../config.js';
import { supabase } from '../db.js';
import { sendSms } from './sms.js';

export async function sendEmail(to, subject, text) {
  if (!config.resendKey || !config.alertFrom || !to.length) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: config.alertFrom, to, subject, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return true;
}

async function sendTelegram(chatId, text) {
  if (!config.telegramToken || !chatId) return false;
  const res = await fetch(`https://api.telegram.org/bot${config.telegramToken}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}`);
  return true;
}

// One-line SMS that fits a single segment (ASCII only — Nepali script doubles the cost).
export function leadSms(client, lead) {
  const bits = [lead.name, lead.phone, lead.service, lead.preferred_dates].filter(Boolean).join(', ');
  const wa = lead.phone ? ` Reply: wa.me/${lead.phone.replace(/[^\d]/g, '')}` : '';
  const text = `Sathi: New enquiry - ${bits}.${wa}`;
  return text.length > 160 ? text.slice(0, 157) + '...' : text;
}

// Sends the lead to the owner (email / SMS / Telegram) and a copy to the Sathi admin. Never throws.
export async function alertLead(client, lead, transcript) {
  const lines = [
    `New enquiry for ${client.business_name}`,
    '',
    `Name: ${lead.name || '-'}`,
    `Phone/WhatsApp: ${lead.phone || '-'}`,
    `Email: ${lead.email || '-'}`,
    `Country: ${lead.country || '-'}`,
    `Interested in: ${lead.service || '-'}`,
    `Dates: ${lead.preferred_dates || '-'}`,
    `Group size: ${lead.group_size || '-'}`,
    `Notes: ${lead.notes || '-'}`,
  ];
  if (lead.phone) lines.push('', `Reply on WhatsApp: https://wa.me/${lead.phone.replace(/[^\d]/g, '')}`);
  lines.push('', '--- Chat ---', ...transcript.slice(-12).map((m) => `${m.role === 'user' ? 'Customer' : 'Assistant'}: ${m.content}`));
  const text = lines.join('\n');
  const subject = `New enquiry: ${lead.name || 'Customer'} - ${client.business_name}`;

  let sent = false;
  const emails = [client.owner_email, config.adminAlertEmail].filter(Boolean);
  try { sent = (await sendEmail([...new Set(emails)], subject, text)) || sent; } catch (e) { console.error('email alert failed:', e.message); }
  if (client.alert_channel === 'telegram' || client.telegram_chat_id) {
    try { sent = (await sendTelegram(client.telegram_chat_id, text.slice(0, 3900))) || sent; } catch (e) { console.error('telegram alert failed:', e.message); }
  }
  // The owner's phone is the channel that matters in Nepal: no app, no internet, arrives in seconds.
  const phone = client.alert_phone || client.whatsapp;
  if (phone) {
    try { sent = (await sendSms(phone, leadSms(client, lead))) || sent; } catch (e) { console.error('sms alert failed:', e.message); }
  }
  if (!sent) console.warn(`⚠️ Lead ${lead.id} for ${client.client_id} saved but no alert channel is configured`);
  else await supabase.from('leads').update({ alerted_at: new Date().toISOString() }).eq('id', lead.id);
  return sent;
}
