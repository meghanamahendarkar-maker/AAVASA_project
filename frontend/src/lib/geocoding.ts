import type { Property } from '../types';

const CITY_ALIASES: Record<string, string> = {
  hyd: 'Hyderabad, Telangana, India',
  blr: 'Bengaluru, Karnataka, India',
  bangalore: 'Bengaluru, Karnataka, India',
  mum: 'Mumbai, Maharashtra, India',
  del: 'New Delhi, India',
  chn: 'Chennai, Tamil Nadu, India',
  ccu: 'Kolkata, West Bengal, India',
  pune: 'Pune, Maharashtra, India',
  vizag: 'Visakhapatnam, Andhra Pradesh, India',
};

export function normalizeLocationQuery(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  const parts = cleaned
    .split(',')
    .map((part) => {
      const key = part.trim().toLowerCase();
      return CITY_ALIASES[key] || part.trim();
    })
    .filter(Boolean);
  const joined = parts.join(', ');
  return /india/i.test(joined) ? joined : `${joined}, India`;
}

/**
 * Extracts real (lat, lng) coordinates from a pasted Google Maps URL or raw
 * "17.3457, 78.5522" string.
 */
export function parseGoogleMapsCoords(input: string): { lat: number; lng: number } | null {
  const text = input.trim();
  if (!text) return null;

  const patterns = [
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|center)=(-?\d{1,2}\.\d+)(?:%2C|,)\s*(-?\d{1,3}\.\d+)/i,
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }
  return null;
}

/**
 * Free real-world geocoding via OpenStreetMap Nominatim.
 * Returns null gracefully if no match is found or network fails.
 */
export async function geocodePlace(
  addressOrLocality: string,
): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const q = normalizeLocationQuery(addressOrLocality);
  if (!q) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (!data?.[0]) return null;
    return {
      lat: Number(Number(data[0].lat).toFixed(6)),
      lng: Number(Number(data[0].lon).toFixed(6)),
      displayName: data[0].display_name,
    };
  } catch {
    return null;
  }
}

export function getLocationQuery(p: Pick<Property, 'address' | 'locality' | 'city' | 'latitude' | 'longitude'>): string {
  if (p.latitude != null && p.longitude != null) {
    return `${p.latitude},${p.longitude}`;
  }
  return normalizeLocationQuery(p.address || [p.locality, p.city].filter(Boolean).join(', '));
}

export function buildGoogleMapsUrl(p: Pick<Property, 'address' | 'locality' | 'city' | 'latitude' | 'longitude'>): string {
  const q = getLocationQuery(p);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function buildGoogleDirectionsUrl(p: Pick<Property, 'address' | 'locality' | 'city' | 'latitude' | 'longitude'>): string {
  const q = getLocationQuery(p);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}

export function buildGoogleMapsEmbedUrl(
  p: Pick<Property, 'address' | 'locality' | 'city' | 'latitude' | 'longitude'>,
  zoom = 16,
): string {
  const q = getLocationQuery(p);
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${zoom}&output=embed`;
}
