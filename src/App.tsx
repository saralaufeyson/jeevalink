import AppShell from './components/AppShell'
import type { Screen } from './components/AppShell'
import ConfigurationNotice from './components/ConfigurationNotice'
import { readPublicConfiguration } from './lib/config'
import Access from './screens/Access'
import Coordinator from './screens/Coordinator'
import Donor from './screens/Donor'
import RequestDetail from './screens/RequestDetail'

export default function App() {
  const requested = new URLSearchParams(window.location.search).get('view')
  const screen: Screen = requested === 'donor' || requested === 'request' || requested === 'access' ? requested : 'coordinator'
  return <AppShell screen={screen}>
    <ConfigurationNotice configuration={readPublicConfiguration()} />
    {screen === 'donor' ? <Donor /> : screen === 'request' ? <RequestDetail /> : screen === 'access' ? <Access /> : <Coordinator />}
  </AppShell>
}
