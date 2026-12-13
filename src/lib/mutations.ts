import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { supabase } from './supabase'

type Functions = Database['public']['Functions']
const messages: Record<string, string> = {
  stale_generation: 'The demo was reset. Refresh before trying again.',
  stale_clock: 'The clock already changed. Refresh its current time.',
  forbidden: 'This account cannot perform that action.',
  conflicting_retry: 'This operation already has a different recorded result.',
  invalid_state: 'The current state no longer permits this action.',
  expired_or_invalid_state: 'This offer has expired or is no longer pending.',
  already_committed: 'This donor is already committed to another request.',
  invalid_input: 'Check the supplied values.',
  invalid_units: 'Collection exceeds the remaining requested units.',
  invalid_mode: 'This action is unavailable in the current clock mode.',
  demo_disabled: 'Reset is disabled for this database.',
}
export class MutationError extends Error {
  constructor(public readonly code: string, message: string) { super(message) }
}
function client() {
  if (!supabase) throw new MutationError('missing_configuration', 'Workspace is not configured.')
  return supabase
}
async function result<T>(operation: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  const { data, error } = await operation
  if (error) {
    const busy = error.code === '55P03'
    const code = busy ? 'busy' : messages[error.message] ? error.message : error.code === '42501' ? 'forbidden' : 'operation_failed'
    throw new MutationError(code, busy ? 'Workspace is busy. Retry the same operation.' : messages[code] ?? 'The operation could not be confirmed. Refresh, then retry using the same identifiers.')
  }
  return data
}
// Keep request keys, generation and expected clock unchanged on a network retry.
// No automatic retry, client clock, role choice or matching logic lives here.
export const createRequest = (args: Functions['create_request']['Args']) => result(client().rpc('create_request', args))
export const respondToAlert = (args: Omit<Functions['respond']['Args'], 'p_action'> & { p_action: 'accept' | 'decline' | 'withdraw' }) => result(client().rpc('respond', args))
export const setAvailability = (args: Functions['set_availability']['Args']) => result(client().rpc('set_availability', args))
export const screenAlert = (args: Omit<Functions['screen']['Args'], 'p_result'> & { p_result: 'passed' | 'failed' }) => result(client().rpc('screen', args))
export const recordCollection = (args: Functions['record_collection']['Args']) => result(client().rpc('record_collection', args))
export const requestAction = (args: Omit<Functions['request_action']['Args'], 'p_action'> & { p_action: 'cancel' | 'reopen' }) => result(client().rpc('request_action', args))
export const advanceClock = (args: Functions['advance_clock']['Args']) => result(client().rpc('advance_clock', args))
export const processDueNow = (args: Functions['process_due_now']['Args']) => result(client().rpc('process_due_now', args))
export const resetDemo = (args: Omit<Functions['reset_demo']['Args'], 'p_mode'> & { p_mode: 'manual' | 'live' }) => result(client().rpc('reset_demo', args))
