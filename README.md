# EduTrack

## Student Attendance & Trainer Feedback Portal

EduTrack helps institutes manage students, trainers, courses, batches, sessions, attendance and trainer feedback in one role-aware portal. The product scope follows the 12-page requirements document. Fees, payments, balances, dues and fee reporting are explicitly excluded.

The deployment architecture uses **React, TypeScript, Tailwind CSS, Supabase and Vercel**. This follows the requested Supabase and Vercel testing setup. Supabase Auth identifies users, protected profile rows provide their authoritative role, PostgreSQL Row Level Security enforces record access, and SQL functions handle atomic attendance and feedback actions.

## Project contents

- `src/` — responsive role-aware web application, dashboards, attendance, feedback, reports and institute administration.
- `supabase/migrations/` — relational schema, constraints, RLS policies and trusted SQL operations.
- `supabase/functions/` — protected account administration.
- `supabase/tests/` — pgTAP database policy checks.
- `scripts/seed-staging.ts` — repeatable staging-only data and four-role test account seed.
- `docs/` — traceability, architecture, schema, security, API contract and implementation status.

## Supabase environments

Create a separate Supabase **staging** project for Preview testing. Configure the staging and Production environments independently. The browser needs only the project URL and publishable key:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Set those values in Vercel Preview for the staging project and in Vercel Production for the production project. Keep `SUPABASE_SECRET_KEY` out of browser and Vercel client variables. For the account Edge Function, set server-side function secrets `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SITE_URL`, and `ALLOWED_ORIGINS`.

`APP_ENV=staging`, `EDUTRACK_STAGING_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and (optionally) `VITE_SUPABASE_URL` are required for the staging seed. The seed refuses to run when the app environment is not `staging`, the declared project reference does not match the URL, or the frontend points at another project. Never run this script against Production.

## Local workflow

1. Install Node.js 20+, the Supabase CLI and Docker Desktop. Start Docker Desktop for the local Supabase database and Auth services.
2. Copy `.env.example` to `.env.local` and add the Supabase local or staging URL and publishable key.
3. Run `supabase start`, `supabase db reset`, and `npm install`.
4. Run `npm run dev` for the local web app.
5. For staging accounts, supply the staging-only environment values described above and run `npm run seed:staging`. Temporary account passwords and a sample anonymous feedback URL are printed once and written to ignored `test-credentials.local.json`.

The four seeded accounts use `admin@edutrack.test`, `management@edutrack.test`, `trainer@edutrack.test` and `student@edutrack.test`. Their generated passwords are intentionally not checked into the repository. Run the seed script against your dedicated staging project to create and display usable credentials.

## Checks

```text
npm run typecheck
npm run test
npm run build
npm run test:e2e
npm run test:rls
```

Database and browser checks need their respective local services. GitHub Actions runs frontend checks and the local Supabase pgTAP suite on pushes and pull requests to `main`.

## Deployment

Vercel hosts the Vite frontend. Supabase separately hosts PostgreSQL, Auth and Edge Functions. Configure Vercel Preview and Production variables separately. Apply database migrations to the intended Supabase project before deploying the matching frontend. The source repository being present does not mean a Vercel or Supabase deployment has occurred.

Read [implementation status](docs/implementation-status.md) for the verified state and remaining deployment prerequisites.
