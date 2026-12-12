import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { authStorageKey, supabase } from '../lib/supabase'

export type Role = 'coordinator' | 'donor'
type Authorization = { token: string; role: Role | null; error: string | null }

export default function useAuth() {
  const closing = useRef(false)
  const [session, setSession] = useState<Session | null>(null)
  const [initialized, setInitialized] = useState(!supabase)
  const [authorization, setAuthorization] = useState<Authorization | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      // Keep this callback synchronous; authorized reads run in a separate effect.
      setSession(closing.current ? null : next)
      setInitialized(true)
      setError(null)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session) return
    const controller = new AbortController()
    const token = session.access_token
    void supabase.from('profiles').select('role').eq('user_id', session.user.id).abortSignal(controller.signal).maybeSingle().then(({ data, error: readError }) => {
      if (controller.signal.aborted) return
      const role = data?.role === 'coordinator' || data?.role === 'donor' ? data.role : null
      setAuthorization({ token, role: readError ? null : role, error: readError ? 'Unable to verify workspace access. Sign out and try again.' : role ? null : 'This account has not been provisioned for the workspace. Contact the demo operator.' })
    })
    return () => controller.abort()
  }, [session])

  async function signIn(email: string, password: string) {
    if (!supabase || busy) return
    closing.current = false
    setBusy(true); setError(null)
    try {
      supabase.auth.startAutoRefresh()
      const result = await supabase.auth.signInWithPassword({ email, password })
      if (result.error) setError(result.error.status === 400 ? 'Sign-in failed. Check your email and password.' : 'Sign-in could not connect. Check the workspace connection and try again.')
    } catch { setError('Sign-in could not connect. Please try again.') }
    finally { setBusy(false) }
  }

  async function signOut() {
    if (!supabase || busy) return
    // Remove protected subtree immediately, before waiting on network sign-out.
    closing.current = true
    setSession(null); setAuthorization(null); setError(null); setBusy(true)
    try {
      const result = await supabase.auth.signOut({ scope: 'local' })
      if (result.error) {
        supabase.auth.stopAutoRefresh()
        localStorage.removeItem(authStorageKey)
        setError('Signed out on this device. Server sign-out could not be confirmed.')
      }
    } catch {
      supabase.auth.stopAutoRefresh()
      localStorage.removeItem(authStorageKey)
      setError('Signed out on this device. Server sign-out could not be confirmed.')
    } finally { setSession(null); setAuthorization(null); setBusy(false) }
  }
  const authorized = session && authorization?.token === session.access_token ? authorization : null
  return { session, role: authorized?.role ?? null, loading: !initialized || Boolean(session && !authorized), error: error ?? authorized?.error ?? null, busy, signIn, signOut }
}
