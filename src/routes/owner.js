import { Router } from 'express';
import { supabase, getClient } from '../db.js';
import { sign, checkPin, hashPin, requireOwner } from '../auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();
const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const EDITABLE = { services: 3000, pricing: 3000, location: 300, hours: 300, payment: 500, cancellation: 1000, brain_dump: 5000, whatsapp: 40, alert_phone: 20, owner_email: 120, telegram_chat_id: 40 };

const view = (c) => ({
  client_id: c.client_id, business_name: c.business_name, whatsapp: c.whatsapp, active: c.active, plan: c.plan,
  services: c.services, pricing: c.pricing, location: c.location, hours: c.hours, payment: c.payment,
  cancellation: c.cancellation, brain_dump: c.brain_dump, owner_email: c.owner_email, telegram_chat_id: c.telegram_chat_id,
  alert_phone: c.alert_phone,
  trial_ends_at: c.trial_ends_at, next_payment_date: c.next_payment_date,
});

router.post('/owner/:clientId/login',
  rateLimit({ windowMs: 15 * 60_000, max: 8, key: (r) => `${r.ip}:${r.params.clientId}`, message: 'Too many attempts. Try again in 15 minutes.' }),
  async (req, res) => {
    const client = await getClient(req.params.clientId);
    const pin = s(req.body?.pin, 12);
    let ok = false;
    if (client && pin) {
      if (client.pin_hash) ok = await checkPin(pin, client.pin_hash);
      else if (client.pin && client.pin !== '******' && client.pin === pin) { // legacy plain PIN: upgrade to hash on first login
        ok = true;
        await supabase.from('clients').update({ pin_hash: await hashPin(pin), pin: '******' }).eq('client_id', client.client_id);
      }
    }
    if (!ok) return res.status(401).json({ success: false, error: 'Wrong PIN' });
    res.json({ success: true, token: sign({ role: 'owner', cid: client.client_id }, 12 * 3600), client: view(client) });
  });

router.get('/owner/:clientId/me', requireOwner, async (req, res) => {
  const c = await getClient(req.params.clientId);
  if (!c) return res.status(404).json({ error: 'Not found' });
  res.json({ client: view(c) });
});

router.post('/owner/:clientId/profile', requireOwner, async (req, res) => {
  const patch = {};
  for (const [k, n] of Object.entries(EDITABLE)) if (k in (req.body || {})) patch[k] = s(req.body[k], n);
  if (patch.owner_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.owner_email)) return res.status(400).json({ error: 'Invalid email' });
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to update' });
  const { error } = await supabase.from('clients').update(patch).eq('client_id', req.params.clientId);
  if (error) return res.status(500).json({ error: 'Could not save' });
  res.json({ success: true });
});

router.get('/owner/:clientId/leads', requireOwner, async (req, res) => {
  const { data } = await supabase.from('leads').select('*').eq('client_id', req.params.clientId).order('created_at', { ascending: false }).limit(100);
  res.json({ leads: data || [] });
});

router.post('/owner/:clientId/leads/:id/status', requireOwner, async (req, res) => {
  const status = req.body?.status;
  if (!['new', 'contacted', 'won', 'lost'].includes(status)) return res.status(400).json({ error: 'Bad status' });
  await supabase.from('leads').update({ status }).eq('id', Number(req.params.id)).eq('client_id', req.params.clientId);
  res.json({ success: true });
});

router.get('/owner/:clientId/unanswered', requireOwner, async (req, res) => {
  const { data } = await supabase.from('faq_answers').select('id,question,times_asked').eq('client_id', req.params.clientId).is('answer', null).order('times_asked', { ascending: false }).limit(50);
  res.json({ questions: data || [] });
});

router.post('/owner/:clientId/unanswered/:id/answer', requireOwner, async (req, res) => {
  const answer = s(req.body?.answer, 1000);
  if (!answer) return res.status(400).json({ error: 'Answer required' });
  await supabase.from('faq_answers').update({ answer, answered_at: new Date().toISOString() }).eq('id', Number(req.params.id)).eq('client_id', req.params.clientId);
  res.json({ success: true });
});

export default router;
