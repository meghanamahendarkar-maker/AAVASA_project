import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import L from 'leaflet';
import {
  BadgeCheck,
  Building2,
  Calendar,
  ExternalLink,
  Film,
  Heart,
  Image as ImageIcon,
  Layers,
  Mail,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  TrainFront,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VirtualStagingStudio } from '../components/VirtualStagingStudio';
import { computeRentalBreakdown, formatCompactPrice, formatINR, getVideoEmbed } from '../lib/format';
import {
  buildGoogleDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsUrl,
  geocodePlace,
} from '../lib/geocoding';

export function PropertyDetailsPage() {
  const { id } = useParams();
  const { properties, savedIds, toggleSave, submitEnquiry, submitVisit, user, notify } = useApp();
  const property = properties.find((p) => String(p.id) === id) || properties[0];

  const [mediaTab, setMediaTab] = useState<'photos' | 'video' | 'floorplan'>('photos');
  const [activePhoto, setActivePhoto] = useState(0);
  const [modal, setModal] = useState<'visit' | 'enquiry' | null>(null);
  const [mapMode, setMapMode] = useState<'google' | 'street' | 'satellite'>('google');
  const [resolvedLatLng, setResolvedLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);

  // Forms
  const [enqName, setEnqName] = useState(user?.full_name || '');
  const [enqEmail, setEnqEmail] = useState(user?.email || '');
  const [enqPhone, setEnqPhone] = useState(user?.phone || '');
  const [enqMsg, setEnqMsg] = useState('');
  const [visitDate, setVisitDate] = useState('2026-01-20');
  const [visitSlot, setVisitSlot] = useState('4:30 PM');
  const [visitNotes, setVisitNotes] = useState('');

  // Auto-resolve real coordinates when missing so the map pin is always exact
  useEffect(() => {
    if (!property) return;
    if (property.latitude != null && property.longitude != null) {
      setResolvedLatLng({ lat: property.latitude, lng: property.longitude });
      return;
    }
    let cancelled = false;
    const addr = property.address || [property.locality, property.city].filter(Boolean).join(', ');
    if (addr) {
      void geocodePlace(addr).then((res) => {
        if (!cancelled && res) setResolvedLatLng({ lat: res.lat, lng: res.lng });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [property?.id, property?.latitude, property?.longitude, property?.address, property?.locality, property?.city]);

  // Embedded full-color Street / Satellite Leaflet map locked to THIS EXACT property
  useEffect(() => {
    if (mapMode === 'google' || !mapRef.current || !resolvedLatLng) return;
    const map = L.map(mapRef.current, {
      center: [resolvedLatLng.lat, resolvedLatLng.lng],
      zoom: 16,
      scrollWheelZoom: false,
    });
    if (mapMode === 'satellite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Imagery &copy; Esri', maxZoom: 19 },
      ).addTo(map);
    } else {
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);
    }
    const icon = L.divIcon({
      className: '',
      html: `<div class="aavasa-price-marker active">${property?.title || property?.locality || 'Location'}</div>`,
      iconSize: [140, 28],
      iconAnchor: [70, 14],
    });
    L.marker([resolvedLatLng.lat, resolvedLatLng.lng], { icon }).addTo(map);
    return () => {
      map.remove();
    };
  }, [mapMode, resolvedLatLng, property?.title, property?.locality]);

  if (!property) return null;
  const isSaved = savedIds.includes(property.id);
  const breakdown = computeRentalBreakdown(property);
  const builderCompany = property.builder_company || 'Not provided';
  const builderName = property.builder_name || 'Not provided';
  const builderPhone = property.builder_phone || 'Not provided';
  const builderEmail = property.builder_email || 'Not provided';
  const walkthroughVideoSrc = property.video_url || '';
  const videoEmbed = getVideoEmbed(walkthroughVideoSrc);

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitEnquiry({
      property_id: property.id,
      name: enqName,
      email: enqEmail,
      phone: enqPhone,
      message: enqMsg,
    });
    setEnqMsg('');
    setModal(null);
  };

  const handleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitVisit({
      property_id: property.id,
      preferred_date: visitDate,
      preferred_slot: visitSlot,
      notes: visitNotes,
    });
    setVisitNotes('');
    setModal(null);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-5 py-8 md:px-10">
      {/* Breadcrumb & Source Badges */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-stone">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/properties" className="hover:text-ivory">Properties</Link>
          <span>/</span>
          <span>{property.locality}</span>
          <span>/</span>
          <span className="text-ivory">{property.title}</span>
          <span className="text-stone/60">· ID: {property.listing_code}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[10px] tracking-wider text-gold-light">
            {property.data_source === 'verified' ? <BadgeCheck className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
            {property.data_source === 'verified' ? 'VERIFIED DATA' : 'BUILDER PROVIDED'}
          </span>
        </div>
      </div>

      {/* Customer Journey Bar */}
      <div className="glass-panel mb-6 flex flex-wrap items-center gap-2 rounded-xl px-4 py-2.5 text-xs">
        <span className="mr-2 text-[10px] uppercase tracking-[0.2em] text-stone">Jump To:</span>
        {[
          { href: '#sec-photos', label: '1. Photos & Floor Plan' },
          { href: '#sec-staging', label: '2. AI Interior Staging' },
          { href: '#sec-video', label: '3. Video' },
          { href: '#sec-map', label: '4. Map Location' },
          { href: '#sec-builder', label: '5. Builder Contact' },
        ].map((s) => (
          <a
            key={s.href}
            href={s.href}
            className="rounded-full border border-gold/30 bg-gold/[0.06] px-3 py-1 text-[11px] text-gold-light transition hover:bg-gold hover:text-obsidian"
          >
            {s.label}
          </a>
        ))}
      </div>

      {/* STEP 1 — PHOTOS & GALLERY */}
      <section id="sec-photos" className="relative scroll-mt-24 overflow-hidden rounded-2xl border border-ivory/[0.08] bg-surface">
        {mediaTab === 'photos' && (
          <div className="grid gap-1.5 md:grid-cols-[1.85fr_1fr]">
            <div className="relative aspect-[16/10] bg-charcoal md:aspect-auto md:h-[440px]">
              <img
                src={property.images[activePhoto] || property.images[0]}
                alt={property.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="hidden grid-rows-2 gap-1.5 md:grid md:h-[440px]">
              {(property.images.slice(1, 3).length
                ? property.images.slice(1, 3)
                : [property.images[0], property.images[0]]
              ).map((img, i) => (
                <button
                  key={i}
                  onClick={() => setActivePhoto(i + 1 < property.images.length ? i + 1 : 0)}
                  className="overflow-hidden bg-charcoal"
                >
                  <img src={img} alt="" className="h-full w-full object-cover transition hover:scale-105" />
                </button>
              ))}
            </div>
          </div>
        )}

        {mediaTab === 'floorplan' && (
          <div className="flex h-[440px] flex-col items-center justify-center bg-[#121216] p-4 text-center">
            {property.floor_plan_url ? (
              property.floor_plan_url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={property.floor_plan_url}
                  title="Uploaded Floor Plan PDF"
                  className="h-full w-full rounded-xl border border-gold/30 bg-white"
                />
              ) : (
                <img
                  src={property.floor_plan_url}
                  alt="Uploaded Floor Plan"
                  className="max-h-full max-w-full rounded-xl border border-gold/30 object-contain"
                />
              )
            ) : (
              <div className="space-y-2">
                <Layers className="mx-auto h-10 w-10 text-gold/60" />
                <p className="font-serif text-2xl text-ivory">Floor Plan Not Attached</p>
                <p className="max-w-md text-xs text-stone">
                  Upload a real floor plan PDF or image via Builder Portal → Submit / Edit Property.
                </p>
              </div>
            )}
          </div>
        )}

        {mediaTab === 'video' && (
          <div className="flex h-[440px] flex-col items-center justify-center bg-black">
            {videoEmbed.kind === 'youtube' ? (
              <iframe
                src={videoEmbed.src}
                title={`${property.title} video`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : videoEmbed.kind === 'video' ? (
              <video src={videoEmbed.src} controls className="h-full w-full object-contain" />
            ) : (
              <span className="text-xs text-stone">No video added yet.</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 bg-obsidian/70 p-2 md:absolute md:bottom-4 md:right-4 md:rounded-xl md:border md:border-ivory/15 md:backdrop-blur-md">
          {[
            { id: 'photos', label: `Photos (${property.images.length})`, icon: ImageIcon },
            { id: 'video', label: 'Video', icon: Video },
            { id: 'floorplan', label: 'Floor Plan', icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setMediaTab(t.id as typeof mediaTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition ${
                  mediaTab === t.id
                    ? 'bg-gold font-medium text-obsidian'
                    : 'bg-surface/80 text-ivory hover:bg-elevated'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content + Sticky Financial Card */}
      <div className="mt-9 grid gap-9 lg:grid-cols-[1fr_380px]">
        <div className="space-y-12">
          {/* Property Details */}
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="font-serif text-4xl font-medium text-ivory md:text-5xl">
                  {property.title}
                </h1>
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-stone">
                  <MapPin className="h-3.5 w-3.5 text-gold" />
                  {property.address}
                </p>
              </div>
              <button
                onClick={() => toggleSave(property.id)}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
                  isSaved ? 'border-gold bg-gold text-obsidian' : 'border-ivory/20 text-ivory hover:border-gold'
                }`}
                aria-label="Save residence"
              >
                <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-y border-ivory/[0.08] py-4 text-xs text-ivory/90">
              <span>{property.bedrooms} BHK</span>
              <span className="text-stone">·</span>
              <span>{property.bathrooms} Bath</span>
              <span className="text-stone">·</span>
              <span>{property.carpet_area_sqft.toLocaleString('en-IN')} sq ft Carpet</span>
              {property.floor_number != null && (
                <>
                  <span className="text-stone">·</span>
                  <span>Floor {property.floor_number}{property.total_floors ? ` of ${property.total_floors}` : ''}</span>
                </>
              )}
              <span className="text-stone">·</span>
              <span>{property.furnishing_status}</span>
              <span className="text-stone">·</span>
              <span>{property.parking_slots} Parking</span>
            </div>

            <p className="mt-6 max-w-2xl text-sm leading-relaxed text-ivory/80">
              {property.description}
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {property.amenities.map((a) => (
                <span key={a} className="rounded-lg border border-ivory/[0.12] bg-surface px-3.5 py-2 text-xs text-ivory/90">
                  {a}
                </span>
              ))}
            </div>
          </div>

          {/* AI VIRTUAL INTERIOR STAGING — Before/After Slider & 6 Styles */}
          <section id="sec-staging" className="scroll-mt-24 space-y-3">
            <VirtualStagingStudio
              property={property}
              mode={user?.role === 'admin' ? 'admin' : user?.role === 'builder' && property.builder_id === user.id ? 'builder' : 'customer'}
              onNotify={notify}
            />
          </section>

          {/* PROPERTY VIDEO */}
          <section id="sec-video" className="scroll-mt-24 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-gold">Step 2 · Property Video</span>
                <h2 className="mt-1 font-serif text-3xl text-ivory">Property Video</h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-ivory/15 bg-surface px-3 py-1 text-[10px] text-stone">
                <Film className="h-3 w-3 text-gold" /> {walkthroughVideoSrc ? 'Builder Video' : 'Pending Upload'}
              </span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-ivory/[0.08] bg-black shadow-glass">
              {videoEmbed.kind === 'youtube' ? (
                <iframe
                  src={videoEmbed.src}
                  title={`${property.title} video`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="aspect-video w-full border-0"
                />
              ) : videoEmbed.kind === 'video' ? (
                <video src={videoEmbed.src} controls className="aspect-video w-full object-cover" />
              ) : (
                <div className="flex aspect-video items-center justify-center bg-surface text-xs text-stone">
                  No video uploaded by the builder yet.
                </div>
              )}
            </div>
          </section>

          {/* STEP 3 — EXACT LOCATION ON MAP */}
          <section id="sec-map" className="scroll-mt-24 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-gold">Step 3 · Exact Map Location</span>
                <h2 className="mt-1 font-serif text-3xl text-ivory">Location on Map</h2>
                <p className="mt-1 text-xs text-stone">{property.address || `${property.locality}, ${property.city}`}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-ivory/15 bg-surface p-0.5 text-[11px]">
                  {(['google', 'street', 'satellite'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMapMode(m)}
                      className={`rounded-md px-2.5 py-1 capitalize transition ${
                        mapMode === m ? 'bg-gold font-medium text-obsidian' : 'text-stone hover:text-ivory'
                      }`}
                    >
                      {m === 'google' ? 'Google Map' : m}
                    </button>
                  ))}
                </div>
                {property.nearby_metro_km && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-ivory/15 bg-surface px-3 py-1 text-[11px] text-stone">
                    <TrainFront className="h-3.5 w-3.5 text-gold" />
                    {property.nearby_metro_km} km Metro
                  </span>
                )}
              </div>
            </div>
            <div className="overflow-hidden rounded-2xl border border-ivory/[0.08] bg-obsidian shadow-glass">
              {mapMode === 'google' ? (
                <iframe
                  title={`${property.title} on Google Maps`}
                  src={buildGoogleMapsEmbedUrl(
                    { ...property, latitude: resolvedLatLng?.lat ?? property.latitude, longitude: resolvedLatLng?.lng ?? property.longitude },
                    16,
                  )}
                  className="h-[360px] w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              ) : (
                <div ref={mapRef} className="h-[360px] w-full" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildGoogleMapsUrl({ ...property, latitude: resolvedLatLng?.lat ?? property.latitude, longitude: resolvedLatLng?.lng ?? property.longitude })}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost px-3.5 py-1.5 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5 text-gold" /> Open in Google Maps
              </a>
              <a
                href={buildGoogleDirectionsUrl({ ...property, latitude: resolvedLatLng?.lat ?? property.latitude, longitude: resolvedLatLng?.lng ?? property.longitude })}
                target="_blank"
                rel="noreferrer"
                className="btn-outline-gold px-3.5 py-1.5 text-xs"
              >
                <Navigation className="h-3.5 w-3.5" /> Get Directions
              </a>
            </div>
          </section>

          {/* STEP 4 — BUILDER DETAILS & CONTACT */}
          <section id="sec-builder" className="scroll-mt-24">
            <div className="glass-panel-gold rounded-2xl p-6 shadow-glass">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-gold/45 bg-gold/10">
                    <Building2 className="h-7 w-7 text-gold" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-gold">
                      Step 4 · Verified Builder Partner
                    </div>
                    <h2 className="font-serif text-3xl text-ivory">{builderCompany}</h2>
                    <p className="text-xs text-stone">Contact Person: {builderName}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified Partner
                </span>
              </div>

              <div className="mt-5 grid gap-3 border-y border-ivory/[0.08] py-4 text-xs sm:grid-cols-2">
                <div className="flex items-center gap-2.5 text-ivory/90">
                  <Phone className="h-4 w-4 text-gold" />
                  <span>{builderPhone}</span>
                </div>
                <div className="flex items-center gap-2.5 text-ivory/90">
                  <Mail className="h-4 w-4 text-gold" />
                  <span>{builderEmail}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button onClick={() => setModal('visit')} className="btn-gold">
                  <Calendar className="h-4 w-4" /> Request Private Visit
                </button>
                <button onClick={() => setModal('enquiry')} className="btn-outline-gold">
                  Send Enquiry to Builder
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Right Financial Breakdown Card */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="glass-panel-gold rounded-2xl p-6 shadow-glass">
            <h2 className="font-serif text-2xl text-ivory">Financial Details</h2>
            <p className="mt-0.5 text-[11px] text-stone">
              {property.listing_type === 'rent' ? 'Transparent rental breakdown' : 'Sale pricing overview'}
            </p>

            {property.listing_type === 'rent' ? (
              <div className="mt-5 space-y-2.5 text-xs">
                <Row label="Monthly Rent" value={formatINR(breakdown.monthlyRent)} />
                <Row label="Security Deposit" value={formatINR(breakdown.securityDeposit)} />
                <Row label="Monthly Maintenance" value={formatINR(breakdown.maintenanceMonthly)} />
                <Row label="Brokerage" value={formatINR(breakdown.brokerageFee)} />
                <Row label="Utilities (Est.)" value={formatINR(breakdown.utilitiesMonthly)} />
                <Row label="Lease Duration" value={property.lease_duration || 'Unavailable'} />
                <Row label="Availability" value={property.availability_date || 'Unavailable'} />
                <div className="my-3 h-px bg-gold/30" />
                <div className="flex items-center justify-between text-sm font-semibold text-ivory">
                  <span>Total Est. Initial Cost</span>
                  <span className="text-gold-light">{formatINR(breakdown.estimatedInitialCost)}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-stone">
                  <span>Est. Recurring Monthly</span>
                  <span className="text-ivory/90">{formatINR(breakdown.estimatedRecurringMonthly)}</span>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-2.5 text-xs">
                <Row label="Asking Sale Price" value={formatCompactPrice(property)} highlight />
                <Row label="Monthly Maintenance" value={formatINR(property.maintenance_monthly)} />
                <Row label="Brokerage" value={formatINR(property.brokerage_fee)} />
                <Row label="Ownership" value={property.lease_duration || 'Unavailable'} />
                <Row label="Availability" value={property.availability_date || 'Unavailable'} />
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <button onClick={() => setModal('visit')} className="btn-gold w-full">
                <Calendar className="h-4 w-4" /> Request Private Visit
              </button>
              <button onClick={() => setModal('enquiry')} className="btn-ghost w-full">
                Send Enquiry
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Visit / Enquiry Modal */}
      {modal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel-gold w-full max-w-md rounded-2xl p-6 shadow-glass">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-2xl text-ivory">
                {modal === 'visit' ? 'Request Private Visit' : 'Send Property Enquiry'}
              </h3>
              <button onClick={() => setModal(null)} className="text-stone hover:text-ivory">
                <X className="h-5 w-5" />
              </button>
            </div>
            {modal === 'visit' ? (
              <form onSubmit={handleVisit} className="space-y-3.5">
                <input type="date" required value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="input-luxury" />
                <select value={visitSlot} onChange={(e) => setVisitSlot(e.target.value)} className="input-luxury">
                  <option>10:30 AM</option>
                  <option>12:30 PM</option>
                  <option>4:30 PM</option>
                  <option>6:00 PM</option>
                </select>
                <textarea rows={3} value={visitNotes} onChange={(e) => setVisitNotes(e.target.value)} placeholder="Specific areas you'd like to inspect..." className="input-luxury" />
                <button type="submit" className="btn-gold w-full">Confirm Request</button>
              </form>
            ) : (
              <form onSubmit={handleEnquiry} className="space-y-3.5">
                <input required value={enqName} onChange={(e) => setEnqName(e.target.value)} placeholder="Full name" className="input-luxury" />
                <input type="email" required value={enqEmail} onChange={(e) => setEnqEmail(e.target.value)} placeholder="Email address" className="input-luxury" />
                <input value={enqPhone} onChange={(e) => setEnqPhone(e.target.value)} placeholder="Phone (optional)" className="input-luxury" />
                <textarea required rows={3} value={enqMsg} onChange={(e) => setEnqMsg(e.target.value)} placeholder="Ask about lease terms, inclusions, or availability..." className="input-luxury" />
                <button type="submit" className="btn-gold w-full">Send Enquiry</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-stone">{label}</span>
      <span className={highlight ? 'text-base font-semibold text-gold-light' : value === 'Unavailable' ? 'italic text-stone/70' : 'text-ivory'}>
        {value}
      </span>
    </div>
  );
}
