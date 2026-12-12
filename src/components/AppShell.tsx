import type { Role } from '../hooks/useAuth'
import type { ReactNode } from 'react'
import SafetyBanner from './SafetyBanner'
import Icon from './Icon'

export type Screen = 'coordinator' | 'donor' | 'request' | 'access'

export default function AppShell({ screen, children, role, signedIn, busy, onSignOut }: { screen: Screen; children: ReactNode; role: Role | null; signedIn: boolean; busy: boolean; onSignOut: () => Promise<void> }) {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <SafetyBanner />
    <header className="site-header">
      <a href={role === 'donor' ? '?view=donor' : '?view=coordinator'} className="brand" aria-label="JeevaLink home"><img src="./favicon.svg" width="42" height="42" alt="" /><span>Jeeva<span className="brand-accent">Link</span><small>Connections that care.</small></span></a>
      <nav className="main-nav" aria-label="Workspace navigation">
        {role === 'coordinator' && <a href="?view=coordinator" aria-current={screen === 'coordinator' || screen === 'request' ? 'page' : undefined}><Icon name="grid" size={17} />Coordinator</a>}
        {role === 'donor' && <a href="?view=donor" aria-current={screen === 'donor' ? 'page' : undefined}><Icon name="heart" size={17} />Donor</a>}
      </nav>
      <div className="header-actions"><span className="preview-label">{role ?? 'Simulation'}</span><a className="access-link" href="?view=access" aria-current={screen === 'access' ? 'page' : undefined}>Access workspace<Icon name="arrow" size={16} /></a>{signedIn && <button className="access-link" disabled={busy} onClick={() => void onSignOut()}>Sign out</button>}</div>
    </header>
    <main id="main" tabIndex={-1}>{children}</main>
    <footer className="site-footer"><span className="footer-brand">JeevaLink <span>· Built around care.</span></span><span>Interface foundation · No live donor or patient data</span><span className="footer-safety"><Icon name="shield" size={14} />Staff confirmation is always required</span></footer>
  </>
}
