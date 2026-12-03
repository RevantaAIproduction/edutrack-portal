import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'

export function Protected({ roles }: { roles?: Role[] }) {
  const { session, profile, loading, authError, refreshProfile } = useAuth()
  const location = useLocation()
  if (loading) return <div className="loading-screen">Loading EduTrack…</div>
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (authError) return <div className="access-denied" role="alert"><p>We signed you in, but couldn’t load your profile.</p><p>{authError}</p><button className="outline-button" onClick={() => void refreshProfile().catch(() => {})}>Try again</button></div>
  if (!profile) return <div className="access-denied" role="alert">Your profile could not be found. Contact an administrator.</div>
  if (!profile?.is_active) return <div className="access-denied">Your account is inactive. Contact an administrator.</div>
  if (roles && !roles.includes(profile.role)) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
