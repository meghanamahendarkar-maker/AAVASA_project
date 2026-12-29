import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, LocateFixed, MapPin, Search } from 'lucide-react';
import {
  buildGoogleMapsUrl,
  geocodePlace,
  parseGoogleMapsCoords,
} from '../lib/geocoding';

interface LocationPickerMapProps {
  address: string;
  locality: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  onChangeAddress: (val: string) => void;
  onChangeCoords: (lat: number, lng: number) => void;
}

export function LocationPickerMap({
  address,
  locality,
  city,
  latitude,
  longitude,
  onChangeAddress,
  onChangeCoords,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);

  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const [mapsLink, setMapsLink] = useState('');
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const centerLat = latitude ?? 17.385;
  const centerLng = longitude ?? 78.4867;

  // Create interactive Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom: latitude != null ? 15 : 5,
      zoomControl: true,
    });

    tileRef.current = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      onChangeCoords(lat, lng);
      setStatusMsg(`Pinned at ${lat}, ${lng}`);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      tileRef.current = null;
    };
  }, []);

  // Switch between real full-color Street & Satellite tiles
  useEffect(() => {
    if (!mapRef.current || !tileRef.current) return;
    mapRef.current.removeLayer(tileRef.current);
    tileRef.current =
      mapStyle === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { attribution: 'Imagery &copy; Esri', maxZoom: 19 },
          ).addTo(mapRef.current)
        : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19,
          }).addTo(mapRef.current);
  }, [mapStyle]);

  // Keep draggable pin synced to coordinates
  useEffect(() => {
    if (!mapRef.current) return;
    if (latitude == null || longitude == null) return;
    const pinIcon = L.divIcon({
      className: '',
      html: `<div class="aavasa-pin-dot"></div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    if (!markerRef.current) {
      markerRef.current = L.marker([latitude, longitude], {
        icon: pinIcon,
        draggable: true,
      })
        .addTo(mapRef.current)
        .on('dragend', () => {
          const pos = markerRef.current?.getLatLng();
          if (pos) {
            const lat = Number(pos.lat.toFixed(6));
            const lng = Number(pos.lng.toFixed(6));
            onChangeCoords(lat, lng);
            setStatusMsg(`Moved pin to ${lat}, ${lng}`);
          }
        });
    } else {
      markerRef.current.setLatLng([latitude, longitude]);
    }
    mapRef.current.flyTo([latitude, longitude], Math.max(mapRef.current.getZoom(), 15), {
      duration: 0.6,
    });
  }, [latitude, longitude]);

  const handleFindOnMap = async () => {
    const query = [address, locality, city].filter(Boolean).join(', ');
    if (!query.trim()) {
      setStatusMsg('Enter address, locality, or city first.');
      return;
    }
    setSearching(true);
    setStatusMsg('Searching real map location…');
    const res = await geocodePlace(query);
    setSearching(false);
    if (res) {
      onChangeCoords(res.lat, res.lng);
      setStatusMsg(`Found: ${res.displayName.split(',').slice(0, 3).join(',')}`);
    } else {
      setStatusMsg('Exact place not found — paste a Google Maps link or click the map.');
    }
  };

  const handlePasteLink = (val: string) => {
    setMapsLink(val);
    const parsed = parseGoogleMapsCoords(val);
    if (parsed) {
      onChangeCoords(parsed.lat, parsed.lng);
      setStatusMsg(`Extracted from Google Maps: ${parsed.lat}, ${parsed.lng}`);
    }
  };

  const gmapsUrl = buildGoogleMapsUrl({ address, locality, city, latitude, longitude });

  return (
    <div className="space-y-3 rounded-xl border border-gold/30 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-gold-light">
            <MapPin className="h-3.5 w-3.5" /> Exact Property Map Location
          </div>
          <p className="mt-0.5 text-[10px] text-stone">
            Search your address, paste a Google Maps link, or click / drag the pin on the map.
          </p>
        </div>
        <div className="flex rounded-lg border border-ivory/15 bg-obsidian p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => setMapStyle('street')}
            className={`rounded px-2.5 py-1 transition ${mapStyle === 'street' ? 'bg-gold font-medium text-obsidian' : 'text-stone hover:text-ivory'}`}
          >
            Street
          </button>
          <button
            type="button"
            onClick={() => setMapStyle('satellite')}
            className={`rounded px-2.5 py-1 transition ${mapStyle === 'satellite' ? 'bg-gold font-medium text-obsidian' : 'text-stone hover:text-ivory'}`}
          >
            Satellite
          </button>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-[1fr_auto]">
        <input
          value={address}
          onChange={(e) => onChangeAddress(e.target.value)}
          placeholder="Full street address / landmark (e.g. Road No. 2, LB Nagar, Hyderabad)"
          className="input-luxury text-xs"
        />
        <button
          type="button"
          onClick={handleFindOnMap}
          disabled={searching}
          className="btn-gold px-4 py-2 text-xs"
        >
          <Search className="h-3.5 w-3.5" />
          {searching ? 'Finding…' : 'Find on Map'}
        </button>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-[1fr_auto]">
        <input
          value={mapsLink}
          onChange={(e) => handlePasteLink(e.target.value)}
          placeholder="Or paste Google Maps link / coordinates (e.g. 17.3457, 78.5522)"
          className="input-luxury text-xs"
        />
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noreferrer"
          className="btn-ghost px-3 py-2 text-[11px]"
        >
          <ExternalLink className="h-3.5 w-3.5 text-gold" /> Google Maps
        </a>
      </div>

      <div className="overflow-hidden rounded-xl border border-ivory/15">
        <div ref={containerRef} className="h-[250px] w-full" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <span className="inline-flex items-center gap-1.5 text-stone">
          <LocateFixed className="h-3 w-3 text-gold" />
          {latitude != null && longitude != null ? (
            <strong className="text-emerald-300">
              Pinned: {latitude}, {longitude}
            </strong>
          ) : (
            <span>No pin set yet — click &ldquo;Find on Map&rdquo; or tap the map.</span>
          )}
        </span>
        {statusMsg && <span className="text-gold-light">{statusMsg}</span>}
      </div>
    </div>
  );
}
