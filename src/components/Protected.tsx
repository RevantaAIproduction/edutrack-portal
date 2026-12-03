import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'

export function Protected({ roles }: { roles?: Role[] }) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="loading-screen">Loading EduTrack…</div>
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!profile?.is_active) return <div className="access-denied">Your account is inactive. Contact an administrator.</div>
  if (roles && !roles.includes(profile.role)) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
