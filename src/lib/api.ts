import { supabase } from './supabase'
import type { Database, Json } from './database.types'
import type { Role } from '../hooks/useAuth'

type GeneratedRequest = Database['public']['Functions']['get_coordinator_snapshot']['Returns'][number]
export type CoordinatorRequest = Omit<GeneratedRequest, 'next_wave_at'> & { next_wave_at: string | null }
export type Inbox = Database['public']['Functions']['get_my_inbox']['Returns'][number]
type GeneratedSettings = Database['public']['Functions']['get_demo_settings']['Returns'][number]
// PostgreSQL RETURNS TABLE does not expose output nullability to the type generator.
export type Settings = Omit<GeneratedSettings, 'stalled' | 'last_successful_execution_at'> & { stalled: boolean | null; last_successful_execution_at: string | null }
export type Snapshot = { settings: Settings; requests: CoordinatorRequest[]; inbox: Inbox | null }
export type DonorAlert = { alert_id: string; request_id: string; facility_label: string; blood_group: string; distance_band: string; response: string; screening: string; collected_units: number; offer_expires_at: string }

// The generated schema marks JSONB as Json. Validate the fields this UI consumes.
export function donorAlerts(value: Json): DonorAlert[] {
  if (!Array.isArray(value)) throw new Error('Invalid inbox response')
  return value.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid inbox response')
    for (const key of ['alert_id','request_id','facility_label','blood_group','distance_band','response','screening','offer_expires_at']) if (typeof item[key] !== 'string') throw new Error('Invalid inbox response')
    if (typeof item.collected_units !== 'number') throw new Error('Invalid inbox response')
    return item as DonorAlert
  })
}
export async function readSnapshot(role: Role, signal: AbortSignal, requestId?: string): Promise<Snapshot> {
  if (!supabase) throw new Error('Workspace is not configured')
  const settings = await supabase.rpc('get_demo_settings').abortSignal(signal).single()
  if (settings.error || !settings.data) throw new Error('Unable to load workspace settings. Access may have changed.')
  if (role === 'coordinator') {
    const result = await supabase.rpc('get_coordinator_snapshot', requestId ? { p_request_id: requestId } : {}).abortSignal(signal)
    if (result.error) throw new Error('Request data is unavailable or access was denied.')
    return { settings: settings.data, requests: result.data, inbox: null }
  }
  const result = await supabase.rpc('get_my_inbox').abortSignal(signal).single()
  if (result.error || !result.data) throw new Error('Donor inbox is unavailable. Ask the operator to check your account mapping.')
  donorAlerts(result.data.alerts)
  return { settings: settings.data, requests: [], inbox: result.data }
}
