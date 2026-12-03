# EduTrack API reference

EduTrack uses Supabase Auth, the generated PostgREST Data API, PostgreSQL RPCs, and Supabase Edge Functions. This is the agreed React + Supabase architecture; it does not require a separate Django service or hand-written REST server.

The machine-readable contract for the business endpoints is [`openapi.yaml`](../supabase/openapi.yaml). Supabase's generated table API is additionally described in the Supabase Dashboard under Integrations → Data API.

## Authentication and permissions

- Browser requests use `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. A publishable key identifies the project and is not a permission grant.
- Supabase Auth supplies the user's access token. PostgreSQL reads the authoritative role from `public.profiles`; client metadata is not used for authorization.
- RLS filters generated table reads and rejects unauthorized writes. Trusted mutations are exposed through narrow RPCs or Edge Functions.
- `SUPABASE_SECRET_KEY` is server-only. It is used by the Edge Functions and local staging seed process; never put it in a `VITE_` variable.
- Management is read-only for institute data and attendance. Trainers are restricted to current assignments. Students are restricted to their own profile/attendance and eligible campaign submissions.

## Business endpoints

### Attendance

`POST /rest/v1/rpc/mark_attendance` accepts `{ "target_session": "uuid", "marks": [{"student_id":"uuid","status":"present|absent|late|leave"}] }`. Admins and assigned trainers can mark attendance; the transaction rejects closed/future sessions, unassigned trainers, ineligible students, and duplicate session/student rows. Each inserted mark is audited.

`POST /rest/v1/rpc/correct_attendance` accepts `{ "target_attendance":"uuid", "new_status":"present|absent|late|leave", "correction":"reason", "admin_override":false }`. It requires a reason and records the previous and new values. Admins can override the configured lock; assigned trainers can correct within the permitted window.

`POST /rest/v1/rpc/transition_session` accepts `{ "target_session":"uuid", "new_status":"scheduled|conducted|cancelled" }`. Admins manage all transitions; assigned trainers may mark an eligible past session conducted. Transitions create audit records.

`POST /rest/v1/rpc/attendance_report_filtered` accepts date and optional course, batch, trainer, and attendance-status filters. RLS still limits the returned records to the caller's role scope.

### Feedback

`POST /rest/v1/rpc/save_feedback_form` accepts a form title, instructions, active dates, and an ordered array of questions with type, required flag, settings, and scoring weight. Editing creates a new immutable version; existing campaigns keep their original question set. Admins can edit all forms; trainers can edit forms they created.

`POST /rest/v1/rpc/get_public_feedback` accepts `{ "token":"opaque-campaign-token" }`. It returns only an active, in-window form and its question metadata.

`POST /functions/v1/public-feedback-submit` accepts `{ "token":"opaque-campaign-token", "eligibility_token":"single-use-token", "answers":[{"question_id":"uuid","answer":4}] }`. It applies a per-client-IP attempt limit before invoking the trusted submission function. If a campaign is identified rather than anonymous, the request must include a valid student Auth session. The database validates campaign dates, eligibility, response limits, required fields, answer types/ranges, and duplicate policy atomically. The response does not include a response ID.

`POST /rest/v1/rpc/feedback_aggregate` accepts `{ "target_campaign":"uuid" }`. Only management and the assigned trainer can obtain aggregate results; values are suppressed until the campaign minimum response count is reached. Raw anonymous answers are not exposed to trainers.

### Administration and reporting

`POST /functions/v1/admin-create-user` supports account creation and account role/active-state updates. It requires an active Admin profile. Auth Admin API credentials remain inside the function. Account and role changes are audited.

`POST /rest/v1/rpc/transfer_student` accepts `{ "target_student":"uuid", "target_batch":"uuid", "transfer_date":"YYYY-MM-DD" }`. Admin only. It closes the previous enrollment and creates the new enrollment in one transaction while preserving historical links.

`POST /rest/v1/rpc/record_report_export` accepts `{ "report_name":"...", "report_filters":{} }`. Admin, Management, and Trainer may export only reports within their RLS scope; each export is audited.

## Error handling

Supabase returns HTTP/PostgREST errors for rejected requests. The UI must surface validation errors without disclosing inaccessible record existence. Edge Function submission errors use JSON `{ "error": "..." }`; rate-limited callers receive HTTP 429.
