# Campaign Planner

A marketer describes an event and gets a channel plan, drafts, checks and a (simulated) launch with a public registration page. Built for Connected University, a fictional institution.

**Live prototype:** https://campus-planner-edmo.vercel.app/

## Run it

Needs Node 22.12 or newer. No database server and no API key.

```bash
git clone <this repository> edmo-campaign-planner
cd edmo-campaign-planner
npm install
npm run setup     # writes .env with a session secret
npm run dev       # http://localhost:3000
```

| Account | Password | Can do |
| --- | --- | --- |
| marketing@example.edu | demo-pass-123 | Everything |
| advisor@example.edu | demo-pass-123 | Nothing in the planner |

The sign-in page has a button that fills in each account. Set `SHOW_DEMO_ACCOUNTS=false` to hide them and `SEED_PASSWORD` to change the password (it applies when the accounts are first created).

`npm test`, `npm run lint`, `npm run typecheck` and `npm run build` are the checks CI runs.

### Try this

1. Sign in as marketing and choose **New campaign**.
2. Type `Plan a webinar for the Online MBA on Jan 14 with $4,000`, press **Prefill**, and set a goal of 100.
3. The plan estimates 89 registrations, 11 short, and says how much more spend would close the gap.
4. Approve the plan. Make a Google headline longer than 30 characters, or untick consent on the form, and approval is blocked.
5. Approve every draft, launch, open the landing page and register with an `@example.edu` address.

The **Assistant** page runs the same flow from a sentence, with a Confirm button before each approval and the launch.

## Deploy (Vercel and Neon)

1. Create a Postgres database on [Neon](https://neon.tech) (or link with `neon init` + `neon deploy`) and copy its connection string.
2. Import the repository in Vercel.
3. Set `DATABASE_URL` and `SESSION_SECRET` (for example from `openssl rand -hex 32`).
4. Optional variables: `NEON_REALTIME_URL` and `NEON_REALTIME_SECRET` enable live updates on `/activity`; `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`) enables LLM copy drafting.
5. Deploy. Tables and demo accounts are created on the first request.

## Architecture

```
Browser ── pages (server components) ─────────────┐
   │  └──── Neon Realtime WS (/activity) ─────────┼── Neon Realtime (optional)
   │                                              │
   └── fetch ── /api routes ── http/handler ── services ── db ── Postgres (Neon)
                               401, 403, origin,    │            └ PGlite (local, tests)
                               validation           ├── domain      pure rules, no I/O
                                                    ├── realtime    sealed live queries
                                                    └── generation  TextGenerator
                                                                      ├ template (offline)
                                                                      └ Gemini / Anthropic, falls back to template
```

| Folder | What is in it |
| --- | --- |
| `src/domain` | Channel limits, checks, recommendations, launch gate. Plain functions, shared with the browser for instant feedback |
| `src/services` | Every read and change, with role checks, transactions and audit entries |
| `src/realtime` | Server-sealed Neon Realtime live query for the `audit_log` activity feed |
| `src/generation` | `TextGenerator` interface with offline template, Gemini, and Anthropic implementations |
| `src/http` | The wrapper every API route uses |
| `src/app`, `src/components` | Pages, API routes and UI |
| `tests` | Rules, gates, role access, audit, generation (template + Gemini), registration, Neon Postgres, and Neon Realtime |

## Data model

| Table | Holds | Notes |
| --- | --- | --- |
| `users` | email, name, role, password hash | role is `marketing` or `advisor` |
| `campaigns` | the brief, status, version, slug | `planning` → `drafting` → `launched` |
| `channel_options` | channel, audience, reason, budget, cost per registration, selected | one per channel |
| `assets` | type (`ad`, `landing`, `form`), content (JSON), version, approved version | |
| `launches` | snapshot of what went live | one per campaign; the public page reads only this |
| `registrations` | name, email, consent wording and time | one per email per campaign |
| `audit_log` | user, time, action, details | a database trigger rejects updates and deletes |

## Key decisions

- **The server decides.** The browser runs the same check functions to show problems while you type, but every gate and role check runs again in the services.
- **Approval belongs to a version.** An asset is approved only while `approved_version = version`, so any edit or regeneration removes approval without extra code to forget.
- **No approving or launching unseen text.** Requests carry the version the user was looking at, and launch carries all of them. A stale tab gets a 409.
- **Rules for recommendations, not a model.** Every number and reason can be explained and tested. The LLM only writes copy.
- **One interface for copy.** The template, Gemini, and Anthropic generators are interchangeable. A slow (15 s), failed or malformed LLM reply falls back to the template, and LLM text goes through the same checks as typed text.
- **Live activity with graceful fallback.** `/activity` seals an `audit_log` query on the server via Neon Realtime and streams new events to the browser when configured, falling back to static SSR when running offline.
- **SQL without an ORM.** Seven tables did not justify one. The same SQL runs on Postgres and on PGlite, so local setup needs no server.
- **A small session cookie instead of an auth library.** Two roles and seeded accounts: signed HttpOnly cookie, scrypt passwords, role read from the database on each request.

## Planning assumptions

Estimated registrations are `budget ÷ cost per registration`, rounded down.

| Channel | Cost per registration | Source |
| --- | --- | --- |
| Google Search | $78 | Higher-education figure from LocaliQ ($77.48), [quoted by Brandastic](https://brandastic.com/blog/higher-education-lead-generation/) |
| Meta | $32 | Figure from WordStream ($31.82), quoted on the same page |
| LinkedIn | $120 | Assumption |
| Retargeting | $45 | Assumption, capped at $600 before a warning |
| Email | $15 | Assumption, capped at $300 |
| Organic social | $25 | Assumption, capped at $200 |

The two sourced figures are lead-generation benchmarks used here as a stand-in for registrations. Real numbers should come from the institution's own past campaigns.

## Checks

- Google Search: headlines 30 characters, descriptions 90 ([Google Ads Help](https://support.google.com/google-ads/answer/7684791)). Emoji and CJK characters count as two.
- Other channels use the recommended lengths in `src/domain/channels.ts`.
- Text that promises admission, jobs, pay or other outcomes is blocked; a disclaimer such as "admission is not guaranteed" is allowed.
- The registration form needs an email-consent checkbox whose label mentions email.

## Known limits

- The promise check is a list of English phrases. It will miss paraphrases, so a person still has to read the copy.
- Launch is simulated: nothing is sent to an ad platform or mail service.
- No rate limiting on sign-in or public registration.
- One institution, seeded users, no user management.
- The assistant is rule-based and understands a narrow set of sentences.
- Tables are created at startup; there are no migrations yet.

## What I would build next

1. Sync registrations to the CRM (Salesforce or Slate), keeping the consent record.
2. Reminder and follow-up emails to registrants.
3. UTM links and real results per channel, to replace the assumed costs.
4. A second approver for budgets above a threshold.
5. Migrations, rate limiting and single sign-on.

## How I used AI tools

I used Claude for helping me in the plan & verifying frontend and backend code, and building tests.
