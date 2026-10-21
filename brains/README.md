# Brains — how a Sathi bot is assembled

Final system prompt = core.md  +  verticals/<vertical>.md  +  client profile (from DB)  +  learned answers (from DB)

| Layer | File / source | Who edits | Changes how often |
|---|---|---|---|
| Core | brains/core.md | Sathi team only | Rarely; every change is versioned in docs/CHANGELOG.md |
| Vertical | brains/verticals/*.md | Sathi team | When we learn what customers in that industry ask |
| Client profile | clients table | Owner (edit page) / auto-onboarding | Any time |
| Learned answers | faq_answers table | Owner via "unanswered questions" inbox | Daily |

Placeholders filled at runtime: {{assistant_name}} {{business_name}} {{vertical_brain}} {{profile}} {{learned_answers}} {{today}}

Rules
- Business facts (prices, permits fees, dates, availability) come ONLY from the client profile / learned answers.
  Vertical files carry question patterns, lead fields and general guidance — never prices.
- Adding a vertical: copy verticals/_template.md, fill every section, add it to the `vertical` check in db/schema.sql.
- Test any brain change against docs/brain-tests.md before deploying.
