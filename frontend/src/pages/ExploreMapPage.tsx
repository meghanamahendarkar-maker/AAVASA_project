import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import {
  ArrowRight,
  ExternalLink,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCompactPrice, formatPinPrice } from '../lib/format';
import { PropertyCard } from '../components/PropertyCard';
import {
  buildGoogleDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsUrl,
  geocodePlace,
} from '../lib/geocoding';

type MapLayer = 'street' | 'satellite' | 'google';

export function ExploreMapPage() {
  const { properties } = useApp();
  const approved = useMemo(() => properties.filter((p) => p.status === 'approved'), [properties]);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'rent' | 'sale'>('all');
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [mapLayer, setMapLayer] = useState<MapLayer>('google');
  const [activeId, setActiveId] = useState<number>(approved[0]?.id ?? 0);
  const [resolvedCoords, setResolvedCoords] = useState<Record<number, { lat: number; lng: number }>>({});

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return approved.filter((p) => {
      if (typeFilter !== 'all' && p.listing_type !== typeFilter) return false;
      if (q && !`${p.title} ${p.city} ${p.locality} ${p.address}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [approved, query, typeFilter]);

  const activeProperty = filtered.find((p) => p.id === activeId) || filtered[0] || null;

  // Auto-geocode any property that does not yet have saved lat/lng
  useEffect(() => {
    let cancelled = false;
    filtered.forEach((p) => {
      if ((p.latitude != null && p.longitude != null) || resolvedCoords[p.id]) return;
      const addr = p.address || [p.locality, p.city].filter(Boolean).join(', ');
      if (!addr) return;
      void geocodePlace(addr).then((res) => {
        if (!cancelled && res) {
          setResolvedCoords((prev) => ({ ...prev, [p.id]: { lat: res.lat, lng: res.lng } }));
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [filtered, resolvedCoords]);

  const getCoords = (p: typeof filtered[number]) => {
    if (p.latitude != null && p.longitude != null) return { lat: p.latitude, lng: p.longitude };
    return resolvedCoords[p.id] || null;
  };

  // Initialize Leaflet map for Street / Satellite view
  useEffect(() => {
    if (viewMode !== 'map' || mapLayer === 'google' || !mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [17.385, 78.4867],
      zoom: 12,
      zoomControl: true,
    });
    tileRef.current =
      mapLayer === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { attribution: 'Imagery &copy; Esri', maxZoom: 19 },
          ).addTo(map)
        : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19,
          }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markersRef.current = null;
    };
  }, [viewMode, mapLayer]);

  // Swap Street vs Satellite tiles cleanly without rebuilding the map
  useEffect(() => {
    if (!mapRef.current || mapLayer === 'google') return;
    if (tileRef.current) mapRef.current.removeLayer(tileRef.current);
    tileRef.current =
      mapLayer === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { attribution: 'Imagery &copy; Esri', maxZoom: 19 },
          ).addTo(mapRef.current)
        : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19,
          }).addTo(mapRef.current);
  }, [mapLayer]);

  // Sync real property price pins & zoom straight into selected property
  useEffect(() => {
    if (!mapRef.current || !markersRef.current || mapLayer === 'google') return;
    const group = markersRef.current;
    group.clearLayers();

    filtered.forEach((p) => {
      const c = getCoords(p);
      if (!c) return;
      const isSelected = activeProperty?.id === p.id;
      const icon = L.divIcon({
        className: '',
        html: `<button class="aavasa-price-marker ${isSelected ? 'active' : ''}">${formatPinPrice(p)}</button>`,
        iconSize: [80, 28],
        iconAnchor: [40, 14],
      });
      const marker = L.marker([c.lat, c.lng], { icon });
      marker.bindTooltip(p.title, { direction: 'top', offset: [0, -12] });
      marker.on('click', () => setActiveId(p.id));
      marker.addTo(group);
    });

    if (activeProperty) {
      const ac = getCoords(activeProperty);
      if (ac) {
        mapRef.current.flyTo([ac.lat, ac.lng], 15, { duration: 0.65 });
      }
    }
  }, [filtered, activeProperty, resolvedCoords, mapLayer]);

  const activeCoords = activeProperty ? getCoords(activeProperty) : null;
  const activeGoogleTarget = activeProperty
    ? {
        ...activeProperty,
        latitude: activeCoords?.lat ?? activeProperty.latitude,
        longitude: activeCoords?.lng ?? activeProperty.longitude,
      }
    : null;

  return (
    <div className="flex min-h-[calc(100vh-72px)] flex-col bg-obsidian">
      {/* Clean, Properly Sized Filter Bar */}
      <div className="border-b border-ivory/[0.08] bg-[#101014] px-4 py-3 md:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search locality, city, or flat..."
                className="input-luxury py-2 pl-9 text-xs"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'rent' | 'sale')}
              className="rounded-lg border border-ivory/[0.12] bg-[#111115] px-3 py-2 text-xs text-ivory outline-none focus:border-gold/70"
            >
              <option value="all">Rent &amp; Sale</option>
              <option value="rent">Rent Only</option>
              <option value="sale">Sale Only</option>
            </select>
            <span className="text-[11px] text-stone">
              {filtered.length} residence{filtered.length === 1 ? '' : 's'} mapped
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'map' && (
              <div className="flex rounded-lg border border-ivory/15 bg-surface p-0.5 text-[11px]">
                {(
                  [
                    { id: 'google', label: 'Google Map' },
                    { id: 'street', label: 'Street' },
                    { id: 'satellite', label: 'Satellite' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    onClick={() => setMapLayer(l.id)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      mapLayer === l.id ? 'bg-gold font-medium text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex rounded-lg border border-ivory/15 bg-surface p-0.5">
              <button
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition ${
                  viewMode === 'map' ? 'bg-gold font-medium text-obsidian' : 'text-stone'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" /> Map
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition ${
                  viewMode === 'list' ? 'bg-gold font-medium text-obsidian' : 'text-stone'
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
            </div>
          </div>
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="mx-auto grid w-full max-w-[1440px] gap-5 px-6 py-8 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      ) : (
        <div className="grid flex-1 lg:grid-cols-[400px_1fr]">
          {/* Left Property List */}
          <div className="max-h-[calc(100vh-140px)] overflow-y-auto border-r border-ivory/[0.08] bg-obsidian p-4 space-y-3">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-ivory/10 bg-surface p-8 text-center text-xs text-stone">
                No approved listings match your search.
              </div>
            ) : (
              filtered.map((p) => {
                const selected = activeProperty?.id === p.id;
                const c = getCoords(p);
                return (
                  <button
                    key={p.id}
                    onClick={() => setActiveId(p.id)}
                    className={`flex w-full gap-3.5 rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-gold/75 bg-gold/[0.06] shadow-gold'
                        : 'border-ivory/[0.08] bg-surface hover:border-ivory/25'
                    }`}
                  >
                    {p.images[0] ? (
                      <img
                        src={p.images[0]}
                        alt={p.title}
                        className="h-24 w-28 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-24 w-28 shrink-0 items-center justify-center rounded-lg border border-ivory/10 bg-obsidian text-[10px] text-stone">
                        No Photo
                      </div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <h3 className="truncate font-serif text-lg text-ivory">{p.title}</h3>
                        <p className="mt-0.5 inline-flex items-center gap-1 truncate text-[11px] text-stone">
                          <MapPin className="h-3 w-3 shrink-0 text-gold" />
                          {p.address || `${p.locality}, ${p.city}`}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-stone">
                          {c ? `${c.lat.toFixed(3)}, ${c.lng.toFixed(3)}` : 'Locating…'}
                        </span>
                        <span className="font-semibold text-gold-light">
                          {formatCompactPrice(p)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Real Map Viewport */}
          <div className="relative min-h-[520px] flex-1 bg-obsidian">
            {mapLayer === 'google' && activeGoogleTarget ? (
              <iframe
                key={buildGoogleMapsEmbedUrl(activeGoogleTarget, 16)}
                title={`${activeGoogleTarget.title} on Google Maps`}
                src={buildGoogleMapsEmbedUrl(activeGoogleTarget, 16)}
                className="h-full min-h-[520px] w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div ref={mapContainerRef} className="h-full min-h-[520px] w-full" />
            )}

            {/* Floating Active Property Card with Real Google Maps Actions */}
            {activeProperty && activeGoogleTarget && (
              <div className="glass-panel-gold absolute bottom-5 left-5 z-[400] w-[350px] max-w-[calc(100%-40px)] rounded-xl p-3 shadow-glass">
                <div className="flex gap-3">
                  {activeProperty.images[0] && (
                    <img
                      src={activeProperty.images[0]}
                      alt={activeProperty.title}
                      className="h-20 w-24 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h4 className="truncate font-serif text-base text-ivory">
                        {activeProperty.title}
                      </h4>
                      <p className="inline-flex items-center gap-1 truncate text-[10px] text-stone">
                        <MapPin className="h-2.5 w-2.5 shrink-0 text-gold" />
                        {activeProperty.address || `${activeProperty.locality}, ${activeProperty.city}`}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ivory/75">
                        {activeProperty.bedrooms} BHK · {activeProperty.carpet_area_sqft.toLocaleString('en-IN')} sq ft
                      </p>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-xs font-semibold text-gold-light">
                        {formatCompactPrice(activeProperty)}
                      </span>
                      <Link
                        to={`/properties/${activeProperty.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-ivory hover:text-gold-light"
                      >
                        Details <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 flex gap-2 border-t border-ivory/10 pt-2 text-[11px]">
                  <a
                    href={buildGoogleMapsUrl(activeGoogleTarget)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost flex-1 justify-center py-1.5 text-[11px]"
                  >
                    <ExternalLink className="h-3 w-3 text-gold" /> Open Google Maps
                  </a>
                  <a
                    href={buildGoogleDirectionsUrl(activeGoogleTarget)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-gold flex-1 justify-center py-1.5 text-[11px]"
                  >
                    <Navigation className="h-3 w-3" /> Directions
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
