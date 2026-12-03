# EduTrack operations checklist

This runbook documents hosted controls that cannot be proven by compiling the frontend or applying repository migrations. Never run the staging seed, sample accounts, or restore procedures against a project labelled Production.

## Mandatory release controls from the SRS

- **Rate limiting:** hosted Supabase Auth applies limits to sign-in, refresh, and password recovery; verify project settings at Authentication → Rate Limits. Public campaign submission is additionally limited to 10 attempts per IP hash per one-minute window by `public-feedback-submit`. Validate the 429 path on staging.
- **Backups and restoration:** confirm the staging and eventual production plan has database backups enabled and retention appropriate to institute requirements. Before a release, record a backup timestamp. Restore the backup to a separate project and run the RLS, login, attendance, and feedback smoke checks. Do not practice a restore over the live project.
- **Auditability:** retain EduTrack audit events for attendance marks/corrections, role and account changes, session transitions, campaign publication, and exports. Decide and document retention/deletion periods before production data is loaded.
- **API contract:** keep [`api.md`](api.md) and [`../supabase/openapi.yaml`](../supabase/openapi.yaml) updated with RPC/function schemas and role restrictions as endpoints change.

## Deployment verification (must be completed in a confirmed staging project)

1. Verify the project name, organization, project reference, and branch; reject any project classified as Production for test seeding.
2. Verify daily backups or the selected backup plan, retention, and the latest successful backup in Dashboard → Database → Backups.
3. Restore a recent backup to a separate disposable project. Check schema/migration version, role profiles, row counts, and test logins; then remove the disposable project only after the checks.
4. Verify Supabase Auth rate limits and email delivery limits under Authentication → Rate Limits.
5. Verify Edge Function logs, Postgres logs, API Gateway logs, and alert routing. Supabase log retention and monitoring availability depend on the project plan; configure an external error tracker such as Sentry if required by operations.
6. Run the complete role-isolation, attendance, feedback, report-export, and browser acceptance suite against staging after restore.

## Status in this repository

The app has no deployment-specific Sentry integration or alert configuration. Project backup retention, restore execution, Auth rate-limit settings, log retention, and notifications are hosted project/plan settings and are not verified by this repository. These are mandatory operational checks where called out by the SRS; external alerting, PITR, higher log retention, and multi-region recovery are additional hardening choices based on risk and plan.
