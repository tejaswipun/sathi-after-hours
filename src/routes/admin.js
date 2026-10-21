import { Router } from 'express';
import { supabase } from '../db.js';
import { config } from '../config.js';
import { sign, safeEqual, requireAdmin, hashPin, newPin } from '../auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();

router.post('/admin/login', rateLimit({ windowMs: 15 * 60_000, max: 8, message: 'Too many attempts. Try again later.' }), (req, res) => {
  if (typeof req.body?.password !== 'string' || !safeEqual(req.body.password, config.adminPassword)) return res.status(401).json({ error: 'Wrong password' });
  res.json({ success: true, token: sign({ role: 'admin' }, 8 * 3600) });
});

router.use('/admin', requireAdmin);

router.get('/admin/clients', async (req, res) => {
  const { data, error } = await supabase.from('clients')
    .select('client_id,business_name,owner_name,owner_email,whatsapp,assistant_name,plan,active,next_payment_date,trial_ends_at,monthly_reply_cap,created_at')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Could not load clients' });
  res.json({ clients: data || [] });
});

router.post('/admin/toggle/:clientId', async (req, res) => {
  const { error } = await supabase.from('clients').update({ active: !!req.body?.active }).eq('client_id', req.params.clientId);
  if (error) return res.status(500).json({ error: 'Failed' });
  res.json({ success: true });
});

// Mark a month paid: extends next_payment_date by 30 days (or `days`) and activates the client
router.post('/admin/paid/:clientId', async (req, res) => {
  const { data: c } = await supabase.from('clients').select('client_id,next_payment_date').eq('client_id', req.params.clientId).maybeSingle();
  if (!c) return res.status(404).json({ error: 'Not found' });
  const days = Math.min(Math.max(Number(req.body?.days) || 30, 1), 366);
  const today = new Date().toISOString().slice(0, 10);
  const startStr = c.next_payment_date && String(c.next_payment_date).slice(0, 10) > today ? String(c.next_payment_date).slice(0, 10) : today;
  const end = new Date(new Date(startStr).getTime() + days * 86400_000).toISOString().slice(0, 10);
  const amount = Number(req.body?.amount) || 0;
  const currency = ['NPR', 'USD'].includes(req.body?.currency) ? req.body.currency : 'NPR';
  const method = ['fonepay', 'esewa', 'khalti', 'payoneer', 'bank', 'other'].includes(req.body?.method) ? req.body.method : 'other';
  await supabase.from('clients').update({ active: true, next_payment_date: end, monthly_reply_cap: Number(req.body?.cap) || config.defaultReplyCap }).eq('client_id', c.client_id);
  await supabase.from('payments').insert({ client_id: c.client_id, amount, currency, method, period_start: startStr, period_end: end });
  res.json({ success: true, next_payment_date: end });
});

// New PIN, shown once
router.post('/admin/reset-pin/:clientId', async (req, res) => {
  const pin = newPin();
  const { error } = await supabase.from('clients').update({ pin_hash: await hashPin(pin), pin: '******' }).eq('client_id', req.params.clientId);
  if (error) return res.status(500).json({ error: 'Failed' });
  res.json({ success: true, pin });
});

router.get('/admin/recovery', async (req, res) => {
  const { data } = await supabase.from('recovery_requests').select('*').eq('resolved', false).order('created_at', { ascending: false });
  res.json({ requests: data || [] });
});

router.post('/admin/recovery/:id/resolve', async (req, res) => {
  await supabase.from('recovery_requests').update({ resolved: true }).eq('id', Number(req.params.id));
  res.json({ success: true });
});

export default router;
