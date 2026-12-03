begin;
select plan(31);

-- Transaction-local fixtures only; the enclosing rollback removes all test users and records.
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
 ('10000000-0000-4000-8000-000000000001','authenticated','authenticated','rls-admin@edutrack.test','',now(),'{}','{}',now(),now()),
 ('10000000-0000-4000-8000-000000000002','authenticated','authenticated','rls-management@edutrack.test','',now(),'{}','{}',now(),now()),
 ('10000000-0000-4000-8000-000000000003','authenticated','authenticated','rls-trainer-a@edutrack.test','',now(),'{}','{}',now(),now()),
 ('10000000-0000-4000-8000-000000000004','authenticated','authenticated','rls-trainer-b@edutrack.test','',now(),'{}','{}',now(),now()),
 ('10000000-0000-4000-8000-000000000005','authenticated','authenticated','rls-student-a@edutrack.test','',now(),'{}','{}',now(),now()),
 ('10000000-0000-4000-8000-000000000006','authenticated','authenticated','rls-student-b@edutrack.test','',now(),'{}','{}',now(),now())
on conflict(id) do nothing;

insert into public.profiles(id,email,full_name,role,is_active) values
 ('10000000-0000-4000-8000-000000000001','rls-admin@edutrack.test','RLS Admin','admin',true),
 ('10000000-0000-4000-8000-000000000002','rls-management@edutrack.test','RLS Management','management',true),
 ('10000000-0000-4000-8000-000000000003','rls-trainer-a@edutrack.test','Assigned Trainer','trainer',true),
 ('10000000-0000-4000-8000-000000000004','rls-trainer-b@edutrack.test','Unassigned Trainer','trainer',true),
 ('10000000-0000-4000-8000-000000000005','rls-student-a@edutrack.test','Student A','student',true),
 ('10000000-0000-4000-8000-000000000006','rls-student-b@edutrack.test','Student B','student',true);

insert into public.courses(id,title) values
 ('20000000-0000-4000-8000-000000000001','RLS Course A'),
 ('20000000-0000-4000-8000-000000000002','RLS Course B');
insert into public.batches(id,course_id,batch_code,starts_on) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','RLS-BATCH-A',current_date-30),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','RLS-BATCH-B',current_date-30);
insert into public.trainers(id,user_id,full_name) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','Assigned Trainer'),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','Unassigned Trainer');
insert into public.students(id,user_id,full_name,registration_no,email) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005','Student A','RLS-STUDENT-A','rls-student-a@edutrack.test'),
 ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000006','Student B','RLS-STUDENT-B','rls-student-b@edutrack.test');
insert into public.trainer_assignments(id,batch_id,trainer_id,starts_on) values
 ('60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',current_date-30);
insert into public.batch_students(id,batch_id,student_id,joined_at) values
 ('70000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',current_date-30),
 ('70000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002',current_date-30);
insert into public.sessions(id,batch_id,trainer_id,session_date,starts_at,ends_at,status) values
 ('80000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',current_date-1,'09:00','10:00','conducted'),
 ('80000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',current_date-1,'09:00','10:00','conducted');
insert into public.attendance(id,session_id,student_id,status,marked_by,policy_version) values
 ('90000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','present','10000000-0000-4000-8000-000000000003',1),
 ('90000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','absent','10000000-0000-4000-8000-000000000004',1);
insert into public.feedback_forms(id,form_group_id,title,created_by) values
 ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','RLS Anonymous Form','10000000-0000-4000-8000-000000000001');
insert into public.feedback_questions(id,form_id,form_version,prompt,question_type,required,display_order,settings) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',1,'Session rating','star_rating',true,0,'{"min":1,"max":5}');
insert into public.feedback_campaigns(id,form_id,form_version,trainer_id,batch_id,course_id,public_token_hash,opens_at,closes_at,status,anonymous,minimum_responses,allow_multiple,created_by,published_at)
values ('c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',1,'40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',encode(extensions.digest('edutrack-rls-test-token','sha256'),'hex'),now()-interval '1 hour',now()+interval '1 hour','published',true,1,false,'10000000-0000-4000-8000-000000000001',now());
insert into public.feedback_eligibility_tokens(campaign_id,token_hash)
values ('c0000000-0000-4000-8000-000000000001',encode(extensions.digest('edutrack-rls-test-invite','sha256'),'hex'));

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.students),2,'admin can read all institute students');
insert into public.courses(id,title) values ('20000000-0000-4000-8000-000000000003','Admin-created course');
select is((select count(*)::int from public.courses),3,'admin can create an institute course');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.students),2,'management reads institute-wide student records');
select is((select count(*)::int from public.attendance),2,'management reads organization-wide attendance');
select throws_ok($$insert into public.courses(id,title) values ('20000000-0000-4000-8000-000000000003','Management write')$$,'42501',null,'management cannot create courses');
select throws_ok($$insert into public.attendance(session_id,student_id,status,marked_by,policy_version) values ('80000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','late','10000000-0000-4000-8000-000000000002',1)$$,'42501',null,'management cannot write attendance directly');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select is((select count(*)::int from public.batches),1,'assigned trainer sees only assigned batch');
select is((select count(*)::int from public.batches where id='30000000-0000-4000-8000-000000000002'),0,'assigned trainer cannot query an unassigned batch');
select is((select count(*)::int from public.students),1,'assigned trainer sees only assigned batch students');
select is((select count(*)::int from public.attendance),1,'assigned trainer sees only assigned attendance');
select throws_ok($$insert into public.trainer_assignments(batch_id,trainer_id,starts_on) values ('30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001',current_date)$$,'42501',null,'trainer cannot create or change assignments');
select throws_ok($$insert into public.attendance(session_id,student_id,status,marked_by,policy_version) values ('80000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','late','10000000-0000-4000-8000-000000000003',1)$$,'42501',null,'trainer attendance writes must use the trusted RPC');
select is((select count(*)::int from public.feedback_responses),0,'trainer cannot read raw anonymous responses');
select throws_ok($$select * from public.save_feedback_form('a0000000-0000-4000-8000-000000000001','Changed form','',null,null,'[{"prompt":"Q","type":"short_text"}]'::jsonb)$$,'P0001','Only the form creator or an administrator can edit this form','trainer cannot edit another user's feedback form');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000004';
select is((select count(*)::int from public.batches),0,'unassigned trainer sees no batches');
select is((select count(*)::int from public.students),0,'unassigned trainer sees no students');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000005';
select is((select count(*)::int from public.students),1,'student sees own student record');
select is((select count(*)::int from public.students where id='50000000-0000-4000-8000-000000000002'),0,'student cannot query another student');
select is((select count(*)::int from public.attendance),1,'student sees only own attendance');
select is((select count(*)::int from public.batches),1,'student sees own enrolled batch');
select is((select count(*)::int from public.feedback_campaigns),1,'student sees campaign for own batch');
select throws_ok($$insert into public.attendance(session_id,student_id,status,marked_by,policy_version) values ('80000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','late','10000000-0000-4000-8000-000000000005',1)$$,'42501',null,'student cannot write attendance');

set local role anon;
select is(public.get_public_feedback('edutrack-rls-test-token')->>'available','true','public token loads a published in-window form');
select is((select has_function_privilege('anon','public.consume_feedback_submission_limit(text)','execute')),false,'anonymous clients cannot change their throttle counters');
select is((select has_function_privilege('anon','public.submit_public_feedback(text,jsonb,text)','execute')),false,'anonymous clients cannot bypass the edge throttle');

set local role service_role;
select is(public.consume_feedback_submission_limit(repeat('a',64)),true,'first request from a source passes the feedback throttle');
select public.submit_public_feedback_trusted('edutrack-rls-test-token','[{"question_id":"b0000000-0000-4000-8000-000000000001","answer":4}]'::jsonb,'edutrack-rls-test-invite',null);
select is((select count(*)::int from public.feedback_responses where campaign_id='c0000000-0000-4000-8000-000000000001' and student_id is null),1,'anonymous submission does not store student identity');
select throws_ok($$select public.submit_public_feedback_trusted('edutrack-rls-test-token','[{"question_id":"b0000000-0000-4000-8000-000000000001","answer":4}]'::jsonb,'edutrack-rls-test-invite',null)$$,'P0001','Eligibility token is invalid or already used','consumed invitation cannot be submitted again');
select ok(has_function_privilege('service_role','public.submit_public_feedback_trusted(text,jsonb,text,uuid)','execute'),'trusted feedback mutation is available to server role');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select is((select count(*)::int from public.feedback_responses),0,'trainer cannot see a submitted anonymous response');
select is((select count(*)::int from public.feedback_aggregate('c0000000-0000-4000-8000-000000000001')),1,'assigned trainer can view aggregate feedback after the privacy minimum');

select * from finish();
rollback;
