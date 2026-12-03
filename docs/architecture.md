# EduTrack architecture

## Source of requirements

The product requirements and workflows are taken from `Student_Attendance_Trainer_Feedback_Portal_SRS.pdf` (12 pages, Version 1.0, December 2026). The current project request explicitly replaces that document's Django deployment recommendation with Supabase and Vercel. Its attendance, feedback, analytics, role, privacy, reporting, security and acceptance requirements remain in scope.

## System shape

```text
Browser
  React + TypeScript + Tailwind + React Router
  Supabase Auth session; Supabase publishable key only
       │ Auth JWT + PostgREST / RPC
       ▼
Supabase
  Auth ─ protected profiles/role records
  PostgreSQL ─ constraints, transactions and Row Level Security
  SQL functions ─ atomic attendance, feedback, analytics and audit events
  Edge Functions ─ admin-only account invitations and profile provisioning
       ▲
       │ Vercel serves the static Vite build
Vercel Preview ─ dedicated Supabase staging project
Vercel Production ─ separate production Supabase project
```

The browser never receives a Supabase secret key. Frontend services use Supabase Auth and RLS as their API boundary. SQL functions validate identity, assignment, session dates, enrollment, campaign dates, question values and duplicate rules on the server. Account creation uses an Edge Function which verifies the bearer token and checks the protected profile role before calling the Auth Admin API.

## Frontend domains

- `lib/auth.tsx` manages the Supabase Auth session and reads the caller's protected profile.
- `components/Protected.tsx` and role navigation keep the interface legible; they are not the authorization boundary.
- Dashboard, student directory, academic records, sessions, attendance, feedback, reports and policy settings are separate screens.
- The public feedback route has its own page shell and no administration navigation.
- Chart and table data comes from authorized Supabase queries and database functions; there are no client-selected roles or simulated account storage.

## Backend domains

`supabase/migrations/` defines accounts, course and batch records, historical enrollment and trainer assignments, sessions, attendance policy snapshots, versioned feedback forms/questions, campaigns, responses, answer rows, one-time eligibility tokens and audit records.

RLS filters each table by institute role, trainer assignment and student ownership. Mutating attendance and submitting public feedback use transaction-backed SQL functions. Anonymous response rows do not contain a student foreign key; response tokens are hashed and trainer results are aggregated only after the configured minimum response count.

## Data contracts

The client calls Supabase Auth under `/auth/v1`, PostgREST under `/rest/v1`, and trusted database functions under `/rest/v1/rpc`. Admin account invitations use `/functions/v1/admin-create-user`. This is the Supabase API surface, which replaces a separate Django `/api/v1/` server under the updated architecture.

## Deployment boundaries

Vercel builds the Vite app. Supabase runs Auth, PostgreSQL and Edge Functions separately. Preview variables must reference a dedicated staging project. Production variables must reference the production project. `SUPABASE_SECRET_KEY` is only a server-side Edge Function or local staging seed secret.
