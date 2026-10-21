# Roadmap

Each phase ends in a gate. Miss the gate → fix the cause, don't add features.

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
