import type { CoordinatorRequest } from '../lib/api'
import StatusBadge, { time } from './StatusBadge'
export default function RequestSummary({ request: r }: { request: CoordinatorRequest }) {
  return <><div className="request-title"><span className="blood-chip">{r.blood_group}</span><div><h2>{r.facility_label}</h2><p>Red cells · {r.urgency}</p></div></div><StatusBadge status={r.status} />
    <div className="counts"><div><strong>{r.active_volunteers} / {r.response_target}</strong><span>Active volunteers</span></div><div><strong>{r.collected_total} / {r.units_required}</strong><span>Simulated units collected</span></div></div>
    <p className="detail-line">Search radius: <strong>{[3,5,10][r.current_wave - 1]} km</strong> · {r.pending_offers} pending offers</p>
    <p className="detail-line">{r.next_wave_at ? 'Next expansion due: ' + time(r.next_wave_at) : r.status === 'paused' ? 'Expansion paused while enough volunteers remain committed.' : 'No expansion scheduled.'}</p>
    <p className="detail-line">Request deadline: {time(r.expires_at)}</p>
  </>
}
