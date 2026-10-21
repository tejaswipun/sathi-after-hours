import { Router } from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import { supabase, getClient, monthStartIso, isServiceable } from '../db.js';
import { buildSystem, tools } from '../brain.js';
import { callClaude } from '../llm.js';
import { alertLead } from '../services/alerts.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALLBACK = 'Maaf garnu hajur, kehi problem aayo. Pheri try garnus. 🙏';

const str = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const tidy = (t) => t.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();

router.use(cors());

// Public branding for the chat header
router.get('/client/:clientId', rateLimit({ windowMs: 60_000, max: 60 }), async (req, res) => {
  const client = await getClient(req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  res.json({ agencyName: client.business_name, assistantName: client.assistant_name });
});

router.post('/chat/:clientId', rateLimit({ windowMs: 60_000, max: 20, message: 'Slow down a little 🙏' }), async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ error: 'Message cannot be empty' });
  if (message.length > 2000) return res.status(400).json({ error: 'Message too long' });

  const client = await getClient(req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  if (!isServiceable(client)) return res.status(403).json({ error: 'This assistant is currently paused. Please contact the team directly.' });

  try {
    // monthly reply cap
    const cap = client.monthly_reply_cap || 1000;
    const { count } = await supabase.from('messages').select('id', { count: 'exact', head: true })
      .eq('client_id', client.client_id).eq('role', 'assistant').gte('created_at', monthStartIso());
    if ((count || 0) >= cap) {
      return res.json({ message: `Thank you for writing! Our team will reply personally${client.whatsapp ? ` — you can also message us on ${client.whatsapp}` : ''}. 🙏` });
    }

    // conversation
    let convId = typeof req.body.conversationId === 'string' && UUID.test(req.body.conversationId) ? req.body.conversationId : null;
    if (convId) {
      const { data } = await supabase.from('conversations').select('id').eq('id', convId).eq('client_id', client.client_id).maybeSingle();
      if (!data) convId = null;
    }
    if (!convId) {
      convId = crypto.randomUUID();
      const { error } = await supabase.from('conversations').insert({ id: convId, client_id: client.client_id, channel: 'web' });
      if (error) throw error;
    }

    // history (last 20 turns) + learned answers
    const [{ data: hist }, { data: learned }] = await Promise.all([
      supabase.from('messages').select('role,content').eq('conversation_id', convId).order('created_at', { ascending: false }).limit(20),
      supabase.from('faq_answers').select('question,answer').eq('client_id', client.client_id).not('answer', 'is', null).limit(60),
    ]);
    let history = (hist || []).reverse();
    while (history.length && history[0].role !== 'user') history.shift();

    const system = buildSystem(client, learned || []);
    const msgs = [...history.map((m) => ({ role: m.role, content: m.content })), { role: 'user', content: message }];
    const transcript = [...history, { role: 'user', content: message }];

    const runTool = async (u) => {
      if (u.name === 'save_lead') return saveLead(client, convId, u.input || {}, transcript);
      if (u.name === 'flag_unanswered') return flagUnanswered(client, u.input || {});
      return 'Unknown tool';
    };

    let finalText = '';
    let inTok = 0, outTok = 0;
    for (let i = 0; i < 3; i++) {
      const r = await callClaude({ system, messages: msgs, tools });
      inTok += r.usage?.input_tokens || 0;
      outTok += r.usage?.output_tokens || 0;
      const text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      const uses = r.content.filter((b) => b.type === 'tool_use');
      if (text) finalText = text;
      if (!uses.length || r.stop_reason !== 'tool_use') break;
      msgs.push({ role: 'assistant', content: r.content });
      const results = [];
      for (const u of uses) results.push({ type: 'tool_result', tool_use_id: u.id, content: await runTool(u) });
      msgs.push({ role: 'user', content: results });
    }
    finalText = tidy(finalText) || FALLBACK;

    await supabase.from('messages').insert([
      { conversation_id: convId, client_id: client.client_id, role: 'user', content: message },
      { conversation_id: convId, client_id: client.client_id, role: 'assistant', content: finalText, input_tokens: inTok, output_tokens: outTok },
    ]);
    await supabase.from('conversations').update({ last_message_at: new Date().toISOString() }).eq('id', convId);

    res.json({ message: finalText, reply: finalText, conversationId: convId });
  } catch (e) {
    console.error(`chat error [${client.client_id}]:`, e.message);
    res.status(500).json({ error: 'Failed to get response from assistant' });
  }
});

async function saveLead(client, convId, input, transcript) {
  const row = {
    name: str(input.name, 100), phone: str(input.phone, 40), email: str(input.email, 120), country: str(input.country, 60),
    service: str(input.service, 200), preferred_dates: str(input.preferred_dates, 120), group_size: str(input.group_size, 40), notes: str(input.notes, 500),
  };
  if (!row.phone && !row.email) return 'Not saved yet: ask the customer for a phone/WhatsApp number or email first.';

  const { data: existing } = await supabase.from('leads').select('id').eq('conversation_id', convId).maybeSingle();
  if (existing) {
    const patch = Object.fromEntries(Object.entries(row).filter(([, v]) => v));
    await supabase.from('leads').update(patch).eq('id', existing.id);
    return 'Lead updated. Thank the customer; the team already has their details.';
  }
  const { data: lead, error } = await supabase.from('leads').insert({ client_id: client.client_id, conversation_id: convId, ...row }).select().single();
  if (error) { console.error('save lead error:', error.message); return 'Could not save right now. Tell the customer to message the team directly.'; }
  alertLead(client, lead, transcript).catch((e) => console.error('alert error:', e.message));
  return 'Lead saved and team notified. Thank the customer and say the team will contact them shortly.';
}

async function flagUnanswered(client, input) {
  const q = str(input.question, 300);
  if (!q) return 'No question given.';
  const { data: ex } = await supabase.from('faq_answers').select('id,times_asked').eq('client_id', client.client_id).is('answer', null).ilike('question', q).maybeSingle();
  if (ex) await supabase.from('faq_answers').update({ times_asked: ex.times_asked + 1 }).eq('id', ex.id);
  else await supabase.from('faq_answers').insert({ client_id: client.client_id, question: q });
  return 'Question recorded for the owner. Now politely collect the customer contact details.';
}

export default router;
