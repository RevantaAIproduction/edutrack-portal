begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='profiles'), 'profiles have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='courses'), 'courses have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='trainers'), 'trainers have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='students'), 'students have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='batches'), 'batches have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='batch_students'), 'enrollments have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='trainer_assignments'), 'trainer assignments have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='sessions'), 'sessions have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='attendance_policies'), 'attendance policies have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='attendance'), 'attendance has row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_forms'), 'forms have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_questions'), 'questions have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_campaigns'), 'campaigns have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_responses'), 'responses have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_answers'), 'answers have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_eligibility_tokens'), 'eligibility tokens have row level security');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='audit_logs'), 'audit logs have row level security');

select ok(not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname ~* '(fee|payment|balance|dues)'), 'out of scope fee and payment tables do not exist');
select ok(exists(select 1 from pg_constraint where conrelid='public.attendance'::regclass and contype='u' and conkey=array[(select attnum from pg_attribute where attrelid='public.attendance'::regclass and attname='session_id'),(select attnum from pg_attribute where attrelid='public.attendance'::regclass and attname='student_id')]::smallint[]), 'attendance is unique per session and student');
select ok(exists(select 1 from pg_constraint where conrelid='public.feedback_campaigns'::regclass and conname='feedback_campaigns_public_token_hash_key'), 'public campaign token hashes are unique');
select ok((select count(*)=3 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('mark_attendance','correct_attendance','submit_public_feedback') and p.prosecdef and coalesce(array_to_string(p.proconfig,','),'') like '%search_path=%'), 'trusted mutation functions use a fixed search path');

set local role anon;
select throws_ok($$insert into public.courses(title) values ('Unauthorized write')$$, '42501', null, 'anonymous users cannot write course data');
reset role;
select ok(public.current_role() is null, 'authorization role comes from a protected profile record');
select ok(exists(select 1 from pg_policy where polrelid='public.feedback_responses'::regclass and polname='responses restricted to management'), 'raw responses are not exposed to trainers');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='feedback_submission_rate_limits'), 'feedback submission rate limits have row level security');
select ok(not has_function_privilege('anon','public.submit_public_feedback(text,jsonb,text)','execute'), 'anonymous clients must submit through the rate-limited edge function');
select ok(has_function_privilege('service_role','public.submit_public_feedback_trusted(text,jsonb,text,uuid)','execute'), 'trusted feedback submission is limited to the server role');
select ok(has_function_privilege('authenticated','public.save_feedback_form(uuid,text,text,timestamp with time zone,timestamp with time zone,jsonb)','execute'), 'authenticated callers can use role-checked versioned form saving');
select * from finish();
rollback;
