export type PublicConfiguration =
  | { status: 'missing' | 'invalid'; message: string }
  | { status: 'provided'; message: string; url: string; key: string }

export function readPublicConfiguration(): PublicConfiguration {
  const url: string = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
  const key: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  if (!url || !key) return { status: 'missing', message: 'Public Supabase configuration is missing. Sign-in is unavailable until the local workspace is configured.' }
  try {
    const parsed = new URL(url)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
    if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error('Invalid URL')
    if (!/^sb_publishable_[A-Za-z0-9_-]{9,}$/.test(key)) throw new Error('Invalid public key')
    return { status: 'provided', url, key, message: 'Public configuration is supplied. Workspace access requires an operator-provisioned account.' }
  } catch {
    return { status: 'invalid', message: 'Public configuration has an invalid format. Use a Supabase project URL and publishable key.' }
  }
}
