# Architecture

## Today (May 2026 build)
server.js.js (Express) → Supabase `clients` → Anthropic Haiku. Static HTML pages served from repo root.
Stateless chat (no history), no lead storage, admin/edit endpoints missing. See ROADMAP bug table.

## Target (end of Phase 1–2)
```
public/                 chat.html · widget.js · onboarding.html · edit.html · admin.html · demo.html
src/
  server.js             app setup, static /public only, routes mount
  config.js             env loading + validation (fail fast)
  db.js                 Supabase client
  brain.js              assembles core + vertical + profile + learned answers (brains/README.md)
  routes/chat.js        POST /api/chat/:clientId  (conversation history, tools: save_lead, flag_unanswered)
  routes/client.js      GET  /api/client/:clientId (public branding only)
  routes/onboard.js     POST /api/onboard, POST /api/onboard/from-url (auto-build profile)
  routes/owner.js       owner login (OTP/PIN) + edit profile + leads + unanswered inbox
  routes/admin.js       admin auth + clients + toggle + payments + recovery
  services/alerts.js    lead alert + morning digest (email / Telegram; WhatsApp later)
  services/extract.js   fetch site → Claude → structured profile
  middleware/           rateLimit · requireOwner · requireAdmin · capCheck
  jobs/digest.js        08:00 NPT daily digest
brains/                 prompt layers
db/schema.sql           tables
```

## Chat request flow
1. Widget sends {conversationId?, message}. Server creates conversation if new.
2. capCheck: client active, within trial or paid, under monthly_reply_cap.
3. Load last 20 messages → brain.js builds system prompt → Anthropic with tools save_lead + flag_unanswered.
4. Tool calls: insert lead → alerts.send(); insert/increment faq_answers.
5. Save user + assistant messages with token counts. Return reply (+ conversationId).

## Model choice
claude-haiku-4-5 for chat (cheap, fast). Profile extraction from websites may use a larger model once per onboarding.
