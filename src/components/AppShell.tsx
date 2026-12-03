import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Activity, BookOpen, CalendarDays, ClipboardCheck, FileChartColumn, GraduationCap, LayoutDashboard, LogOut, MessageSquareText, Settings, Users, UserRoundCog, ShieldCheck, Moon, Sun } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { UserThemeProvider, useUserTheme } from '../lib/theme'
import type { Role } from '../lib/types'

const nav: { label: string; href: string; roles: Role[]; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', href: '/dashboard', roles: ['admin','management','trainer','student'], icon: LayoutDashboard },
  { label: 'Attendance', href: '/attendance', roles: ['admin','trainer','student','management'], icon: ClipboardCheck },
  { label: 'Students', href: '/students', roles: ['admin','management','trainer','student'], icon: Users },
  { label: 'Trainers', href: '/trainers', roles: ['admin','management','trainer'], icon: UserRoundCog },
  { label: 'Courses & batches', href: '/academics', roles: ['admin','management','trainer','student'], icon: BookOpen },
  { label: 'Sessions', href: '/sessions', roles: ['admin','management','trainer','student'], icon: CalendarDays },
  { label: 'Feedback', href: '/feedback', roles: ['admin','management','trainer','student'], icon: MessageSquareText },
  { label: 'Reports', href: '/reports', roles: ['admin','management','trainer'], icon: FileChartColumn },
  { label: 'Settings', href: '/settings', roles: ['admin','management','trainer','student'], icon: Settings },
  { label: 'Administration', href: '/admin', roles: ['admin'], icon: ShieldCheck },
]
const roleNames: Record<Role, string> = { admin: 'Administrator', management: 'Management', trainer: 'Trainer', student: 'Student' }

export function AppShell() {
  const { profile } = useAuth()
  if (!profile) return null
  return <UserThemeProvider userId={profile.id}><AppShellLayout /></UserThemeProvider>
}

function AppShellLayout() {
  const { profile } = useAuth()
  const { theme, setTheme } = useUserTheme()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')
  const visible = nav.filter(item => profile && item.roles.includes(profile.role))
  const initials = profile?.full_name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || 'ET'
  const logout = async () => {
    setLogoutError('')
    const { error } = await supabase.auth.signOut()
    if (error) { setLogoutError('Sign out could not reach the authentication service. Please try again.'); return }
    navigate('/login', { replace: true })
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity size={21} /></div><div><strong>EduTrack</strong><span>Institute portal</span></div></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Main navigation">{visible.map(item => { const Icon = item.icon; return <NavLink key={item.href} to={item.href} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}><Icon size={18} strokeWidth={1.8}/><span>{item.label}</span></NavLink> })}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><GraduationCap size={17}/></div><div><strong>Need a hand?</strong><span>Your institute portal, all in one place.</span></div></div><button className="logout-link" onClick={() => void logout()}><LogOut size={17}/>Sign out</button></div>
    </aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><b>/</b><strong>Student & Trainer Portal</strong></div><div className="topbar-actions"><button className="theme-toggle" type="button" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={17}/> : <Sun size={17}/>}</button><div className="top-profile"><div className="avatar">{initials}</div><div><strong>{profile?.full_name}</strong><span>{profile ? roleNames[profile.role] : ''}</span></div></div></div></header>{logoutError&&<div className="error-banner shell-error" role="alert">{logoutError}</div>}<div className="page-content"><Outlet /></div></main>
  </div>
}
