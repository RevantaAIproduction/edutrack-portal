-- Additive completion for admin and reporting workflows.
-- Existing form and campaign versions remain immutable and addressable.

alter table public.feedback_forms
  add column form_group_id uuid;

update public.feedback_forms
set form_group_id = id
where form_group_id is null;

alter table public.feedback_forms
  alter column form_group_id set not null;

create unique index feedback_forms_group_version_unique
  on public.feedback_forms(form_group_id, version);

create or replace function public.save_feedback_form(
  target_form_id uuid,
  form_title text,
  form_instructions text,
  active_from timestamptz,
  active_to timestamptz,
  questions jsonb
)
returns table(form_id uuid, form_version integer)
language plpgsql security definer set search_path = '' as $$
declare
  source_form public.feedback_forms;
  new_id uuid := extensions.gen_random_uuid();
  group_id uuid;
  next_version integer := 1;
  question jsonb;
  order_no integer := 0;
  actor uuid := (select auth.uid());
begin
  if coalesce(public.current_role() not in ('admin', 'trainer'), true) then
    raise exception 'Not authorized to save feedback forms';
  end if;
  if length(trim(coalesce(form_title, ''))) < 2
     or length(trim(form_title)) > 180
     or jsonb_typeof(questions) <> 'array'
     or jsonb_array_length(questions) < 1
     or jsonb_array_length(questions) > 100 then
    raise exception 'Enter a title and between 1 and 100 questions';
  end if;
  if active_from is not null and active_to is not null and active_to <= active_from then
    raise exception 'Form end date must be after its start date';
  end if;

  if target_form_id is not null then
    select * into source_form
    from public.feedback_forms f
    where f.id = target_form_id;
    if not found then raise exception 'Feedback form not found'; end if;
    if public.current_role() <> 'admin' and source_form.created_by <> actor then
      raise exception 'Only the form creator or an administrator can edit this form';
    end if;
    group_id := source_form.form_group_id;
    select coalesce(max(f.version), 0) + 1 into next_version
    from public.feedback_forms f
    where f.form_group_id = group_id;
  else
    group_id := new_id;
  end if;

  insert into public.feedback_forms(
    id, form_group_id, title, instructions, status, version,
    active_from, active_to, created_by
  ) values (
    new_id, group_id, trim(form_title), coalesce(form_instructions, ''),
    'active', next_version, active_from, active_to, actor
  );

  for question in select value from jsonb_array_elements(questions) loop
    if length(trim(coalesce(question->>'prompt', ''))) = 0
       or question->>'type' not in (
         'short_text', 'paragraph', 'star_rating', 'numeric_scale',
         'single_choice', 'multiple_choice', 'dropdown'
       ) then
      raise exception 'Each question needs a prompt and supported type';
    end if;
    insert into public.feedback_questions(
      form_id, form_version, prompt, question_type, required,
      display_order, settings, scoring_weight
    ) values (
      new_id, next_version, trim(question->>'prompt'),
      (question->>'type')::public.question_type,
      coalesce((question->>'required')::boolean, true), order_no,
      coalesce(question->'settings', '{}'::jsonb),
      coalesce((question->>'weight')::numeric, 1)
    );
    order_no := order_no + 1;
  end loop;

  return query select new_id, next_version;
end $$;

revoke all on function public.save_feedback_form(uuid,text,text,timestamptz,timestamptz,jsonb) from public;
grant execute on function public.save_feedback_form(uuid,text,text,timestamptz,timestamptz,jsonb) to authenticated;

-- Preserve the original RPC contract while routing it through the versioned saver.
create or replace function public.create_feedback_form(form_title text, form_instructions text, questions jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved_form record;
begin
  select * into saved_form
  from public.save_feedback_form(null, form_title, form_instructions, null, null, questions);
  return saved_form.form_id;
end $$;
revoke all on function public.create_feedback_form(text,text,jsonb) from public;
grant execute on function public.create_feedback_form(text,text,jsonb) to authenticated;

create or replace function public.guard_feedback_campaign_form_dates()
returns trigger language plpgsql security definer set search_path = '' as $$
declare form_row public.feedback_forms;
begin
  select * into form_row
  from public.feedback_forms f
  where f.id = new.form_id and f.version = new.form_version;
  if not found or form_row.status <> 'active' then
    raise exception 'Campaign must use an active feedback form version';
  end if;
  if form_row.active_from is not null and new.opens_at < form_row.active_from then
    raise exception 'Campaign opens before the form is active';
  end if;
  if form_row.active_to is not null and new.closes_at > form_row.active_to then
    raise exception 'Campaign closes after the form expires';
  end if;
  return new;
end $$;

create trigger feedback_campaign_form_dates_guard
before insert or update of form_id, form_version, opens_at, closes_at
on public.feedback_campaigns
for each row execute function public.guard_feedback_campaign_form_dates();

-- Attendance summaries scoped to selected course, batch, trainer and session status.
create or replace function public.attendance_report_filtered(
  from_date date default null,
  to_date date default null,
  filter_course uuid default null,
  filter_batch uuid default null,
  filter_trainer uuid default null,
  filter_attendance_status public.attendance_status default null
)
returns table(
  student_id uuid,
  course_id uuid,
  batch_id uuid,
  trainer_id uuid,
  eligible_sessions bigint,
  attended numeric,
  percentage numeric,
  threshold numeric
)
language sql stable security invoker set search_path = '' as $$
  with eligible as (
    select s.id as session_id, s.batch_id, s.trainer_id, b.course_id,
      bs.student_id, coalesce(a.status::text, 'absent') as attendance_status,
      coalesce(a.policy_version, (
        select p.version from public.attendance_policies p
        where p.effective_from <= (s.session_date + s.ends_at)
        order by p.effective_from desc, p.version desc limit 1
      )) as policy_version
    from public.sessions s
    join public.batches b on b.id = s.batch_id
    join public.batch_students bs on bs.batch_id = s.batch_id
      and bs.joined_at <= s.session_date
      and (bs.left_at is null or bs.left_at >= s.session_date)
    left join public.attendance a on a.session_id = s.id and a.student_id = bs.student_id
    where s.session_date <= current_date
      and s.status = 'conducted'
      and (from_date is null or s.session_date >= from_date)
      and (to_date is null or s.session_date <= to_date)
      and (filter_course is null or b.course_id = filter_course)
      and (filter_batch is null or s.batch_id = filter_batch)
      and (filter_trainer is null or s.trainer_id = filter_trainer)
  ), scoped as (
    select e.*, p.late_weight, p.leave_excluded, p.low_attendance_threshold
    from eligible e join public.attendance_policies p on p.version = e.policy_version
  )
  select s.student_id, s.course_id, s.batch_id, s.trainer_id,
    count(*) filter (where not (s.leave_excluded and s.attendance_status = 'leave')),
    coalesce(sum(case s.attendance_status
      when 'present' then 1 when 'late' then s.late_weight else 0 end), 0),
    case when count(*) filter (where not (s.leave_excluded and s.attendance_status = 'leave')) = 0
      then 0
      else round(100 * coalesce(sum(case s.attendance_status
        when 'present' then 1 when 'late' then s.late_weight else 0 end), 0)
        / count(*) filter (where not (s.leave_excluded and s.attendance_status = 'leave')), 1)
    end,
    max(s.low_attendance_threshold)
  from scoped s
  group by s.student_id, s.course_id, s.batch_id, s.trainer_id
  having filter_attendance_status is null
    or bool_or(s.attendance_status = filter_attendance_status::text)
$$;
grant execute on function public.attendance_report_filtered(date,date,uuid,uuid,uuid,public.attendance_status) to authenticated;

-- Initial marking is sensitive and audited as well as later corrections.
create or replace function public.mark_attendance(target_session uuid, marks jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions;
  profile_role public.app_role;
  policy_row public.attendance_policies;
  entry jsonb;
  student_key uuid;
  status_value public.attendance_status;
  inserted integer := 0;
  new_attendance_id uuid;
begin
  select * into s from public.sessions where id = target_session for update;
  if not found or s.status = 'cancelled' or s.session_date > current_date then
    raise exception 'Session is not open for attendance';
  end if;
  select role into profile_role
  from public.profiles
  where id = (select auth.uid()) and is_active;
  if profile_role is null or (profile_role <> 'admin'
     and not public.is_assigned_trainer(s.batch_id, s.session_date)) then
    raise exception 'Not assigned to this session';
  end if;
  select * into policy_row
  from public.attendance_policies
  where effective_from <= (s.session_date + s.ends_at)
  order by effective_from desc, version desc limit 1;
  if not found then raise exception 'Attendance policy is not configured for this session'; end if;
  if now() > (s.session_date + s.ends_at) + make_interval(hours => policy_row.lock_after_hours)
     and profile_role <> 'admin' then
    raise exception 'Attendance is locked';
  end if;
  if jsonb_typeof(marks) <> 'array' or jsonb_array_length(marks) = 0 then
    raise exception 'Attendance marks are required';
  end if;
  for entry in select value from jsonb_array_elements(marks) loop
    student_key := (entry->>'student_id')::uuid;
    status_value := (entry->>'status')::public.attendance_status;
    if not exists (
      select 1 from public.batch_students bs
      where bs.batch_id = s.batch_id and bs.student_id = student_key
        and bs.joined_at <= s.session_date
        and (bs.left_at is null or bs.left_at >= s.session_date)
    ) then raise exception 'Student is not enrolled for the session'; end if;
    insert into public.attendance(
      session_id, student_id, status, marked_by, policy_version
    ) values (
      target_session, student_key, status_value, (select auth.uid()), policy_row.version
    ) returning id into new_attendance_id;
    insert into public.audit_logs(actor_user_id, action, entity_type, entity_id, details)
    values (
      (select auth.uid()), 'attendance.mark', 'attendance', new_attendance_id::text,
      jsonb_build_object('session_id', target_session, 'student_id', student_key, 'status', status_value)
    );
    inserted := inserted + 1;
  end loop;
  return inserted;
end $$;
revoke all on function public.mark_attendance(uuid,jsonb) from public;
grant execute on function public.mark_attendance(uuid,jsonb) to authenticated;

-- Rate-limit anonymous and signed-in public feedback submissions at the trusted edge.
create table public.feedback_submission_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts >= 0),
  updated_at timestamptz not null default now()
);
alter table public.feedback_submission_rate_limits enable row level security;
create policy "submission limits are private" on public.feedback_submission_rate_limits
  for all to anon, authenticated using (false) with check (false);
revoke all on public.feedback_submission_rate_limits from anon, authenticated;

create or replace function public.consume_feedback_submission_limit(client_ip_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare attempt_count integer;
begin
  if length(coalesce(client_ip_hash,'')) <> 64 or client_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate-limit key';
  end if;
  insert into public.feedback_submission_rate_limits(ip_hash, window_started_at, attempts, updated_at)
  values (client_ip_hash, now(), 1, now())
  on conflict (ip_hash) do update set
    attempts = case
      when public.feedback_submission_rate_limits.window_started_at < now() - interval '1 minute' then 1
      else public.feedback_submission_rate_limits.attempts + 1
    end,
    window_started_at = case
      when public.feedback_submission_rate_limits.window_started_at < now() - interval '1 minute' then now()
      else public.feedback_submission_rate_limits.window_started_at
    end,
    updated_at = now()
  returning attempts into attempt_count;
  delete from public.feedback_submission_rate_limits where updated_at < now() - interval '1 day';
  return attempt_count <= 10;
end $$;
revoke all on function public.consume_feedback_submission_limit(text) from public;
grant execute on function public.consume_feedback_submission_limit(text) to service_role;

-- This trusted-only variant receives an actor ID only after the Edge Function validates its JWT.
create or replace function public.submit_public_feedback_trusted(
  token text, answers jsonb, eligibility_token text, actor_user_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c public.feedback_campaigns;
  response_id uuid;
  q public.feedback_questions;
  answer_row jsonb;
  answer_value jsonb;
  student_key uuid;
  eligibility_hash text;
begin
  select * into c from public.feedback_campaigns
  where public_token_hash = encode(extensions.digest(token,'sha256'),'hex')
    and status = 'published' and now() between opens_at and closes_at;
  if not found then raise exception 'Campaign link is invalid or closed'; end if;
  if c.response_limit is not null and
     (select count(*) from public.feedback_responses r where r.campaign_id=c.id) >= c.response_limit then
    raise exception 'Campaign response limit reached';
  end if;
  if jsonb_typeof(answers) <> 'array' then raise exception 'Answers must be a list'; end if;

  if not c.allow_multiple then
    if eligibility_token is null then raise exception 'A single-use eligibility token is required for this campaign'; end if;
    update public.feedback_eligibility_tokens set consumed_at=now()
    where campaign_id=c.id
      and token_hash=encode(extensions.digest(eligibility_token,'sha256'),'hex')
      and consumed_at is null;
    if not found then raise exception 'Eligibility token is invalid or already used'; end if;
    eligibility_hash:=encode(extensions.digest(eligibility_token,'sha256'),'hex');
  end if;

  if not c.anonymous then
    if actor_user_id is null or not exists (
      select 1 from public.profiles p where p.id=actor_user_id and p.is_active and p.role='student'
    ) then raise exception 'Student sign-in is required'; end if;
    select s.id into student_key from public.students s where s.user_id=actor_user_id;
    if student_key is null then raise exception 'Student account required'; end if;
    if not exists (
      select 1 from public.batch_students bs where bs.student_id=student_key and bs.batch_id=c.batch_id
        and bs.joined_at<=current_date and (bs.left_at is null or bs.left_at>=current_date)
    ) then raise exception 'Student is not eligible for this campaign'; end if;
    if not c.allow_multiple and exists (
      select 1 from public.feedback_responses r where r.campaign_id=c.id and r.student_id=student_key
    ) then raise exception 'A response has already been submitted'; end if;
  end if;

  insert into public.feedback_responses(campaign_id,student_id,eligibility_hash)
  values (c.id,case when c.anonymous then null else student_key end,
    case when c.anonymous then eligibility_hash else null end)
  returning id into response_id;

  if exists (
    select 1 from jsonb_array_elements(answers) as item(value)
    where not exists (
      select 1 from public.feedback_questions qx
      where qx.id=(item.value->>'question_id')::uuid
        and qx.form_id=c.form_id and qx.form_version=c.form_version
    )
  ) then raise exception 'Answer references an invalid question'; end if;

  for q in select * from public.feedback_questions
    where form_id=c.form_id and form_version=c.form_version order by display_order loop
    select item.value into answer_row from jsonb_array_elements(answers) as item(value)
    where item.value->>'question_id'=q.id::text limit 1;
    answer_value:=answer_row->'answer';
    if q.required and (answer_row is null or answer_value is null or answer_value='null'::jsonb or answer_value='""'::jsonb) then
      raise exception 'Required answer missing';
    end if;
    if answer_row is not null then
      if q.question_type in ('star_rating','numeric_scale') and (
        answer_value::text !~ '^[0-9]+([.][0-9]+)?$'
        or (answer_value#>>'{}')::numeric < coalesce((q.settings->>'min')::numeric,1)
        or (answer_value#>>'{}')::numeric > coalesce((q.settings->>'max')::numeric,5)
      ) then raise exception 'Numeric answer is out of range'; end if;
      if q.question_type in ('short_text','paragraph') and jsonb_typeof(answer_value)<>'string' then
        raise exception 'Text answer is invalid';
      end if;
      if q.question_type='short_text' and length(answer_value#>>'{}')>500 then raise exception 'Text answer is too long'; end if;
      if q.question_type='paragraph' and length(answer_value#>>'{}')>4000 then raise exception 'Text answer is too long'; end if;
      if q.question_type in ('single_choice','dropdown') and
        (jsonb_typeof(answer_value)<>'string' or not ((q.settings->'options') ? (answer_value#>>'{}'))) then
        raise exception 'Choice answer is invalid';
      end if;
      if q.question_type='multiple_choice' and
        (jsonb_typeof(answer_value)<>'array' or exists(
          select 1 from jsonb_array_elements_text(answer_value) as option_value(choice)
          where not ((q.settings->'options') ? option_value.choice)
        )) then raise exception 'Multiple choice answer is invalid'; end if;
      insert into public.feedback_answers(response_id,question_id,answer)
      values(response_id,q.id,answer_value);
    end if;
    answer_row:=null;
  end loop;

  if (select count(*) from jsonb_array_elements(answers)) <>
     (select count(distinct item.value->>'question_id') from jsonb_array_elements(answers) as item(value)) then
    raise exception 'Duplicate answers are not allowed';
  end if;
  return response_id;
end $$;
revoke all on function public.submit_public_feedback_trusted(text,jsonb,text,uuid) from public, anon, authenticated;
grant execute on function public.submit_public_feedback_trusted(text,jsonb,text,uuid) to service_role;

-- Block direct calls so anonymous submissions must pass the rate-limited Edge Function.
revoke all on function public.submit_public_feedback(text,jsonb,text) from public, anon, authenticated;
