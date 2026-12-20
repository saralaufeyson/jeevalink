import { useEffect, useRef, useState } from 'react'
import { MutationError } from '../lib/mutations'
export default function useActions(refresh: () => Promise<void>) {
  const lock = useRef(false)
  const mounted = useRef(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  async function run<T>(operation: () => Promise<T>, success?: (value: T) => void, rejected?: (code: string) => void) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(null)
    try {
      const value = await operation()
      if (mounted.current) success?.(value)
    } catch (failure) {
      if (mounted.current) {
        setError(failure instanceof MutationError ? failure.message : 'The operation could not be confirmed. Refresh and retry the same action.')
        rejected?.(failure instanceof MutationError ? failure.code : 'operation_failed')
      }
    } finally {
      // Reconcile authoritative data before enabling another write using snapshot values.
      if (mounted.current) await refresh()
      lock.current = false
      if (mounted.current) setBusy(false)
    }
  }
  return { busy, error, run }
}
export type Actions = ReturnType<typeof useActions>
