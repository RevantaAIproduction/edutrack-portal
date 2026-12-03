import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Profile } from './types'

type AuthState = { session: Session | null; profile: Profile | null; loading: boolean; refreshProfile: () => Promise<void> }
const AuthContext = createContext<AuthState>({ session: null, profile: null, loading: true, refreshProfile: async () => {} })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const refreshProfile = async () => {
    const { data: { session: current } } = await supabase.auth.getSession()
    setSession(current)
    if (!current) { setProfile(null); return }
    const { data, error } = await supabase.from('profiles').select('id,email,full_name,role,is_active').eq('id', current.user.id).maybeSingle()
    if (error) throw error
    setProfile(data as Profile | null)
  }
  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      if (data.session) {
        const { data: userProfile } = await supabase.from('profiles').select('id,email,full_name,role,is_active').eq('id', data.session.user.id).maybeSingle()
        if (alive) setProfile(userProfile as Profile | null)
      }
      if (alive) setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) setProfile(null)
      else queueMicrotask(() => { void refreshProfile().finally(() => setLoading(false)) })
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])
  const value = useMemo(() => ({ session, profile, loading, refreshProfile }), [session, profile, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
