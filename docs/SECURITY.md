# Security rules

- Secrets only in env vars. `.env` is git-ignored. Rotate any key that was ever pasted into HTML, chat or a commit.
- Only /public is served statically. Source, docs, brains, db are never reachable by URL.
- Admin and owner auth verified on the server (signed session cookie). Browser code never contains passwords.
- PINs stored hashed (pin_hash); login attempts rate-limited (5/15 min per client + IP).
- Every public endpoint: validate input length/type, rate limit per IP, generic error messages (no DB errors to users).
- Chat: per-client monthly reply cap; max message length 2,000 chars; history capped at 20 turns.
- Untrusted text (customer, owner, model output) rendered with textContent only.
- Supabase: RLS enabled on all tables; only the server's service key reads/writes.
- Prompt injection: owner/customer text is data inside the prompt; tools only write to that client's rows.
- Customer personal data (leads) is visible only to that client's owner and Sathi admin. Delete on client request.
