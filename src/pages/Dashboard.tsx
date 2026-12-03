import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CalendarCheck, ClipboardList, MessageSquareText, Users, UserRound } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

type Metric = { label: string; value: string; change: string; trend: 'up'|'down'; note: string; icon: typeof Users; color: string }
type DashboardData = { metrics: Metric[]; trend: { name: string; attendance: number }[]; sessions: { id: string; session_date: string; starts_at: string; status: string; batches: { batch_code: string; courses: { title: string } | null } | null; trainers: { full_name: string } | null }[]; low: { registration_no: string; name: string; percentage: number }[] }
const initials = (name:string) => name.split(/\s+/).map(n=>n[0]).slice(0,2).join('').toUpperCase()

export function Dashboard() {
  const { profile } = useAuth()
  const [data, setData] = useState<DashboardData>({ metrics: [], trend: [], sessions: [], low: [] })
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  useEffect(() => { let live = true; void (async () => {
    if (!profile) { setBusy(false); return }
    setBusy(true); setError('')
    for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate()-30)
      const [students, trainers, courses, batches, sessions, rates, trendResult] = await Promise.all([
        supabase.from('students').select('id', { count: 'exact', head: true }).eq('enrollment_status','active'),
        supabase.from('trainers').select('id', { count: 'exact', head: true }).eq('employment_status','active'),
        supabase.from('courses').select('id', { count: 'exact', head: true }).eq('status','active'),
        supabase.from('batches').select('id', { count: 'exact', head: true }).eq('status','active'),
        supabase.from('sessions').select('id,session_date,starts_at,status,batches(batch_code,courses(title)),trainers(full_name)').gte('session_date',new Date().toISOString().slice(0,10)).order('session_date').limit(5),
        supabase.rpc('attendance_summary',{from_date:null,to_date:null}),
        supabase.rpc('attendance_trend',{from_date:monthAgo.toISOString().slice(0,10),to_date:new Date().toISOString().slice(0,10)}),
      ])
      for (const result of [students,trainers,courses,batches,sessions,rates,trendResult]) if (result.error) throw result.error
      const values = rates.data || []
      const avg = values.length ? values.reduce((sum:number,row:{percentage:number})=>sum+Number(row.percentage),0)/values.length : 0
      const trend = (trendResult.data||[]).map((row:{session_date:string;attendance_percentage:number})=>({name:new Date(`${row.session_date}T00:00:00`).toLocaleDateString('en',{month:'short',day:'numeric'}),attendance:Number(row.attendance_percentage)}))
      const lowRows=values.filter((r:{percentage:number;threshold:number})=>Number(r.percentage)<Number(r.threshold)).slice(0,8)
      const lowStudents=lowRows.length?await supabase.from('students').select('id,registration_no,full_name').in('id',lowRows.map((r:{student_id:string})=>(r as unknown as {student_id:string}).student_id)): {data:[],error:null}
      if(lowStudents.error) throw lowStudents.error
      let openFeedbackCount = 0
      let studentCourseMetric: Metric | null = null
      let trainerCoursesMetric: Metric | null = null
      if (profile.role === 'student') {
        const now = new Date().toISOString()
        const [campaigns, enrollment] = await Promise.all([
          supabase.from('feedback_campaigns').select('id', { count: 'exact', head: true }).eq('status', 'published').lte('opens_at', now).gte('closes_at', now),
          supabase.from('batch_students').select('batches(batch_code,courses(title))').lte('joined_at', new Date().toISOString().slice(0, 10)).is('left_at', null).order('joined_at', { ascending: false }).limit(1),
        ])
        if (campaigns.error) throw campaigns.error
        openFeedbackCount = campaigns.count || 0
        if (enrollment.error) throw enrollment.error
        const batch = (enrollment.data?.[0] as unknown as { batches: { batch_code: string; courses: { title: string } | null } | null } | undefined)?.batches
        studentCourseMetric = { label: 'My course', value: batch?.courses?.title || 'Not enrolled', change: batch ? 'Active' : 'Course', trend: 'up', note: batch?.batch_code || 'Contact your institute', icon: BookOpen, color: 'amber' }
      }
      if (profile.role === 'trainer') {
        const today = new Date().toISOString().slice(0, 10)
        const trainer = await supabase.from('trainers').select('id').eq('user_id', profile.id).maybeSingle()
        if (trainer.error) throw trainer.error
        if (trainer.data) {
          const assignments = await supabase.from('trainer_assignments').select('starts_on,ends_on,batches(batch_code,courses(title))').eq('trainer_id', trainer.data.id).lte('starts_on', today).or(`ends_on.is.null,ends_on.gte.${today}`)
          if (assignments.error) throw assignments.error
          const active = (assignments.data || []) as unknown as { batches: { batch_code: string; courses: { title: string } | null } | null }[]
          const courseNames = [...new Set(active.flatMap(a => a.batches?.courses?.title ? [a.batches.courses.title] : []))]
          const batchCodes = [...new Set(active.flatMap(a => a.batches?.batch_code ? [a.batches.batch_code] : []))]
          trainerCoursesMetric = { label: 'Courses I teach', value: courseNames.length === 1 ? courseNames[0] : `${courseNames.length} courses`, change: 'Assigned', trend: 'up', note: batchCodes.length ? batchCodes.join(', ') : 'No active batches', icon: BookOpen, color: 'amber' }
        }
      }
      const lowById=Object.fromEntries((lowStudents.data||[]).map((row:{id:string;registration_no:string;full_name:string})=>[row.id,row]))
      const metricList: Metric[] = profile.role==='student' ? [
        {label:'My attendance',value:`${avg.toFixed(1)}%`,change:'Live',trend:'up',note:'Current attendance',icon:CalendarCheck,color:'blue'},
        {label:'My sessions',value:String(values[0]?.eligible_sessions ?? 0),change:'This period',trend:'up',note:'Conducted sessions',icon:BookOpen,color:'green'},
        {label:'Feedback forms',value:String(openFeedbackCount),change:'Open',trend:'up',note:'Eligible campaigns',icon:MessageSquareText,color:'purple'},
        ...(studentCourseMetric ? [studentCourseMetric] : []),
      ] : profile.role==='trainer' ? [
        {label:'Assigned groups',value:String(batches.count||0),change:'Active',trend:'up',note:'Your batches',icon:Users,color:'blue'},
        {label:'Upcoming sessions',value:String((sessions.data||[]).length),change:'Next',trend:'up',note:'On your schedule',icon:CalendarCheck,color:'green'},
        {label:'Attendance average',value:`${avg.toFixed(1)}%`,change:'Current',trend:'up',note:'Your learners',icon:ClipboardList,color:'purple'},
        ...(trainerCoursesMetric ? [trainerCoursesMetric] : []),
      ] : [
        {label:'Active students',value:String(students.count||0),change:'Current',trend:'up',note:'Enrolled learners',icon:Users,color:'blue'},
        {label:'Active trainers',value:String(trainers.count||0),change:'Current',trend:'up',note:'Institute team',icon:UserRound,color:'green'},
        {label:'Attendance average',value:`${avg.toFixed(1)}%`,change:'Current',trend:'up',note:'Eligible sessions',icon:CalendarCheck,color:'purple'},
        {label:'Active courses',value:String(courses.count||0),change:'Current',trend:'up',note:`${batches.count||0} active batches`,icon:BookOpen,color:'amber'},
      ]
      if (live) { setData({metrics:metricList,trend,sessions:(sessions.data||[]) as unknown as DashboardData['sessions'],low:lowRows.flatMap((r:{percentage:number;student_id:string})=>{const student=lowById[r.student_id];return student?[{registration_no:student.registration_no,name:student.full_name,percentage:Number(r.percentage)}]:[]}).slice(0,4)}); setError('') }
      if (live) setBusy(false)
      return
    } catch(e) {
      if (!live) return
      if (attempt < 2) { await new Promise(resolve => window.setTimeout(resolve, 500 * (attempt + 1))); continue }
      setError(e instanceof Error?e.message:'Could not load dashboard data.')
      setBusy(false)
      return
    }
    }
  })(); return ()=>{live=false} },[profile,refreshKey])
  const title = profile?.role==='student'?'Your learning overview':profile?.role==='trainer'?'Trainer workspace':'Institute overview'
  const canViewReports = profile?.role === 'admin' || profile?.role === 'management' || profile?.role === 'trainer'
  return <>
    <div className="page-heading"><div><div className="eyebrow">{new Intl.DateTimeFormat('en',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(new Date()).toUpperCase()}</div><h1>{title}</h1><p>A live view of attendance, sessions and learner progress.</p></div>{canViewReports&&<Link to="/reports" className="outline-button">View reports <ArrowRight size={16}/></Link>}</div>
    {error&&<div className="error-banner" role="alert">{error}<button className="outline-button" onClick={()=>{setBusy(true);setRefreshKey(key=>key+1)}}>Try again</button></div>}
    <section className={`metric-grid count-${data.metrics.length}`}>{data.metrics.map((item,i)=>{const Icon=item.icon;return <article className="metric-card" key={item.label}><div className="metric-top"><span>{item.label}</span><div className={`metric-icon ${item.color}`}><Icon size={18}/></div></div><div className="metric-value">{busy?'—':item.value||'0'}</div><div className="metric-foot"><span className={item.trend==='up'?'trend-up':'trend-down'}>{item.trend==='up'?<ArrowUpRight size={14}/>:<ArrowDownRight size={14}/>} {item.change}</span><span>{item.note}</span></div><div className={`metric-accent accent-${i}`} /></article>})}</section>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-heading"><div><h2>Attendance trend</h2><p>Average across conducted sessions</p></div><span className="period-pill">This week</span></div>{busy?<div className="chart-empty">Loading attendance…</div>:data.trend.length?<ResponsiveContainer width="100%" height={245}><AreaChart data={data.trend} margin={{top:8,right:8,left:-24,bottom:0}}><defs><linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4776e6" stopOpacity={.22}/><stop offset="95%" stopColor="#4776e6" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf1f6" vertical={false}/><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{fill:'#8a95a7',fontSize:12}} dy={10}/><YAxis domain={[0,100]} tickLine={false} axisLine={false} tick={{fill:'#8a95a7',fontSize:11}} tickFormatter={v=>`${v}%`}/><Tooltip formatter={v=>[`${v}%`,'Attendance']} contentStyle={{border:'1px solid #e8edf3',borderRadius:12,boxShadow:'0 8px 24px #1c35551a'}}/><Area type="monotone" dataKey="attendance" stroke="#4776e6" strokeWidth={2.5} fill="url(#attendanceFill)"/></AreaChart></ResponsiveContainer>:<div className="chart-empty">Attendance trends will appear once sessions are recorded.</div>}</section>
    <section className="panel sessions-panel"><div className="panel-heading"><div><h2>Upcoming sessions</h2><p>What’s next on the schedule</p></div><Link to="/sessions" className="icon-link" aria-label="View sessions"><ArrowRight size={18}/></Link></div>{busy?<div className="list-empty">Loading sessions…</div>:data.sessions.length?data.sessions.map(s=><div className="session-row" key={s.id}><div className="date-box"><strong>{new Date(`${s.session_date}T00:00:00`).getDate()}</strong><span>{new Date(`${s.session_date}T00:00:00`).toLocaleDateString('en',{month:'short'})}</span></div><div className="session-copy"><strong>{s.batches?.courses?.title||'Class session'}</strong><span>{s.batches?.batch_code||'Batch'} · {s.trainers?.full_name||'Trainer'} · {s.starts_at.slice(0,5)}</span></div><span className="session-dot"/></div>):<div className="list-empty"><CalendarCheck size={21}/><span>No upcoming sessions in your view.</span></div>}<Link className="panel-link" to="/sessions">Open session schedule <ArrowRight size={15}/></Link></section></div>
    <div className="dashboard-grid lower-grid"><section className="panel roster-panel"><div className="panel-heading"><div><h2>Attendance watchlist</h2><p>Learners below the configured threshold</p></div>{canViewReports&&<Link to="/reports" className="icon-link" aria-label="View attendance report"><ArrowRight size={18}/></Link>}</div>{busy?<div className="list-empty">Loading summary…</div>:data.low.length?data.low.map(item=><div className="student-row" key={item.registration_no}><div className="avatar small">{initials(item.name)}</div><div className="student-name"><strong>{item.name}</strong><span>{item.registration_no}</span></div><div className="progress-cell"><div className="progress-track"><span style={{width:`${Math.min(item.percentage,100)}%`}}/></div><strong>{item.percentage}%</strong></div></div>):<div className="list-empty"><Users size={21}/><span>No low-attendance records are visible in your role.</span></div>}<Link className="panel-link" to="/attendance">Review attendance <ArrowRight size={15}/></Link></section>
    <section className="panel activity-panel"><div className="panel-heading"><div><h2>Quick access</h2><p>Common tasks for your workspace</p></div></div><Link to="/attendance" className="quick-link"><span className="quick-icon blue"><ClipboardList size={17}/></span><span><strong>Mark attendance</strong><small>Record a session roster</small></span><ArrowRight size={16}/></Link><Link to="/feedback" className="quick-link"><span className="quick-icon purple"><MessageSquareText size={17}/></span><span><strong>Feedback campaigns</strong><small>Review forms and responses</small></span><ArrowRight size={16}/></Link><Link to="/academics" className="quick-link"><span className="quick-icon green"><BookOpen size={17}/></span><span><strong>Academic records</strong><small>Courses and batches</small></span><ArrowRight size={16}/></Link></section></div>
  </>
}
