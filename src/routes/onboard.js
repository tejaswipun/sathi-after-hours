import { Router } from 'express';
import crypto from 'node:crypto';
import { supabase } from '../db.js';
import { config, PLANS } from '../config.js';
import { hashPin, newPin } from '../auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { extractProfile } from '../services/extract.js';

const router = Router();
const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const VERTICALS = ['trekking', 'education', 'hotel', 'generic'];

// Paste a website, get a draft profile back. Nothing is written to the database here — the owner
// reviews the draft first. Capped hard: each call costs a model request and a few page fetches.
router.post('/onboard/extract', rateLimit({ windowMs: 60 * 60_000, max: 6, message: 'Too many website lookups from this network. Please try later.' }), async (req, res) => {
  try {
    const result = await extractProfile(req.body?.url);
    res.json({ success: true, ...result });
  } catch (e) {
    if (e.status && e.status < 500) return res.status(e.status).json({ error: e.message });
    console.error('extract error:', e.message);
    res.status(502).json({ error: 'We could not read that website right now. You can still fill the form below.' });
  }
});

router.post('/onboard', rateLimit({ windowMs: 60 * 60_000, max: 5, message: 'Too many signups from this network. Please try later.' }), async (req, res) => {
  try {
    const b = req.body || {};
    const business_name = s(b.business_name, 100);
    const owner_name = s(b.owner_name, 100);
    const owner_email = s(b.owner_email, 120).toLowerCase();
    if (!business_name || !owner_name) return res.status(400).json({ error: 'Business name and owner name are required' });
    if (!EMAIL.test(owner_email)) return res.status(400).json({ error: 'A valid email is required for lead alerts' });

    const slug = business_name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'client';
    const client_id = `${slug}${crypto.randomBytes(3).toString('hex')}`;
    const pin = newPin();
    const trialEnds = new Date(Date.now() + config.trialDays * 86400_000).toISOString();

    const { error } = await supabase.from('clients').insert({
      client_id, link_name: client_id,
      business_name, owner_name, owner_email,
      assistant_name: s(b.assistant_name, 40) || 'Sathi',
      whatsapp: s(b.whatsapp, 40),
      services: s(b.services, 3000), pricing: s(b.pricing, 3000), location: s(b.location, 300),
      hours: s(b.hours, 300), payment: s(b.payment, 500), cancellation: s(b.cancellation, 1000), brain_dump: s(b.brain_dump, 5000),
      plan: ['starter', 'growth', 'pro'].includes(b.plan) ? b.plan : 'growth',
      vertical: VERTICALS.includes(b.vertical) ? b.vertical : 'generic',
      website_url: s(b.website_url, 300) || null,
      pin: '******', pin_hash: await hashPin(pin), // legacy `pin` column holds a placeholder only
      active: true, trial_ends_at: trialEnds, monthly_reply_cap: PLANS.trial.cap,
    });
    if (error) throw error;

    res.json({ success: true, link_name: client_id, client_id, pin, chat_url: `${config.baseUrl}/chat/${client_id}`, edit_url: `${config.baseUrl}/edit/${client_id}` });
  } catch (e) {
    console.error('onboard error:', e.message);
    res.status(500).json({ error: 'Could not create your assistant. Please try again.' });
  }
});

// "Forgot PIN" request, shown in the admin page
router.post('/recovery', rateLimit({ windowMs: 60 * 60_000, max: 5 }), async (req, res) => {
  const phone = s(req.body?.phone_number, 40);
  if (!phone) return res.status(400).json({ error: 'Phone number required' });
  await supabase.from('recovery_requests').insert({ phone_number: phone });
  res.json({ success: true });
});

export default router;
