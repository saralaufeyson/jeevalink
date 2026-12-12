import { useState } from 'react'
import type { FormEvent } from 'react'
import Icon from '../components/Icon'

type Props = { configured: boolean; signedIn: boolean; loading: boolean; busy: boolean; error: string | null; home: string | null; onSignIn: (email: string, password: string) => Promise<void> }
export default function Access({ configured, signedIn, loading, busy, error, home, onSignIn }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const enteredPassword = password
    setPassword('')
    await onSignIn(email.trim(), enteredPassword)
  }
  return <section className="access-screen"><div className="card access-card"><span className="icon-tile"><Icon name="lock" size={26} /></span><p className="eyebrow">Workspace access</p><h1>A secure space.<br /><span>For a shared purpose.</span></h1>
    {loading ? <p role="status">Verifying workspace access…</p> : signedIn ? <><p>Signed in. Workspace permissions are assigned by the demo operator.</p>{home && <a className="button primary" href={home}>Open workspace</a>}</> : <><p>Sign in with your provisioned fictional demo account.</p><form className="auth-form" onSubmit={event => void submit(event)}><label>Email<input name="email" type="email" autoComplete="username" required disabled={!configured || busy} value={email} onChange={e => setEmail(e.target.value)} /></label><label>Password<input name="password" type="password" autoComplete="current-password" required disabled={!configured || busy} value={password} onChange={e => setPassword(e.target.value)} /></label><button className="button primary" type="submit" disabled={!configured || busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form></>}
    {error && <p role="alert">{error}</p>}{!configured && <p>Configure the workspace before signing in.</p>}<div className="panel-note"><Icon name="shield" size={18} /><span>Accounts and roles are provisioned by the operator. Public signup is disabled.</span></div>
  </div></section>
}
