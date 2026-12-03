# SRS requirements traceability

This matrix distinguishes implemented foundations from behavior that still needs full acceptance testing. The source of truth is the supplied Student Attendance & Trainer Feedback Portal SRS, excluding fee collection, payments, dues, balances, and fee reports as directed.

| SRS area | Current implementation | Verification state |
| --- | --- | --- |
| Authentication and role-based dashboards | Supabase Auth session handling, protected database profile roles, role-aware navigation and dashboard queries | Frontend unit tests cover access decisions; four real-account logins require staging credentials/project |
| Admin, Management, Trainer, Student boundaries | RLS policies and route guards; management reads are restricted; trainer and student data scopes use assignments/ownership | pgTAP suite authored; not executed because local Supabase database runtime is unavailable |
| Institute records and academic structure | Tables and policies for profiles, students, trainers, courses, batches, assignments, sessions | Schema foundation present; full edit/history/assignment workflows need completion and acceptance testing |
| Attendance | Atomic RPC for batch attendance, uniqueness constraints, policy versioning, correction and reporting functions | SQL and UI authored; migration and duplicate/RLS tests not executed |
| Feedback forms and campaigns | Form/question/campaign schema, eligibility, one-time anonymous tokens, public response RPC, duplicate prevention and aggregate reporting | SQL/UI authored; migration and anonymous/duplicate/ineligible submission tests not executed |
| Dashboards and reports | Role-aware database summaries and attendance trends; audited CSV/XLSX/PDF export paths | Build and data-backed flows require a configured staging database; export permission behavior not integration-tested |
| Security and audit | RLS enabled for exposed entities, roles held in protected profiles, admin actions in Edge Function, audit records on sensitive operations | Policy review and pgTAP authored; no database execution yet |
| Vercel Preview and staging seed | Vite/Vercel configuration, staging-only Auth Admin seed script, local ignored credential output | Not deployed or seeded: staging project secret key has not been supplied |
| Explicit fee exclusions | No fee or payment entities/screens/functions | Confirmed by source inventory |

## Requested acceptance checks

1. Log in and log out as all four roles: requires running staging account seed and browser verification.
2. Correct dashboard and navigation per role: route guards and dashboard components are implemented; staging browser verification remains.
3. Admin institute management: initial course, batch, session, and account-management paths exist; remaining CRUD coverage needs completion.
4. Management read-only: database policies restrict writes; pgTAP and direct-query verification remain.
5. Trainers cannot access unassigned batches: assignment-scoped RLS and RPC checks authored; pgTAP execution remains.
6. Students can access only their own records: ownership-scoped policies authored; pgTAP execution remains.
7. Attendance saves and rejects duplicates: transactional RPC and unique constraints authored; database execution remains.
8. Feedback accepts valid and rejects invalid or duplicate responses: trusted RPC validates campaign/question/eligibility and duplicate constraints; execution remains.
9. Anonymous feedback remains anonymous: public RPC stores token-derived eligibility and does not expose respondent IDs to report roles; database execution remains.
10. Reports/exports respect permissions: summary RPCs and export audit checks authored; integration verification remains.
11. RLS blocks direct unauthorized queries: pgTAP tests authored; not executed.
12. All SRS acceptance criteria: not yet certified; see remaining verification states above.

## Deployment prerequisites

Use a dedicated Supabase staging project for Preview. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel Preview. Keep `SUPABASE_SECRET_KEY` only in a trusted local/server environment for the seed script or Edge Function. Apply migrations and run pgTAP against staging before using the app; do not point the seed script at Production.
