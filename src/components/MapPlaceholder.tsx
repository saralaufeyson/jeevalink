import Icon from './Icon'

export default function MapPlaceholder() {
  return <section className="map-card" aria-labelledby="map-title">
    <header className="card-heading"><div><span className="eyebrow">Coordination area</span><h2 id="map-title">A little closer to help.</h2></div><span className="quiet-badge">Illustration</span></header>
    <div className="map-canvas">
      <svg className="map-illustration" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><pattern id="blocks" width="96" height="82" patternUnits="userSpaceOnUse" patternTransform="rotate(-17)"><rect x="8" y="8" width="78" height="64" rx="7" fill="#e9eeeb" stroke="#dde5e0" /></pattern></defs>
        <rect width="800" height="500" fill="#f2f5f2" /><rect width="800" height="500" fill="url(#blocks)" />
        <path d="M-30 390C120 220 190 450 365 335S550 120 840 175" fill="none" stroke="#d3e5e9" strokeWidth="33" />
        <path d="M-20 70L820 350 M100-30L400 530 M-30 420L810 20" stroke="#fff" strokeWidth="17" />
        <path d="M-20 70L820 350 M100-30L400 530 M-30 420L810 20" stroke="#e0e5e1" strokeWidth="1.5" />
        <circle cx="413" cy="250" r="179" fill="#b91c1c" fillOpacity=".025" stroke="#b91c1c" strokeOpacity=".2" strokeDasharray="5 7" />
        <circle cx="413" cy="250" r="117" fill="#b91c1c" fillOpacity=".03" stroke="#b91c1c" strokeOpacity=".25" />
        <circle cx="413" cy="250" r="62" fill="#b91c1c" fillOpacity=".045" stroke="#b91c1c" strokeOpacity=".4" />
      </svg>
      <div className="map-annotation"><span className="status-dot" />Conceptual radius view</div>
      <div className="map-center"><span className="facility-marker"><Icon name="plus" size={26} /></span><span className="facility-label">Fictional facility preview</span></div>
      <div className="map-caption"><Icon name="pin" size={16} /><span>Illustration only · no geographic or donor data</span></div>
    </div>
    <footer className="map-legend"><span className="legend-title">Planned search radius</span><span><i className="ring-key" />3 km</span><span><i className="ring-key medium" />5 km</span><span><i className="ring-key outer" />10 km</span><span className="legend-note">No search is running</span></footer>
  </section>
}
