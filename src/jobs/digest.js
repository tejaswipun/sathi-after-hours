import { supabase } from '../db.js';
import { config } from '../config.js';
import { sendEmail } from '../services/alerts.js';

// 08:00 Asia/Kathmandu (UTC+5:45, no DST) — the one thing that makes the owner open Sathi daily.
// Runs on the single Render instance; guarded by a per-day flag so a restart cannot double-send.
const NPT_OFFSET_MIN = 5 * 60 + 45;

function nptNow() {
  const d = new Date(Date.now() + NPT_OFFSET_MIN * 60_000);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes(), day: d.toISOString().slice(0, 10) };
}

function sinceIso(hours) {
  return new Date(Date.now() - hours * 3600_000).toISOString();
}

async function digestFor(client) {
  if (!client.owner_email) return false;
  const since = sinceIso(24);

  const [{ data: convs }, { data: leads }, { data: pending }] = await Promise.all([
    supabase.from('conversations').select('id').eq('client_id', client.client_id).gte('last_message_at', since),
    supabase.from('leads').select('name,phone,email,service,preferred_dates').eq('client_id', client.client_id).gte('created_at', since),
    supabase.from('faq_answers').select('id', { count: 'exact', head: true }).eq('client_id', client.client_id).is('answer', null),
  ]);

  const chats = (convs || []).length;
  const newLeads = leads || [];
  if (!chats && !newLeads.length) return false; // silence beats noise; no activity, no email

  const lines = [`Good morning — yesterday at ${client.business_name}`, ''];
  lines.push(`Conversations: ${chats}`);
  lines.push(`New leads: ${newLeads.length}`);
  if (newLeads.length) {
    lines.push('');
    for (const l of newLeads) {
      const bits = [l.service, l.preferred_dates].filter(Boolean).join(' · ');
      lines.push(`• ${l.name || 'Customer'}${l.phone ? ` — ${l.phone}` : ''}${l.email ? ` — ${l.email}` : ''}${bits ? ` — ${bits}` : ''}`);
    }
  }
  const waiting = pending?.length || 0;
  if (waiting) lines.push('', `${waiting} question${waiting === 1 ? '' : 's'} still waiting for your answer — open your dashboard to answer once and Sathi remembers forever.`);
  lines.push('', `Open: ${config.baseUrl}/edit/${client.client_id}`);

  try {
    return await sendEmail([client.owner_email], `Sathi daily: ${newLeads.length} new lead${newLeads.length === 1 ? '' : 's'}, ${chats} chat${chats === 1 ? '' : 's'}`, lines.join('\n'));
  } catch (e) {
    console.error(`digest failed [${client.client_id}]:`, e.message);
    return false;
  }
}

async function runDigest() {
  const { data: clients } = await supabase.from('clients').select('client_id,business_name,owner_email,active').eq('active', true);
  let sent = 0;
  for (const c of clients || []) {
    if (await digestFor(c)) sent++;
  }
  console.log(`digest: sent ${sent} of ${(clients || []).length}`);
}

export function startDigestJob() {
  let lastRun = null;
  const tick = async () => {
    const now = nptNow();
    if (now.hour !== config.digestHourNpt || now.minute !== 0 || lastRun === now.day) return;
    lastRun = now.day;
    try { await runDigest(); } catch (e) { console.error('digest job error:', e.message); }
  };
  const timer = setInterval(tick, 60_000);
  timer.unref();
  console.log(`digest job armed for ${config.digestHourNpt}:00 NPT`);
  return timer;
}

export { runDigest };
