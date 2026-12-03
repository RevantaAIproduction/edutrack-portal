import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { supabase, supabaseConfigured } from '../lib/supabase'

export function Login() {
  const [showIntro, setShowIntro] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => {
    const timer = window.setTimeout(() => setShowIntro(false), 3000)
    return () => window.clearTimeout(timer)
  }, [])
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) { setMessage(error.message); return }
      navigate((location.state as { from?: string } | null)?.from || '/dashboard', { replace: true })
    } catch {
      setMessage('EduTrack could not reach Supabase. Check the project URL, network access, and Preview environment settings.')
    } finally { setBusy(false) }
  }
  const reset = async () => {
    if (!email.trim()) { setMessage('Enter your email address first.'); return }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
      setMessage(error ? error.message : 'If the account is eligible, a reset link has been sent.')
    } catch {
      setMessage('EduTrack could not reach Supabase. Check the project URL, network access, and Preview environment settings.')
    }
  }
  return <main className={`auth-page ${showIntro ? 'is-intro' : 'is-login'}`}>
    <section className="auth-panel">
      <div className="auth-brand"><div className="brand-mark"><Activity size={21}/></div><strong>EduTrack</strong></div>
      <div className="auth-copy"><span className="eyebrow">STUDENT & TRAINER PORTAL</span><h1>Welcome back</h1><p>Sign in to see what’s happening across your institute.</p></div>
      <form onSubmit={submit} className="auth-form">
        <label htmlFor="email">Email address</label>
        <div className="input-wrap"><Mail size={18}/><input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@institute.edu" /></div>
        <label htmlFor="password">Password</label>
        <div className="input-wrap"><LockKeyhole size={18}/><input id="password" type={showPassword ? 'text':'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password"/><button className="input-action" type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>
        {message && <div role="alert" className="form-message">{message}</div>}
        <button className="primary-button full-width" disabled={busy || !supabaseConfigured}>{busy?'Signing in…':'Sign in'}<ArrowRight size={17}/></button>
        <button type="button" onClick={() => void reset()} className="text-button" disabled={!supabaseConfigured}>Forgot your password?</button>
        {!supabaseConfigured && <p className="config-note">Add the Supabase URL and publishable key to your environment to enable sign-in.</p>}
      </form>
      <div className="auth-footer">Secure institute access <span>•</span> EduTrack</div>
    </section>
    <aside className="auth-aside">
      <div className="aside-orb orb-one"/><div className="aside-orb orb-two"/>
      <div className="aside-content"><div className="aside-icon"><Graduation /></div><span className="eyebrow">A CLEARER VIEW OF LEARNING</span><h2>Every class,<br/>in sync.</h2><p>Attendance, feedback and progress come together in one considered workspace.</p><div className="aside-stats"><div><strong>01</strong><span>Attendance</span></div><div><strong>02</strong><span>Feedback</span></div><div><strong>03</strong><span>Progress</span></div></div></div>
    </aside>
  </main>
}
function Graduation(){return <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m2 10 10-5 10 5-10 5-10-5Z"/><path d="M6 12v5c3 2.2 9 2.2 12 0v-5M22 10v6"/></svg>}
