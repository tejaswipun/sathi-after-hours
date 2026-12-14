import { Router } from 'express';
import crypto from 'node:crypto';
import { supabase, isServiceable } from '../db.js';
import { handleMessage } from '../services/conversation.js';
import { config } from '../config.js';

// Facebook Messenger webhook. One Sathi app, many client Pages: each Page stores its own page id
// and token on the client row, so an inbound event resolves to exactly one client.

const router = Router();

// Handshake when you save the webhook URL in the Meta app console.
router.get('/webhook/messenger', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && config.fbVerifyToken && token === config.fbVerifyToken) {
    return res.status(200).send(String(challenge || ''));
  }
  res.sendStatus(403);
});

// Meta signs every POST with the app secret over the raw body.
export function validSignature(rawBody, header) {
  if (!config.fbAppSecret || !header || !rawBody) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', config.fbAppSecret).update(rawBody).digest('hex');
  const a = Buffer.from(String(header));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function sendMessenger(psid, token, text) {
  const url = `https://graph.facebook.com/${config.fbGraphVersion}/me/messages?access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ recipient: { id: psid }, messaging_type: 'RESPONSE', message: { text: String(text).slice(0, 2000) } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Messenger send ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function findOrCreateConversation(client, psid) {
  const { data } = await supabase.from('conversations').select('id')
    .eq('client_id', client.client_id).eq('channel', 'messenger').eq('visitor_id', psid).maybeSingle();
  return data?.id || null; // handleMessage creates one when null
}

async function processEvent(pageId, event) {
  const msg = event.message;
  if (!msg || msg.is_echo || typeof msg.text !== 'string' || !msg.text.trim()) return;
  const psid = event.sender?.id;
  if (!psid) return;

  const { data: client } = await supabase.from('clients').select('*').eq('messenger_page_id', pageId).maybeSingle();
  if (!client) { console.warn(`messenger: no client for page ${pageId}`); return; }
  if (!isServiceable(client)) return;
  if (!client.messenger_page_token) { console.warn(`messenger: client ${client.client_id} has no page token`); return; }

  const conversationId = await findOrCreateConversation(client, psid);
  const r = await handleMessage({ client, conversationId, message: msg.text.trim().slice(0, 2000), channel: 'messenger', visitorId: psid });
  await sendMessenger(psid, client.messenger_page_token, r.reply);
}

router.post('/webhook/messenger', async (req, res) => {
  if (!validSignature(req.rawBody, req.get('x-hub-signature-256'))) return res.sendStatus(403);
  const body = req.body;
  if (body?.object !== 'page') return res.sendStatus(404);

  res.sendStatus(200); // Meta needs a fast 200; do the slow work after
  for (const entry of body.entry || []) {
    for (const event of entry.messaging || []) {
      processEvent(entry.id, event).catch((e) => console.error('messenger event error:', e.message));
    }
  }
});

export default router;
