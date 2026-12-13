import { useRef, useState } from 'react'
import type { Actions } from '../hooks/useActions'
import { responses } from '../lib/api'
import type { CoordinatorRequest, Response } from '../lib/api'
import { screenAlert, recordCollection } from '../lib/mutations'
import StatusBadge, { label, participationStatus } from './StatusBadge'
function Volunteer({ row, generation, actions, terminal }: { row: Response; generation: string; actions: Actions; terminal: boolean }) {
  const [units, setUnits] = useState(1)
  const [attempted, setAttempted] = useState(false)
  const collection = useRef<Parameters<typeof recordCollection>[0] | null>(null)
  const active = row.response === 'accepted' && row.collected_units === 0 && row.screening !== 'failed' && !terminal
  return <article className="response-card" aria-label={row.alias}><div className="section-label"><h3>{row.alias}</h3><StatusBadge status={participationStatus(row)} /></div><p>Response: <strong>{label(row.response)}</strong></p><p>Screening: <strong>{label(row.screening)}</strong> · Collected units: <strong>{row.collected_units}</strong></p>
    {active && row.screening === 'not_recorded' && <div className="action-row"><button className="button secondary" disabled={actions.busy} onClick={() => void actions.run(() => screenAlert({ p_alert_id: row.alert_id, p_result: 'passed', p_generation: generation }))}>Screening passed</button><button className="button secondary" disabled={actions.busy} onClick={() => void actions.run(() => screenAlert({ p_alert_id: row.alert_id, p_result: 'failed', p_generation: generation }))}>Screening failed</button></div>}
    {active && row.screening === 'passed' && <form className="collection-form" onSubmit={e => { e.preventDefault(); collection.current ??= { p_alert_id: row.alert_id, p_units: units, p_generation: generation }; setAttempted(true); void actions.run(() => recordCollection(collection.current!), undefined, code => { if (code === 'invalid_units' || code === 'invalid_input') { collection.current = null; setAttempted(false) } }) }}><label>Simulated units<input type="number" required min="1" max="10" value={units} disabled={actions.busy || attempted} onChange={e => setUnits(Number(e.target.value))} /></label><button className="button primary" disabled={actions.busy}>{attempted ? 'Retry same collection' : 'Record simulated collection'}</button></form>}
  </article>
}
export default function ResponseTable({ request, generation, actions }: { request: CoordinatorRequest; generation: string; actions: Actions }) {
  const rows = responses(request.responses)
  return <section className="card response-section"><h2>Volunteer responses</h2><p className="muted">Acceptance is separate from staff screening and simulated collection.</p>{rows.length ? <div className="response-list">{rows.map(row => <Volunteer key={row.alert_id} row={row} generation={generation} actions={actions} terminal={['cancelled','expired','fulfilled'].includes(request.status)} />)}</div> : <div className="empty-state"><h3>No responses yet</h3><p>{request.pending_offers} offers pending. The next search wave follows the database clock.</p></div>}</section>
}
