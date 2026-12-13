# Changelog
Newest first. One line per shipped change.

- 2026-12-13 · Fix pass after full audit: `clients` table now created by schema.sql (fresh DB bootstrap was impossible) · plan owns its reply cap (Growth was sold 3,000 and given 1,000) · prompt caching on the system block + per-reply `cost_usd` stored · history budgeted by characters not turns · forced final answer instead of a Nepali fallback · widget.js shipped + embed snippet on the onboarding success page · CORS narrowed to public routes only · morning digest job (08:00 NPT) · boot preflight that reports a dead Anthropic key and missing mail config on /health · render.yaml so deploys come from git
- 2026-10-21 · Phase 1 rewrite (undeployed): src/ modular server, public/ pages, conversation memory, lead saving + owner alerts, unanswered inbox, server-side owner/admin auth (signed tokens, hashed 6-digit PINs), rate limits + monthly reply caps, trial/paid gating, AI disclosure, Trek/generic fixes, tests
- 2026-10-21 · Added project brain: CLAUDE.md, docs/, brains/ (core + trekking), db/schema.sql, .env.example, .gitignore
