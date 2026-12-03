# EduTrack SRS traceability matrix

Source: supplied 12-page Student Attendance & Trainer Feedback Portal SRS. Scope excludes fees, payments, dues, balances and fee reports. Vite + React + TypeScript + Supabase + Vercel is the approved architecture. Django and a separate Python/REST server are **Not Applicable** and are not functional gaps.

**Statuses:** Implemented = code exists; Partial = some behavior/workflow or operational evidence remains; Missing = no implementation/evidence; Not Applicable = superseded by the approved architecture. “Test evidence” distinguishes source/build checks from behavior tests. A feature with no test is not labelled Missing merely because it is untested.

| Requirement | Implementation location | Status | Test evidence | Remaining work |
| --- | --- | --- | --- | --- |
| Approved React/Vite/TypeScript frontend | `src/`, `vite.config.ts` | Implemented | Vite build passed earlier in this work; no latest rerun after login fix | Rerun build after changes |
| Supabase Auth, PostgreSQL, RLS, SQL operations and Edge Functions | `supabase/migrations/`, `supabase/functions/`, `src/lib/supabase.ts` | Implemented | Local build only; pgTAP could not connect because local Postgres/Docker is unavailable | Apply/test on isolated staging after confirmed project |
| Django/Python backend or separate hand-written REST API | Supabase Data API/RPC/Edge Functions | Not Applicable | Approved architecture decision | None |
| Admin dashboard and navigation | `src/pages/Dashboard.tsx`, `src/components/AppShell.tsx`, `src/main.tsx` | Implemented | Unit role affordance tests passed 4/4; no browser login | Run Admin workflow on staging |
| Management dashboard and read-only access | `Dashboard.tsx`, RLS policies in initial migration | Implemented | Role scope source tests passed; direct RLS tests not run | Run read/write denial checks with staging Management user |
| Trainer dashboard and assigned-batch navigation | `Dashboard.tsx`, `Academics.tsx`, RLS helpers | Implemented | No authenticated browser or database role tests | Verify assigned and unassigned batches on staging |
| Student dashboard and personal record navigation | `Dashboard.tsx`, `Attendance.tsx`, RLS policies | Implemented | No authenticated browser or database role tests | Verify cross-student denial on staging |
| User create/update, roles and active state | `AdminTools.tsx`, `supabase/functions/admin-create-user/` | Implemented | Source present; no Edge Function run | Test invite, role change, deactivation and audit in staging |
| Student records and enrollment history | `Students.tsx`, `AdminTools.tsx`, `batch_students` RPC/policies | Implemented | No data-backed test | Test CRUD, enrollment boundaries and historical records |
| Student transfer workflow | `AdminTools.tsx`, `transfer_student` SQL function | Implemented | No database execution | Test atomic transfer and preserved prior attendance |
| Trainer directory and editing | `Trainers.tsx`, `/trainers` route | Implemented | No browser or database test | Verify admin edit and Management read-only |
| Courses and batches | `Academics.tsx`, `AdminTools.tsx`, SQL policies | Implemented | No CRUD integration test | Exercise create/edit/archive and role restrictions |
| Trainer assignments and effective date ranges | `AdminTools.tsx`, `trainer_assignments` and assignment checks | Implemented | No SQL or browser test | Test start/end boundary and reassignment |
| Session scheduling and status management | `AdminTools.tsx`, `Sessions.tsx`, `transition_session` | Implemented | No database/browser test | Test scheduled/conducted/cancelled/reopen authorization |
| Attendance present/absent/late/leave records | `Attendance.tsx`, `mark_attendance` | Implemented | No database execution | Exercise all marks and duplicate rejection on staging |
| Attendance calculation policy, late weight and leave denominator | `Settings.tsx`, `attendance_summary`, `attendance_report_filtered` | Implemented | SQL not run | Verify denominator and rounding against known fixture results |
| Attendance lock window and Admin override | `correct_attendance`, `attendance_policies` | Implemented | SQL not run | Test before/after lock, Admin override and reason/audit |
| Attendance corrections and mandatory reason | `Attendance.tsx`, `correct_attendance` | Implemented | SQL not run | Test corrections as Admin/assigned Trainer; reject Management/Student |
| Initial attendance audit event | `mark_attendance` in completion migration | Implemented | pgTAP authored but not executed | Verify audit actor/event/details on staging |
| Feedback question types (text, paragraph, rating, numeric, single/multiple choice, dropdown) | `Feedback.tsx`, `feedback_questions`, trusted submission SQL | Implemented | No submission tests | Test valid/invalid payload for each question type |
| Feedback form editing, immutable versioning, ordering and scoring | `Feedback.tsx`, `save_feedback_form` | Implemented | Migration not executed | Verify edit creates new version while old campaign remains pinned |
| Form preview and active date configuration | `Feedback.tsx`, `feedback_forms` | Implemented | No browser/SQL test | Test preview and campaign date boundaries |
| Campaign schedule, audience, anonymity and duplicates | `Feedback.tsx`, `feedback_campaigns`, trusted submission SQL | Implemented | No database test | Exercise eligibility, dates and duplicate paths |
| Campaign response caps | `Feedback.tsx`, `submit_public_feedback_trusted` | Implemented | No database test | Concurrently test cap cannot be exceeded |
| QR generation and campaign link sharing | `Feedback.tsx` (`QRCodeSVG`, copy/email/messaging links) | Implemented | Source inspected; no browser test | Verify rendered QR opens valid campaign on mobile |
| Single-use invite links | `Feedback.tsx`, eligibility token table and submission function | Implemented | No database test | Verify token hashing, one-time use and invalid token rejection |
| Anonymous respondent privacy | trusted submission function and feedback RLS/aggregate policies | Implemented | pgTAP assertions authored, not run | Confirm null respondent identity and trainer cannot query raw answers |
| Minimum response threshold for aggregates | `feedback_aggregate` SQL function | Implemented | SQL not run | Test below/at threshold and role visibility |
| Role-scoped dashboard calculations | `Dashboard.tsx`, summary/trend functions | Implemented | No integration evidence | Compare all four dashboards with staged fixtures |
| Report date/course/batch/trainer/status filters | `Reports.tsx`, `attendance_report_filtered` | Implemented | SQL/UI not run | Verify combinations, empty results and role scopes |
| CSV/XLSX/PDF exports and export audit | `Reports.tsx`, `xlsx`, `jspdf`, `record_report_export` | Implemented | No export or RLS test | Download each format on staging and verify contents/audit |
| Authentication sign-in/out and password reset | `Login.tsx`, `ResetPassword.tsx`, Supabase Auth | Implemented | Playwright role tests did not run | Test all four hosted accounts and reset links |
| Client role metadata cannot authorize; protected profile role | initial migration policies and `profiles` | Implemented | No live RLS exercise | Verify role tampering fails via direct API |
| RLS isolation for Admin/Management/Trainer/Student | SQL policies and `supabase/tests/database/` | Implemented | pgTAP authored; not executed (no Docker/local DB; production project is off-limits) | Run complete pgTAP suite against dedicated staging |
| Auth rate limiting | Supabase hosted Auth settings | Partial | No project configuration inspected | Confirm exact Auth quotas/settings on staging |
| Public feedback rate limit | `public-feedback-submit`, rate-limit table/function | Implemented | Function not deployed/executed | Verify trusted gateway IP, threshold and HTTP 429 on staging |
| Data protection and secret separation | `.env.example`, Edge Functions, seed guard, RLS | Implemented | Static inspection; no penetration test | Verify Preview secret handling and inspect logs for sensitive data |
| Responsive desktop/mobile design | `styles.css`, `workflow.css`, `login-responsive.css` | Implemented | Source/build; no viewport matrix run | Browser-test key pages at mobile/tablet/desktop widths |
| Accessibility (labels, keyboard, contrast, screen reader behavior) | semantic form controls and selected ARIA in `src/` | Partial | No automated accessibility or manual assistive-tech audit | Complete WCAG-oriented audit and remediate findings |
| Pagination for large lists/reports | Current list pages query bounded or unbounded collections; no shared page controls found | Missing | Source search found no pagination controls/range navigation | Implement server-side pagination and test page boundaries/large datasets |
| Performance and bundle budget | Vite build output | Partial | Prior build passed with main bundle >500 kB advisory | Profile route chunks and large reports; reduce initial JS and measure Core Web Vitals |
| Backups and tested restoration | Hosted Supabase project settings/runbook only | Missing | No backup metadata or restore drill evidence | Enable/confirm backup plan, restore to a separate project, record smoke-test results |
| Monitoring, retention and alert routing | `docs/operations.md`; Supabase hosted logs | Partial | No project logs/retention/alerts inspected | Configure/verify alert routing and retention; define audit/data retention |
| API documentation/OpenAPI | `docs/api.md`, `supabase/openapi.yaml` | Implemented | YAML parsed successfully (11 paths); no live contract test | Keep endpoints/roles synchronized and validate against staging |
| Seed safety and four role fixtures | `scripts/seed-staging.ts`, staging guard | Implemented | Script not run; no confirmed staging credentials | Run only after dedicated staging reference and secret are supplied |
| Vercel Preview | `vercel.json`, Vite build setup | Partial | No Preview URL or deployment evidence | Configure Preview with a confirmed staging URL/key, deploy and test; do not touch Production |
| SRS acceptance criteria as a whole | Role routes, RLS, RPCs, reports, feedback and operations above | Partial | 4/4 unit tests passed previously; pgTAP and Playwright were blocked; no hosted acceptance run | Complete staging database and browser suites; retain evidence per criterion |

## Current blocking facts

- Local `.env.local` contains `https://your-staging-project.supabase.co` and a placeholder publishable key. This directly explains the login “Failed to fetch”: the app was calling a non-existent Supabase host. The login now validates configuration, disables sign-in/reset until valid project values are set, and shows a useful network/configuration message.
- Previously identified Supabase project `nadggyffjltfdobhhlfz` is classified as Production. It is not a safe staging target. No hosted DB operation or deploy was performed.
- Local Supabase/pgTAP could not start because Docker Engine was unavailable. The browser run could not reach the local Vite server due local socket restrictions. No staging credential file was present.
- Therefore no four-role hosted workflow, RLS, attendance, feedback anonymity, report export, backup/restore, or Vercel Preview acceptance is certified.
