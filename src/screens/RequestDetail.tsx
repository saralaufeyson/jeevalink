import type { Snapshot } from '../lib/api'
import { activities } from '../lib/api'
import type { Actions } from '../hooks/useActions'
import { requestAction } from '../lib/mutations'
import RadiusMap from '../components/RadiusMap'
import RequestSummary from '../components/RequestSummary'
import ResponseTable from '../components/ResponseTable'
import { time } from '../components/StatusBadge'
const eventLabels: Record<string,string> = { request_created: 'Request created', wave_dispatched: 'Search wave dispatched', donor_response: 'Volunteer response updated', donor_withdrawn: 'Volunteer withdrew', screening_recorded: 'Simulated screening recorded', collection_recorded: 'Simulated collection recorded', request_status_changed: 'Request status updated' }
export default function RequestDetail({ data, actions }: { data: Snapshot; actions: Actions }) {
  const r = data.requests[0]
  if (!r) return <section className="card empty-state"><h1>Select a request</h1><a className="text-link" href="?view=coordinator">Back to workspace</a></section>
  return <><a className="text-link back-link" href="?view=coordinator">← All requests</a><section className="page-intro"><div><p className="eyebrow">Request detail</p><h1>{r.blood_group} red cells · {r.units_required} units</h1></div></section>
    <div className="workspace-grid"><RadiusMap facilities={data.facilities} selected={r.facility_id} wave={r.current_wave} /><aside className="card summary-card"><RequestSummary request={r} /><div className="action-row">
      {!['cancelled','expired','fulfilled'].includes(r.status) && <button className="button secondary" disabled={actions.busy} onClick={() => void actions.run(() => requestAction({ p_request_id:r.id,p_action:'cancel',p_generation:data.settings.generation }))}>Cancel request</button>}
      {r.status === 'exhausted' && <button className="button primary" disabled={actions.busy} onClick={() => void actions.run(() => requestAction({ p_request_id:r.id,p_action:'reopen',p_generation:data.settings.generation }))}>Reopen search</button>}</div>
      <p className="panel-note">Volunteer accepted; staff screening required. All screening and collection here are simulated.</p></aside></div>
    <div className="detail-grid"><ResponseTable request={r} generation={data.settings.generation} actions={actions} /><section className="card timeline"><h2>Recent activity</h2><ol>{activities(r.activity).map(e => <li key={e.id}><strong>{eventLabels[e.event_type] ?? 'Request updated'}</strong><span>{time(e.business_at)} · {e.actor_kind}</span></li>)}</ol></section></div>
  </>
}
