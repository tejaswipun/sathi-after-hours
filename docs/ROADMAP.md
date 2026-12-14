# Roadmap

Each phase ends in a gate. Miss the gate → fix the cause, don't add features.

## Audit 2026-12-13 (supersedes the table below where they conflict)
| # | Sev | Problem | Status |
|---|---|---|---|
| A1 | Blocker | Live build ≠ repo (live chat page has `handoff-btns`, `/onboarding` 404s live) | open — deploy from git via render.yaml |
| A2 | Blocker | **ANTHROPIC_API_KEY rejected (401)** — every chat fails silently | open — needs a new key from the console |
| A3 | Blocker | No email provider configured — leads saved, nobody emailed | open — Resend key + verified domain |
| A4 | Blocker | No `create table clients` in schema — fresh DB cannot bootstrap | fixed 2026-12-13 |
| A5 | High | No `widget.js` — "live on your site in 2 minutes" was not implementable | fixed 2026-12-13 |
| A6 | High | Plan sold with another plan's cap (Growth 3,000 → got 1,000) | fixed 2026-12-13 |
| A7 | High | Cost per reply unknown and uncapped; history counted in turns | fixed 2026-12-13 (caching + char budget + cost_usd) |
| A8 | High | No morning digest job, though it is core owner value | fixed 2026-12-13 |
| A9 | Med | CORS `*` answered on owner/admin routes | fixed 2026-12-13 |
| A10 | Med | Tool-loop exhaustion returned a Nepali apology to English customers | fixed 2026-12-13 |
| A11 | Med | `flag_unanswered` ILIKE wildcards matched the wrong row | fixed 2026-12-13 |
| A12 | High | No URL → auto-built profile (`services/extract.js` absent) | fixed 2026-12-14 — verified against real trekking sites |
| A13 | High | Product was trekking-only; no way to serve another industry | fixed 2026-12-14 — education + hotel + generic verticals, picker in onboarding |
| A14 | Med | No second model provider — one dead key takes the whole product down | open — `llm.js` takes a model per call; add a fallback provider when there are 20 clients |
| A15 | High | Leads only reached the owner by email — not the channel Nepal actually uses | fixed 2026-12-14 — SMS alert (Sparrow) to the owner's phone + one-tap WhatsApp reply link |
| A16 | High | Product only lived on websites; Nepali businesses live on Facebook | fixed 2026-12-14 — Messenger webhook + shared conversation pipeline; needs a Meta app to go live |
| A17 | High | No public front door; `/` redirected straight to a form | fixed 2026-12-14 — landing page at `/` with pricing + demo |
| A18 | Med | Product described as an "AI chatbot" — competes on technology, invites the robot objection | fixed 2026-12-14 — repositioned to "after-hours receptionist" everywhere |

## Bug / risk table (from audit 2026-10-21)
| # | Sev | Problem | Status |
|---|---|---|---|
| 1 | Blocker | Chat page hardcodes CLIENT_ID "test-treks" | fixed in code, undeployed |
| 2 | Blocker | BACKEND_URL missing quotes → chat script dead | fixed in code, undeployed |
| 3 | Blocker | Leads never saved or sent to owner | fixed in code, undeployed |
| 4 | Blocker | No conversation memory | fixed in code, undeployed |
| 5 | Blocker | /api/admin/* and /api/edit/* endpoints don't exist | fixed in code, undeployed |
| 6 | High | Onboarding PIN shown ≠ PIN saved | fixed in code, undeployed |
| 7 | High | Admin password checked in browser JS | fixed in code, undeployed |
| 8 | High | Open /api/onboard, no rate limit, no reply cap | fixed in code, undeployed |
| 9 | High | Prompt says "never reveal you are an AI" | fixed in code, undeployed |
| 10 | Med | innerHTML with untrusted text (XSS) | fixed in code, undeployed |
| 11 | Med | express.static('.') serves whole repo | fixed in code, undeployed |
| 12 | Med | Render free tier cold start ~50 s | open (needs paid instance) |
| 13 | Low | server.js.js name, no "type":"module", old SDK, no git | fixed in code, undeployed |
| 14 | Low | Trek-only copy in generic pages | fixed in code, undeployed |

## Phase 1 — Make it real (weeks 1–2)
- [x] Bugs 1–11, 13 coded (undeployed) · brain.js loads brains/ · schema.sql ready to run · lead alerts need Resend key
- [ ] Paid Render instance · project in git
- Gate: 3 agencies use it free 7 days, each gets ≥1 real lead

## Phase 2 — Zero setup + first revenue (weeks 3–6)
- [ ] URL → auto-built profile · website widget · WhatsApp click-to-chat QR
- [ ] Morning digest · unanswered inbox · trial auto-pause · manual "mark paid"
- [ ] Overnight response test (50 agencies) published · 10 demo pages/week
- [ ] Apply for Meta app review (week 5)
- Gate: 5 paying agencies, trial→paid ≥30%

## Phase 3 — Channels + engine (weeks 7–12)
- [ ] Messenger + Instagram DM · 3 short videos/week · referral credit · "Powered by Sathi" page
- [ ] TAAN member offer (after 5 case studies) · billing reminders + auto-pause overdue
- Gate: 20 paying agencies, ~NPR 80,000 MRR, churn <10%/mo → add hotels/homestays vertical
