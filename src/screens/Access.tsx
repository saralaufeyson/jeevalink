import Icon from '../components/Icon'

export default function Access() {
  return <section className="access-screen"><div className="card access-card"><span className="icon-tile"><Icon name="lock" size={26} /></span><p className="eyebrow">Workspace access</p><h1>A secure space.<br /><span>For a shared purpose.</span></h1><p>Authentication is not connected in this foundation preview. No account details are collected here.</p><button className="button primary" disabled>Sign-in is not available yet</button><a className="text-link" href="?view=coordinator">Return to interface preview<Icon name="arrow" size={16} /></a><div className="panel-note"><Icon name="shield" size={18} /><span>The preview links do not sign you in or grant coordinator or donor permissions.</span></div></div></section>
}
