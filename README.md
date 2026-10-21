# Sathi backend

24/7 AI customer assistant for Nepali businesses. Start with CLAUDE.md.

## Run locally
1. `cp .env.example .env` and fill it in (ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY, SESSION_SECRET, ADMIN_PASSWORD)
2. Run `db/schema.sql` once in the Supabase SQL editor
3. `npm install` then `npm start` → http://localhost:3000/api/test
4. `npm test` (offline) · `node scripts/brain-live-test.js` (real model, costs cents)

## Pages
`/onboarding` signup · `/chat/:clientId` customer chat · `/edit/:clientId` owner (PIN) · `/admin` Sathi team

## Docs
docs/PRODUCT · ARCHITECTURE · ROADMAP · DECISIONS · SECURITY · MARKETING · CHANGELOG · brain-tests
