import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CalendarPlus, Link2, Plus, ShieldCheck, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Account = { id: string; email: string; full_name: string; role: string; is_active: boolean }
type Trainer = { id: string; user_id: string; full_name: string }
type Student = { id: string; user_id: string; full_name: string; registration_no: string }
type Batch = { id: string; batch_code: string; course_id: string }
type Assignment = { id: string; batch_id: string; trainer_id: string; starts_on: string; ends_on: string | null; trainers: { full_name: string } | null; batches: { batch_code: string } | null }
type Course = { id: string; title: string }

export function AdminTools() {
  const [users, setUsers] = useState<Account[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [trainers, setTrainers] = useState<Trainer[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [tab, setTab] = useState<'users'|'assignment'|'enrollment'|'schedule'>('users')
  const [enrollmentAction, setEnrollmentAction] = useState<'enroll'|'transfer'>('enroll')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState({ full_name: '', email: '', role: 'student', registration_no: '', phone: '' })
  const [credentials, setCredentials] = useState<{email:string;password:string}|null>(null)
  const [batchId, setBatchId] = useState('')
  const [trainerId, setTrainerId] = useState('')
  const [studentId, setStudentId] = useState('')
  const [sessionTrainer, setSessionTrainer] = useState('')
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0,10))
  const [endsOn, setEndsOn] = useState('')
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0,10))
  const [date, setDate] = useState('')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('10:00')

  const load = useCallback(async () => {
    const [p,c,b,t,s,a] = await Promise.all([
      supabase.from('profiles').select('id,email,full_name,role,is_active').order('full_name'),
      supabase.from('courses').select('id,title').order('title'),
      supabase.from('batches').select('id,batch_code,course_id').order('batch_code'),
      supabase.from('trainers').select('id,user_id,full_name').order('full_name'),
      supabase.from('students').select('id,user_id,full_name,registration_no').order('full_name'),
      supabase.from('trainer_assignments').select('id,batch_id,trainer_id,starts_on,ends_on,trainers(full_name),batches(batch_code)').order('starts_on',{ascending:false}),
    ])
    for (const result of [p,c,b,t,s,a]) if (result.error) setError(result.error.message)
    setUsers((p.data||[]) as Account[]); setCourses(c.data||[]); setBatches(b.data||[])
    setTrainers(t.data||[]); setStudents(s.data||[]); setAssignments((a.data||[]) as unknown as Assignment[])
  }, [])
  useEffect(() => { void load() }, [load])

  const createUser = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess(''); setCredentials(null)
    const {data:{session}} = await supabase.auth.getSession()
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-create-user`, {
      method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token}`,'apikey':import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}, body:JSON.stringify(invite),
    })
    const body = await response.json().catch(()=>({error:'The user service returned an invalid response.'}))
    if (!response.ok) setError(body.error||'Could not create account.')
    else { setCredentials({email:body.email,password:body.temporary_password}); setSuccess('Account created. Copy the temporary password now; it will not be shown again.'); setInvite({full_name:'',email:'',role:'student',registration_no:'',phone:''}); await load() }
    setBusy(false)
  }

  const updateAccount = async (user: Account, values: Record<string,unknown>) => {
    setError(''); setSuccess('')
    const {data:{session}} = await supabase.auth.getSession()
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-create-user`, {
      method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token}`,'apikey':import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}, body:JSON.stringify({action:'update',target_user_id:user.id,...values}),
    })
    const body = await response.json().catch(()=>({error:'The user service returned an invalid response.'}))
    if (!response.ok) setError(body.error||'Could not update the account.')
    else { setSuccess('Account access updated and existing sessions invalidated.'); await load() }
  }

  const assign = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('')
    if (endsOn && endsOn < startsOn) { setError('Assignment end date must be on or after its start date.'); setBusy(false); return }
    const {error:saveError} = await supabase.from('trainer_assignments').insert({batch_id:batchId,trainer_id:trainerId,starts_on:startsOn,ends_on:endsOn||null})
    if (saveError) setError(saveError.message)
    else { setSuccess('Trainer assignment saved with its effective dates.'); await load() }
    setBusy(false)
  }

  const updateAssignment = async (assignment: Assignment, starts: string, ends: string) => {
    setError(''); setSuccess('')
    if (!starts || (ends && ends < starts)) { setError('Enter a valid assignment date range.'); return }
    const {error:saveError} = await supabase.from('trainer_assignments').update({starts_on:starts,ends_on:ends||null}).eq('id',assignment.id)
    if (saveError) setError(saveError.message)
    else { setSuccess('Assignment dates updated.'); await load() }
  }

  const enroll = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('')
    const {error:saveError} = await supabase.from('batch_students').insert({batch_id:batchId,student_id:studentId})
    if (saveError) setError(saveError.message)
    else { setSuccess('Student enrolled.'); await load() }
    setBusy(false)
  }

  const transfer = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setSuccess('')
    const {error:saveError} = await supabase.rpc('transfer_student',{target_student:studentId,target_batch:batchId,transfer_date:transferDate})
    if (saveError) setError(saveError.message)
    else { setSuccess('Student transferred. Previous enrollment history and attendance remain linked.'); await load() }
    setBusy(false)
  }

  const schedule = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setSuccess('')
    const batch = batches.find(item=>item.id===batchId)
    if (!batch) { setError('Choose a batch.'); return }
    setBusy(true)
    const {error:saveError} = await supabase.from('sessions').insert({batch_id:batch.id,trainer_id:sessionTrainer,session_date:date,starts_at:start,ends_at:end})
    if (saveError) setError(saveError.message)
    else setSuccess('Session scheduled.')
    setBusy(false)
  }

  const save = (handler:(event:React.FormEvent)=>Promise<void>) => (event:React.FormEvent) => { event.preventDefault(); setError(''); setSuccess(''); void handler(event) }
  const tabs = [['users','Accounts'],['assignment','Trainer assignments'],['enrollment','Enrollments & transfers'],['schedule','Schedule session']] as const

  return <>
    <div className="page-heading"><div><div className="eyebrow">ADMINISTRATION</div><h1>Institute administration</h1><p>Manage access and connect trainers, learners and sessions to your institute.</p></div><span className="secure-chip"><ShieldCheck size={15}/>Admin only</span></div>
    {error && <div role="alert" className="error-banner"><AlertCircle size={16}/>{error}</div>}{success && <div role="status" className="success-banner">{success}</div>}
    {credentials && <div className="credential-banner"><strong>Temporary sign-in for {credentials.email}</strong><code>{credentials.password}</code><button className="outline-button" onClick={()=>void navigator.clipboard.writeText(credentials.password)}>Copy password</button></div>}
    <section className="panel admin-panel"><div className="directory-toolbar"><div className="tabs">{tabs.map(([value,label])=><button key={value} className={tab===value?'selected':''} onClick={()=>setTab(value)}>{label}{value==='users'&&<> <span>{users.length}</span></>}</button>)}</div></div>
      {tab==='users' ? <div className="admin-columns"><form className="admin-form" onSubmit={event=>void createUser(event)}><div className="panel-heading"><div><h2><UserPlus size={18}/>Create account</h2><p>Roles are stored in protected profile records.</p></div></div><label>Full name<input required value={invite.full_name} onChange={event=>setInvite({...invite,full_name:event.target.value})}/></label><label>Email<input type="email" required value={invite.email} onChange={event=>setInvite({...invite,email:event.target.value})}/></label><label>Role<select value={invite.role} onChange={event=>setInvite({...invite,role:event.target.value})}><option value="student">Student</option><option value="trainer">Trainer</option><option value="management">Management</option><option value="admin">Admin</option></select></label>{invite.role==='student'&&<label>Registration ID<input required value={invite.registration_no} onChange={event=>setInvite({...invite,registration_no:event.target.value})}/></label>}<label>Mobile number<input value={invite.phone} onChange={event=>setInvite({...invite,phone:event.target.value})}/></label><button className="primary-button" disabled={busy}><Plus size={16}/>{busy?'Creating…':'Create account'}</button><p className="privacy-note">A temporary password is generated by the protected server function and shown once.</p></form><div className="account-list"><div className="panel-heading"><div><h2>Institute accounts</h2><p>Access status and role</p></div></div>{users.map(user=><div className="account-row" key={user.id}><div className="avatar small">{user.full_name.split(/\s+/).map(part=>part[0]).slice(0,2).join('').toUpperCase()}</div><div><strong>{user.full_name}</strong><span>{user.email} · {user.is_active?'Active':'Deactivated'}</span></div><select aria-label={`Role for ${user.full_name}`} value={user.role} onChange={event=>void updateAccount(user,{role:event.target.value})}><option value="admin">Admin</option><option value="management">Management</option><option value="trainer">Trainer</option><option value="student">Student</option></select><button className="outline-button account-toggle" onClick={()=>void updateAccount(user,{is_active:!user.is_active})}>{user.is_active?'Deactivate':'Reactivate'}</button></div>)}</div></div>
      : tab==='assignment' ? <div className="admin-columns"><form className="admin-form compact" onSubmit={save(assign)}><div className="panel-heading"><div><h2><Link2 size={18}/>Assign a trainer</h2><p>Set the assignment's active date range.</p></div></div><label>Batch<select required value={batchId} onChange={event=>setBatchId(event.target.value)}><option value="">Choose a batch</option>{batches.map(batch=><option value={batch.id} key={batch.id}>{batch.batch_code} · {courses.find(course=>course.id===batch.course_id)?.title||'Course'}</option>)}</select></label><label>Trainer<select required value={trainerId} onChange={event=>setTrainerId(event.target.value)}><option value="">Choose a trainer</option>{trainers.map(trainer=><option value={trainer.id} key={trainer.id}>{trainer.full_name}</option>)}</select></label><label>Effective from<input type="date" required value={startsOn} onChange={event=>setStartsOn(event.target.value)}/></label><label>Effective through (optional)<input type="date" value={endsOn} onChange={event=>setEndsOn(event.target.value)}/></label><button className="primary-button" disabled={busy}><Plus size={16}/>Save assignment</button></form><div className="account-list"><div className="panel-heading"><div><h2>Existing assignments</h2><p>Change the effective start and end dates.</p></div></div>{assignments.map(assignment=><AssignmentEditor key={assignment.id} assignment={assignment} onSave={updateAssignment}/>)}</div></div>
      : tab==='enrollment' ? <form className="admin-form compact" onSubmit={save(enrollmentAction==='enroll'?enroll:transfer)}><div className="panel-heading"><div><h2><Link2 size={18}/>{enrollmentAction==='enroll'?'Enroll a student':'Transfer a student'}</h2><p>Transfers close the previous enrollment while preserving its history.</p></div></div><label>Action<select value={enrollmentAction} onChange={event=>setEnrollmentAction(event.target.value as 'enroll'|'transfer')}><option value="enroll">New enrollment</option><option value="transfer">Transfer active enrollment</option></select></label><label>Student<select required value={studentId} onChange={event=>setStudentId(event.target.value)}><option value="">Choose a student</option>{students.map(student=><option value={student.id} key={student.id}>{student.full_name} · {student.registration_no}</option>)}</select></label><label>{enrollmentAction==='transfer'?'New batch':'Batch'}<select required value={batchId} onChange={event=>setBatchId(event.target.value)}><option value="">Choose a batch</option>{batches.map(batch=><option value={batch.id} key={batch.id}>{batch.batch_code} · {courses.find(course=>course.id===batch.course_id)?.title||'Course'}</option>)}</select></label>{enrollmentAction==='transfer'&&<label>Transfer effective date<input type="date" required value={transferDate} onChange={event=>setTransferDate(event.target.value)}/></label>}<button className="primary-button" disabled={busy}><Plus size={16}/>{enrollmentAction==='transfer'?'Transfer student':'Enroll student'}</button></form>
      : <form className="admin-form compact" onSubmit={save(schedule)}><div className="panel-heading"><div><h2><CalendarPlus size={18}/>Schedule a session</h2><p>Cancelled sessions are excluded from attendance calculations.</p></div></div><label>Batch<select required value={batchId} onChange={event=>setBatchId(event.target.value)}><option value="">Choose a batch</option>{batches.map(batch=><option value={batch.id} key={batch.id}>{batch.batch_code} · {courses.find(course=>course.id===batch.course_id)?.title||'Course'}</option>)}</select></label><label>Assigned trainer<select required value={sessionTrainer} onChange={event=>setSessionTrainer(event.target.value)}><option value="">Choose a trainer</option>{trainers.map(trainer=><option value={trainer.id} key={trainer.id}>{trainer.full_name}</option>)}</select></label><label>Date<input required type="date" value={date} onChange={event=>setDate(event.target.value)}/></label><div className="field-pair"><label>Starts<input required type="time" value={start} onChange={event=>setStart(event.target.value)}/></label><label>Ends<input required type="time" value={end} onChange={event=>setEnd(event.target.value)}/></label></div><button className="primary-button" disabled={busy}><CalendarPlus size={16}/>Schedule session</button></form>}
    </section>
  </>
}

function AssignmentEditor({assignment,onSave}:{assignment:Assignment;onSave:(assignment:Assignment,starts:string,ends:string)=>Promise<void>}) {
  const [starts,setStarts] = useState(assignment.starts_on)
  const [ends,setEnds] = useState(assignment.ends_on||'')
  return <div className="account-row assignment-row"><div><strong>{assignment.trainers?.full_name||'Trainer'} · {assignment.batches?.batch_code||'Batch'}</strong><span>Effective dates</span></div><label>From<input aria-label={`Start date for ${assignment.trainers?.full_name}`} type="date" value={starts} onChange={event=>setStarts(event.target.value)}/></label><label>Through<input aria-label={`End date for ${assignment.trainers?.full_name}`} type="date" value={ends} onChange={event=>setEnds(event.target.value)}/></label><button className="outline-button" onClick={()=>void onSave(assignment,starts,ends)}>Save dates</button></div>
}
