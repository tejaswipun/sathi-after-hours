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
src/                 server code (config, db, auth, brain, llm, routes/, services/, middleware/)
public/              the only folder served to browsers: chat · onboarding · edit · admin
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
- Phase 1 code written and offline-tested (2026-10-21). NOT yet deployed.
- To go live: run db/schema.sql in Supabase → set env vars on Render (see .env.example) → push → run scripts/brain-live-test.js.
- Remaining Phase 1: lead-alert email provider (Resend) configured, paid Render instance, 3-agency pilot.
- Old May 2026 files are only in git history (commit b05a173).
