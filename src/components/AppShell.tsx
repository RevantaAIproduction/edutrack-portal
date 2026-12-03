import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Activity, BookOpen, CalendarDays, ClipboardCheck, FileChartColumn, GraduationCap, LayoutDashboard, LogOut, MessageSquareText, Settings, Users, UserRoundCog, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'

const nav: { label: string; href: string; roles: Role[]; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', href: '/dashboard', roles: ['admin','management','trainer','student'], icon: LayoutDashboard },
  { label: 'Attendance', href: '/attendance', roles: ['admin','trainer','student','management'], icon: ClipboardCheck },
  { label: 'Students', href: '/students', roles: ['admin','management','trainer','student'], icon: Users },
  { label: 'Trainers', href: '/trainers', roles: ['admin','management'], icon: UserRoundCog },
  { label: 'Courses & batches', href: '/academics', roles: ['admin','management','trainer'], icon: BookOpen },
  { label: 'Sessions', href: '/sessions', roles: ['admin','management','trainer','student'], icon: CalendarDays },
  { label: 'Feedback', href: '/feedback', roles: ['admin','management','trainer','student'], icon: MessageSquareText },
  { label: 'Reports', href: '/reports', roles: ['admin','management','trainer'], icon: FileChartColumn },
  { label: 'Settings', href: '/settings', roles: ['admin'], icon: Settings },
  { label: 'Administration', href: '/admin', roles: ['admin'], icon: ShieldCheck },
]
const roleNames: Record<Role, string> = { admin: 'Administrator', management: 'Management', trainer: 'Trainer', student: 'Student' }

export function AppShell() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const visible = nav.filter(item => profile && item.roles.includes(profile.role))
  const initials = profile?.full_name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || 'ET'
  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }) }
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Activity size={21} /></div><div><strong>EduTrack</strong><span>Institute portal</span></div></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Main navigation">{visible.map(item => { const Icon = item.icon; return <NavLink key={item.href} to={item.href} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}><Icon size={18} strokeWidth={1.8}/><span>{item.label}</span></NavLink> })}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><GraduationCap size={17}/></div><div><strong>Need a hand?</strong><span>Your institute portal, all in one place.</span></div></div><button className="logout-link" onClick={() => void logout()}><LogOut size={17}/>Sign out</button></div>
    </aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><b>/</b><strong>Student & Trainer Portal</strong></div><div className="top-profile"><div className="avatar">{initials}</div><div><strong>{profile?.full_name}</strong><span>{profile ? roleNames[profile.role] : ''}</span></div></div></header><div className="page-content"><Outlet /></div></main>
  </div>
}
