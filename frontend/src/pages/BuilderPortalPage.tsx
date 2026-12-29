import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Upload,
} from 'lucide-react';
import { PortalShell } from '../components/PortalShell';
import { LocationPickerMap } from '../components/LocationPickerMap';
import { VirtualStagingStudio } from '../components/VirtualStagingStudio';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { formatCompactPrice } from '../lib/format';
import { geocodePlace } from '../lib/geocoding';

const BUILDER_ROOM_INPUTS = [
  { key: 'Living Room', desc: 'Hall, sofa area, balcony doors, TV wall', primary: true },
  { key: 'Bedroom', desc: 'Master / guest bedrooms (separate from living room!)', primary: true },
  { key: 'Kitchen', desc: 'Cabinets, counter, sink, utility area', primary: false },
  { key: 'Bathroom', desc: 'Washrooms, vanity, shower area', primary: false },
  { key: 'Dining Room', desc: 'Dining space (if separate)', primary: false },
  { key: 'Balcony', desc: 'Outdoor balcony / terrace view', primary: false },
  { key: 'Study', desc: 'Home office / study room', primary: false },
] as const;

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'submit', label: 'Submit Property', icon: Plus },
  { id: 'listings', label: 'Manage Listings', icon: Building2 },
  { id: 'enquiries', label: 'Customer Enquiries', icon: MessageSquare },
];

export function BuilderPortalPage() {
  const { user, properties, enquiries, submitProperty, resubmitProperty, uploadMediaFile, notify } = useApp();
  const [activeTab, setActiveTab] = useState('overview');
  const [editingId, setEditingId] = useState<number | null>(null);

  // STRICT TENANT ISOLATION: A builder sees ONLY their own listings & enquiries on their listings.
  const myProperties = user?.role === 'admin'
    ? properties
    : properties.filter(
        (p) =>
          (user?.id != null && p.builder_id === user.id) ||
          (user?.email && p.builder_email?.toLowerCase() === user.email.toLowerCase()),
      );
  const myPropertyIds = new Set(myProperties.map((p) => p.id));
  const myEnquiries = user?.role === 'admin'
    ? enquiries
    : enquiries.filter((e) => e.property_id != null && myPropertyIds.has(e.property_id));

  // Submit form state
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [locality, setLocality] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [listingType, setListingType] = useState<'rent' | 'sale'>('rent');
  const [propertyType, setPropertyType] = useState('Sky Apartment');
  const [price, setPrice] = useState('');
  const [deposit, setDeposit] = useState('');
  const [maintenance, setMaintenance] = useState('');
  const [area, setArea] = useState('2400');
  const [beds, setBeds] = useState('3');
  const [baths, setBaths] = useState('3');
  const [furnishing, setFurnishing] = useState('Semi-Furnished');
  const [desc, setDesc] = useState('');
  const [builderCompany, setBuilderCompany] = useState(user?.company_name || user?.full_name || '');
  const [builderPhone, setBuilderPhone] = useState(user?.phone || '');
  const [builderEmail, setBuilderEmail] = useState(user?.email || '');
  const [videoUrl, setVideoUrl] = useState('');
  const [floorPlanUrl, setFloorPlanUrl] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [roomLabels, setRoomLabels] = useState<Record<string, string>>({});
  const floorPlanInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const roomInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    void apiRequest<Record<string, string>>('/staging/labels')
      .then((labels) => setRoomLabels(labels || {}))
      .catch(() => {});
  }, [activeTab]);

  const assignRoomLabel = async (imageUrl: string, roomType: string) => {
    setRoomLabels((prev) => ({ ...prev, [imageUrl]: roomType }));
    try {
      await apiRequest('/staging/label', {
        method: 'POST',
        body: JSON.stringify({ image_url: imageUrl, room_type: roomType }),
      });
      notify(`Tagged photo as ${roomType}.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save room tag', 'danger');
    }
  };

  const openNewFlatForm = () => {
    setEditingId(null);
    setTitle('');
    setCity('');
    setLocality('');
    setAddress('');
    setLatitude(null);
    setLongitude(null);
    setListingType('rent');
    setPropertyType('Apartment');
    setPrice('');
    setDeposit('');
    setMaintenance('');
    setArea('');
    setBeds('2');
    setBaths('2');
    setFurnishing('Semi-Furnished');
    setDesc('');
    setBuilderCompany(user?.company_name || user?.full_name || '');
    setBuilderPhone(user?.phone || '');
    setBuilderEmail(user?.email || '');
    setVideoUrl('');
    setFloorPlanUrl('');
    setUploadedImages([]);
    setActiveTab('submit');
  };

  const startEditResubmit = (p: ReturnType<typeof useApp>['properties'][number]) => {
    setEditingId(p.id);
    setTitle(p.title);
    setCity(p.city);
    setLocality(p.locality);
    setAddress(p.address || '');
    setLatitude(p.latitude ?? null);
    setLongitude(p.longitude ?? null);
    setListingType(p.listing_type);
    setPropertyType(p.property_type);
    setPrice(String(p.listing_type === 'rent' ? p.monthly_rent ?? '' : p.sale_price ?? ''));
    setDeposit(p.security_deposit ? String(p.security_deposit) : '');
    setMaintenance(p.maintenance_monthly ? String(p.maintenance_monthly) : '');
    setArea(String(p.carpet_area_sqft));
    setBeds(String(p.bedrooms));
    setBaths(String(p.bathrooms));
    setFurnishing(p.furnishing_status);
    setDesc(p.description || '');
    setVideoUrl(p.video_url || '');
    setFloorPlanUrl(p.floor_plan_url || '');
    setUploadedImages(p.images || []);
    setActiveTab('submit');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price || 0);
    const fullAddress = address.trim() || `${locality}, ${city}`;
    let finalLat = latitude;
    let finalLng = longitude;
    if (finalLat == null || finalLng == null) {
      const found = await geocodePlace(fullAddress);
      if (found) {
        finalLat = found.lat;
        finalLng = found.lng;
      }
    }
    const payload = {
      title,
      city,
      locality,
      address: fullAddress,
      latitude: finalLat,
      longitude: finalLng,
      listing_type: listingType,
      property_type: propertyType,
      monthly_rent: listingType === 'rent' ? numericPrice : null,
      sale_price: listingType === 'sale' ? numericPrice : null,
      security_deposit: deposit ? Number(deposit) : null,
      maintenance_monthly: maintenance ? Number(maintenance) : null,
      carpet_area_sqft: Number(area),
      bedrooms: Number(beds),
      bathrooms: Number(baths),
      furnishing_status: furnishing,
      has_3d_experience: false,
      description: desc,
      images: uploadedImages,
      floor_plan_url: floorPlanUrl || null,
      video_url: videoUrl || null,
      builder_company: builderCompany || user?.company_name || user?.full_name,
      builder_name: user?.full_name || 'Partner Desk',
      builder_phone: builderPhone || user?.phone || '',
      builder_email: builderEmail || user?.email || '',
      status: 'under_review' as const,
    };
    if (editingId !== null) {
      await resubmitProperty(editingId, payload);
      setEditingId(null);
    } else {
      await submitProperty(payload);
    }
    setTitle('');
    setLocality('');
    setPrice('');
    setDeposit('');
    setMaintenance('');
    setDesc('');
    setFloorPlanUrl('');
    setVideoUrl('');
    setUploadedImages([]);
    setActiveTab('listings');
  };

  const handleRoomPhotos = async (files: FileList | null, roomType: string) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      try {
        const res = await uploadMediaFile(f, 'photo', editingId ?? undefined);
        setUploadedImages((prev) => [...prev, res.url]);
        setRoomLabels((prev) => ({ ...prev, [res.url]: roomType }));
        await apiRequest('/staging/label', {
          method: 'POST',
          body: JSON.stringify({ image_url: res.url, room_type: roomType }),
        });
        notify(`Uploaded "${f.name}" as ${roomType}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Upload failed', 'danger');
      }
    }
  };

  const handleFiles = async (files: FileList | null, forcedType?: 'photo' | 'floorplan' | 'video') => {
    if (!files) return;
    for (const f of Array.from(files)) {
      const lower = f.name.toLowerCase();
      const mType =
        forcedType ||
        (lower.endsWith('.pdf') || /floor|plan|layout|blueprint/.test(lower)
          ? 'floorplan'
          : f.type.startsWith('video/')
          ? 'video'
          : 'photo');
      try {
        const res = await uploadMediaFile(f, mType, editingId ?? undefined);
        if (mType === 'photo') setUploadedImages((prev) => [...prev, res.url]);
        if (mType === 'floorplan') setFloorPlanUrl(res.url);
        if (mType === 'video') setVideoUrl(res.url);
        notify(`Uploaded "${f.name}" as ${mType}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Upload failed', 'danger');
      }
    }
  };

  const approvedCount = myProperties.filter((p) => p.status === 'approved').length;
  const pendingCount = myProperties.filter((p) => p.status === 'under_review' || p.status === 'action_required').length;
  const floorPlansCount = myProperties.filter((p) => Boolean(p.floor_plan_url)).length;

  return (
    <PortalShell
      portalLabel="BUILDER PORTAL"
      items={TABS}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ivory md:text-4xl">Portfolio &amp; Listings</h1>
          <p className="mt-1 text-xs text-stone">
            {user?.company_name || user?.full_name} · {user?.is_verified ? 'Verified Partner' : 'Pending Verification'} · Private builder workspace (INR ₹)
          </p>
        </div>
        <button onClick={openNewFlatForm} className="btn-gold text-xs">
          <Plus className="h-4 w-4" /> New
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Active Listings" value={String(approvedCount).padStart(2, '0')} />
            <Stat label="Pending Approval" value={String(pendingCount).padStart(2, '0')} />
            <Stat label="My Enquiries" value={String(myEnquiries.length).padStart(2, '0')} />
            <Stat label="Floor Plans Attached" value={String(floorPlansCount).padStart(2, '0')} />
          </div>

          <ListingTable properties={myProperties} onResubmit={startEditResubmit} />
        </div>
      )}

      {activeTab === 'listings' && <ListingTable properties={myProperties} onResubmit={startEditResubmit} />}

      {activeTab === 'submit' && (
        <form onSubmit={handleSubmit} className="glass-panel max-w-3xl rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-2xl text-ivory">
                {editingId !== null ? 'Edit Flat Details' : 'Add New Flat'}
              </h2>
              <p className="mt-0.5 text-[11px] text-stone">
                Fill in the details and upload photos, video, and floor plan. Once Admin approves, the flat goes live for buyers.
              </p>
            </div>
            {editingId !== null && (
              <button
                type="button"
                onClick={openNewFlatForm}
                className="btn-ghost px-3 py-1.5 text-[11px]"
              >
                + Start New Flat
              </button>
            )}
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block space-y-1 text-[11px] text-stone sm:col-span-2">
              <span>Flat / Building Name *</span>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Shivaji Nilayam — Flat 302" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>City *</span>
              <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Hyderabad" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Area / Locality *</span>
              <input required value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. LB Nagar" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Listing Type</span>
              <select value={listingType} onChange={(e) => setListingType(e.target.value as 'rent' | 'sale')} className="input-luxury">
                <option value="rent">For Rent (₹ / month)</option>
                <option value="sale">For Sale (₹ Total)</option>
              </select>
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Property Type</span>
              <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="input-luxury">
                <option>Apartment</option>
                <option>Sky Apartment</option>
                <option>Penthouse</option>
                <option>Villa</option>
                <option>Loft</option>
              </select>
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>{listingType === 'rent' ? 'Monthly Rent (₹) *' : 'Sale Price (₹) *'}</span>
              <input required type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={listingType === 'rent' ? '20000' : '8500000'} className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Security Deposit (₹)</span>
              <input type="number" value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="Optional" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Maintenance / month (₹)</span>
              <input type="number" value={maintenance} onChange={(e) => setMaintenance(e.target.value)} placeholder="e.g. 1500" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Carpet Area (sq ft) *</span>
              <input required type="number" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. 1200" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Bedrooms (BHK) *</span>
              <input required type="number" value={beds} onChange={(e) => setBeds(e.target.value)} placeholder="2" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Bathrooms *</span>
              <input required type="number" value={baths} onChange={(e) => setBaths(e.target.value)} placeholder="2" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone sm:col-span-2">
              <span>Furnishing</span>
              <select value={furnishing} onChange={(e) => setFurnishing(e.target.value)} className="input-luxury">
                <option>Unfurnished</option>
                <option>Semi-Furnished</option>
                <option>Furnished</option>
              </select>
            </label>
          </div>

          <LocationPickerMap
            address={address}
            locality={locality}
            city={city}
            latitude={latitude}
            longitude={longitude}
            onChangeAddress={setAddress}
            onChangeCoords={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />

          <label className="block space-y-1 text-[11px] text-stone">
            <span>About the Flat</span>
            <textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Short description of rooms, parking, nearby landmarks..." className="input-luxury" />
          </label>

          <div className="grid gap-3.5 border-t border-ivory/[0.08] pt-4 sm:grid-cols-2">
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Builder / Company Name</span>
              <input value={builderCompany} onChange={(e) => setBuilderCompany(e.target.value)} placeholder="Company name" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Contact Phone</span>
              <input value={builderPhone} onChange={(e) => setBuilderPhone(e.target.value)} placeholder="Phone number" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span>Builder Email</span>
              <input value={builderEmail} onChange={(e) => setBuilderEmail(e.target.value)} placeholder="Email address" className="input-luxury" />
            </label>
            <label className="block space-y-1 text-[11px] text-stone">
              <span className="flex items-center justify-between">
                <span>Video (YouTube / Shorts / MP4)</span>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="text-gold underline"
                >
                  Upload MP4
                </button>
              </span>
              <input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Paste YouTube Shorts link or upload MP4" className="input-luxury" />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files, 'video')}
              />
            </label>
          </div>

          {/* Separate Room-by-Room Photo Inputs (100% accurate — no AI confusion!) */}
          <div className="space-y-3 border-t border-ivory/[0.08] pt-4">
            <div>
              <h3 className="text-xs font-medium uppercase tracking-[0.16em] text-gold">
                Room Photos — Upload Separately
              </h3>
              <p className="mt-0.5 text-[10px] text-stone">
                Upload Living Room and Bedroom photos in their own separate boxes below so AI always stages the right furniture.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {BUILDER_ROOM_INPUTS.map((room) => {
                const roomPhotos = uploadedImages.filter((u) => roomLabels[u] === room.key);
                return (
                  <div
                    key={room.key}
                    className={`rounded-xl border border-dashed p-3.5 text-xs ${
                      room.primary
                        ? 'border-gold/50 bg-gold/[0.04]'
                        : 'border-ivory/20 bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-medium ${room.primary ? 'text-gold-light' : 'text-ivory'}`}>
                        {room.key} Photos ({roomPhotos.length})
                      </span>
                      {roomPhotos.length > 0 && (
                        <span className="text-[10px] text-emerald-300">Ready ✓</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10px] text-stone">{room.desc}</p>

                    {roomPhotos.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {roomPhotos.map((imgUrl, idx) => (
                          <div
                            key={`${imgUrl}-${idx}`}
                            className="group relative h-12 w-14 overflow-hidden rounded-md border border-ivory/20"
                          >
                            <img src={imgUrl} alt={room.key} className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setUploadedImages((prev) => prev.filter((u) => u !== imgUrl))}
                              className="absolute right-0.5 top-0.5 rounded-full bg-black/80 px-1 text-[9px] text-white hover:bg-red-500"
                              title="Remove photo"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => roomInputRefs.current[room.key]?.click()}
                      className={`${room.primary ? 'btn-outline-gold' : 'btn-ghost'} mt-2.5 px-3 py-1.5 text-[11px]`}
                    >
                      <Upload className="h-3.5 w-3.5" /> Add {room.key}
                    </button>
                    <input
                      ref={(el) => {
                        roomInputRefs.current[room.key] = el;
                      }}
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleRoomPhotos(e.target.files, room.key);
                        e.target.value = '';
                      }}
                    />
                  </div>
                );
              })}

              {/* Floor Plan Upload */}
              <div className="rounded-xl border border-dashed border-gold/45 bg-gold/[0.04] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gold-light">Floor Plan (PDF or Image)</span>
                  {floorPlanUrl && <span className="text-[10px] text-emerald-300">Attached ✓</span>}
                </div>
                <p className="mt-0.5 truncate text-[10px] text-stone">
                  {floorPlanUrl ? floorPlanUrl.split('/').pop() : 'Upload the flat floor plan'}
                </p>
                <button
                  type="button"
                  onClick={() => floorPlanInputRef.current?.click()}
                  className="btn-outline-gold mt-2.5 px-3 py-1.5 text-[11px]"
                >
                  <Upload className="h-3.5 w-3.5" /> {floorPlanUrl ? 'Replace Floor Plan' : 'Upload Floor Plan'}
                </button>
                <input
                  ref={floorPlanInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files, 'floorplan')}
                />
              </div>
            </div>

            {/* Existing untagged photos (legacy listings) */}
            {uploadedImages.some((u) => !roomLabels[u]) && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/[0.06] p-3.5 text-xs">
                <div className="font-medium text-amber-200">
                  Untagged Photos ({uploadedImages.filter((u) => !roomLabels[u]).length}) — Pick the Room Type
                </div>
                <p className="mt-0.5 text-[10px] text-stone">
                  These older photos were uploaded before separate room inputs. Select whether each is a Living Room, Bedroom, etc.
                </p>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {uploadedImages
                    .filter((u) => !roomLabels[u])
                    .map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="flex items-center gap-2 rounded-lg border border-ivory/15 bg-obsidian/60 p-2"
                      >
                        <img src={imgUrl} alt="" className="h-11 w-14 rounded object-cover" />
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) void assignRoomLabel(imgUrl, e.target.value);
                          }}
                          className="input-luxury py-1.5 text-[11px]"
                        >
                          <option value="">Choose room…</option>
                          {BUILDER_ROOM_INPUTS.map((r) => (
                            <option key={r.key} value={r.key}>{r.key}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setUploadedImages((prev) => prev.filter((u) => u !== imgUrl))}
                          className="rounded px-1.5 py-0.5 text-xs text-stone hover:text-red-300"
                          title="Remove photo"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="text-[11px] text-stone">Goes to Admin → Once approved, your listing appears publicly for buyers.</span>
            <button type="submit" className="btn-gold">Submit for Admin Approval</button>
          </div>
          {editingId !== null && myProperties.find((mp) => mp.id === editingId) && (
            <div className="border-t border-ivory/[0.08] pt-5">
              <VirtualStagingStudio
                property={{
                  ...myProperties.find((mp) => mp.id === editingId)!,
                  images: uploadedImages,
                }}
                mode="builder"
                onNotify={notify}
              />
            </div>
          )}
        </form>
      )}

      {activeTab === 'enquiries' && (
        <div className="space-y-3">
          {myEnquiries.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-xs text-stone">
              No customer enquiries yet for your listings. Enquiries on other builders&apos; properties are strictly hidden.
            </div>
          ) : (
            myEnquiries.map((e) => (
              <div key={e.id} className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 text-xs">
                <div>
                  <div className="font-medium text-ivory">{e.name} <span className="text-stone">· {e.property_title}</span></div>
                  <p className="mt-1 text-stone">{e.message}</p>
                </div>
                <button onClick={() => notify(`Reply draft opened for ${e.email}.`, 'info')} className="btn-outline-gold px-3.5 py-1.5 text-xs">
                  Reply
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </PortalShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-panel rounded-2xl p-5">
      <div className="text-xs text-stone">{label}</div>
      <div className="mt-1 font-serif text-3xl text-gold-light">{value}</div>
    </div>
  );
}

function ListingTable({
  properties,
  onResubmit,
}: {
  properties: ReturnType<typeof useApp>['properties'];
  onResubmit: (p: ReturnType<typeof useApp>['properties'][number]) => void;
}) {
  return (
    <div className="glass-panel overflow-x-auto rounded-2xl p-5">
      <h2 className="mb-4 font-serif text-xl text-ivory">Listing Management</h2>
      <table className="w-full min-w-[640px] text-left text-xs">
        <thead>
          <tr className="border-b border-ivory/[0.08] text-stone">
            <th className="py-2.5 font-medium">Property</th>
            <th className="py-2.5 font-medium">Type</th>
            <th className="py-2.5 font-medium">Pricing (₹)</th>
            <th className="py-2.5 font-medium">Status</th>
            <th className="py-2.5 font-medium text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ivory/[0.06]">
          {properties.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-8 text-center text-stone">
                You have not submitted any properties yet. Click &ldquo;Submit New Property&rdquo; to add your first listing.
              </td>
            </tr>
          ) : properties.map((p) => (
            <tr key={p.id}>
              <td className="py-3 pr-3">
                <div className="flex items-center gap-3">
                  {p.images[0] ? (
                    <img src={p.images[0]} alt="" className="h-10 w-14 rounded-md object-cover" />
                  ) : (
                    <div className="flex h-10 w-14 items-center justify-center rounded-md border border-ivory/10 bg-obsidian text-[9px] text-stone">
                      No Img
                    </div>
                  )}
                  <div>
                    <div className="font-medium text-ivory">{p.title}</div>
                    <div className="text-[10px] text-stone">
                      {p.listing_code} · Photos: {p.images.length} · Floor Plan: {p.floor_plan_url ? 'Attached' : 'Missing'}
                    </div>
                    {p.status === 'action_required' && p.review_feedback && (
                      <div className="mt-0.5 text-[10px] text-amber-200">
                        Admin Note: {p.review_feedback}
                      </div>
                    )}
                  </div>
                </div>
              </td>
              <td className="py-3 capitalize text-stone">{p.listing_type}</td>
              <td className="py-3 font-medium text-gold-light">{formatCompactPrice(p)}</td>
              <td className="py-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium capitalize ${
                    p.status === 'approved'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : p.status === 'under_review'
                      ? 'bg-gold/20 text-gold-light'
                      : p.status === 'action_required'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-white/10 text-stone'
                  }`}
                >
                  {p.status.replace('_', ' ')}
                </span>
              </td>
              <td className="py-3 text-right">
                <button
                  onClick={() => onResubmit(p)}
                  className={
                    p.status === 'action_required'
                      ? 'rounded-lg border border-gold/55 bg-gold/15 px-2.5 py-1 text-[10px] font-medium text-gold-light hover:bg-gold hover:text-obsidian'
                      : 'rounded-lg border border-ivory/15 px-2.5 py-1 text-[10px] text-ivory/85 hover:border-gold/50 hover:text-gold-light'
                  }
                >
                  {p.status === 'action_required' ? 'Fix & Resubmit' : 'Edit / Attach Media'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
