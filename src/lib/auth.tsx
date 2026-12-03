import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Profile } from './types'

type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  authError: string | null
  refreshProfile: () => Promise<void>
}
const AuthContext = createContext<AuthState>({ session: null, profile: null, loading: true, authError: null, refreshProfile: async () => {} })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)
  const requestId = useRef(0)

  const refreshProfile = useCallback(async () => {
    const request = ++requestId.current
    setLoading(true)
    setAuthError(null)
    try {
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      const current = data.session
      if (request !== requestId.current) return
      setSession(current)
      if (!current) { setProfile(null); return }
      const { data: row, error } = await supabase.from('profiles').select('id,email,full_name,role,is_active').eq('id', current.user.id).maybeSingle()
      if (error) throw error
      if (request === requestId.current) setProfile(row as Profile | null)
    } catch (error) {
      if (request === requestId.current) setAuthError(error instanceof Error ? error.message : 'Could not load your account profile.')
      throw error
    } finally {
      if (request === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    let authEventVersion = 0
    const hydrate = async (current: Session | null, version: number) => {
      if (!alive || version !== authEventVersion) return
      const request = ++requestId.current
      setSession(current)
      setAuthError(null)
      if (!current) { setProfile(null); setLoading(false); return }
      setLoading(true)
      try {
        const { data, error } = await supabase.from('profiles').select('id,email,full_name,role,is_active').eq('id', current.user.id).maybeSingle()
        if (error) throw error
        if (alive && request === requestId.current && version === authEventVersion) setProfile(data as Profile | null)
      } catch (error) {
        if (alive && request === requestId.current && version === authEventVersion) {
          setProfile(null)
          setAuthError(error instanceof Error ? error.message : 'Could not load your account profile.')
        }
      } finally {
        if (alive && request === requestId.current && version === authEventVersion) setLoading(false)
      }
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      const version = ++authEventVersion
      setSession(next)
      setAuthError(null)
      if (!next) { ++requestId.current; setProfile(null); setLoading(false); return }
      setLoading(true)
      // Defer database access until Supabase releases its internal auth lock.
      queueMicrotask(() => { void hydrate(next, version) })
    })

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!alive || authEventVersion !== 0) return
      if (error) { setAuthError(error.message); setLoading(false); return }
      void hydrate(data.session, 0)
    }).catch(error => {
      if (alive && authEventVersion === 0) {
        setAuthError(error instanceof Error ? error.message : 'Could not restore your sign-in session.')
        setLoading(false)
      }
    })

    return () => { alive = false; listener.subscription.unsubscribe(); ++requestId.current }
  }, [])

  const value = useMemo(() => ({ session, profile, loading, authError, refreshProfile }), [session, profile, loading, authError, refreshProfile])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
