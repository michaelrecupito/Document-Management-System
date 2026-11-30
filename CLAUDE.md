# CLAUDE.md

Internal Document Management & Training System (DMS/LMS) for Security Dynamics Corp.
Employees only. The full plan and schema live in `plan.md`; read it before starting work on any phase.

## Tech stack

- Next.js (App Router) with TypeScript in strict mode
- Tailwind CSS
- Supabase: Postgres, pgvector, Auth (public signups disabled, invite only, password + mandatory TOTP MFA), private Storage buckets, Row-Level Security
- Anthropic Claude API via `@anthropic-ai/sdk`, server-side only
- Voyage AI for embeddings, server-side only
- Resend for email
- Deployed on Vercel

Do not add frameworks, ORMs, or auth libraries outside this stack without asking first.

## Access model

- Access levels: `admin` (everything, only level that manages users/groups), `manager` (manages content, cannot touch users), `support` (read-only reports), `user` (every employee).
- Every person has one account and their own assignments; higher levels add permissions on top.
- Managers and Support are `global` or scoped to specific groups. Oversight checks go through `public.can_oversee(target)`.
- Groups are admin-configurable; content is visible to everyone unless restricted to groups.

## Security rules (non-negotiable)

### Row-Level Security
- Every table in `public` has `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` in the same migration that creates it.
- Deny by default. Add explicit policies per access level (`admin`, `manager`, `support`, `user`). Never write `using (true)` for `authenticated` or `anon`.
- Every policy for signed-in users must also require `public.is_active()` so deactivated employees and sessions without completed MFA (`aal2`) get nothing, even with a valid JWT.
- Use `(select auth.uid())` inside policies, not bare `auth.uid()`.
- Helper functions used by policies are `security definer`, `stable`, and `set search_path = ''`.
- Views use `with (security_invoker = true)`.
- Every new table or policy ships with pgTAP tests in `supabase/tests/` covering admin, manager (global and group-scoped), support, user, a deactivated user, and an `aal1` session.
- Schema changes go through numbered files in `supabase/migrations/`. Never edit the production schema by hand.

### Append-only and no deletion
- "Remove" a document means archive. The only hard delete allowed is a never-published draft.
- Never hard-delete employees, policies, versions, acknowledgments, quiz attempts, audit events, or AI logs. Deactivate or archive instead.
- Log tables (`policy_acknowledgments`, `audit_events`, `media_watch_events`, `quiz_attempt_answers`, `ai_interactions`) block UPDATE/DELETE with a trigger and revoked privileges.
- Timestamps are `timestamptz` defaulting to `now()` in the database. Never trust a client-supplied timestamp or IP address.

### Service role
- The Supabase service-role client lives only in `lib/supabase/admin.ts`, which imports `server-only`.
- Use it only where the plan calls for it (invites, deactivation, ack/attempt inserts, ingestion, cron). Everything else uses the user-scoped client so RLS applies.
- Server actions and route handlers still check `requireUser()` / `requireAccess()` even though RLS also enforces access.

### Storage
- All buckets are private. Files are served only through short-lived signed URLs issued by the server after an access check.
- Validate MIME type and size on the server before accepting an upload.

### Quiz grading
- Grading happens only on the server (`lib/quiz/grade.ts`, imports `server-only`).
- Answer keys live in `quiz_answer_keys` (Admin/Manager-only RLS) and are never sent to the browser, never included in client components, and never returned by an API to non-admins.
- The client submits selected option IDs only. Ignore any score or correctness value from the client.
- Every attempt, pass or fail, is stored.

### AI assistant
- Call the Anthropic API only from server code. The API key is never exposed to the browser.
- Retrieve only from `policy_chunks` using the user-scoped client so RLS filters by role and published status.
- Answers must cite (Policy Name, Version) inline and must not go beyond retrieved policy text. Log every interaction to `ai_interactions`.
- Never send video, image, or audio content to retrieval or to the model.

## Secrets

- No hardcoded secrets, keys, tokens, passwords, or connection strings anywhere in the repo, including tests, seeds, and docs.
- Read secrets from environment variables. Server-only secrets must never use the `NEXT_PUBLIC_` prefix.
- `.env.local` and any `.env*` file with real values stay git-ignored. Keep `.env.example` up to date with variable names and empty values.
- Never log secrets, full JWTs, signed URLs, or quiz answer keys.
- Never commit real employee data. Seeds use obviously fake data.

## Conventions

- TypeScript strict; no `any` without a comment explaining why.
- Generate Supabase types (`supabase gen types typescript`) after every migration and commit them.
- Validate all request bodies on the server (e.g. with Zod) before use.
- Keep server-only modules out of client components; mark them with `import "server-only"`.
- Small, focused PRs, one phase (or part of a phase) at a time.

## Verification rule

Before marking any phase or task complete:

1. `npm run build` must pass with no errors.
2. `npm run lint` and type checks must pass.
3. Migrations must apply cleanly to a fresh local database, and RLS tests must pass.
4. Check every acceptance criterion for the phase in `plan.md`.

If any step fails, the phase is not complete. Report the failure instead of marking it done.
