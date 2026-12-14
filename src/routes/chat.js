import { Router } from 'express';
import cors from 'cors';
import { getClient, isServiceable } from '../db.js';
import { handleMessage } from '../services/conversation.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = Router();

// Public endpoints only. Owner/admin routes are same-origin and must not answer a wildcard
// preflight from any site on the internet.
router.use(['/chat', '/client'], cors());

// Public branding for the chat header and the widget
router.get('/client/:clientId', rateLimit({ windowMs: 60_000, max: 60 }), async (req, res) => {
  const client = await getClient(req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  res.json({
    agencyName: client.business_name,
    assistantName: client.assistant_name,
    whatsapp: client.whatsapp || null,
  });
});

router.post('/chat/:clientId', rateLimit({ windowMs: 60_000, max: 20, message: 'Slow down a little 🙏' }), async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ error: 'Message cannot be empty' });
  if (message.length > 2000) return res.status(400).json({ error: 'Message too long' });

  const client = await getClient(req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  if (!isServiceable(client)) return res.status(403).json({ error: 'This assistant is currently paused. Please contact the team directly.' });

  try {
    const r = await handleMessage({ client, conversationId: req.body?.conversationId, message, channel: 'web' });
    res.json({ message: r.reply, reply: r.reply, conversationId: r.conversationId });
  } catch (e) {
    console.error(`chat error [${client.client_id}]:`, e.message);
    res.status(500).json({ error: 'Failed to get response from assistant' });
  }
});

export default router;
