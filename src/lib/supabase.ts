import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { readPublicConfiguration } from './config'

export const configuration = readPublicConfiguration()
export const authStorageKey = 'jeevalink.auth'
export const supabase = configuration.status === 'provided'
  ? createClient<Database>(configuration.url, configuration.key, {
      auth: { storageKey: authStorageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null
