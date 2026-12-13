import { useCallback, useEffect, useRef, useState } from 'react'
import { readSnapshot } from '../lib/api'
import type { Snapshot } from '../lib/api'
import type { Role } from './useAuth'

export default function useSnapshot(role: Role, requestId?: string) {
  const refresher = useRef<() => void>(() => {})
  const refresh = useCallback(() => refresher.current(), [])
  const [data, setData] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let controller: AbortController | undefined
    setData(null); setError(null)
    const refresh = async () => {
      clearTimeout(timer)
      controller?.abort()
      if (stopped || document.hidden) return
      const current = new AbortController(); controller = current
      try {
        const result = await readSnapshot(role, current.signal, requestId)
        if (!stopped && !current.signal.aborted) { setData(result); setError(null) }
      } catch (failure) {
        if (!stopped && !current.signal.aborted) { setData(null); setError(failure instanceof Error ? failure.message : 'Unable to load workspace') }
      } finally {
        if (!stopped && !current.signal.aborted) timer = setTimeout(() => void refresh(), 5000)
      }
    }
    const onFocus = () => { void refresh() }
    refresher.current = onFocus
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    void refresh()
    return () => {
      refresher.current = () => {}
      stopped = true; clearTimeout(timer); controller?.abort()
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [role, requestId])
  return { data, error, refresh }
}
