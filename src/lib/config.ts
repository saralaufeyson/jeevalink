export type PublicConfiguration =
  | { status: 'missing'; message: string }
  | { status: 'invalid'; message: string }
  | { status: 'provided'; message: string }

// Presence/format checks only. No client, request, session or connection is created in M1.
export function readPublicConfiguration(): PublicConfiguration {
  const url: string = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
  const key: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  if (!url || !key) {
    return { status: 'missing', message: 'Public Supabase configuration is missing. The interface preview is available; sign-in, requests and donor responses are not connected.' }
  }
  try {
    const parsed = new URL(url)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
    if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
      throw new Error('Invalid URL')
    }
    if (!key.startsWith('sb_publishable_') || key.length < 24) throw new Error('Invalid public key')
    return { status: 'provided', message: 'Public configuration is supplied, but no connection has been verified. Sign-in and backend workflows are not implemented in this milestone.' }
  } catch {
    return { status: 'invalid', message: 'Public configuration has an invalid format. Use a Supabase project URL and publishable key. This preview does not connect to the backend.' }
  }
}
