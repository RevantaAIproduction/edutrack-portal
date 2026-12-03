import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'

const corsBase = { 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' }
const password = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(30))
  return `Et!${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173').split(',').map(value => value.trim())
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsBase, 'Access-Control-Allow-Origin': origin && allowed.includes(origin) ? origin : allowed[0]!, 'Content-Type': 'application/json' } })
  if (origin && !allowed.includes(origin)) return respond({ error: 'Origin is not allowed' }, 403)
  if (request.method === 'OPTIONS') return new Response('ok', { headers: { ...corsBase, 'Access-Control-Allow-Origin': origin ?? allowed[0]!, 'Vary': 'Origin' } })
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL')
  const secret = Deno.env.get('SUPABASE_SECRET_KEY')
  if (!url || !secret) return respond({ error: 'Account administration is not configured on this server.' }, 503)
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!bearer) return respond({ error: 'Sign in as an administrator first.' }, 401)
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error: authError } = await admin.auth.getUser(bearer)
  if (authError || !auth.user) return respond({ error: 'Your session is not valid.' }, 401)
  const { data: actor } = await admin.from('profiles').select('role,is_active').eq('id', auth.user.id).maybeSingle()
  if (actor?.role !== 'admin' || !actor.is_active) return respond({ error: 'Administrator access is required.' }, 403)

  let input: { action?: 'create'|'update'; target_user_id?:string; full_name?: string; email?: string; role?: string; registration_no?: string; phone?: string; is_active?:boolean }
  try { input = await request.json() } catch { return respond({ error: 'Request body must be valid JSON.' }, 400) }
  if(input.action==='update'){
    if(!input.target_user_id || (input.role!==undefined&&!['admin','management','trainer','student'].includes(input.role)) || (input.is_active!==undefined&&typeof input.is_active!=='boolean')) return respond({error:'Provide a valid account ID, role or active state.'},400)
    const {data:target,error:targetError}=await admin.from('profiles').select('id,role,is_active').eq('id',input.target_user_id).maybeSingle()
    if(targetError||!target)return respond({error:'Account not found.'},404)
    if(input.role==='trainer'&&target.role!=='trainer'){const {count}=await admin.from('trainers').select('id',{count:'exact',head:true}).eq('user_id',target.id);if(!count)return respond({error:'Create a trainer profile before changing this role.'},400)}
    if(input.role==='student'&&target.role!=='student'){const {count}=await admin.from('students').select('id',{count:'exact',head:true}).eq('user_id',target.id);if(!count)return respond({error:'Create a student profile before changing this role.'},400)}
    const updates:{role?:string;is_active?:boolean}={}
    if(input.role!==undefined)updates.role=input.role
    if(input.is_active!==undefined)updates.is_active=input.is_active
    const {error:updateError}=await admin.from('profiles').update(updates).eq('id',target.id)
    if(updateError)return respond({error:updateError.message},400)
    if(input.is_active!==undefined){const {error:banError}=await admin.auth.admin.updateUserById(target.id,{ban_duration:input.is_active?'none':'876000h'});if(banError)return respond({error:banError.message},400)}
    await admin.from('audit_logs').insert({actor_user_id:auth.user.id,action:input.is_active===false?'account.deactivate':'account.role_change',entity_type:'profiles',entity_id:target.id,details:updates})
    return respond({ok:true})
  }
  const name = input.full_name?.trim()
  const email = input.email?.trim().toLowerCase()
  const role = input.role
  if (!name || name.length < 2 || name.length > 120 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['admin', 'management', 'trainer', 'student'].includes(role ?? '')) return respond({ error: 'Enter a name, valid email address and supported role.' }, 400)
  if (role === 'student' && !input.registration_no?.trim()) return respond({ error: 'A registration ID is required for students.' }, 400)
  const temporaryPassword = password()
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: name }, redirectTo: `${Deno.env.get('SITE_URL') ?? 'http://localhost:5173'}/login` })
  if (inviteError || !invited.user) return respond({ error: inviteError?.message ?? 'Could not send the account invitation.' }, 400)
  try {
    const { error: passError } = await admin.auth.admin.updateUserById(invited.user.id, { password: temporaryPassword })
    if (passError) throw passError
    const { error: profileError } = await admin.from('profiles').insert({ id: invited.user.id, email, full_name: name, role, is_active: true })
    if (profileError) throw profileError
    if (role === 'student') {
      const { error } = await admin.from('students').insert({ user_id: invited.user.id, full_name: name, email, phone: input.phone?.trim() ?? '', registration_no: input.registration_no!.trim() })
      if (error) throw error
    }
    if (role === 'trainer') {
      const { error } = await admin.from('trainers').insert({ user_id: invited.user.id, full_name: name, phone: input.phone?.trim() ?? '' })
      if (error) throw error
    }
    await admin.from('audit_logs').insert({ actor_user_id: auth.user.id, action: 'account.create', entity_type: 'profiles', entity_id: invited.user.id, details: { role } })
    return respond({ email, temporary_password: temporaryPassword, invitation_sent: true })
  } catch (error) {
    await admin.auth.admin.deleteUser(invited.user.id)
    return respond({ error: error instanceof Error ? error.message : 'Could not finish creating the account.' }, 400)
  }
})
