# SDC Policy & Training Portal

Internal document management and training system for Security Dynamics Corp. Employees only,
invite only. The full plan is in [`plan.md`](plan.md); project rules are in [`CLAUDE.md`](CLAUDE.md).

**Status:** Phase 1 (invite-only sign-in with mandatory MFA, deactivation, access levels, groups).

## Local development

Requires Node 22+ and Docker.

```bash
npm install
npx supabase start            # local Postgres, Auth, and Mailpit (emails at http://127.0.0.1:54324)
cp .env.example .env.local    # fill in from `npx supabase status`
npm run bootstrap-admin -- you@example.com "Your Name"   # first Admin; refuses once one exists
npm run dev                   # http://127.0.0.1:3000
```

Open the invite email in Mailpit, set a password, and scan the QR code with an authenticator app.

## Checks

| Command | What it runs |
|---|---|
| `npm run build` | Production build |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit` |
| `npm test` | Unit tests (access rules, CSV invite parsing) |
| `npm run db:reset` | Apply all migrations to a fresh local database |
| `npm run db:test` | pgTAP RLS tests in `supabase/tests/` |
| `npm run test:integration` | Against the local stack: real sign-up, MFA, scope and deactivation checks |
| `npm run db:types` | Regenerate `lib/supabase/database.types.ts` after a migration |

## Time zones

Times are stored in UTC. Screens show each person's own time zone (`components/local-time.tsx`).
Acknowledgment reports and exports are stamped in US Central time (`America/Chicago`) via `lib/time.ts`.

## Automation

- `.github/workflows/ci.yml`: on every PR, lint, typecheck, unit tests, build, then a fresh local
  Supabase with all migrations, pgTAP RLS tests, a generated-types check, and integration tests.
- `.github/workflows/deploy-database.yml`: on merge to `main`, applies new migrations to production
  (`supabase db push`). Needs repository secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID`,
  `SUPABASE_DB_PASSWORD`.

## Hosted Supabase settings (production)

`supabase/config.jsonc` covers local development. Set the same in the hosted project dashboard:

- **Auth → Sign In / Providers:** "Allow new users to sign up" **off**. (The database also rejects any user without an invitation.)
- **Auth → Multi-Factor:** TOTP enabled.
- **Auth → Passwords:** minimum length 12, require lowercase, uppercase and digits, leaked-password protection **on**.
- **Auth → URL configuration:** Site URL = the portal URL (same as `SITE_URL`).
- **Auth → Emails:** custom SMTP (Resend), and paste `supabase/templates/invite.html` and `recovery.html` into the Invite and Reset Password templates. Raise the email rate limit before bulk-inviting (~80 invites).
- Migrations are applied by the deploy-database workflow; never edit the schema by hand.
- First Admin on a hosted project: in the SQL Editor run `select public.bootstrap_admin_invitation('<email>', '<name>');`,
  then Authentication → Users → Send invitation to the same email.
