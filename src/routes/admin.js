import { Router } from 'express';
import { supabase, monthStartIso } from '../db.js';
import { config, planOf, PLANS } from '../config.js';
import { sign, safeEqual, requireAdmin, hashPin, newPin } from '../auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();

router.post('/admin/login', rateLimit({ windowMs: 15 * 60_000, max: 8, message: 'Too many attempts. Try again later.' }), (req, res) => {
  if (typeof req.body?.password !== 'string' || !safeEqual(req.body.password, config.adminPassword)) return res.status(401).json({ error: 'Wrong password' });
  res.json({ success: true, token: sign({ role: 'admin' }, 8 * 3600) });
});

router.use('/admin', requireAdmin);

router.get('/admin/plans', (req, res) => res.json({ plans: PLANS }));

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

// Change plan. The cap always follows the plan — a plan is never sold with another plan's cap.
router.post('/admin/plan/:clientId', async (req, res) => {
  const plan = String(req.body?.plan || '').toLowerCase();
  if (!PLANS[plan]) return res.status(400).json({ error: 'Unknown plan' });
  const { error } = await supabase.from('clients').update({ plan, monthly_reply_cap: PLANS[plan].cap }).eq('client_id', req.params.clientId);
  if (error) return res.status(500).json({ error: 'Failed' });
  res.json({ success: true, plan, monthly_reply_cap: PLANS[plan].cap });
});

// Mark a month paid: extends next_payment_date by `days` (default 30), activates, and syncs the cap
// to the client's plan. An explicit `cap` is only honoured as an override, and only when higher
// than the plan's cap (never silently downgrade a paying client).
router.post('/admin/paid/:clientId', async (req, res) => {
  const { data: c } = await supabase.from('clients').select('client_id,plan,next_payment_date').eq('client_id', req.params.clientId).maybeSingle();
  if (!c) return res.status(404).json({ error: 'Not found' });
  const days = Math.min(Math.max(Number(req.body?.days) || 30, 1), 366);
  const today = new Date().toISOString().slice(0, 10);
  const startStr = c.next_payment_date && String(c.next_payment_date).slice(0, 10) > today ? String(c.next_payment_date).slice(0, 10) : today;
  const end = new Date(new Date(startStr).getTime() + days * 86400_000).toISOString().slice(0, 10);
  const amount = Number(req.body?.amount) || 0;
  const currency = ['NPR', 'USD'].includes(req.body?.currency) ? req.body.currency : 'NPR';
  const method = ['fonepay', 'esewa', 'khalti', 'payoneer', 'bank', 'other'].includes(req.body?.method) ? req.body.method : 'other';

  const plan = PLANS[String(req.body?.plan || c.plan).toLowerCase()] ? String(req.body?.plan || c.plan).toLowerCase() : 'growth';
  const planCap = planOf(plan).cap;
  const override = Number(req.body?.cap) || 0;
  const cap = override > planCap ? override : planCap;

  await supabase.from('clients').update({ active: true, plan, next_payment_date: end, monthly_reply_cap: cap }).eq('client_id', c.client_id);
  await supabase.from('payments').insert({ client_id: c.client_id, amount, currency, method, period_start: startStr, period_end: end });
  res.json({ success: true, next_payment_date: end, plan, monthly_reply_cap: cap });
});

// Replies used and money spent this month — the number that tells us whether a client is profitable.
router.get('/admin/usage/:clientId', async (req, res) => {
  const { data } = await supabase.from('messages')
    .select('input_tokens,output_tokens,cost_usd')
    .eq('client_id', req.params.clientId).eq('role', 'assistant').gte('created_at', monthStartIso());
  const rows = data || [];
  const replies = rows.length;
  const cost = rows.reduce((s, r) => s + (Number(r.cost_usd) || 0), 0);
  const { data: client } = await supabase.from('clients').select('plan,monthly_reply_cap').eq('client_id', req.params.clientId).maybeSingle();
  const price = planOf(client?.plan).price;
  res.json({
    replies, cap: client?.monthly_reply_cap || 0, plan: client?.plan || null,
    cost_usd: Number(cost.toFixed(4)), price_npr: price,
    gross_margin_pct: price ? Number((100 * (1 - (cost * 148) / price)).toFixed(1)) : null,
  });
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
