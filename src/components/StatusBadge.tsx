const labels: Record<string, string> = { collection_recorded: 'Collection recorded (simulated)', screening_failed: 'Screening failed (simulated)', screening_pending: 'Screening pending', screening_passed: 'Screening passed (simulated)', searching: 'Searching', paused: 'Volunteers ready', exhausted: 'Search exhausted', fulfilled: 'Fulfilled', cancelled: 'Cancelled', expired: 'Expired', pending: 'Awaiting response', accepted: 'Volunteer accepted', declined: 'Declined', withdrawn: 'Withdrawn', closed: 'Closed', not_recorded: 'Not recorded', passed: 'Passed (simulated)', failed: 'Failed (simulated)' }
export function label(value: string) { return labels[value] ?? value.replaceAll('_', ' ') }
export default function StatusBadge({ status }: { status: string }) { return <span className={'badge badge-' + status}><span aria-hidden="true">●</span>{label(status)}</span> }
export function time(value: string | null) { return value ? new Date(value).toLocaleString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' UTC' : '—' }

export function participationStatus(row: { response: string; screening: string; collected_units: number }) {
  if (row.collected_units > 0) return 'collection_recorded'
  if (row.screening === 'failed') return 'screening_failed'
  if (row.response === 'accepted') return row.screening === 'passed' ? 'screening_passed' : 'screening_pending'
  return row.response
}
