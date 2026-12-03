import { randomBytes, randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const env = process.env
const url = env.SUPABASE_URL
const secret = env.SUPABASE_SECRET_KEY
const ref = url ? new URL(url).hostname.split('.')[0] : ''
const knownProductionProjectRef = 'nadggyffjltfdobhhlfz'
if (env.APP_ENV !== 'staging') throw new Error('Seed blocked: APP_ENV must be exactly "staging".')
if (!url || !secret) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the local staging environment.')
if (!env.EDUTRACK_STAGING_PROJECT_REF || env.EDUTRACK_STAGING_PROJECT_REF !== ref) throw new Error('Seed blocked: EDUTRACK_STAGING_PROJECT_REF must match the Supabase project URL.')
if (ref === knownProductionProjectRef) throw new Error('Seed blocked: this project was verified as Production and can never be used for staging seed data.')
if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_URL !== url) throw new Error('Seed blocked: frontend and seed project URLs do not match.')
if (url.includes('prod') || url.includes('production')) throw new Error('Seed blocked: the configured project URL looks like production.')
const supabase = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } })
const generated = () => `Ed!${randomBytes(28).toString('base64url')}`
const digest = async (value: string) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString('hex')
const users = [
  { email: 'admin@edutrack.test', name: 'Avery Morgan', role: 'admin' as const },
  { email: 'management@edutrack.test', name: 'Jordan Lee', role: 'management' as const },
  { email: 'trainer@edutrack.test', name: 'Riley Shah', role: 'trainer' as const },
  { email: 'student@edutrack.test', name: 'Taylor Chen', role: 'student' as const },
]
const passwords: Record<string,string> = {}
const authByEmail = new Map<string,string>()
for (const entry of users) {
  const { data: page, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (listError) throw listError
  const existing = page.users.find(user => user.email?.toLowerCase() === entry.email)
  const password = generated()
  const result = existing
    ? await supabase.auth.admin.updateUserById(existing.id, { password, email_confirm: true, user_metadata: { full_name: entry.name } })
    : await supabase.auth.admin.createUser({ email: entry.email, password, email_confirm: true, user_metadata: { full_name: entry.name } })
  if (result.error || !result.data.user) throw result.error ?? new Error(`Could not create ${entry.email}`)
  passwords[entry.email] = password
  authByEmail.set(entry.email, result.data.user.id)
  const { error: profileError } = await supabase.from('profiles').upsert({ id: result.data.user.id, email: entry.email, full_name: entry.name, role: entry.role, is_active: true })
  if (profileError) throw profileError
}

const adminId = authByEmail.get('admin@edutrack.test')!
const trainerUser = authByEmail.get('trainer@edutrack.test')!
const studentUser = authByEmail.get('student@edutrack.test')!
const ensure = async <T extends { id:string }>(table: string, filter: Record<string,string>, value: Record<string,unknown>): Promise<T> => {
  let query = supabase.from(table).select('*')
  for (const [key,item] of Object.entries(filter)) query = query.eq(key,item) as typeof query
  const found = await query.maybeSingle()
  if (found.error) throw found.error
  if (found.data) {
    const updated = await supabase.from(table).update(value).eq('id',found.data.id).select('*').single()
    if (updated.error) throw updated.error
    return updated.data as T
  }
  const created = await supabase.from(table).insert(value).select('*').single()
  if (created.error) throw created.error
  return created.data as T
}
const course = await ensure<{id:string}>('courses',{title:'Product Design & Development'},{title:'Product Design & Development',description:'A practical course covering product thinking, interaction design and modern development.',expected_duration:240,status:'active'})
const batch = await ensure<{id:string}>('batches',{batch_code:'PDD-26-A'},{course_id:course.id,batch_code:'PDD-26-A',starts_on:'2026-10-01',ends_on:'2027-02-28',schedule:{days:['Monday','Wednesday','Friday'],time:'09:00'}})
const trainer = await ensure<{id:string}>('trainers',{user_id:trainerUser},{user_id:trainerUser,full_name:'Riley Shah',phone:'+91 90000 10001',employment_status:'active'})
const student = await ensure<{id:string}>('students',{user_id:studentUser},{user_id:studentUser,full_name:'Taylor Chen',registration_no:'ET-2026-0042',email:'student@edutrack.test',phone:'+91 90000 10042',enrollment_status:'active'})
let {data: assignment,error:assignmentError}=await supabase.from('trainer_assignments').select('id').eq('trainer_id',trainer.id).eq('batch_id',batch.id).is('ends_on',null).maybeSingle()
if(assignmentError)throw assignmentError
if(!assignment){const inserted=await supabase.from('trainer_assignments').insert({trainer_id:trainer.id,batch_id:batch.id,starts_on:'2026-10-01'});if(inserted.error)throw inserted.error}
let {data: enrollment,error:enrollmentError}=await supabase.from('batch_students').select('id').eq('student_id',student.id).is('left_at',null).maybeSingle()
if(enrollmentError)throw enrollmentError
if(!enrollment){const inserted=await supabase.from('batch_students').insert({student_id:student.id,batch_id:batch.id,joined_at:'2026-10-01'});if(inserted.error)throw inserted.error}
const sessions:{id:string;session_date:string}[]=[]
for(let index=0;index<8;index++){
  const date=new Date('2026-11-02T00:00:00Z');date.setUTCDate(date.getUTCDate()+index*3)
  const day=date.toISOString().slice(0,10)
  const {data,error}=await supabase.from('sessions').upsert({batch_id:batch.id,trainer_id:trainer.id,session_date:day,starts_at:'09:00',ends_at:'10:30',status:index===6?'cancelled':'conducted'},{onConflict:'batch_id,trainer_id,session_date,starts_at'}).select('id,session_date').single()
  if(error)throw error
  sessions.push(data)
}
for(let index=0;index<sessions.length;index++){
  const session=sessions[index]!
  if(index===6)continue
  const status=index===2?'absent':index===5?'late':'present'
  const {error}=await supabase.from('attendance').upsert({session_id:session.id,student_id:student.id,status,marked_by:trainerUser,policy_version:1},{onConflict:'session_id,student_id'})
  if(error)throw error
}
let {data:form,error:formError}=await supabase.from('feedback_forms').select('id,version').eq('title','PDD Session Feedback').maybeSingle()
if(formError)throw formError
if(!form){const formId=randomUUID();const created=await supabase.from('feedback_forms').insert({id:formId,form_group_id:formId,title:'PDD Session Feedback',instructions:'Your answers help us improve upcoming classes.',created_by:adminId}).select('id,version').single();if(created.error)throw created.error;form=created.data
  const questions=[{form_id:form.id,form_version:1,prompt:'How would you rate the session?',question_type:'star_rating',required:true,display_order:0,settings:{min:1,max:5,min_label:'Needs improvement',max_label:'Excellent'}},{form_id:form.id,form_version:1,prompt:'What should we keep or improve?',question_type:'paragraph',required:false,display_order:1,settings:{}}]
  const added=await supabase.from('feedback_questions').insert(questions);if(added.error)throw added.error
}
type SeedState={project_ref:string;campaign_id:string;public_token:string;demo_code:string}
let seedState:SeedState|undefined
try{seedState=JSON.parse(await readFile('.seed-state.local.json','utf8')) as SeedState}catch{/* A fresh staging checkout creates a new campaign and link. */}
if(seedState?.project_ref!==ref)seedState=undefined
const publicToken=seedState?.public_token||randomBytes(32).toString('hex')
const publicTokenHash=await digest(publicToken)
const now=new Date();const opening=new Date(now.getTime()-86400000);const closing=new Date(now.getTime()+30*86400000)
let campaignId:string
const priorCampaign=seedState?await supabase.from('feedback_campaigns').select('id,public_token_hash').eq('id',seedState.campaign_id).maybeSingle():{data:null,error:null}
if(priorCampaign.error)throw priorCampaign.error
if(priorCampaign.data?.public_token_hash===publicTokenHash)campaignId=priorCampaign.data.id
else{const created=await supabase.from('feedback_campaigns').insert({form_id:form.id,form_version:form.version,trainer_id:trainer.id,batch_id:batch.id,course_id:course.id,public_token_hash:publicTokenHash,opens_at:opening.toISOString(),closes_at:closing.toISOString(),status:'published',anonymous:true,minimum_responses:5,allow_multiple:false,created_by:adminId,published_at:now.toISOString()}).select('id').single();if(created.error)throw created.error;campaignId=created.data.id}
const {data:existingResponse,error:responseError}=await supabase.from('feedback_responses').select('id').eq('campaign_id',campaignId).limit(1)
if(responseError)throw responseError
if(!existingResponse?.length){
  const responses=Array.from({length:5},(_,i)=>({campaign_id:campaignId,eligibility_hash:`seed-eligibility-${i+1}`}))
  const inserted=await supabase.from('feedback_responses').insert(responses).select('id')
  if(inserted.error)throw inserted.error
  const ratingQuestion=(await supabase.from('feedback_questions').select('id').eq('form_id',form.id).eq('display_order',0).single())
  const textQuestion=(await supabase.from('feedback_questions').select('id').eq('form_id',form.id).eq('display_order',1).single())
  if(ratingQuestion.error||textQuestion.error)throw ratingQuestion.error||textQuestion.error
  const answerRows=inserted.data.flatMap((response,i)=>[{response_id:response.id,question_id:ratingQuestion.data.id,answer:[4,5,4,3,5][i]},{response_id:response.id,question_id:textQuestion.data.id,answer:['Clear examples','Helpful discussion','More practice time','Strong pacing','Good recap'][i]}])
  const answerInsert=await supabase.from('feedback_answers').insert(answerRows);if(answerInsert.error)throw answerInsert.error
}
const demoCode=seedState?.campaign_id===campaignId?seedState.demo_code:randomBytes(24).toString('hex')
const demoHash=await digest(demoCode)
const existingCode=await supabase.from('feedback_eligibility_tokens').select('id').eq('campaign_id',campaignId).eq('token_hash',demoHash).maybeSingle()
if(existingCode.error)throw existingCode.error
if(!existingCode.data){const codeInsert=await supabase.from('feedback_eligibility_tokens').insert({campaign_id:campaignId,token_hash:demoHash});if(codeInsert.error)throw codeInsert.error}
await writeFile('.seed-state.local.json',JSON.stringify({project_ref:ref,campaign_id:campaignId,public_token:publicToken,demo_code:demoCode}),{mode:0o600})
const credentials={environment:'staging-only',project_ref:ref,users:users.map(user=>({role:user.role,email:user.email,password:passwords[user.email]})),feedback_url:`${env.VITE_APP_URL||'http://localhost:5173'}/public/feedback/${publicToken}?invite=${demoCode}`,warning:'Temporary credentials. Never commit this file. Rotate or remove seeded accounts before production use.'}
const output='test-credentials.local.json'
await writeFile(output,JSON.stringify(credentials,null,2),{mode:0o600})
console.log(`EduTrack staging seed complete for ${ref}. Temporary sign-ins:`)
for(const entry of credentials.users)console.log(`${entry.role}: ${entry.email} | ${entry.password}`)
console.log(`Sample feedback URL: ${credentials.feedback_url}`)
console.log(`Credentials saved to ignored ${output}`)
