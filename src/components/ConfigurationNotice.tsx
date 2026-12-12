import type { PublicConfiguration } from '../lib/config'
import Icon from './Icon'

export default function ConfigurationNotice({ configuration }: { configuration: PublicConfiguration }) {
  return <section className="configuration" id="configuration" aria-labelledby="configuration-title">
    <span className="icon-tile small"><Icon name="link" /></span>
    <div className="configuration-content">
      <h2 id="configuration-title">{configuration.status === 'provided' ? 'Public configuration supplied' : configuration.status === 'invalid' ? 'Check workspace configuration' : 'Workspace is not connected'}</h2>
      <p>{configuration.message}</p>
      <details>
        <summary>Local setup details</summary>
        <p>For local sign-in, copy <code>.env.example</code> to <code>.env.local</code>, set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>, then restart Vite. Never use a secret or service-role key. Use the local setup instructions; account access is provisioned separately.</p>
      </details>
    </div>
    <span className="status-pill"><span className="status-dot" />Simulation</span>
  </section>
}
