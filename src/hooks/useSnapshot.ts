import { useCallback, useEffect, useRef, useState } from 'react'
import { readSnapshot } from '../lib/api'
import type { Snapshot } from '../lib/api'
import type { Role } from './useAuth'

export default function useSnapshot(role: Role, requestId?: string) {
  const refresher = useRef<() => Promise<void>>(async () => {})
  const refresh = useCallback(() => refresher.current(), [])
  const [data, setData] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let controller: AbortController | undefined
    setData(null); setError(null)
    let pending: Promise<void> = Promise.resolve()
    const refresh = (): Promise<void> => {
      clearTimeout(timer)
      controller?.abort()
      if (stopped) return Promise.resolve()
      const current = new AbortController(); controller = current
      pending = (async () => {
        try {
          const result = await readSnapshot(role, current.signal, requestId)
          if (!stopped && !current.signal.aborted) { setData(result); setError(null) }
        } catch (failure) {
          if (!stopped && !current.signal.aborted) { setData(null); setError(failure instanceof Error ? failure.message : 'Unable to load workspace') }
        } finally {
          if (!stopped && !current.signal.aborted) timer = setTimeout(() => { if (!document.hidden) void refresh() }, 5000)
        }
        // A focus refresh can supersede this read. Mutation callers wait for its replacement.
        if (!stopped && current.signal.aborted) await pending
      })()
      return pending
    }
    const onFocus = () => { if (!document.hidden) void refresh() }
    refresher.current = refresh
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    void refresh()
    return () => {
      refresher.current = async () => {}
      stopped = true; clearTimeout(timer); controller?.abort()
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [role, requestId])
  return { data, error, refresh }
}
