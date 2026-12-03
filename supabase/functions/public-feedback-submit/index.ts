import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'

const cors = { 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' }
const hex = (bytes: Uint8Array) => Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
const digest = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))

Deno.serve(async request => {
  const origins = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173').split(',').map(value => value.trim()).filter(Boolean)
  const origin = request.headers.get('origin')
  const allowOrigin = origin && origins.includes(origin) ? origin : origins[0] ?? 'null'
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Access-Control-Allow-Origin': allowOrigin, 'Content-Type': 'application/json' } })

  if (origin && !origins.includes(origin)) return respond({ error: 'Origin is not allowed' }, 403)
  if (request.method === 'OPTIONS') return new Response('ok', { headers: { ...cors, 'Access-Control-Allow-Origin': allowOrigin } })
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const secret = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !secret) return respond({ error: 'Feedback submission is not configured on this server.' }, 503)

  let body: { token?: string; answers?: unknown; eligibility_token?: string | null }
  try { body = await request.json() } catch { return respond({ error: 'Request body must be valid JSON.' }, 400) }
  if (typeof body.token !== 'string' || !Array.isArray(body.answers)) return respond({ error: 'Campaign token and answer list are required.' }, 400)

  // Trust the Supabase/Cloudflare gateway supplied address only. A caller can
  // forge X-Forwarded-For, so it must never be the rate-limit identity source.
  const clientIp = request.headers.get('cf-connecting-ip')
  if (!clientIp) return respond({ error: 'Could not verify submission limits.' }, 503)
  const rateKey = await digest(clientIp)
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: allowed, error: limitError } = await admin.rpc('consume_feedback_submission_limit', { client_ip_hash: rateKey })
  if (limitError) return respond({ error: 'Could not verify submission limits.' }, 503)
  if (!allowed) return respond({ error: 'Too many feedback attempts. Please wait a minute and try again.' }, 429)

  let actorUserId: string | null = null
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (bearer && !bearer.startsWith('sb_publishable_') && bearer !== Deno.env.get('SUPABASE_ANON_KEY')) {
    const { data, error } = await admin.auth.getUser(bearer)
    if (error || !data.user) return respond({ error: 'Your sign-in session is invalid.' }, 401)
    actorUserId = data.user.id
  }

  const { error: submitError } = await admin.rpc('submit_public_feedback_trusted', {
    token: body.token,
    answers: body.answers,
    eligibility_token: body.eligibility_token ?? null,
    actor_user_id: actorUserId,
  })
  if (submitError) return respond({ error: submitError.message }, 400)
  return respond({ ok: true })
})
