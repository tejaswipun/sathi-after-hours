# CLAUDE.md — Sathi project brain

Read this first in every session. It is the single source of truth for how we work on Sathi.
Deeper detail lives in /docs. Bot behaviour lives in /brains. Database shape lives in /db.

## What Sathi is
24/7 AI customer assistant for Nepali businesses. Answers tourists/customers instantly (website widget →
Messenger/Instagram → WhatsApp), captures leads, and alerts the owner. Beachhead: trekking & tour agencies.
One-liner: "Never lose an overnight trekking enquiry again."

## Owner & working style
- Founder: Boby (works in Dubai, ~2 h/day on Sathi). Claude = partner, analyst, builder, sales agent.
- Decisions are made in sequence and backed by data. Log every real decision in docs/DECISIONS.md.
- No phone calls in outreach. Async only (messages, posts, demo pages).
- Terminal help: ONE command at a time, full absolute paths, wait for confirmation.
- Maintenance is a habit: when touching an area, remove stale/duplicate files and dead code. Never leave v2/v3 copies.

## Stack
- Node 22 + Express (ESM) · Supabase (Postgres) · Anthropic API (claude-haiku-4-5 for chat)
- Hosting: Render (sathi-backend-y75e.onrender.com) · Frontend: static HTML pages served by Express
- Secrets only in env vars (see .env.example). Never commit .env. Never put secrets in HTML/JS sent to browsers.

## Repo map
CLAUDE.md            this file
README.md            setup + run
docs/                PRODUCT · ARCHITECTURE · ROADMAP · DECISIONS · SECURITY · MARKETING · CHANGELOG · brain-tests
brains/core.md       rules every Sathi bot follows (all clients, all verticals)
brains/verticals/    industry knowledge layered on top of core (trekking.md, _template.md)
db/schema.sql        database schema — run in Supabase SQL editor (idempotent)
src/                 server code (config, db, auth, brain, llm, preflight, routes/, services/, jobs/, middleware/)
public/              the only folder served to browsers: chat · onboarding · edit · admin · widget.js
tests/               node --test tests/core.test.js
scripts/             brain-live-test.js (real-model check, costs cents)

## Non-negotiable product rules
1. The bot discloses it is an AI assistant when asked. Never claims to be human.
2. The bot never confirms bookings, never discounts, never invents facts not in the client profile.
3. Every conversation that shows buying intent ends with a captured lead (name + contact) saved AND sent to the owner.
4. Owner value must be visible: lead alerts + morning digest. If the owner can't see it, it didn't happen.
5. Setup must not require the owner to retype what is already on their website/Facebook page.

## Code rules
- Auth checks happen on the server, never in browser JS.
- Render untrusted text with textContent, never innerHTML.
- Every public endpoint: input validation + rate limit. Every client: monthly reply cap.
- New tables/columns → update db/schema.sql in the same change.
- Every shipped change → one line in docs/CHANGELOG.md; bug fixed → tick it in docs/ROADMAP.md.

## Current status (update at end of every session)
- 2026-12-14 · URL → profile extraction shipped (`POST /api/onboard/extract`, onboarding fast path),
  3 vertical packs live (trekking, education, hotel, generic), vertical picker in onboarding.
  Scraper verified against real Nepali trekking sites. **LLM extraction not yet verified end-to-end —
  the Anthropic key is still rejected.**
- 2026-12-13 fix pass done and tested (10/10 pass). Schema bootstraps a fresh DB; plans own their caps;
  system prompt cached; per-reply cost stored; widget.js shipped; digest job live; boot preflight.
- **Not shippable yet — three external blockers, all outside the code:**
  1. `ANTHROPIC_API_KEY` is rejected with 401. Every chat fails. Needs a fresh key.
  2. No Resend key / verified sender → leads save but nobody is emailed.
  3. Live Render build is not built from this repo. Deploy from git with render.yaml.
- Then: run db/schema.sql in Supabase → set env vars on Render → push → check `/health` (it reports
  both blockers) → `node scripts/brain-live-test.js` (costs cents).
- Still missing for the sales motion: Messenger/Instagram/WhatsApp, payment collection.
- Old May 2026 files are only in git history (commit b05a173).
