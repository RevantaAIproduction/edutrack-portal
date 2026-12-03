import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check, ClipboardCheck, LoaderCircle, Save } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { AttendanceStatus } from '../lib/types'

type SessionRow = { id:string; session_date:string; starts_at:string; status:string; batch_id:string; trainer_id:string; batches:{batch_code:string}|null }
type Learner = { id:string; registration_no:string; full_name:string }
const statusOptions: AttendanceStatus[] = ['present','absent','late','leave']
export function Attendance() {
  const { profile } = useAuth()
  const [sessions,setSessions]=useState<SessionRow[]>([])
  const [selected,setSelected]=useState('')
  const [learners,setLearners]=useState<Learner[]>([])
  const [marks,setMarks]=useState<Record<string,AttendanceStatus>>({})
  const [saved,setSaved]=useState<Set<string>>(new Set())
  const [savedRows,setSavedRows]=useState<Record<string,string>>({})
  const [editingId,setEditingId]=useState('')
  const [correctionReason,setCorrectionReason]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const canMark=profile?.role==='admin'||profile?.role==='trainer'
  useEffect(()=>{void supabase.from('sessions').select('id,session_date,starts_at,status,batch_id,trainer_id,batches(batch_code)').order('session_date',{ascending:false}).limit(100).then(({data,error})=>{if(error)setError(error.message);else setSessions((data||[]) as unknown as SessionRow[])})},[])
  const session=sessions.find(s=>s.id===selected)
  useEffect(()=>{let live=true;setLearners([]);setMarks({});setSaved(new Set());setSavedRows({});setEditingId('');if(!session)return;void (async()=>{
    const {data: roster,error:rosterError}=await supabase.from('batch_students').select('students(id,registration_no,full_name)').eq('batch_id',session.batch_id).is('left_at',null)
    if(rosterError){if(live)setError(rosterError.message);return}
    const rows=(roster||[]).map((r:any)=>r.students).filter(Boolean) as Learner[]
    const {data:existing,error:attendanceError}=await supabase.from('attendance').select('id,student_id,status').eq('session_id',session.id)
    if(attendanceError){if(live)setError(attendanceError.message);return}
    if(live){setLearners(rows);setMarks(Object.fromEntries(rows.flatMap(r=>{const savedRow=(existing||[]).find(a=>a.student_id===r.id);return savedRow?[[r.id,savedRow.status as AttendanceStatus]]:canMark?[[r.id,'present' as AttendanceStatus]]:[]})));setSaved(new Set((existing||[]).map(r=>r.student_id)));setSavedRows(Object.fromEntries((existing||[]).map(r=>[r.student_id,r.id])));setError('')}
  })();return()=>{live=false}},[session?.id,canMark])
  const counts=useMemo(()=>statusOptions.map(status=>({status,count:Object.values(marks).filter(s=>s===status).length})),[marks])
  const save=async()=>{if(!session)return;setBusy(true);setError('');setNotice('');const payload=learners.filter(l=>!saved.has(l.id)).map(l=>({student_id:l.id,status:marks[l.id]||'present'}));if(!payload.length){setError('All visible attendance records have already been submitted.');setBusy(false);return}
    const {error:saveError}=await supabase.rpc('mark_attendance',{target_session:session.id,marks:payload})
    if(saveError)setError(saveError.message);else{const {data:updated}=await supabase.from('attendance').select('id,student_id').eq('session_id',session.id);setSaved(new Set((updated||[]).map(x=>x.student_id)));setSavedRows(Object.fromEntries((updated||[]).map(x=>[x.student_id,x.id])));setNotice(`${payload.length} attendance records saved.`)}setBusy(false)}
  const correct=async(studentId:string)=>{if(!correctionReason.trim()||correctionReason.trim().length<5){setError('Enter a correction reason of at least 5 characters.');return}const attendanceId=savedRows[studentId];if(!attendanceId)return;setBusy(true);setError('');setNotice('');const {error:correctionError}=await supabase.rpc('correct_attendance',{target_attendance:attendanceId,new_status:marks[studentId],correction:correctionReason.trim(),admin_override:profile?.role==='admin'});if(correctionError)setError(correctionError.message);else{setNotice('Attendance correction saved and audited.');setEditingId('');setCorrectionReason('')}setBusy(false)}
  return <><div className="page-heading"><div><div className="eyebrow">ACADEMIC RECORDS</div><h1>Attendance</h1><p>Review session rosters and record attendance for your assigned classes.</p></div></div>{error&&<div className="error-banner"><AlertCircle size={17}/>{error}</div>}{notice&&<div className="success-banner"><Check size={17}/>{notice}</div>}
    <section className="panel attendance-panel"><div className="panel-heading"><div><h2>Session roster</h2><p>Sessions you are authorized to view</p></div><label className="select-label">Session<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a session</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.session_date} · {s.batches?.batch_code||'Batch'} · {s.starts_at.slice(0,5)} · {s.status}</option>)}</select></label></div>{!selected?<div className="empty-state"><ClipboardCheck size={26}/><strong>Select a session</strong><span>Only sessions available to your account are listed.</span></div>:<><div className="attendance-summary">{counts.map(({status,count})=><div className={`status-summary ${status}`} key={status}><span className="status-dot"/><span>{status[0].toUpperCase()+status.slice(1)}</span><strong>{count}</strong></div>)}</div><div className="table-wrap"><table><thead><tr><th>Student</th><th>Registration ID</th><th>Attendance status</th><th>Record / correction</th></tr></thead><tbody>{learners.map(learner=><tr key={learner.id}><td><strong>{learner.full_name||'Student'}</strong></td><td>{learner.registration_no}</td><td>{canMark?<div className="status-selector">{statusOptions.map(status=><button key={status} disabled={saved.has(learner.id)&&editingId!==learner.id} aria-pressed={marks[learner.id]===status} className={`${status} ${marks[learner.id]===status?'selected':''}`} onClick={()=>setMarks({...marks,[learner.id]:status})}>{status[0].toUpperCase()+status.slice(1)}</button>)}</div>:<span className={`attendance-tag ${marks[learner.id]||''}`}>{marks[learner.id]||'—'}</span>}</td><td>{saved.has(learner.id)?<>{editingId===learner.id?<div className="correction-controls"><label>Reason for correction<input required minLength={5} value={correctionReason} onChange={event=>setCorrectionReason(event.target.value)} placeholder="Explain why the record is changing"/></label><button className="primary-button" disabled={busy} onClick={()=>void correct(learner.id)}>Save correction</button><button className="outline-button" onClick={()=>{setEditingId('');setCorrectionReason('')}}>Cancel</button></div>:<><span className="saved-label"><Check size={14}/> Saved</span>{canMark&&<button className="outline-button" onClick={()=>{setEditingId(learner.id);setCorrectionReason('')}}>Correct</button>}</>}</>:<span className="pending-label">Not submitted</span>}</td></tr>)}{!learners.length&&<tr><td colSpan={4} className="empty-cell">No currently enrolled students are visible.</td></tr>}</tbody></table></div>{canMark&&<div className="attendance-actions"><p>New attendance is saved atomically. Corrections require a reason and are audited.</p><button className="primary-button" onClick={()=>void save()} disabled={busy||!learners.some(l=>!saved.has(l.id))}>{busy?<LoaderCircle className="spin" size={17}/>:<Save size={17}/>}Submit attendance</button></div>}</>}</section></>
}
