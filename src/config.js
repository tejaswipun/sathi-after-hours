import 'dotenv/config';

const required = ['ANTHROPIC_API_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'SESSION_SECRET', 'ADMIN_PASSWORD'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`❌ Missing environment variables: ${missing.join(', ')}. See .env.example`);
  process.exit(1);
}

// Single source of truth for what each plan sells. Reply cap and channel access live here,
// not in an admin request body, so a plan can never be sold with the wrong cap.
export const PLANS = {
  trial: { price: 0, cap: 300, channels: ['web'] },
  starter: { price: 2500, cap: 1000, channels: ['web'] },
  growth: { price: 5000, cap: 3000, channels: ['web', 'messenger', 'instagram'] },
  pro: { price: 9000, cap: 3000, channels: ['web', 'messenger', 'instagram', 'whatsapp'] },
};

export const planOf = (p) => PLANS[String(p || '').toLowerCase()] || PLANS.growth;

export const config = {
  port: Number(process.env.PORT) || 3000,
  anthropicKey: process.env.ANTHROPIC_API_KEY,
  model: process.env.CHAT_MODEL || 'claude-haiku-4-5-20251001',
  // Extraction runs once per client on a whole website, so it can afford a stronger model than chat.
  // Defaults to the chat model until EXTRACT_MODEL is set — never a model id we have not tested.
  extractModel: process.env.EXTRACT_MODEL || process.env.CHAT_MODEL || 'claude-haiku-4-5-20251001',
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SERVICE_KEY,
  sessionSecret: process.env.SESSION_SECRET,
  adminPassword: process.env.ADMIN_PASSWORD,
  baseUrl: (process.env.PUBLIC_BASE_URL || 'https://sathi-backend-y75e.onrender.com').replace(/\/$/, ''),
  resendKey: process.env.RESEND_API_KEY || '',
  alertFrom: process.env.LEAD_ALERT_FROM_EMAIL || '',
  adminAlertEmail: process.env.ADMIN_ALERT_EMAIL || '',
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',
  trialDays: 14,
  // History is budgeted in characters, not turns. Twenty long turns used to cost more than the
  // client paid that day; this caps the worst case per reply.
  historyCharBudget: Number(process.env.HISTORY_CHAR_BUDGET) || 6000,
  maxReplyLoops: 4,
  digestHourNpt: Number(process.env.DIGEST_HOUR_NPT) || 8,
  enableDigest: process.env.ENABLE_DIGEST !== 'false',
  preflightEnabled: process.env.PREFLIGHT !== 'false',
};
