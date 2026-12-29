import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  MoveHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Property } from '../types';

export const STAGING_STYLES = [
  'Luxury',
  'Minimalist',
  'Scandinavian',
  'Contemporary',
  'Bohemian',
  'Modern Classic',
] as const;

export const ROOM_TYPES = [
  'Bedroom',
  'Living Room',
  'Kitchen',
  'Bathroom',
  'Dining Room',
  'Balcony',
  'Study',
] as const;

export interface StagingItem {
  id: string;
  property_id: number;
  original_url: string;
  room_type: string;
  style: string;
  furnished_url: string;
  status: 'pending' | 'approved' | 'rejected';
  source: 'ai_gemini' | 'manual_upload';
  created_at: string;
}

interface VirtualStagingStudioProps {
  property: Property;
  mode: 'customer' | 'builder' | 'admin';
  onNotify?: (msg: string, tone?: 'gold' | 'info' | 'danger') => void;
}

export function VirtualStagingStudio({
  property,
  mode,
  onNotify,
}: VirtualStagingStudioProps) {
  const photos = property.images || [];
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [selectedStyle, setSelectedStyle] = useState<string>('Scandinavian');
  const [roomTypesByUrl, setRoomTypesByUrl] = useState<Record<string, string>>({});
  const [roomReasonByUrl, setRoomReasonByUrl] = useState<Record<string, string>>({});
  const [items, setItems] = useState<StagingItem[]>([]);
  const [configured, setConfigured] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [sliderPct, setSliderPct] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const sliderBoxRef = useRef<HTMLDivElement | null>(null);

  const activePhotoUrl = photos[selectedPhotoIdx] || photos[0] || '';
  const activeRoomType =
    roomTypesByUrl[activePhotoUrl] ||
    items.find((i) => i.original_url === activePhotoUrl)?.room_type ||
    'Living Room';

  const activeStaged = items.find(
    (i) => i.original_url === activePhotoUrl && i.style === selectedStyle,
  );

  const loadStaging = async () => {
    try {
      const [stRes, listRes] = await Promise.all([
        fetch('/api/staging/status'),
        fetch(
          `/api/staging/list?property_id=${property.id}&include_pending=${mode !== 'customer'}`,
        ),
      ]);
      if (stRes.ok) {
        const st = (await stRes.json()) as { configured: boolean };
        setConfigured(Boolean(st.configured));
      }
      if (listRes.ok) {
        const data = (await listRes.json()) as StagingItem[];
        setItems(data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadStaging();
  }, [property.id, mode]);

  const updateSliderFromClientX = (clientX: number) => {
    if (!sliderBoxRef.current) return;
    const rect = sliderBoxRef.current.getBoundingClientRect();
    const pct = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    setSliderPct(pct);
  };

  const handleAutoDetect = async (): Promise<string | null> => {
    if (!activePhotoUrl) return null;
    setDetecting(true);
    setStatusMsg('Analyzing architectural room clues via cloud AI…');
    try {
      const res = await fetch('/api/staging/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: activePhotoUrl }),
      });
      const json = (await res.json()) as {
        room_type?: string | null;
        confidence?: number | null;
        reason?: string;
        detail?: string;
      };
      if (!res.ok) throw new Error(json.detail || 'Could not detect room type');
      if (json.room_type) {
        setRoomTypesByUrl((prev) => ({ ...prev, [activePhotoUrl]: json.room_type! }));
        const info = `${json.room_type}${json.confidence != null ? ` (${json.confidence}%)` : ''}${json.reason ? ` — ${json.reason}` : ''}`;
        setRoomReasonByUrl((prev) => ({ ...prev, [activePhotoUrl]: info }));
        setStatusMsg(`Detected: ${info}`);
        onNotify?.(`Detected: ${json.room_type}`);
        return json.room_type;
      }
      const fallbackMsg = json.reason || 'Room type unclear — please select it manually.';
      setStatusMsg(fallbackMsg);
      onNotify?.(fallbackMsg, 'info');
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Room detection failed';
      setStatusMsg(msg);
      onNotify?.(msg, 'danger');
      return null;
    } finally {
      setDetecting(false);
    }
  };

  const handleGenerate = async () => {
    if (!activePhotoUrl) return;
    setGenerating(true);
    let roomToUse = roomTypesByUrl[activePhotoUrl] || items.find((i) => i.original_url === activePhotoUrl)?.room_type;
    if (!roomToUse && configured) {
      const detected = await handleAutoDetect();
      roomToUse = detected || activeRoomType;
    }
    roomToUse = roomToUse || activeRoomType;
    setStatusMsg(`Generating ${selectedStyle} ${roomToUse} via cloud GPU…`);
    try {
      const res = await fetch('/api/staging/furnish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          property_id: property.id,
          original_url: activePhotoUrl,
          room_type: roomToUse,
          style: selectedStyle,
          auto_approve: mode === 'admin',
        }),
      });
      const json = (await res.json()) as StagingItem & { detail?: string };
      if (!res.ok) throw new Error(json.detail || 'Generation failed');
      setItems((prev) => [json, ...prev.filter((i) => i.id !== json.id)]);
      setSliderPct(50);
      setStatusMsg(
        mode === 'builder'
          ? `Saved ${selectedStyle} design (awaiting Admin approval).`
          : `Generated ${selectedStyle} furnished preview!`,
      );
      onNotify?.(`AI ${selectedStyle} furnishing created!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed';
      setStatusMsg(msg);
      onNotify?.(msg, 'danger');
    } finally {
      setGenerating(false);
    }
  };

  const handleManualFurnishedUpload = (file: File | null) => {
    if (!file || !activePhotoUrl) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/staging/save-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            property_id: property.id,
            original_url: activePhotoUrl,
            room_type: activeRoomType,
            style: selectedStyle,
            furnished_data_url: String(reader.result),
            auto_approve: mode === 'admin',
          }),
        });
        const json = (await res.json()) as StagingItem & { detail?: string };
        if (!res.ok) throw new Error(json.detail || 'Upload failed');
        setItems((prev) => [json, ...prev]);
        setSliderPct(50);
        setStatusMsg(`Saved ${selectedStyle} comparison photo (${json.status}).`);
        onNotify?.(`Attached furnished ${selectedStyle} photo.`);
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Upload failed', 'danger');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReview = async (id: string, status: 'approved' | 'rejected') => {
    const res = await fetch('/api/staging/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)));
      onNotify?.(`Staged photo ${status}.`);
    }
  };

  if (photos.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center text-xs text-stone">
        No room photographs uploaded yet for this property.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-gold/30 bg-[#0D0D12] shadow-glass">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ivory/[0.08] bg-[#121218] px-5 py-3.5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.22em] text-gold">
            <Sparkles className="h-3.5 w-3.5" /> AI Virtual Interior Staging
          </div>
          <p className="mt-0.5 text-xs text-stone">
            Compare original empty rooms against furnished styles — zero heavy Python on your laptop.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
              configured
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${configured ? 'bg-emerald-400' : 'bg-amber-300'}`} />
            {configured ? 'Cloud AI Ready' : 'Cloud API Key Pending'}
          </span>
        </div>
      </div>

      {/* Style Pills + Room Selector */}
      <div className="space-y-3 border-b border-ivory/[0.08] bg-[#101015] px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] uppercase tracking-wider text-stone">Style:</span>
            {STAGING_STYLES.map((style) => {
              const hasThis = items.some(
                (i) => i.original_url === activePhotoUrl && i.style === style,
              );
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => setSelectedStyle(style)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] transition ${
                    selectedStyle === style
                      ? 'border-gold bg-gold font-medium text-obsidian'
                      : 'border-ivory/15 text-stone hover:border-gold/40 hover:text-ivory'
                  }`}
                >
                  {style}
                  {hasThis && <CheckCircle2 className="h-3 w-3" />}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeRoomType}
              onChange={(e) => {
                setRoomTypesByUrl((prev) => ({ ...prev, [activePhotoUrl]: e.target.value }));
                setRoomReasonByUrl((prev) => ({ ...prev, [activePhotoUrl]: `Manually set to ${e.target.value}` }));
              }}
              className="rounded-lg border border-ivory/15 bg-[#16161D] px-2.5 py-1.5 text-[11px] text-ivory outline-none"
              title="Detected or selected room type"
            >
              {ROOM_TYPES.map((rt) => (
                <option key={rt} value={rt}>{rt}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAutoDetect}
              disabled={detecting}
              className="btn-ghost px-3 py-1.5 text-[11px]"
            >
              {detecting ? 'Detecting…' : 'Detect Room'}
            </button>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="btn-gold px-3.5 py-1.5 text-[11px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generating ? 'Furnishing…' : `Generate ${selectedStyle}`}
            </button>

            {mode !== 'customer' && (
              <>
                <button
                  type="button"
                  onClick={() => manualInputRef.current?.click()}
                  className="btn-outline-gold px-3 py-1.5 text-[11px]"
                  title="Attach a pre-furnished comparison photo for this style"
                >
                  <Upload className="h-3.5 w-3.5" /> Pair Photo
                </button>
                <input
                  ref={manualInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleManualFurnishedUpload(e.target.files?.[0] || null)}
                />
              </>
            )}
          </div>
        </div>

        {roomReasonByUrl[activePhotoUrl] && (
          <div className="text-[10px] text-gold-light">
            AI Room Check: {roomReasonByUrl[activePhotoUrl]}
          </div>
        )}

        {/* Original Room Thumbnails */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((url, idx) => {
            const count = items.filter((i) => i.original_url === url).length;
            const rt = roomTypesByUrl[url] || items.find((i) => i.original_url === url)?.room_type;
            return (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setSelectedPhotoIdx(idx)}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  idx === selectedPhotoIdx ? 'border-gold shadow-gold' : 'border-ivory/15 opacity-75 hover:opacity-100'
                }`}
              >
                <img src={url} alt={`Room ${idx + 1}`} className="h-full w-full object-cover" />
                {rt && (
                  <span className="absolute bottom-0 left-0 right-0 truncate bg-black/75 px-1 text-[8px] text-gold-light">
                    {rt}
                  </span>
                )}
                {count > 0 && (
                  <span className="absolute right-0.5 top-0.5 rounded-full bg-gold px-1 text-[8px] font-bold text-obsidian">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Before / After Slider */}
      <div
        ref={sliderBoxRef}
        onMouseMove={(e) => dragging && updateSliderFromClientX(e.clientX)}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
        onTouchMove={(e) => updateSliderFromClientX(e.touches[0].clientX)}
        className="relative h-[400px] w-full select-none overflow-hidden bg-black md:h-[460px]"
      >
        {/* Base Layer: Original Empty Room (exact matching framing with AI output) */}
        <img
          src={activePhotoUrl}
          alt="Original room photograph"
          draggable={false}
          className="h-full w-full object-contain"
        />

        {/* Overlay Layer: AI-Furnished Room (Clipped Right Half) */}
        {activeStaged ? (
          <>
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 0 0 ${sliderPct}%)` }}
            >
              <img
                src={activeStaged.furnished_url}
                alt={`${selectedStyle} furnished preview`}
                draggable={false}
                className="h-full w-full object-contain"
              />
            </div>

            {/* Draggable Champagne-Gold Divider */}
            <div
              style={{ left: `${sliderPct}%` }}
              onMouseDown={() => setDragging(true)}
              onTouchStart={() => setDragging(true)}
              className="absolute bottom-0 top-0 z-20 w-0.5 -translate-x-1/2 cursor-ew-resize bg-gold shadow-[0_0_16px_rgba(201,169,110,0.85)]"
            >
              <div className="flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full border-2 border-gold bg-obsidian/90 text-gold-light shadow-glass" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}>
                <MoveHorizontal className="h-4 w-4" />
              </div>
            </div>

            <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-obsidian/80 px-3 py-1 text-[10px] font-medium tracking-wider text-ivory backdrop-blur">
              ORIGINAL (EMPTY)
            </span>
            <span className="pointer-events-none absolute right-4 top-4 rounded-full border border-gold/40 bg-obsidian/80 px-3 py-1 text-[10px] font-medium tracking-wider text-gold-light backdrop-blur">
              {selectedStyle.toUpperCase()} · {activeStaged.status.toUpperCase()}
            </span>
          </>
        ) : (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 max-w-md -translate-x-1/2 rounded-xl border border-gold/30 bg-obsidian/85 px-4 py-2.5 text-center text-[11px] text-ivory backdrop-blur-md">
            No <strong>{selectedStyle}</strong> furnished version for this photo yet.
            {configured
              ? ` Click "Generate ${selectedStyle}" above to create one with cloud AI.`
              : ' Add GEMINI_API_KEY in frontend/.env for cloud AI generation, or pair a furnished photo.'}
          </div>
        )}
      </div>

      {/* Admin Approval Strip when viewing pending AI-staged photo */}
      {mode === 'admin' && activeStaged && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ivory/[0.08] bg-[#14141B] px-5 py-3 text-xs">
          <span className="text-stone">
            Admin Check · Room: <strong className="text-ivory">{activeStaged.room_type}</strong> · Style:{' '}
            <strong className="text-gold-light">{activeStaged.style}</strong> · Status:{' '}
            <strong className="uppercase text-ivory">{activeStaged.status}</strong>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={activeStaged.status === 'approved'}
              onClick={() => handleReview(activeStaged.id, 'approved')}
              className="rounded-lg border border-gold/60 bg-gold/15 px-3 py-1 text-[11px] font-medium text-gold-light hover:bg-gold hover:text-obsidian disabled:opacity-50"
            >
              Approve Photo
            </button>
            <button
              type="button"
              disabled={activeStaged.status === 'rejected'}
              onClick={() => handleReview(activeStaged.id, 'rejected')}
              className="rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-1 text-[11px] text-red-200 hover:bg-red-500/20 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      )}

      {/* Setup / Honest Disclosure Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ivory/[0.08] bg-[#101015] px-5 py-2.5 text-[10px] text-stone">
        <span>
          Original and AI-generated photos are stored separately. Virtual furniture is illustrative &amp; NOT included in the property.
        </span>
        {statusMsg && <span className="text-gold-light">{statusMsg}</span>}
      </div>
    </div>
  );
}
