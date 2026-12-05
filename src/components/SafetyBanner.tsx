import Icon from './Icon'

export default function SafetyBanner() {
  return <aside className="safety-banner" aria-label="Simulation safety notice">
    <Icon name="shield" size={17} />
    <p><strong>Simulation only.</strong> Synthetic donors, simulated notifications and collection. <strong>Not an emergency service.</strong></p>
  </aside>
}
