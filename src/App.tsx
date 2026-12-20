import { lazy, Suspense, useEffect, useRef } from 'react'
import type { PendingCreation } from './components/RequestForm'
import AppShell from './components/AppShell'
import type { Screen } from './components/AppShell'
import ConfigurationNotice from './components/ConfigurationNotice'
import { configuration } from './lib/supabase'
import useAuth from './hooks/useAuth'
import type { Role } from './hooks/useAuth'
import useSnapshot from './hooks/useSnapshot'
import useActions from './hooks/useActions'
import Access from './screens/Access'
const Coordinator = lazy(() => import('./screens/Coordinator'))
import Donor from './screens/Donor'
const RequestDetail = lazy(() => import('./screens/RequestDetail'))
import { time } from './components/StatusBadge'
function Workspace({ screen, role }: { screen: Screen; role: Role }) {
  const requestId = screen === 'request' ? new URLSearchParams(window.location.search).get('id') ?? undefined : undefined
  const { data, error, refresh } = useSnapshot(role, requestId)
  const actions = useActions(refresh)
  // Survives transient snapshot errors; Workspace itself is removed on logout.
  const pendingCreation = useRef<PendingCreation | null>(null)
  useEffect(() => {
    if (data && pendingCreation.current?.p_generation !== data.settings.generation) pendingCreation.current = null
  }, [data])
  return <>{actions.error && <div className="error-panel" role="alert">{actions.error}<button className="button secondary" onClick={refresh}>Refresh workspace</button></div>}
    {error ? <section className="card empty-state"><h1>Workspace unavailable</h1><p role="alert">{error}</p><button className="button secondary" onClick={refresh}>Try again</button><a className="text-link" href={'?view=' + role}>Back to workspace</a></section> : !data ? <section className="card empty-state"><p role="status">Loading authorized workspace…</p></section> : <Suspense fallback={<p role="status">Loading workspace…</p>}><div key={data.settings.generation}>
      {role === 'donor' && data.inbox ? <><p className="workspace-state">{data.settings.mode === 'manual' ? 'Manual' : 'Live'} demo · {time(data.settings.business_now)}</p><Donor inbox={data.inbox} settings={data.settings} actions={actions} /></> : <>
        {screen === 'request' ? <RequestDetail data={data} actions={actions} /> : <Coordinator data={data} actions={actions} pendingCreation={pendingCreation} />}
      </>}
    </div></Suspense>}
  </>
}
export default function App() {
  const auth = useAuth()
  const requested = new URLSearchParams(window.location.search).get('view')
  const screen: Screen = requested === 'donor' || requested === 'request' || requested === 'access' || requested === 'coordinator' ? requested : auth.role === 'donor' ? 'donor' : 'coordinator'
  const home = auth.role ? '?view=' + auth.role : null
  const allowed = auth.role === 'donor' ? screen === 'donor' : auth.role === 'coordinator' && (screen === 'coordinator' || screen === 'request')
  return <AppShell screen={screen} role={auth.role} signedIn={Boolean(auth.session)} busy={auth.busy} onSignOut={auth.signOut}>
    {configuration.status !== 'provided' && <ConfigurationNotice configuration={configuration} />}
    {!auth.session || auth.loading || !auth.role || screen === 'access'
      ? <Access configured={configuration.status === 'provided'} signedIn={Boolean(auth.session)} loading={auth.loading} busy={auth.busy} error={auth.error} home={home} onSignIn={auth.signIn} />
      : allowed ? <Workspace key={auth.session.user.id} screen={screen} role={auth.role} />
      : <section className="card empty-state"><h1>Access denied</h1><p>This screen is unavailable for your database-assigned role.</p><a className="button primary" href={home ?? '?view=access'}>Open your workspace</a></section>}
  </AppShell>
}
