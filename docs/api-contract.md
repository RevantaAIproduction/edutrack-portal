# API contract

The current contract uses Supabase's versioned Auth and PostgREST interfaces. Authentication uses Supabase Auth access tokens. PostgREST applies RLS to every protected record query; policies and functions return no data outside the caller's row scope.

| Area | Supabase route or operation | Access |
|---|---|---|
| Sign-in, refresh, logout | `/auth/v1/token`, `/auth/v1/logout` via `supabase.auth` | Supabase Auth; throttled by Auth configuration. |
| Password recovery | `/auth/v1/recover`, `/auth/v1/user` via `resetPasswordForEmail` and `updateUser` | Time-limited Auth recovery flow. |
| Profiles, students, trainers | `/rest/v1/profiles`, `/rest/v1/students`, `/rest/v1/trainers` | RLS; role and ownership filtered. |
| Courses, batches, enrollments, assignments, sessions | `/rest/v1/courses`, `/batches`, `/batch_students`, `/trainer_assignments`, `/sessions` | RLS; admin writes, scoped reads. |
| Attendance | `/rest/v1/attendance`, `/rest/v1/rpc/mark_attendance`, `/rpc/correct_attendance`, `/rpc/attendance_summary`, `/rpc/attendance_trend` | RLS reads; authorized transactional RPC writes. |
| Feedback forms and questions | `/rest/v1/feedback_forms`, `/rest/v1/feedback_questions`, `/rest/v1/rpc/create_feedback_form` | Form permissions and pinned versions. |
| Campaigns and public form | `/rest/v1/feedback_campaigns`, `/rest/v1/rpc/get_public_feedback` | Role-scoped campaigns; public token is hashed and window checked. |
| Feedback submit | `/rest/v1/rpc/submit_public_feedback` | Anonymous/identified rules, one-time invite checks, response limits and server validation. |
| Feedback analytics | `/rest/v1/rpc/feedback_aggregate`, `/rpc/feedback_campaign_stats` | Management or assigned trainer; content aggregate suppressed below minimum. |
| Reports and audit | `/rest/v1/rpc/attendance_summary`, filtered records, `/rpc/record_report_export`, `/rest/v1/audit_logs` | RLS and role-specific report permissions. |
| Admin account invitation | `/functions/v1/admin-create-user` | Active admin bearer token; request origins restricted by server configuration. |

## Validation and errors

The client uses the Supabase JavaScript SDK. Database functions reject invalid assignment, session, student, campaign, date, question, response-limit and duplicate conditions with a SQL error; the SDK exposes a structured `error` object. Unauthenticated and unauthorized calls are rejected by Auth, PostgREST grants and RLS. Client filters are for convenience only and are not trusted for authorization.

## Reporting exports

Attendance reports include the requested dates and the attendance policy used. The report export RPC records the actor, report type and selected filters in `audit_logs`. CSV, workbook and printable PDF output are generated from rows returned by authorized queries; no export endpoint bypasses RLS.
