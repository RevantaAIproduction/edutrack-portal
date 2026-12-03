import { useEffect, useState } from 'react'
import { Check, Moon, Save, Settings2, Sun, UserRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useUserTheme } from '../lib/theme'

type AttendancePolicy = { id: string; version: number; low_attendance_threshold: number; late_weight: number; leave_excluded: boolean; lock_after_hours: number }

export function Settings() {
  const { profile } = useAuth()
  const { theme, setTheme } = useUserTheme()
  const [resetMessage, setResetMessage] = useState('')
  const [resetError, setResetError] = useState('')
  const requestPasswordReset = async () => {
    if (!profile?.email) return
    setResetError(''); setResetMessage('')
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(profile.email, { redirectTo: `${window.location.origin}/reset-password` })
      if (error) setResetError(error.message)
      else setResetMessage('If your account can receive email, a password reset link has been sent.')
    } catch {
      setResetError('EduTrack could not reach the authentication service. Please try again.')
    }
  }
  return <>
    <div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Settings</h1><p>Personal preferences and account access.</p></div></div>
    <section className="panel settings-panel">
      <div className="panel-heading"><div><h2><Sun size={19}/>Appearance</h2><p>Your theme is saved on this device for your account.</p></div></div>
      <div className="theme-options" role="group" aria-label="Color theme">
        <button type="button" className={`theme-option${theme === 'light' ? ' selected' : ''}`} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={19}/><span><strong>Light</strong><small>Bright and clear</small></span></button>
        <button type="button" className={`theme-option${theme === 'dark' ? ' selected' : ''}`} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={19}/><span><strong>Dark</strong><small>Comfortable in low light</small></span></button>
      </div>
    </section>
    <section className="panel settings-panel account-settings">
      <div className="panel-heading"><div><h2><UserRound size={19}/>Account</h2><p>Role access is managed by your institute administrator.</p></div></div>
      <dl><div><dt>Name</dt><dd>{profile?.full_name || '—'}</dd></div><div><dt>Email</dt><dd>{profile?.email || '—'}</dd></div><div><dt>Role</dt><dd>{profile?.role || '—'}</dd></div></dl>
      {resetError&&<p className="error-banner" role="alert">{resetError}</p>}{resetMessage&&<p className="success-banner" role="status">{resetMessage}</p>}
      <button className="outline-button" type="button" onClick={() => void requestPasswordReset()}>Send password reset link</button>
    </section>
    {profile?.role === 'admin' && <AttendancePolicySettings/>}
  </>
}

function AttendancePolicySettings() {
  const [row, setRow] = useState<AttendancePolicy | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { void (async () => { try { const { data, error: loadError } = await supabase.from('attendance_policies').select('*').order('version', { ascending: false }).limit(1).single(); if (loadError) setError(loadError.message); else setRow(data) } catch { setError('Could not load attendance policy.') } })() }, [])
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!row) return
    setBusy(true); setError(''); setMessage('')
    try {
      const { error: saveError } = await supabase.from('attendance_policies').insert({ version: row.version + 1, low_attendance_threshold: row.low_attendance_threshold, late_weight: row.late_weight, leave_excluded: row.leave_excluded, lock_after_hours: row.lock_after_hours })
      if (saveError) setError(saveError.message)
      else setMessage('A new policy version is now active. Previous reports retain their original policy version.')
    } catch { setError('Could not save the attendance policy. Check your connection and try again.') }
    finally { setBusy(false) }
  }
  return <>
    <div className="page-heading settings-subheading"><div><div className="eyebrow">ADMIN CONTROLS</div><h2>Attendance policy</h2><p>Choose how attendance is calculated and when session records lock.</p></div></div>
    {error&&<div className="error-banner" role="alert">{error}</div>}{message&&<div className="success-banner" role="status"><Check size={17}/>{message}</div>}
    <form className="panel settings-panel" onSubmit={event => void save(event)}>
      <div className="panel-heading"><div><h2><Settings2 size={19}/>Calculation & locking</h2><p>Every change creates a new effective policy version.</p></div><span className="pill active">Version {row?.version || '—'}</span></div>
      {row&&<><div className="settings-grid"><label>Low attendance threshold (%)<input type="number" min="0" max="100" step="0.5" value={row.low_attendance_threshold} onChange={event => setRow({...row, low_attendance_threshold: Number(event.target.value)})}/><small>Students below this value appear on the watchlist.</small></label><label>Late attendance weight<input type="number" min="0" max="1" step="0.1" value={row.late_weight} onChange={event => setRow({...row, late_weight: Number(event.target.value)})}/><small>1 counts as present; 0 counts as absent.</small></label><label>Attendance locking period (hours)<input type="number" min="0" value={row.lock_after_hours} onChange={event => setRow({...row, lock_after_hours: Number(event.target.value)})}/><small>Admins can correct records after the lock with a reason.</small></label><label className="toggle-setting"><span><strong>Exclude leave from denominator</strong><small>Approved leave remains visible as its own status.</small></span><input type="checkbox" checked={row.leave_excluded} onChange={event => setRow({...row, leave_excluded: event.target.checked})}/></label></div><div className="policy-note"><strong>Historical reports</strong><span>Reports store the policy version applied to each attendance record so older calculations remain interpretable.</span></div><div className="settings-actions"><button className="primary-button" disabled={busy}>{busy?'Saving…':<><Save size={16}/>Save new policy version</>}</button></div></>}
    </form>
  </>
}
