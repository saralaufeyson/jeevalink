import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Facility } from '../lib/api'
export default function RadiusMap({ facilities, selected, wave }: { facilities: Facility[]; selected?: string; wave?: number }) {
  const node = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const view = useRef('')
  const renderedLayers = useRef('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!node.current) return
    const instance = L.map(node.current, { scrollWheelZoom: false }).setView([12.9716,77.5946], 11)
    map.current = instance
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).on('tileerror', () => setFailed(true)).addTo(instance)
    layer.current = L.layerGroup().addTo(instance)
    const resize = new ResizeObserver(() => instance.invalidateSize())
    resize.observe(node.current)
    return () => { resize.disconnect(); instance.remove(); map.current = null; layer.current = null; view.current = ''; renderedLayers.current = '' }
  }, [])
  useEffect(() => {
    if (!map.current || !layer.current) return
    const nextLayers = JSON.stringify([facilities, selected, wave])
    if (renderedLayers.current === nextLayers) return
    layer.current.clearLayers()
    const focus = facilities.find(f => f.id === selected) ?? facilities[0]
    for (const facility of facilities) {
      const selectedFacility = facility.id === focus?.id
      const markerLabel = facility.label + (selectedFacility ? ' · selected facility' : ' · other facility')
      const text = document.createElement('span'); text.textContent = markerLabel + ' · fictional'
      L.marker([facility.lat, facility.lon], { title: markerLabel, alt: markerLabel, zIndexOffset: selectedFacility ? 1000 : 0, icon: L.divIcon({ className: 'anchor-marker' + (selectedFacility ? ' anchor-selected' : ''), html: selectedFacility ? '★' : '+', iconSize: [44,44], iconAnchor: [22,22] }) }).bindPopup(text).addTo(layer.current)
    }
    if (focus && wave) for (const [index, radius] of [3000,5000,10000].entries()) {
      L.circle([focus.lat,focus.lon], { radius, color: index + 1 === wave ? '#B91C1C' : '#64748B', weight: index + 1 === wave ? 3 : 1, dashArray: index + 1 > wave ? '6 6' : undefined, fillOpacity: index + 1 === wave ? .06 : 0, interactive: false }).addTo(layer.current)
    }
    const nextView = (focus?.id ?? '') + ':' + (wave ?? 0)
    if (focus && view.current !== nextView) {
      map.current.fitBounds(L.latLng(focus.lat, focus.lon).toBounds(wave ? 22000 : 12000), { padding: [20,20], animate: false })
      view.current = nextView
    }
    renderedLayers.current = nextLayers
  }, [facilities, selected, wave])
  return <section className="map-card" aria-label="Facility search map"><div className="card-heading"><div><p className="eyebrow">Fictional facility anchors</p><h2>{wave ? 'Current search: ' + [3,5,10][wave - 1] + ' km' : 'Select a facility to begin'}</h2></div><span className="quiet-badge">No donor locations</span></div>
    <div ref={node} className="radius-map" aria-label="Interactive facility map. Arrow keys pan; plus and minus zoom." />
    {failed && <p className="map-failure" role="status">Map tiles unavailable. Facility markers and search rings remain available; use the request details below.</p>}
    <div className="map-legend"><span>★ Selected facility · + Other facilities</span><span>Search radii</span>{[3,5,10].map((r,i) => <span key={r}><i className="ring-key" />{r} km{wave === i + 1 ? ' · current' : ''}</span>)}</div>
  </section>
}
