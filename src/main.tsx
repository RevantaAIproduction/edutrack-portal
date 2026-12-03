import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './lib/auth'
import { Protected } from './components/Protected'
import { AppShell } from './components/AppShell'
import { Login } from './components/Login'
import { ResetPassword } from './components/ResetPassword'
import { Dashboard } from './pages/Dashboard'
import { Attendance } from './pages/Attendance'
import { Academics } from './pages/Academics'
import { Sessions } from './pages/Sessions'
import { Feedback } from './pages/Feedback'
import { PublicFeedback } from './pages/PublicFeedback'
import { Reports } from './pages/Reports'
import { Settings } from './pages/Settings'
import { Students } from './pages/Students'
import { AdminTools } from './pages/AdminTools'
import { Trainers } from './pages/Trainers'
import './styles.css'
import './login-responsive.css'
import './workflow.css'

function App(){return <BrowserRouter><AuthProvider><Routes>
  <Route path="/login" element={<Login/>}/>
  <Route path="/reset-password" element={<ResetPassword/>}/>
  <Route path="/public/feedback/:token" element={<PublicFeedback/>}/>
  <Route element={<Protected/>}><Route element={<AppShell/>}>
    <Route path="/dashboard" element={<Dashboard/>}/>
    <Route path="/attendance" element={<Attendance/>}/>
    <Route path="/students" element={<Students/>}/>
    <Route path="/trainers" element={<Protected roles={['admin','management']}/>}><Route index element={<Trainers/>}/></Route>
    <Route path="/academics" element={<Academics/>}/>
    <Route path="/sessions" element={<Sessions/>}/>
    <Route path="/feedback" element={<Feedback/>}/>
    <Route path="/reports" element={<Protected roles={['admin','management','trainer']}/>}><Route index element={<Reports/>}/></Route>
    <Route path="/settings" element={<Protected roles={['admin']}/>}><Route index element={<Settings/>}/></Route>
    <Route path="/admin" element={<Protected roles={['admin']}/>}><Route index element={<AdminTools/>}/></Route>
    <Route index element={<Navigate to="/dashboard" replace/>}/>
    <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
  </Route></Route>
  <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
</Routes></AuthProvider></BrowserRouter>}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
