import { useState } from 'react'
import type { RefObject } from 'react'
import type { PendingCreation } from '../components/RequestForm'
import type { Snapshot } from '../lib/api'
import type { Actions } from '../hooks/useActions'
import DemoClockPanel from '../components/DemoClockPanel'
import RadiusMap from '../components/RadiusMap'
import RequestForm from '../components/RequestForm'
import RequestSummary from '../components/RequestSummary'
export default function Coordinator({ data, actions, pendingCreation }: { data: Snapshot; actions: Actions; pendingCreation: RefObject<PendingCreation | null> }) {
  const [facility, setFacility] = useState(pendingCreation.current?.p_generation === data.settings.generation ? pendingCreation.current.p_facility_id : data.facilities[0]?.id ?? '')
  const latest = data.requests.find(r => r.facility_id === facility)
  return <><section className="page-intro"><div><p className="eyebrow">Coordinator workspace</p><h1>Coordinate a request</h1><p className="intro-copy">Create a simulated request or follow volunteer responses.</p></div></section>
    <div className="workspace-grid"><RadiusMap facilities={data.facilities} selected={facility} wave={latest?.current_wave} /><aside className="card form-panel"><RequestForm pending={pendingCreation} facilities={data.facilities} generation={data.settings.generation} actions={actions} onFacility={setFacility} /></aside></div>
    <DemoClockPanel settings={data.settings} actions={actions} />
    <section className="request-section"><h2>Your requests</h2>{data.requests.length === 0 ? <div className="card empty-state"><h3>No requests yet</h3><p>Create a request to begin the 3 km search. No donors have been alerted.</p></div> : <div className="request-list">{data.requests.map(r => <article className="card summary-card" key={r.id}><RequestSummary request={r} /><a className="button secondary" href={'?view=request&id=' + r.id}>Open request</a></article>)}</div>}</section>
  </>
}
