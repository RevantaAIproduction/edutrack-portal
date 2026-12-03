# Database schema

The schema is implemented in `supabase/migrations/20261203000100_initial_schema.sql`. Primary keys are UUIDs except append-only audit log IDs. Foreign keys preserve relationships across session, batch, trainer, student, campaign and feedback history.

| Table | Purpose and key rules |
|---|---|
| `profiles` | Auth user ID, email, name, protected role, active state. Role writes are admin-only. |
| `students` | Auth profile, name, unique registration number, email, mobile and enrollment status. |
| `trainers` | Auth profile, name, mobile and employment status. |
| `courses` | Title, description, expected duration and active state. |
| `batches` | Unique code, course, start/end dates, schedule and status. |
| `batch_students` | Enrollment history with joined/left dates; one active batch per student. |
| `trainer_assignments` | Effective trainer-to-batch date ranges; supports multiple assignments. |
| `sessions` | Batch, trainer, date, times and scheduled/conducted/cancelled state; duplicate time slot constrained. |
| `attendance_policies` | Versioned low threshold, late weight, leave denominator rule and lock period. |
| `attendance` | One student per session, status, marking user/time, and policy version. |
| `feedback_forms` | Form title, instructions, active period, status, owner and version. |
| `feedback_questions` | Versioned question type, required flag, order, options/scale labels and scoring weight. |
| `feedback_campaigns` | Form version, trainer, batch, course, hashed public token, schedule, anonymity and response rules. |
| `feedback_eligibility_tokens` | Hashed single-use invite codes separate from response content. No trainer-facing read policy. |
| `feedback_responses` | Campaign and submission time; student reference is nullable for anonymous campaigns. |
| `feedback_answers` | Validated JSON answer per response and question. |
| `audit_logs` | Actor, event, record, reason, time and structured event details. |

## Integrity and history

- `attendance(session_id, student_id)` is unique.
- Registration numbers and public token hashes are unique.
- Batch transfers close one `batch_students` date interval and open another so historical records stay attached to the original enrollment.
- Cancelled and future sessions are excluded from attendance calculation.
- An attendance row retains the calculation policy version used when it was marked.
- A campaign pins its form version. New form content is saved as a separate versioned form rather than changing campaign questions.
- Anonymous submissions use a null `student_id`. A separate single-use eligibility table stores only a hashed invite code and consumption time.

## Calculation rules

`attendance_summary(from_date, to_date)` considers conducted sessions through the current date. Present contributes 1; late contributes the configured weight; absent contributes 0; leave is excluded from the denominator only when that policy version says so. The low-attendance threshold comes from the active institute policy. `attendance_trend` uses the same status and date rules.

## Excluded domain

There are no fee, payment, debt, balance, dues or fee-report entities.
