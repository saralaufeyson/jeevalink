import AppShell from './components/AppShell'
import type { Screen } from './components/AppShell'
import ConfigurationNotice from './components/ConfigurationNotice'
import { configuration } from './lib/supabase'
import useAuth from './hooks/useAuth'
import type { Role } from './hooks/useAuth'
import useSnapshot from './hooks/useSnapshot'
import Access from './screens/Access'
import Coordinator from './screens/Coordinator'
import Donor from './screens/Donor'
import RequestDetail from './screens/RequestDetail'

function Workspace({ screen, role }: { screen: Screen; role: Role }) {
  const requestId = screen === 'request' ? new URLSearchParams(window.location.search).get('id') ?? undefined : undefined
  const { data, error } = useSnapshot(role, requestId)
  if (error) return <section className="card access-card"><h1>Workspace unavailable</h1><p role="alert">{error}</p></section>
  if (!data) return <section className="card access-card"><p role="status">Loading authorized workspace…</p></section>
  return <><p className="workspace-state" role="status">{data.settings.mode === 'manual' ? 'Manual demo clock' : 'Live demo clock'} · {new Date(data.settings.business_now).toISOString()} · Simulation</p>
    {role === 'donor' && data.inbox ? <Donor inbox={data.inbox} /> : screen === 'request' ? <RequestDetail request={requestId ? data.requests[0] : undefined} /> : <Coordinator requests={data.requests} />}
  </>
}
export default function App() {
  const auth = useAuth()
  const requested = new URLSearchParams(window.location.search).get('view')
  const screen: Screen = requested === 'donor' || requested === 'request' || requested === 'access' || requested === 'coordinator' ? requested : auth.role === 'donor' ? 'donor' : 'coordinator'
  const home = auth.role ? `?view=${auth.role}` : null
  const allowed = auth.role === 'donor' ? screen === 'donor' : auth.role === 'coordinator' && (screen === 'coordinator' || screen === 'request')
  return <AppShell screen={screen} role={auth.role} signedIn={Boolean(auth.session)} busy={auth.busy} onSignOut={auth.signOut}>
    <ConfigurationNotice configuration={configuration} />
    {!auth.session || auth.loading || !auth.role || screen === 'access'
      ? <Access configured={configuration.status === 'provided'} signedIn={Boolean(auth.session)} loading={auth.loading} busy={auth.busy} error={auth.error} home={home} onSignIn={auth.signIn} />
      : allowed ? <Workspace key={auth.session.user.id} screen={screen} role={auth.role} />
      : <section className="card access-card"><h1>Access denied</h1><p>This screen is unavailable for your database-assigned role.</p><a className="button primary" href={home ?? '?view=access'}>Open your workspace</a></section>}
  </AppShell>
}
