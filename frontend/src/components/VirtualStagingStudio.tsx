import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Columns2,
  Download,
  Maximize2,
  MoveHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Property } from '../types';

export const STAGING_STYLES = [
  'Luxury',
  'Minimalist',
  'Scandinavian',
  'Contemporary',
  'Bohemian',
  'Modern Classic',
] as const;

const STYLE_NOTES: Record<string, string> = {
  Luxury: 'Cream boucle, honed marble & brushed brass',
  Minimalist: 'Low-profile linen, pale oak & calm open space',
  Scandinavian: 'Light birch, cozy textures & crisp daylight',
  Contemporary: 'Tailored modular lines, walnut & bronze',
  Bohemian: 'Rattan, layered terracotta textiles & plants',
  'Modern Classic': 'Tufted upholstery, pleated drapes & antique brass',
};

export const ROOM_TYPES = [
  'Bedroom',
  'Living Room',
  'Kitchen',
  'Bathroom',
  'Dining Room',
  'Balcony',
  'Study',
] as const;

export const FURNISH_LEVELS = [
  { id: 'subtle', label: 'Subtle Refresh', desc: 'Light decor & accents' },
  { id: 'balanced', label: 'Balanced Furnished', desc: 'Core furniture layout' },
  { id: 'full', label: 'Full Makeover', desc: 'Complete styled room' },
] as const;

export interface StagingItem {
  id: string;
  property_id: number;
  original_url: string;
  room_type: string;
  style: string;
  furnished_url: string;
  status: 'pending' | 'approved' | 'rejected';
  source: string;
  created_by?: number | null;
  note?: string;
  created_at: string;
}

interface StagingStatus {
  configured: boolean;
  furnish_mode: 'fal' | 'replicate' | 'gemini' | 'colab' | 'none';
  active_furnish_provider: string;
  room_detect_provider: string;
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
  const [selectedStyle, setSelectedStyle] = useState<string>('Luxury');
  const [furnishLevel, setFurnishLevel] = useState<'subtle' | 'balanced' | 'full'>('full');
  const [customWish, setCustomWish] = useState('');
  const [viewMode, setViewMode] = useState<'slider' | 'split'>('slider');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [roomTypesByUrl, setRoomTypesByUrl] = useState<Record<string, string>>({});
  const [builderLabelsByUrl, setBuilderLabelsByUrl] = useState<Record<string, string>>({});
  const [roomReasonByUrl, setRoomReasonByUrl] = useState<Record<string, string>>({});
  const [items, setItems] = useState<StagingItem[]>([]);
  const [statusInfo, setStatusInfo] = useState<StagingStatus | null>(null);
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
    builderLabelsByUrl[activePhotoUrl] ||
    items.find((i) => i.original_url === activePhotoUrl)?.room_type ||
    'Living Room';

  const activeStaged = items.find(
    (i) => i.original_url === activePhotoUrl && i.style === selectedStyle,
  );

  const loadStaging = async () => {
    try {
      const [st, list, labels] = await Promise.all([
        apiRequest<StagingStatus>('/staging/status'),
        apiRequest<StagingItem[]>(
          `/staging/list?property_id=${property.id}&include_pending=${mode !== 'customer'}`,
        ),
        apiRequest<Record<string, string>>('/staging/labels').catch(() => ({})),
      ]);
      setStatusInfo(st);
      setItems(list);
      setBuilderLabelsByUrl(labels || {});
    } catch {
      // ignore initial auth race
    }
  };

  useEffect(() => {
    void loadStaging();
  }, [property.id, mode]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  const updateSliderFromClientX = (clientX: number) => {
    if (!sliderBoxRef.current) return;
    const rect = sliderBoxRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setSliderPct(pct);
  };

  const handleAutoDetect = async (): Promise<string | null> => {
    if (!activePhotoUrl) return null;
    setDetecting(true);
    setStatusMsg('Analyzing architectural room clues via Gemini Cloud AI…');
    try {
      const json = await apiRequest<{
        room_type?: string | null;
        confidence?: number | null;
        reason?: string;
      }>('/staging/analyze', {
        method: 'POST',
        body: JSON.stringify({ image_url: activePhotoUrl }),
      });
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
    let roomToUse =
      roomTypesByUrl[activePhotoUrl] ||
      builderLabelsByUrl[activePhotoUrl] ||
      items.find((i) => i.original_url === activePhotoUrl)?.room_type;
    if (!roomToUse && statusInfo?.room_detect_provider?.includes('Gemini')) {
      const detected = await handleAutoDetect();
      roomToUse = detected || activeRoomType;
    }
    roomToUse = roomToUse || activeRoomType;
    setStatusMsg(`Designing ${selectedStyle} ${roomToUse} via cloud AI…`);
    try {
      const created = await apiRequest<StagingItem>('/staging/furnish', {
        method: 'POST',
        body: JSON.stringify({
          property_id: property.id,
          original_url: activePhotoUrl,
          room_type: roomToUse,
          style: selectedStyle,
          furnish_level: furnishLevel,
          custom_note: customWish.trim(),
          auto_approve: mode === 'admin',
        }),
      });
      setItems((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      setSliderPct(50);
      setStatusMsg(
        created.status === 'approved'
          ? `Generated & approved ${selectedStyle} ${roomToUse}!`
          : mode === 'customer'
          ? `Saved ${selectedStyle} ${roomToUse} to your personal previews!`
          : `Saved ${selectedStyle} ${roomToUse} (pending Admin review for public listing).`,
      );
      onNotify?.(`Your ${selectedStyle} preview is ready!`);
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
        const created = await apiRequest<StagingItem>('/staging/save-manual', {
          method: 'POST',
          body: JSON.stringify({
            property_id: property.id,
            original_url: activePhotoUrl,
            room_type: activeRoomType,
            style: selectedStyle,
            furnished_data_url: String(reader.result),
            auto_approve: mode === 'admin',
          }),
        });
        setItems((prev) => [created, ...prev]);
        setSliderPct(50);
        setStatusMsg(`Saved ${selectedStyle} comparison photo (${created.status}).`);
        onNotify?.(`Attached furnished ${selectedStyle} photo.`);
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Upload failed', 'danger');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReview = async (id: string, status: 'approved' | 'rejected') => {
    try {
      const updated = await apiRequest<StagingItem>('/staging/review', {
        method: 'POST',
        body: JSON.stringify({ id, status }),
      });
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      onNotify?.(`Staged photo ${status}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Review failed', 'danger');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/staging/item/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.id !== id));
      setStatusMsg('Removed staged photo.');
      onNotify?.('Staged photo deleted.', 'info');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Delete failed', 'danger');
    }
  };

  const isProductionReady =
    statusInfo?.furnish_mode === 'fal' || statusInfo?.furnish_mode === 'replicate';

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
            Explore furnished designs while preserving walls, windows, lighting &amp; real room perspective.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
              isProductionReady
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : statusInfo?.configured
                ? 'border-gold/40 bg-gold/10 text-gold-light'
                : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
            }`}
            title={statusInfo?.active_furnish_provider || ''}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isProductionReady
                  ? 'bg-emerald-400'
                  : statusInfo?.configured
                  ? 'bg-gold'
                  : 'bg-amber-300'
              }`}
            />
            {isProductionReady
              ? '24/7 Cloud Staging Live'
              : statusInfo?.furnish_mode === 'colab'
              ? 'Colab T4 GPU Connected (HD)'
              : statusInfo?.room_detect_provider?.includes('Gemini')
              ? 'Room AI Live · Image Key Pending'
              : 'Add AI Key or Pair Photo'}
          </span>
        </div>
      </div>

      {/* Style Pills + Controls */}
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
                  title={STYLE_NOTES[style]}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] transition ${
                    selectedStyle === style
                      ? 'border-gold bg-gold font-medium text-obsidian shadow-gold'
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
                setRoomReasonByUrl((prev) => ({
                  ...prev,
                  [activePhotoUrl]: `Manually set to ${e.target.value}`,
                }));
              }}
              className="rounded-lg border border-ivory/15 bg-[#16161D] px-2.5 py-1.5 text-[11px] text-ivory outline-none focus:border-gold/60"
              title="Detected or selected room type"
            >
              {ROOM_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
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
              {generating ? 'Staging…' : `Generate ${selectedStyle}`}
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="uppercase tracking-wider text-stone">Furnish:</span>
            <div className="flex flex-wrap gap-1">
              {FURNISH_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  title={lvl.desc}
                  onClick={() => setFurnishLevel(lvl.id)}
                  className={`rounded-md border px-2 py-0.5 transition ${
                    furnishLevel === lvl.id
                      ? 'border-gold/70 bg-gold/20 text-gold-light'
                      : 'border-ivory/15 text-stone hover:border-ivory/30 hover:text-ivory'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={customWish}
              onChange={(e) => setCustomWish(e.target.value)}
              maxLength={200}
              placeholder="Optional wish: e.g. cream L-sofa, warm rug, tall plant…"
              className="w-60 rounded-md border border-ivory/15 bg-[#16161D] px-2.5 py-1 text-[10px] text-ivory placeholder:text-stone/60 outline-none focus:border-gold/50 sm:w-72"
            />
          </div>
          {activeStaged && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('slider')}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 transition ${
                  viewMode === 'slider'
                    ? 'border-gold/60 bg-gold/15 text-gold-light'
                    : 'border-ivory/15 text-stone hover:text-ivory'
                }`}
              >
                <MoveHorizontal className="h-3 w-3" /> Slider
              </button>
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 transition ${
                  viewMode === 'split'
                    ? 'border-gold/60 bg-gold/15 text-gold-light'
                    : 'border-ivory/15 text-stone hover:text-ivory'
                }`}
              >
                <Columns2 className="h-3 w-3" /> Side by Side
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-ivory/15 px-2 py-1 text-stone transition hover:border-gold/40 hover:text-ivory"
                title="View full size"
              >
                <Maximize2 className="h-3 w-3" /> Expand
              </button>
              <a
                href={activeStaged.furnished_url}
                download={`aavasa-${property.listing_code}-${activeStaged.room_type}-${activeStaged.style}.png`}
                className="inline-flex items-center gap-1 rounded-md border border-ivory/15 px-2 py-1 text-stone transition hover:border-gold/40 hover:text-ivory"
                title="Download furnished photo"
              >
                <Download className="h-3 w-3" /> Save
              </a>
            </div>
          )}
        </div>

        {(roomReasonByUrl[activePhotoUrl] || builderLabelsByUrl[activePhotoUrl]) && (
          <div className="text-[10px] text-gold-light">
            {roomReasonByUrl[activePhotoUrl]
              ? `Room Check: ${roomReasonByUrl[activePhotoUrl]}`
              : `Builder-tagged room: ${builderLabelsByUrl[activePhotoUrl]} (verified)`}
          </div>
        )}

        {/* Original Room Thumbnails */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((url, idx) => {
            const count = items.filter((i) => i.original_url === url).length;
            const rt =
              roomTypesByUrl[url] ||
              builderLabelsByUrl[url] ||
              items.find((i) => i.original_url === url)?.room_type;
            return (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setSelectedPhotoIdx(idx)}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  idx === selectedPhotoIdx
                    ? 'border-gold shadow-gold'
                    : 'border-ivory/15 opacity-75 hover:opacity-100'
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

      {/* Viewer Canvas: Interactive Slider OR Side-by-Side */}
      {viewMode === 'split' && activeStaged ? (
        <div className="grid gap-1 bg-black p-1 sm:grid-cols-2">
          <div className="relative h-[380px] overflow-hidden rounded-lg bg-[#09090D] md:h-[460px]">
            <img
              src={activePhotoUrl}
              alt="Original empty room"
              className="h-full w-full object-contain"
            />
            <span className="absolute left-3 top-3 rounded-full bg-obsidian/85 px-3 py-1 text-[10px] font-medium tracking-wider text-ivory backdrop-blur">
              ORIGINAL (EMPTY)
            </span>
          </div>
          <div className="relative h-[380px] overflow-hidden rounded-lg bg-[#09090D] md:h-[460px]">
            <img
              src={activeStaged.furnished_url}
              alt={`${selectedStyle} furnished preview`}
              className="h-full w-full object-contain"
            />
            <span className="absolute right-3 top-3 rounded-full border border-gold/40 bg-obsidian/85 px-3 py-1 text-[10px] font-medium tracking-wider text-gold-light backdrop-blur">
              {selectedStyle.toUpperCase()} · {activeStaged.status === 'pending' && mode === 'customer' ? 'YOUR PREVIEW' : activeStaged.status.toUpperCase()}
            </span>
          </div>
        </div>
      ) : (
        <div
          ref={sliderBoxRef}
          tabIndex={activeStaged ? 0 : -1}
          role={activeStaged ? 'slider' : undefined}
          aria-label="Before and after virtual staging comparison"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(sliderPct)}
          onKeyDown={(e) => {
            if (!activeStaged) return;
            if (e.key === 'ArrowLeft') setSliderPct((p) => Math.max(0, p - 5));
            if (e.key === 'ArrowRight') setSliderPct((p) => Math.min(100, p + 5));
          }}
          onClick={(e) => {
            if (activeStaged) updateSliderFromClientX(e.clientX);
          }}
          onMouseMove={(e) => dragging && updateSliderFromClientX(e.clientX)}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
          onTouchMove={(e) => updateSliderFromClientX(e.touches[0].clientX)}
          className="relative h-[400px] w-full select-none overflow-hidden bg-black focus:outline-none md:h-[480px]"
        >
          <img
            src={activePhotoUrl}
            alt="Original room photograph"
            draggable={false}
            className="h-full w-full object-contain"
          />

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

              <div
                style={{ left: `${sliderPct}%` }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragging(true);
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  setDragging(true);
                }}
                className="absolute bottom-0 top-0 z-20 w-0.5 -translate-x-1/2 cursor-ew-resize bg-gold shadow-[0_0_16px_rgba(201,169,110,0.85)]"
              >
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-gold bg-obsidian/90 text-gold-light shadow-glass"
                  style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
                >
                  <MoveHorizontal className="h-4 w-4" />
                </div>
              </div>

              <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-obsidian/80 px-3 py-1 text-[10px] font-medium tracking-wider text-ivory backdrop-blur">
                ORIGINAL (EMPTY)
              </span>
              <span className="pointer-events-none absolute right-4 top-4 rounded-full border border-gold/40 bg-obsidian/80 px-3 py-1 text-[10px] font-medium tracking-wider text-gold-light backdrop-blur">
                {selectedStyle.toUpperCase()} · {activeStaged.status === 'pending' && mode === 'customer' ? 'YOUR PREVIEW' : activeStaged.status.toUpperCase()}
              </span>

              {/* Quick snap controls */}
              <div
                className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-1 rounded-full border border-ivory/15 bg-obsidian/85 p-1 text-[10px] backdrop-blur-md"
                onClick={(e) => e.stopPropagation()}
              >
                {[
                  ['Original', 98],
                  ['50 / 50', 50],
                  ['Furnished', 2],
                ].map(([label, pct]) => (
                  <button
                    key={String(label)}
                    type="button"
                    onClick={() => setSliderPct(Number(pct))}
                    className="rounded-full px-2.5 py-0.5 text-ivory/85 transition hover:bg-gold hover:text-obsidian"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 max-w-md -translate-x-1/2 rounded-xl border border-gold/30 bg-obsidian/85 px-4 py-2.5 text-center text-[11px] text-ivory backdrop-blur-md">
              No <strong>{selectedStyle}</strong> furnished version for this photo yet.
              {isProductionReady || statusInfo?.furnish_mode === 'colab'
                ? ` Pick your furnish level & optional wish, then click "Generate ${selectedStyle}".`
                : mode !== 'customer'
                ? ` Click "Generate ${selectedStyle}" once your cloud AI key/Colab link is active, or click "Pair Photo" to attach a furnished room.`
                : ' Pick your style, furnish level, and click Generate whenever an AI engine is connected.'}
            </div>
          )}
        </div>
      )}

      {/* Admin / Builder Review Strip OR Customer Personal Preview Controls */}
      {activeStaged && (mode !== 'customer' || activeStaged.status === 'pending') && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ivory/[0.08] bg-[#14141B] px-5 py-3 text-xs">
          <span className="text-stone">
            Room: <strong className="text-ivory">{activeStaged.room_type}</strong> · Style:{' '}
            <strong className="text-gold-light">{activeStaged.style}</strong> · Status:{' '}
            <strong className="uppercase text-ivory">
              {mode === 'customer' ? 'Your Personal Preview' : activeStaged.status}
            </strong>
            {activeStaged.note && (
              <span className="ml-2 text-[10px] text-stone/80">({activeStaged.note})</span>
            )}
          </span>
          <div className="flex items-center gap-2">
            {mode === 'admin' && (
              <>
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
              </>
            )}
            <button
              type="button"
              onClick={() => handleDelete(activeStaged.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-ivory/15 px-2.5 py-1 text-[11px] text-stone hover:border-red-400/40 hover:text-red-200"
              title="Remove staged photo"
            >
              <Trash2 className="h-3 w-3" /> Delete
            </button>
          </div>
        </div>
      )}

      {/* Honest Disclosure & Engine Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ivory/[0.08] bg-[#101015] px-5 py-2.5 text-[10px] text-stone">
        <span>
          Original &amp; AI-staged photos are stored separately. Virtual furniture is illustrative &amp; NOT included in the property.
        </span>
        <span className={statusMsg ? 'text-gold-light' : 'text-stone/80'}>
          {statusMsg || statusInfo?.active_furnish_provider || ''}
        </span>
      </div>

      {/* Fullscreen Comparison Lightbox */}
      {lightboxOpen && activeStaged && (
        <div
          className="fixed inset-0 z-[120] flex flex-col bg-black/95 p-4 backdrop-blur-md"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="font-serif text-xl text-ivory">
              {property.title} — <span className="text-gold-light">{activeStaged.room_type} ({activeStaged.style})</span>
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="rounded-full border border-ivory/20 p-2 text-ivory hover:border-gold hover:text-gold"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div
            className="grid flex-1 gap-3 overflow-hidden sm:grid-cols-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex items-center justify-center rounded-xl border border-ivory/10 bg-[#0A0A0E] p-2">
              <img src={activePhotoUrl} alt="Original" className="max-h-full max-w-full object-contain" />
              <span className="absolute left-3 top-3 rounded-full bg-black/80 px-3 py-1 text-[10px] tracking-wider text-ivory">
                ORIGINAL
              </span>
            </div>
            <div className="relative flex items-center justify-center rounded-xl border border-gold/30 bg-[#0A0A0E] p-2">
              <img src={activeStaged.furnished_url} alt={activeStaged.style} className="max-h-full max-w-full object-contain" />
              <span className="absolute right-3 top-3 rounded-full border border-gold/40 bg-black/80 px-3 py-1 text-[10px] tracking-wider text-gold-light">
                {activeStaged.style.toUpperCase()}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
