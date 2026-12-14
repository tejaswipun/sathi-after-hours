import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import chatRoutes from './routes/chat.js';
import onboardRoutes from './routes/onboard.js';
import ownerRoutes from './routes/owner.js';
import adminRoutes from './routes/admin.js';
import messengerRoutes from './routes/messenger.js';
import { startDigestJob } from './jobs/digest.js';
import { preflight, reportPreflight } from './preflight.js';

const app = express();
const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

app.set('trust proxy', 1); // Render sits behind a proxy
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});
// rawBody is kept for webhook signature checks (Messenger signs the exact bytes it sent)
app.use(express.json({
  limit: '20kb',
  verify: (req, res, buf) => { req.rawBody = buf; },
}));

// API: chat + branding are public & CORS-enabled (for the website widget); the rest is same-origin
app.use('/api', chatRoutes);
app.use('/api', onboardRoutes);
app.use('/api', ownerRoutes);
app.use('/api', adminRoutes);
app.use(messengerRoutes);
app.get('/api/test', (req, res) => res.json({ status: 'Sathi backend is running! 🙏' }));
// Render health check + a cold-start warning we can actually see in logs
app.get('/health', async (req, res) => {
  const p = config.preflightEnabled ? await preflight() : { anthropic: null, email: null };
  res.json({
    ok: true,
    uptime: Math.round(process.uptime()),
    model: config.model,
    anthropic: p.anthropic,
    email_alerts: p.email,
    sms: !!(config.smsToken && config.smsFrom),
    messenger: !!config.fbVerifyToken,
  });
});

// Pages (only /public is ever served)
const page = (file) => (req, res) => res.sendFile(path.join(pub, file));
const locked = (file) => (req, res) => { res.set('X-Frame-Options', 'DENY'); page(file)(req, res); };

// Landing page: the one page a stranger sees. Demo client id is injected server-side.
app.get('/', (req, res) => {
  let html = fs.readFileSync(path.join(pub, 'landing.html'), 'utf8');
  html = html.replace('{{DEMO_CLIENT_ID}}', config.demoClientId || '');
  res.type('html').send(html);
});
// Chat is deliberately frameable: the widget embeds it, and it is public branding only.
app.get('/chat/:clientId', (req, res) => { res.set('Content-Security-Policy', "frame-ancestors *"); page('chat.html')(req, res); });
app.get('/edit/:clientId', locked('edit.html'));
app.get('/onboarding', page('onboarding.html'));
app.get('/admin', locked('admin.html'));
app.use(express.static(pub, { index: false }));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'Bad request' });
  console.error('unhandled:', err.message);
  res.status(500).json({ error: 'Something went wrong' });
});

app.listen(config.port, () => {
  console.log(`🙏 Sathi running on :${config.port} (${config.baseUrl})`);
  if (config.enableDigest) startDigestJob();
  if (config.preflightEnabled) reportPreflight().catch((e) => console.error('preflight failed:', e.message));
});
