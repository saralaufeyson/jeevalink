import { supabase } from './supabase'
import type { Database, Json } from './database.types'
import type { Role } from '../hooks/useAuth'
type GeneratedRequest = Database['public']['Functions']['get_coordinator_snapshot']['Returns'][number]
export type CoordinatorRequest = Omit<GeneratedRequest, 'next_wave_at'> & { next_wave_at: string | null }
export type Inbox = Database['public']['Functions']['get_my_inbox']['Returns'][number]
type GeneratedSettings = Database['public']['Functions']['get_demo_settings']['Returns'][number]
export type Settings = Omit<GeneratedSettings, 'stalled' | 'last_successful_execution_at'> & { stalled: boolean | null; last_successful_execution_at: string | null }
export type Facility = Pick<Database['public']['Tables']['facilities']['Row'], 'id' | 'label' | 'lat' | 'lon'>
export type Snapshot = { settings: Settings; requests: CoordinatorRequest[]; inbox: Inbox | null; facilities: Facility[] }
export type DonorAlert = { alert_id: string; request_id: string; facility_label: string; blood_group: string; distance_band: string; request_status: string; response: string; screening: string; collected_units: number; offer_expires_at: string; commitment_expires_at: string | null }
export type Response = { alert_id: string; alias: string; response: string; screening: string; collected_units: number; offer_expires_at: string; commitment_expires_at: string | null }
export type Activity = { id: string; event_type: string; business_at: string; actor_kind: string }
function rows(value: Json, strings: string[], numbers: string[] = [], nullable: string[] = []) {
  if (!Array.isArray(value)) throw new Error('Invalid workspace response')
  return value.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid workspace response')
    if (strings.some(k => typeof item[k] !== 'string') || numbers.some(k => typeof item[k] !== 'number') ||
        nullable.some(k => item[k] !== null && typeof item[k] !== 'string')) throw new Error('Invalid workspace response')
    return item
  })
}
export const donorAlerts = (v: Json) => rows(v, ['alert_id','request_id','facility_label','blood_group','distance_band','request_status','response','screening','offer_expires_at'], ['collected_units'], ['commitment_expires_at']) as DonorAlert[]
export const responses = (v: Json) => rows(v, ['alert_id','alias','response','screening','offer_expires_at'], ['collected_units'], ['commitment_expires_at']) as Response[]
export const activities = (v: Json) => rows(v, ['id','event_type','business_at','actor_kind']) as Activity[]
export async function readSnapshot(role: Role, signal: AbortSignal, requestId?: string): Promise<Snapshot> {
  if (!supabase) throw new Error('Workspace is not configured')
  const settings = await supabase.rpc('get_demo_settings').abortSignal(signal).single()
  if (settings.error || !settings.data) throw new Error('Unable to load workspace settings. Access may have changed.')
  if (role === 'coordinator') {
    const [result, facilities] = await Promise.all([
      supabase.rpc('get_coordinator_snapshot', requestId ? { p_request_id: requestId } : {}).abortSignal(signal),
      supabase.from('facilities').select('id,label,lat,lon').order('id').abortSignal(signal),
    ])
    if (result.error || facilities.error) throw new Error('Request data is unavailable or access was denied. The demo may have been reset.')
    result.data.forEach(r => { responses(r.responses); activities(r.activity) })
    return { settings: settings.data, requests: result.data, inbox: null, facilities: facilities.data }
  }
  const result = await supabase.rpc('get_my_inbox').abortSignal(signal).single()
  if (result.error || !result.data) throw new Error('Donor inbox is unavailable. Ask the operator to check your account mapping.')
  donorAlerts(result.data.alerts)
  return { settings: settings.data, requests: [], inbox: result.data, facilities: [] }
}
