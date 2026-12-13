import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../lib/api'
import type { Actions } from '../hooks/useActions'
import { advanceClock, processDueNow, resetDemo } from '../lib/mutations'
import { time } from './StatusBadge'
export default function DemoClockPanel({ settings: s, actions }: { settings: Settings; actions: Actions }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<'manual' | 'live'>('manual')
  const [confirmed, setConfirmed] = useState(false)
  const [resetGeneration, setResetGeneration] = useState(s.generation)
  const clockAttempt = useRef<{ p_expected_now: string; p_generation: string } | null>(null)
  useEffect(() => { clockAttempt.current = null }, [s.business_now, s.generation])
  return <section className="demo-panel" aria-label="Demo clock and scheduler"><div><strong>{s.mode === 'manual' ? 'Manual demo clock' : 'Live demo clock'}</strong><p>{time(s.business_now)}</p><p className="muted">{s.mode === 'manual' ? 'Scheduler: not applicable in manual mode' : s.stalled ? 'Scheduler stalled · last success: ' + time(s.last_successful_execution_at) : 'Scheduler healthy · last success: ' + time(s.last_successful_execution_at)}</p></div>
    <div className="action-row">{s.mode === 'manual' ? <button className="button secondary" disabled={actions.busy} onClick={() => {
      clockAttempt.current ??= { p_expected_now: s.business_now, p_generation: s.generation }
      void actions.run(() => advanceClock(clockAttempt.current!), () => { clockAttempt.current = null })
      // A refresh showing a different clock clears an ambiguous retry without advancing twice.
    }}>Advance 60 seconds</button> : <button className="button secondary" disabled={actions.busy} onClick={() => void actions.run(() => processDueNow({ p_generation: s.generation }))}>Process due now</button>}
    <button className="button secondary" disabled={actions.busy} onClick={() => { setResetGeneration(s.generation); setConfirmed(false); dialog.current?.showModal() }}>Reset demo</button></div>
    <dialog ref={dialog} aria-labelledby="reset-title"><h2 id="reset-title">Reset the shared simulation?</h2><p>This removes every request, response and simulated collection for all users. Donor account mappings are preserved.</p><label>Clock after reset<select value={mode} onChange={e => setMode(e.target.value as 'manual' | 'live')}><option value="manual">Manual — reproducible demo</option><option value="live">Live — database scheduler</option></select></label><label className="check-label"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I understand this clears the shared demo.</label><div className="action-row"><button className="button secondary" onClick={() => dialog.current?.close()}>Keep current demo</button><button className="button primary" disabled={!confirmed || actions.busy} onClick={() => { dialog.current?.close(); void actions.run(() => resetDemo({ p_expected_generation: resetGeneration, p_mode: mode }), () => window.location.assign('?view=coordinator')) }}>Confirm reset</button></div></dialog>
  </section>
}
