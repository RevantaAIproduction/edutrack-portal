# Security and privacy

## Identity and roles

- Supabase Auth validates sign-in, refresh and password reset. The application does not provide client-side role selection.
- `profiles.role` is the authoritative role and is readable according to RLS. Users cannot edit their own role or active state.
- The admin account Edge Function verifies the bearer token, reads the protected profile, requires an active admin, validates input, provisions Auth and profile records, creates the related trainer/student record, and records an audit event.
- Supabase Auth handles password hashing, email invitations, reset links, token refresh and its configured authentication rate limits.

## Authorization

RLS is enabled for every public data table, including audit logs, feedback responses and eligibility tokens. Trainer reads are limited to active/effective assignments. Student records are filtered by their Auth user ID. Management is read-only by default. Admin-only settings and institute maintenance use role checks in SQL policies. Attendance and public feedback writes are denied to direct table insert/update and use validated database functions.

## Attendance controls

Attendance marking checks the session, trainer assignment, enrolled roster, policy and lock period before one transaction inserts the roster. The unique session/student constraint prevents duplicates. Corrections require a non-empty reason and write an audit row. An admin override is recorded.

## Feedback controls

Campaign public links use 256-bit random tokens; the database stores SHA-256 hashes. Public retrieval returns only published, in-window campaign fields and its pinned question set. Server validation checks campaign dates, response limits, one-time invite tokens, required answers, question membership, answer types and configured choices/scales. Submission and answers are one transaction.

Anonymous response rows omit the student ID. Invite hashes are kept in a separate table unavailable to normal roles. Trainers cannot read response or answer rows; the `feedback_aggregate` function authorizes the assignment, suppresses output below the campaign minimum, and returns only question aggregates. Admin and management can review the raw records under their institute-wide permissions.

## Secrets, origins and network

- Browser configuration uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` only.
- `SUPABASE_SECRET_KEY` is never prefixed with `VITE_`; the admin Edge Function and staging seed process use it server-side.
- Configure `ALLOWED_ORIGINS` on the Edge Function with exact local, Preview and production origins that should call account administration.
- HTTPS is expected from Vercel and Supabase deployments. Vercel adds no-sniff, frame and referrer headers.
- Auth login and password-reset throttles are provided by Supabase Auth and must be checked against project settings before release.
- Public feedback submission currently uses a directly callable database RPC. A production-grade request-rate limit at the gateway is a deployment hardening item and must be added before public campaigns are opened to large audiences.

## Audit and operations

Audit events cover account creation, role/deactivation changes, attendance correction, policy changes, campaign publication and report export. Configure Supabase automated backups/PITR for the selected plan, then document and periodically rehearse a restore against a separate staging project. Define retention periods with the institute before loading real student records.

Never use seed credentials or fictional seed records in Production.
