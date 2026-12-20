import { useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import type { Facility } from '../lib/api'
import type { Actions } from '../hooks/useActions'
import { createRequest } from '../lib/mutations'
export type PendingCreation = Parameters<typeof createRequest>[0]
export default function RequestForm({ facilities, generation, actions, onFacility, pending }: { facilities: Facility[]; generation: string; actions: Actions; onFacility: (id: string) => void; pending: RefObject<PendingCreation | null> }) {
  const saved = pending.current?.p_generation === generation ? pending.current : null
  const [facility, setFacility] = useState(saved?.p_facility_id ?? facilities[0]?.id ?? '')
  const [group, setGroup] = useState(saved?.p_blood_group ?? 'O-')
  const [units, setUnits] = useState(saved?.p_units ?? 2)
  const [target, setTarget] = useState(saved?.p_response_target ?? 2)
  const [urgency, setUrgency] = useState(saved?.p_urgency ?? 'urgent')
  const [attempted, setAttempted] = useState(Boolean(saved))
  function submit(event: FormEvent) {
    event.preventDefault()
    pending.current ??= { p_facility_id: facility, p_blood_group: group, p_units: units, p_response_target: target, p_urgency: urgency, p_create_key: crypto.randomUUID(), p_generation: generation }
    setAttempted(true)
    void actions.run(() => createRequest(pending.current!), id => { pending.current = null; window.location.assign('?view=request&id=' + id) }, code => { if (code === 'invalid_input') { pending.current = null; setAttempted(false) } })
  }
  return <form className="request-form" onSubmit={submit}><h2>New simulated request</h2><p className="muted">Choose a fictional facility and recruitment target.</p>
    <fieldset disabled={attempted || actions.busy}><label>Facility<select value={facility} onChange={e => { setFacility(e.target.value); onFacility(e.target.value) }}>{facilities.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
    <div className="form-pair"><label>Blood group<select value={group} onChange={e => setGroup(e.target.value)}>{['O-','O+','A-','A+','B-','B+','AB-','AB+'].map(g => <option key={g}>{g}</option>)}</select></label><label>Units needed<input type="number" min="1" max="10" required value={units} onChange={e => setUnits(Number(e.target.value))} /></label></div>
    <div className="form-pair"><label>Volunteer target<input type="number" min="1" max="10" required value={target} onChange={e => setTarget(Number(e.target.value))} /></label><label>Urgency<select value={urgency} onChange={e => setUrgency(e.target.value)}><option value="urgent">Urgent</option><option value="standard">Standard</option></select></label></div></fieldset>
    <button className="button primary" disabled={actions.busy || !facility}>{actions.busy ? 'Creating…' : attempted ? 'Retry same request' : 'Create request'}</button>
    {attempted && <p className="muted">If confirmation was lost, retry the same request. Its values are kept to prevent duplicates.</p>}
    <p className="panel-note">Exact-group recruitment is not medical compatibility. All notifications and collections are simulated.</p>
  </form>
}
