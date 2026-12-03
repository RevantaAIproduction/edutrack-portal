create extension if not exists pgcrypto with schema extensions;

create type public.app_role as enum ('admin', 'management', 'trainer', 'student');
create type public.enrollment_status as enum ('active', 'completed', 'paused', 'withdrawn');
create type public.entity_status as enum ('active', 'inactive', 'archived');
create type public.session_status as enum ('scheduled', 'conducted', 'cancelled');
create type public.attendance_status as enum ('present', 'absent', 'late', 'leave');
create type public.question_type as enum ('short_text', 'paragraph', 'star_rating', 'numeric_scale', 'single_choice', 'multiple_choice', 'dropdown');
create type public.campaign_status as enum ('draft', 'published', 'closed', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.app_role not null default 'student',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.courses (
  id uuid primary key default gen_random_uuid(), title text not null, description text not null default '',
  expected_duration integer not null default 0 check (expected_duration >= 0), status public.entity_status not null default 'active',
  created_at timestamptz not null default now()
);
create table public.trainers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles(id), full_name text not null,
  phone text not null default '', employment_status public.entity_status not null default 'active', created_at timestamptz not null default now()
);
create table public.students (
  id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles(id), full_name text not null,
  registration_no text not null unique, phone text not null default '', email text not null,
  enrollment_status public.enrollment_status not null default 'active', created_at timestamptz not null default now()
);
create table public.batches (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id), batch_code text not null unique,
  starts_on date not null, ends_on date, schedule jsonb not null default '{}'::jsonb,
  status public.entity_status not null default 'active', check (ends_on is null or ends_on >= starts_on), created_at timestamptz not null default now()
);
create table public.batch_students (
  id uuid primary key default gen_random_uuid(), batch_id uuid not null references public.batches(id), student_id uuid not null references public.students(id),
  joined_at date not null default current_date, left_at date, created_at timestamptz not null default now(),
  check (left_at is null or left_at >= joined_at)
);
create unique index batch_students_one_active on public.batch_students(student_id) where left_at is null;
create index batch_students_batch on public.batch_students(batch_id, left_at);
create table public.trainer_assignments (
  id uuid primary key default gen_random_uuid(), batch_id uuid not null references public.batches(id), trainer_id uuid not null references public.trainers(id),
  starts_on date not null, ends_on date, check (ends_on is null or ends_on >= starts_on), created_at timestamptz not null default now()
);
create index trainer_assignments_lookup on public.trainer_assignments(trainer_id, batch_id, starts_on, ends_on);
create table public.sessions (
  id uuid primary key default gen_random_uuid(), batch_id uuid not null references public.batches(id), trainer_id uuid not null references public.trainers(id),
  session_date date not null, starts_at time not null, ends_at time not null, status public.session_status not null default 'scheduled',
  created_at timestamptz not null default now(), check (ends_at > starts_at), unique(batch_id, trainer_id, session_date, starts_at)
);
create index sessions_batch_date on public.sessions(batch_id, session_date);
create table public.attendance_policies (
  id uuid primary key default gen_random_uuid(), version integer not null unique, low_attendance_threshold numeric(5,2) not null default 75 check (low_attendance_threshold between 0 and 100),
  late_weight numeric(4,3) not null default 1 check (late_weight between 0 and 1), leave_excluded boolean not null default true,
  lock_after_hours integer not null default 48 check (lock_after_hours >= 0), effective_from timestamptz not null default now(), created_by uuid references public.profiles(id)
);
insert into public.attendance_policies(version,effective_from) values (1,'1970-01-01T00:00:00Z');
create table public.attendance (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references public.sessions(id), student_id uuid not null references public.students(id),
  status public.attendance_status not null, marked_by uuid not null references public.profiles(id), marked_at timestamptz not null default now(),
  policy_version integer not null references public.attendance_policies(version), correction_reason text,
  unique(session_id, student_id)
);
create index attendance_student_session on public.attendance(student_id, session_id);
create table public.feedback_forms (
  id uuid primary key default gen_random_uuid(), title text not null, instructions text not null default '',
  status public.entity_status not null default 'active', version integer not null default 1, active_from timestamptz, active_to timestamptz,
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), unique(id, version),
  check (active_to is null or active_from is null or active_to > active_from)
);
create table public.feedback_questions (
  id uuid primary key default gen_random_uuid(), form_id uuid not null, form_version integer not null, prompt text not null,
  question_type public.question_type not null, required boolean not null default true, display_order integer not null default 0,
  settings jsonb not null default '{}'::jsonb, scoring_weight numeric(7,3) not null default 1 check (scoring_weight >= 0),
  foreign key (form_id, form_version) references public.feedback_forms(id, version) on delete cascade, unique(form_id, form_version, display_order)
);
create table public.feedback_campaigns (
  id uuid primary key default gen_random_uuid(), form_id uuid not null references public.feedback_forms(id), form_version integer not null,
  trainer_id uuid not null references public.trainers(id), batch_id uuid not null references public.batches(id), course_id uuid not null references public.courses(id),
  public_token_hash text not null unique, opens_at timestamptz not null, closes_at timestamptz not null,
  status public.campaign_status not null default 'draft', anonymous boolean not null default true,
  response_limit integer, minimum_responses integer not null default 5 check (minimum_responses >= 1),
  allow_multiple boolean not null default false, created_by uuid not null references public.profiles(id), published_at timestamptz,
  created_at timestamptz not null default now(), foreign key (form_id, form_version) references public.feedback_forms(id, version),
  check (closes_at > opens_at), check (response_limit is null or response_limit > 0)
);
create index feedback_campaigns_scope on public.feedback_campaigns(trainer_id, batch_id, status, opens_at, closes_at);
create table public.feedback_responses (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.feedback_campaigns(id),
  student_id uuid references public.students(id), submitted_at timestamptz not null default now(),
  eligibility_hash text, check ((student_id is null) or (eligibility_hash is null))
);
create unique index feedback_response_eligibility_unique on public.feedback_responses(campaign_id, eligibility_hash) where eligibility_hash is not null;
create index feedback_responses_campaign on public.feedback_responses(campaign_id, submitted_at);
create table public.feedback_eligibility_tokens (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.feedback_campaigns(id) on delete cascade,
  token_hash text not null, issued_at timestamptz not null default now(), consumed_at timestamptz,
  unique(campaign_id, token_hash)
);
alter table public.feedback_eligibility_tokens enable row level security;
create policy "eligibility token access through trusted functions" on public.feedback_eligibility_tokens for all to authenticated using (false) with check (false);
grant all on public.feedback_eligibility_tokens to authenticated, anon;
create table public.feedback_answers (
  id uuid primary key default gen_random_uuid(), response_id uuid not null references public.feedback_responses(id) on delete cascade,
  question_id uuid not null references public.feedback_questions(id), answer jsonb not null, unique(response_id, question_id)
);
create table public.audit_logs (
  id bigint generated always as identity primary key, actor_user_id uuid references public.profiles(id), action text not null,
  entity_type text not null, entity_id text, reason text, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index audit_logs_created_at on public.audit_logs(created_at desc);

create or replace function public.current_role() returns public.app_role
language sql stable security definer set search_path = '' as $$ select role from public.profiles where id = (select auth.uid()) and is_active $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(public.current_role() = 'admin', false) $$;
create or replace function public.is_management() returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(public.current_role() in ('admin','management'), false) $$;
create or replace function public.is_assigned_trainer(target_batch uuid, on_date date default current_date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.trainer_assignments a join public.trainers t on t.id = a.trainer_id
    where t.user_id = (select auth.uid()) and a.batch_id = target_batch and a.starts_on <= on_date and (a.ends_on is null or a.ends_on >= on_date))
$$;
create or replace function public.owns_student(target_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.students s where s.id=target_student and s.user_id=(select auth.uid())) $$;
create or replace function public.is_my_trainer(target_trainer uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.trainers t where t.id=target_trainer and t.user_id=(select auth.uid())) $$;
create or replace function public.is_student_in_my_batch(target_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.batch_students bs where bs.student_id=target_student and bs.left_at is null and public.is_assigned_trainer(bs.batch_id))
$$;
create or replace function public.is_my_batch(target_batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.batch_students bs where bs.batch_id=target_batch and bs.left_at is null and public.owns_student(bs.student_id))
$$;
create or replace function public.is_peer_trainer_for_batch(target_trainer uuid,target_batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.trainer_assignments mine join public.trainers mt on mt.id=mine.trainer_id
    join public.trainer_assignments peer on peer.batch_id=mine.batch_id where mt.user_id=(select auth.uid()) and peer.trainer_id=target_trainer
    and mine.batch_id=target_batch and mine.starts_on<=current_date and (mine.ends_on is null or mine.ends_on>=current_date))
$$;
create or replace function public.has_course_scope(target_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.batches b where b.course_id=target_course and (public.is_assigned_trainer(b.id) or public.is_my_batch(b.id)))
$$;
create or replace function public.has_form_scope(target_form uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.feedback_forms f where f.id=target_form and (f.created_by=(select auth.uid()) or exists(select 1 from public.feedback_campaigns c where c.form_id=f.id and (public.is_management() or c.created_by=(select auth.uid()) or public.is_assigned_trainer(c.batch_id) or public.is_my_batch(c.batch_id)))))
$$;

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.trainers enable row level security;
alter table public.students enable row level security;
alter table public.batches enable row level security;
alter table public.batch_students enable row level security;
alter table public.trainer_assignments enable row level security;
alter table public.sessions enable row level security;
alter table public.attendance_policies enable row level security;
alter table public.attendance enable row level security;
alter table public.feedback_forms enable row level security;
alter table public.feedback_questions enable row level security;
alter table public.feedback_campaigns enable row level security;
alter table public.feedback_responses enable row level security;
alter table public.feedback_answers enable row level security;
alter table public.audit_logs enable row level security;

create policy "profile self or admin" on public.profiles for select to authenticated using (id=(select auth.uid()) or public.is_admin() or public.is_management());
create policy "admin manages profiles" on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "active profile visible to authorized roles" on public.profiles for select to authenticated using (is_active and public.current_role() in ('admin','management'));
create policy "courses visible by scope" on public.courses for select to authenticated using (public.is_management() or public.has_course_scope(id));
create policy "admin manages courses" on public.courses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "trainers visible by scope" on public.trainers for select to authenticated using (public.is_management() or public.is_my_trainer(id) or exists(select 1 from public.trainer_assignments a where a.trainer_id=id and public.is_peer_trainer_for_batch(id,a.batch_id)));
create policy "admin manages trainers" on public.trainers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "students visible by scope" on public.students for select to authenticated using (public.is_management() or user_id=(select auth.uid()) or public.is_student_in_my_batch(id));
create policy "admin manages students" on public.students for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "batches visible by scope" on public.batches for select to authenticated using (public.is_management() or public.is_assigned_trainer(id) or public.is_my_batch(id));
create policy "admin manages batches" on public.batches for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "enrollments visible by scope" on public.batch_students for select to authenticated using (public.is_management() or public.is_assigned_trainer(batch_id) or public.owns_student(student_id));
create policy "admin manages enrollments" on public.batch_students for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "assignments visible by scope" on public.trainer_assignments for select to authenticated using (public.is_management() or public.is_assigned_trainer(batch_id) or public.is_my_trainer(trainer_id));
create policy "admin manages assignments" on public.trainer_assignments for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "sessions visible by scope" on public.sessions for select to authenticated using (public.is_management() or public.is_assigned_trainer(batch_id, session_date) or public.is_my_batch(batch_id));
create policy "admin manages sessions" on public.sessions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "active attendance policy readable" on public.attendance_policies for select to authenticated using (public.current_role() is not null);
create policy "admin manages attendance policy" on public.attendance_policies for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "attendance visible by scope" on public.attendance for select to authenticated using (public.is_management() or public.owns_student(student_id) or exists(select 1 from public.sessions s where s.id=session_id and public.is_assigned_trainer(s.batch_id,s.session_date)));
create policy "attendance changes via rpc only" on public.attendance for insert to authenticated with check (false);
create policy "attendance updates via rpc only" on public.attendance for update to authenticated using (false) with check (false);
create policy "feedback forms readable by scope" on public.feedback_forms for select to authenticated using (public.is_management() or public.has_form_scope(id));
create policy "admin manages forms" on public.feedback_forms for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "questions readable by form scope" on public.feedback_questions for select to authenticated using (public.is_management() or public.has_form_scope(form_id));
create policy "admin manages questions" on public.feedback_questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "campaigns visible by scope" on public.feedback_campaigns for select to authenticated using (public.is_management() or created_by=(select auth.uid()) or public.is_assigned_trainer(batch_id) or public.is_my_batch(batch_id));
create policy "authorized campaign creation" on public.feedback_campaigns for insert to authenticated with check (public.is_admin() or (public.current_role()='trainer' and public.is_assigned_trainer(batch_id) and exists(select 1 from public.trainers t where t.id=trainer_id and t.user_id=(select auth.uid())) and exists(select 1 from public.batches b where b.id=batch_id and b.course_id=course_id)));
create policy "admin updates campaigns" on public.feedback_campaigns for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "responses restricted to management" on public.feedback_responses for select to authenticated using (public.is_management() or (student_id is not null and public.owns_student(student_id)));
create policy "responses via submit rpc only" on public.feedback_responses for insert to anon, authenticated with check (false);
create policy "answers restricted to management" on public.feedback_answers for select to authenticated using (public.is_management() or exists(select 1 from public.feedback_responses r where r.id=response_id and r.student_id is not null and public.owns_student(r.student_id)));
create policy "answers via submit rpc only" on public.feedback_answers for insert to anon, authenticated with check (false);
create policy "audit admin and management read" on public.audit_logs for select to authenticated using (public.is_management());
create policy "audit writes by functions only" on public.audit_logs for insert to authenticated with check (false);

create or replace function public.mark_attendance(target_session uuid, marks jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare s public.sessions; profile_role public.app_role; policy_row public.attendance_policies; entry jsonb; student_key uuid; status_value public.attendance_status; inserted integer := 0;
begin
  select * into s from public.sessions where id=target_session for update;
  if not found or s.status = 'cancelled' or s.session_date > current_date then raise exception 'Session is not open for attendance'; end if;
  select role into profile_role from public.profiles where id=(select auth.uid()) and is_active;
  if profile_role is null or (profile_role <> 'admin' and not public.is_assigned_trainer(s.batch_id,s.session_date)) then raise exception 'Not assigned to this session'; end if;
  select * into policy_row from public.attendance_policies where effective_from <= (s.session_date+s.ends_at) order by effective_from desc,version desc limit 1;
  if not found then raise exception 'Attendance policy is not configured for this session'; end if;
  if now() > (s.session_date + s.ends_at) + make_interval(hours => policy_row.lock_after_hours) and profile_role <> 'admin' then raise exception 'Attendance is locked'; end if;
  if jsonb_typeof(marks) <> 'array' or jsonb_array_length(marks)=0 then raise exception 'Attendance marks are required'; end if;
  for entry in select * from jsonb_array_elements(marks) loop
    student_key := (entry->>'student_id')::uuid; status_value := (entry->>'status')::public.attendance_status;
    if not exists(select 1 from public.batch_students bs where bs.batch_id=s.batch_id and bs.student_id=student_key and bs.joined_at<=s.session_date and (bs.left_at is null or bs.left_at>=s.session_date)) then raise exception 'Student is not enrolled for the session'; end if;
    insert into public.attendance(session_id,student_id,status,marked_by,policy_version) values(target_session,student_key,status_value,(select auth.uid()),policy_row.version);
    inserted := inserted + 1;
  end loop;
  return inserted;
end $$;
revoke all on function public.mark_attendance(uuid,jsonb) from public;
grant execute on function public.mark_attendance(uuid,jsonb) to authenticated;

create or replace function public.transition_session(target_session uuid, new_status public.session_status)
returns public.sessions language plpgsql security definer set search_path = '' as $$
declare s public.sessions; role_value public.app_role;
begin
  select * into s from public.sessions where id=target_session for update;
  if not found then raise exception 'Session not found'; end if;
  role_value:=public.current_role();
  if role_value is null then raise exception 'Active account required'; end if;
  if new_status='cancelled' and role_value<>'admin' then raise exception 'Only an administrator can cancel a session'; end if;
  if new_status='conducted' and not (role_value='admin' or (role_value='trainer' and public.is_assigned_trainer(s.batch_id,s.session_date))) then raise exception 'Not authorized to close this session'; end if;
  if new_status='conducted' and s.session_date>current_date then raise exception 'A future session cannot be marked conducted'; end if;
  if new_status='scheduled' and role_value<>'admin' then raise exception 'Only an administrator can reopen a session'; end if;
  update public.sessions set status=new_status where id=target_session returning * into s;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details) values((select auth.uid()),'session.status_change','sessions',s.id::text,jsonb_build_object('new_status',new_status));
  return s;
end $$;
revoke all on function public.transition_session(uuid,public.session_status) from public;
grant execute on function public.transition_session(uuid,public.session_status) to authenticated;

create or replace function public.transfer_student(target_student uuid, target_batch uuid, transfer_date date)
returns public.batch_students language plpgsql security definer set search_path = '' as $$
declare current_enrollment public.batch_students; created public.batch_students;
begin
  if public.current_role()<>'admin' then raise exception 'Administrator access is required'; end if;
  select * into current_enrollment from public.batch_students where student_id=target_student and left_at is null for update;
  if not found then raise exception 'Student has no active batch enrollment'; end if;
  if current_enrollment.batch_id=target_batch or transfer_date<=current_enrollment.joined_at then raise exception 'Choose a new batch and a transfer date after the current enrollment began'; end if;
  if not exists(select 1 from public.batches b where b.id=target_batch and b.status='active' and b.starts_on<=transfer_date and (b.ends_on is null or b.ends_on>=transfer_date)) then raise exception 'Target batch is not active on that date'; end if;
  update public.batch_students set left_at=transfer_date-1 where id=current_enrollment.id;
  insert into public.batch_students(batch_id,student_id,joined_at) values(target_batch,target_student,transfer_date) returning * into created;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details) values((select auth.uid()),'student.batch_transfer','batch_students',created.id::text,jsonb_build_object('from_batch',current_enrollment.batch_id,'to_batch',target_batch,'effective_date',transfer_date));
  return created;
end $$;
revoke all on function public.transfer_student(uuid,uuid,date) from public;
grant execute on function public.transfer_student(uuid,uuid,date) to authenticated;

create or replace function public.correct_attendance(target_attendance uuid, new_status public.attendance_status, correction text, admin_override boolean default false)
returns public.attendance language plpgsql security definer set search_path = '' as $$
declare old_row public.attendance; previous_status public.attendance_status; sess public.sessions; policy_row public.attendance_policies;
begin
  if length(trim(coalesce(correction,''))) < 5 then raise exception 'Correction reason is required'; end if;
  select * into old_row from public.attendance where id=target_attendance for update;
  if not found then raise exception 'Attendance record not found'; end if;
  previous_status := old_row.status;
  select * into sess from public.sessions where id=old_row.session_id;
  select * into policy_row from public.attendance_policies where version=old_row.policy_version;
  if public.current_role()='admin' then null;
  elsif public.current_role()='trainer' and not admin_override and now() <= (sess.session_date + sess.ends_at)+make_interval(hours=>policy_row.lock_after_hours) and public.is_assigned_trainer(sess.batch_id,sess.session_date) then null;
  else raise exception 'Not authorized to correct this attendance'; end if;
  update public.attendance set status=new_status, marked_by=(select auth.uid()), marked_at=now(), correction_reason=trim(correction) where id=target_attendance returning * into old_row;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,reason,details) values((select auth.uid()),'attendance.correct','attendance',target_attendance::text,trim(correction),jsonb_build_object('old_status',previous_status,'new_status',new_status,'admin_override',admin_override));
  return old_row;
end $$;
revoke all on function public.correct_attendance(uuid,public.attendance_status,text,boolean) from public;
grant execute on function public.correct_attendance(uuid,public.attendance_status,text,boolean) to authenticated;

create or replace function public.submit_public_feedback(token text, answers jsonb, eligibility_token text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.feedback_campaigns; response_id uuid; q public.feedback_questions; a jsonb; value jsonb; identity_id uuid; eligibility text;
begin
  select * into c from public.feedback_campaigns where public_token_hash=encode(extensions.digest(token,'sha256'),'hex') and status='published' and now() between opens_at and closes_at;
  if not found then raise exception 'Campaign link is invalid or closed'; end if;
  if c.response_limit is not null and (select count(*) from public.feedback_responses where campaign_id=c.id)>=c.response_limit then raise exception 'Campaign response limit reached'; end if;
  if jsonb_typeof(answers)<>'array' then raise exception 'Answers must be a list'; end if;
  if not c.allow_multiple then
    if eligibility_token is null then raise exception 'A single-use eligibility token is required for this campaign'; end if;
    update public.feedback_eligibility_tokens set consumed_at=now()
      where campaign_id=c.id and token_hash=encode(extensions.digest(eligibility_token,'sha256'),'hex') and consumed_at is null;
    if not found then raise exception 'Eligibility token is invalid or already used'; end if;
    eligibility:=encode(extensions.digest(eligibility_token,'sha256'),'hex');
  end if;
  if not c.anonymous then
    if (select auth.uid()) is null then raise exception 'Student sign-in is required'; end if;
    select id into identity_id from public.students where user_id=(select auth.uid());
    if identity_id is null then raise exception 'Student account required'; end if;
    if not exists(select 1 from public.batch_students bs where bs.student_id=identity_id and bs.batch_id=c.batch_id and bs.joined_at<=current_date and (bs.left_at is null or bs.left_at>=current_date)) then raise exception 'Student is not eligible for this campaign'; end if;
    if not c.allow_multiple and exists(select 1 from public.feedback_responses r where r.campaign_id=c.id and r.student_id=identity_id) then raise exception 'A response has already been submitted'; end if;
  end if;
  if not c.anonymous and eligibility_token is not null then eligibility:=encode(extensions.digest(eligibility_token,'sha256'),'hex'); end if;
  insert into public.feedback_responses(campaign_id,student_id,eligibility_hash) values(c.id,case when c.anonymous then null else identity_id end,case when c.anonymous then eligibility else null end) returning id into response_id;
  if exists(select 1 from jsonb_array_elements(answers) as item(answer) where not exists(select 1 from public.feedback_questions qx where qx.id=(item.answer->>'question_id')::uuid and qx.form_id=c.form_id and qx.form_version=c.form_version)) then raise exception 'Answer references an invalid question'; end if;
  for q in select * from public.feedback_questions where form_id=c.form_id and form_version=c.form_version loop
    select item.answer into a from jsonb_array_elements(answers) as item(answer) where item.answer->>'question_id'=q.id::text limit 1;
    value := a->'answer';
    if q.required and (a is null or value is null or value='null'::jsonb or value='""'::jsonb) then raise exception 'Required answer missing'; end if;
    if a is not null then
      if q.question_type in ('star_rating','numeric_scale') and (value::text !~ '^[0-9]+([.][0-9]+)?$' or (value#>>'{}')::numeric < coalesce((q.settings->>'min')::numeric,1) or (value#>>'{}')::numeric > coalesce((q.settings->>'max')::numeric,5)) then raise exception 'Numeric answer is out of range'; end if;
      if q.question_type in ('short_text','paragraph') and jsonb_typeof(value)<>'string' then raise exception 'Text answer is invalid'; end if;
      if q.question_type='short_text' and length(value#>>'{}')>500 then raise exception 'Text answer is too long'; end if;
      if q.question_type='paragraph' and length(value#>>'{}')>4000 then raise exception 'Text answer is too long'; end if;
      if q.question_type in ('single_choice','dropdown') and (jsonb_typeof(value)<>'string' or not ((q.settings->'options') ? (value#>>'{}'))) then raise exception 'Choice answer is invalid'; end if;
      if q.question_type='multiple_choice' and (jsonb_typeof(value)<>'array' or exists(select 1 from jsonb_array_elements_text(value) as option_value(choice) where not ((q.settings->'options') ? option_value.choice))) then raise exception 'Choice answer is invalid'; end if;
      insert into public.feedback_answers(response_id,question_id,answer) values(response_id,q.id,value);
    end if;
    a := null;
  end loop;
  if (select count(*) from jsonb_array_elements(answers)) <> (select count(distinct item.answer->>'question_id') from jsonb_array_elements(answers) as item(answer)) then raise exception 'Duplicate answers are not allowed'; end if;
  return response_id;
end $$;
revoke all on function public.submit_public_feedback(text,jsonb,text) from public;
grant execute on function public.submit_public_feedback(text,jsonb,text) to anon, authenticated;

create or replace function public.get_public_feedback(token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.feedback_campaigns; result jsonb;
begin
  select * into c from public.feedback_campaigns where public_token_hash=encode(extensions.digest(token,'sha256'),'hex') and status='published' and now() between opens_at and closes_at;
  if not found then return jsonb_build_object('available',false); end if;
  select jsonb_build_object('available',true,'anonymous',c.anonymous,'campaign',jsonb_build_object('id',c.id,'closes_at',c.closes_at,'requires_eligibility',not c.allow_multiple),
    'form',jsonb_build_object('title',f.title,'instructions',f.instructions),
    'questions',coalesce(jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'type',q.question_type,'required',q.required,'settings',q.settings) order by q.display_order) filter(where q.id is not null),'[]'::jsonb))
    into result from public.feedback_forms f left join public.feedback_questions q on q.form_id=f.id and q.form_version=c.form_version where f.id=c.form_id group by f.id;
  return coalesce(result,jsonb_build_object('available',false));
end $$;
revoke all on function public.get_public_feedback(text) from public;
grant execute on function public.get_public_feedback(text) to anon, authenticated;

create or replace function public.issue_feedback_eligibility_tokens(target_campaign uuid, token_count integer)
returns table(token text) language plpgsql security definer set search_path = '' as $$
declare c public.feedback_campaigns; raw_token text;
begin
  if not public.is_admin() and not exists(select 1 from public.feedback_campaigns x where x.id=target_campaign and x.created_by=(select auth.uid()) and public.is_assigned_trainer(x.batch_id)) then raise exception 'Not authorized to issue campaign tokens'; end if;
  select * into c from public.feedback_campaigns where id=target_campaign and status in ('draft','published');
  if not found or token_count<1 or token_count>5000 then raise exception 'Invalid campaign or token count'; end if;
  for i in 1..token_count loop
    raw_token := encode(extensions.gen_random_bytes(24),'hex');
    insert into public.feedback_eligibility_tokens(campaign_id,token_hash) values(c.id,encode(extensions.digest(raw_token,'sha256'),'hex'));
    token := raw_token; return next;
  end loop;
end $$;
revoke all on function public.issue_feedback_eligibility_tokens(uuid,integer) from public;
grant execute on function public.issue_feedback_eligibility_tokens(uuid,integer) to authenticated;

create or replace function public.attendance_summary(from_date date default null, to_date date default null)
returns table(student_id uuid, eligible_sessions bigint, attended numeric, percentage numeric, threshold numeric)
language sql stable security invoker set search_path = '' as $$
  with active_policy as (select low_attendance_threshold from public.attendance_policies order by version desc limit 1), eligible as (
    select s.id session_id, bs.student_id, coalesce(a.status::text,'absent') attendance_status,
      coalesce(a.policy_version,(select p.version from public.attendance_policies p where p.effective_from<=(s.session_date+s.ends_at) order by p.effective_from desc,p.version desc limit 1)) policy_version
    from public.sessions s join public.batch_students bs on bs.batch_id=s.batch_id and bs.joined_at<=s.session_date and (bs.left_at is null or bs.left_at>=s.session_date)
    left join public.attendance a on a.session_id=s.id and a.student_id=bs.student_id
    where s.status='conducted' and s.session_date<=current_date and (from_date is null or s.session_date>=from_date) and (to_date is null or s.session_date<=to_date)
  )
  select e.student_id,
    count(*) filter(where not (p.leave_excluded and e.attendance_status='leave')),
    coalesce(sum(case e.attendance_status when 'present' then 1 when 'late' then p.late_weight else 0 end),0),
    case when count(*) filter(where not (p.leave_excluded and e.attendance_status='leave'))=0 then 0 else round(100*coalesce(sum(case e.attendance_status when 'present' then 1 when 'late' then p.late_weight else 0 end),0)/count(*) filter(where not (p.leave_excluded and e.attendance_status='leave')),1) end,
    (select low_attendance_threshold from active_policy) from eligible e join public.attendance_policies p on p.version=e.policy_version group by e.student_id
$$;
grant execute on function public.attendance_summary(date,date) to authenticated;

create or replace function public.attendance_trend(from_date date default null, to_date date default null)
returns table(session_date date, attendance_percentage numeric)
language sql stable security invoker set search_path = '' as $$
  with records as (
    select s.id,s.session_date,bs.student_id,coalesce(a.status::text,'absent') status,
      coalesce(a.policy_version,(select ap.version from public.attendance_policies ap where ap.effective_from<=(s.session_date+s.ends_at) order by ap.effective_from desc,ap.version desc limit 1)) policy_version
    from public.sessions s join public.batch_students bs on bs.batch_id=s.batch_id and bs.joined_at<=s.session_date and (bs.left_at is null or bs.left_at>=s.session_date)
    left join public.attendance a on a.session_id=s.id and a.student_id=bs.student_id
    where s.status='conducted' and s.session_date<=current_date and (from_date is null or s.session_date>=from_date) and (to_date is null or s.session_date<=to_date)
  )
  select r.session_date,case when count(*) filter(where not (p.leave_excluded and r.status='leave'))=0 then 0 else round(100*sum(case r.status when 'present' then 1 when 'late' then p.late_weight else 0 end)/count(*) filter(where not (p.leave_excluded and r.status='leave')),1) end
  from records r join public.attendance_policies p on p.version=r.policy_version group by r.session_date order by r.session_date
$$;
grant execute on function public.attendance_trend(date,date) to authenticated;

create or replace function public.record_report_export(report_name text, report_filters jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.current_role() is null or public.current_role() not in ('admin','management','trainer') then raise exception 'Not authorized to export this report'; end if;
  insert into public.audit_logs(actor_user_id,action,entity_type,details) values((select auth.uid()),'report.export',trim(report_name),coalesce(report_filters,'{}'::jsonb));
end $$;
revoke all on function public.record_report_export(text,jsonb) from public;
grant execute on function public.record_report_export(text,jsonb) to authenticated;

create or replace function public.feedback_aggregate(target_campaign uuid)
returns table(question_id uuid, prompt text, response_count bigint, average_score numeric, distribution jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare c public.feedback_campaigns; total bigint;
begin
  select * into c from public.feedback_campaigns where id=target_campaign;
  if not found or not (public.is_management() or (public.current_role()='trainer' and public.is_assigned_trainer(c.batch_id))) then raise exception 'Not authorized'; end if;
  select count(*) into total from public.feedback_responses where campaign_id=c.id;
  if total < c.minimum_responses then return; end if;
  return query select q.id,q.prompt,total,
    round(avg((a.answer#>>'{}')::numeric) filter(where r.id is not null and a.answer#>>'{}' ~ '^[0-9]+([.][0-9]+)?$'),2),
    coalesce((select jsonb_object_agg(d.value,d.n) from (select a2.answer#>>'{}' value,count(*) n from public.feedback_answers a2 join public.feedback_responses r2 on r2.id=a2.response_id where r2.campaign_id=c.id and a2.question_id=q.id group by a2.answer#>>'{}') d),'{}'::jsonb)
  from public.feedback_questions q left join public.feedback_answers a on a.question_id=q.id
    left join public.feedback_responses r on r.id=a.response_id and r.campaign_id=c.id
  where q.form_id=c.form_id and q.form_version=c.form_version group by q.id,q.prompt,q.display_order order by q.display_order;
end $$;
revoke all on function public.feedback_aggregate(uuid) from public;
grant execute on function public.feedback_aggregate(uuid) to authenticated;

create or replace function public.create_feedback_form(form_title text, form_instructions text, questions jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid; q jsonb; order_no integer := 0; role_value public.app_role;
begin
  role_value:=public.current_role();
  if role_value is null or role_value not in ('admin','trainer') then raise exception 'Not authorized to create forms'; end if;
  if length(trim(form_title))<2 or jsonb_typeof(questions)<>'array' or jsonb_array_length(questions)<1 then raise exception 'Form title and questions are required'; end if;
  insert into public.feedback_forms(title,instructions,created_by) values(trim(form_title),coalesce(form_instructions,''),(select auth.uid())) returning id into new_id;
  for q in select * from jsonb_array_elements(questions) loop
    if q->>'type' not in ('short_text','paragraph','star_rating','numeric_scale','single_choice','multiple_choice','dropdown') then raise exception 'Invalid question type'; end if;
    insert into public.feedback_questions(form_id,form_version,prompt,question_type,required,display_order,settings,scoring_weight)
      values(new_id,1,trim(q->>'prompt'),(q->>'type')::public.question_type,coalesce((q->>'required')::boolean,true),order_no,coalesce(q->'settings','{}'::jsonb),coalesce((q->>'weight')::numeric,1));
    order_no:=order_no+1;
  end loop;
  return new_id;
end $$;
revoke all on function public.create_feedback_form(text,text,jsonb) from public;
grant execute on function public.create_feedback_form(text,text,jsonb) to authenticated;

create or replace function public.feedback_campaign_stats()
returns table(campaign_id uuid, response_count bigint, response_rate numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.current_role() is null or public.current_role() not in ('admin','management','trainer') then raise exception 'Not authorized'; end if;
  return query select c.id,count(r.id),case when c.response_limit is null then null else round(100.0*count(r.id)/c.response_limit,1) end
  from public.feedback_campaigns c left join public.feedback_responses r on r.campaign_id=c.id
  where public.is_management() or public.is_assigned_trainer(c.batch_id) group by c.id;
end $$;
revoke all on function public.feedback_campaign_stats() from public;
grant execute on function public.feedback_campaign_stats() to authenticated;

create or replace function public.audit_sensitive_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and (to_jsonb(old)->'role' is distinct from to_jsonb(new)->'role' or to_jsonb(old)->'is_active' is distinct from to_jsonb(new)->'is_active') then
    insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details) values((select auth.uid()),case when to_jsonb(old)->'role' is distinct from to_jsonb(new)->'role' then 'profile.role_change' else 'profile.deactivate' end,tg_table_name,to_jsonb(new)->>'id',jsonb_build_object('before',to_jsonb(old),'after',to_jsonb(new)));
  end if;
  return new;
end $$;
create trigger profiles_sensitive_audit after update on public.profiles for each row execute function public.audit_sensitive_change();
create or replace function public.audit_campaign_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status='published' then insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details) values((select auth.uid()),'feedback.campaign_publish','feedback_campaigns',new.id::text,jsonb_build_object('anonymous',new.anonymous,'batch_id',new.batch_id,'form_version',new.form_version)); end if;
  return new;
end $$;
create trigger feedback_campaign_publish_audit after insert on public.feedback_campaigns for each row execute function public.audit_campaign_insert();
create or replace function public.audit_policy_insert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,details) values((select auth.uid()),'attendance.policy_change','attendance_policies',new.version::text,to_jsonb(new)); return new;
end $$;
create trigger attendance_policy_audit after insert on public.attendance_policies for each row execute function public.audit_policy_insert();

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.feedback_campaigns, public.feedback_forms, public.feedback_questions to anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
