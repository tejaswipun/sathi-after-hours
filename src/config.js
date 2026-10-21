import 'dotenv/config';

const required = ['ANTHROPIC_API_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'SESSION_SECRET', 'ADMIN_PASSWORD'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`❌ Missing environment variables: ${missing.join(', ')}. See .env.example`);
  process.exit(1);
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  anthropicKey: process.env.ANTHROPIC_API_KEY,
  model: process.env.CHAT_MODEL || 'claude-haiku-4-5-20251001',
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SERVICE_KEY,
  sessionSecret: process.env.SESSION_SECRET,
  adminPassword: process.env.ADMIN_PASSWORD,
  baseUrl: (process.env.PUBLIC_BASE_URL || 'https://sathi-backend-y75e.onrender.com').replace(/\/$/, ''),
  resendKey: process.env.RESEND_API_KEY || '',
  alertFrom: process.env.LEAD_ALERT_FROM_EMAIL || '',
  adminAlertEmail: process.env.ADMIN_ALERT_EMAIL || '',
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',
  defaultReplyCap: Number(process.env.MONTHLY_REPLY_CAP_DEFAULT) || 1000,
  trialReplyCap: Number(process.env.TRIAL_REPLY_CAP) || 300,
  trialDays: 14,
};
