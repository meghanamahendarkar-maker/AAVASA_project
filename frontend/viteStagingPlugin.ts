import type { Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const BASE_DIR = path.resolve(__dirname, '..');
const STAGED_DIR = path.join(BASE_DIR, 'uploads', 'staged');
const STORE_PATH = path.join(BASE_DIR, 'database', 'room_stagings.json');
const UPLOADS_DIR = path.join(BASE_DIR, 'uploads');

const STYLE_PROMPTS: Record<string, string> = {
  Luxury:
    'opulent contemporary luxury style with plush cream/champagne upholstered furniture, brushed brass accents, sculptural chandelier or warm lamps, marble coffee table, layered silk/wool rug, large indoor plant, framed gallery art, rich warm lighting',
  Minimalist:
    'clean minimalist Japanese-inspired interior with low-profile neutral linen furniture, uncluttered surfaces, warm oak accents, subtle sheer curtains, soft natural shadows, single sculptural plant, calm monochrome ivory/taupe palette',
  Scandinavian:
    'airy Scandinavian style with light birch/ash wood furniture, cozy ivory bouclé seating, sage/olive throw pillows, textured knit blanket, woven jute rug, black-framed botanical art, abundant greenery, crisp daylight feel',
  Contemporary:
    'sleek contemporary designer interior with crisp tailored sectional sofa or upholstered platform bed, dark bronze/walnut accents, geometric rug, modern pendant lighting, abstract wall art, balanced neutral tones',
  Bohemian:
    'warm curated bohemian style with rattan and carved wood accents, layered terracotta/olive/ivory textiles, patterned kilim rug, trailing indoor plants, linen curtains, woven pendant lamp, eclectic organic decor',
  'Modern Classic':
    'timeless modern classic style with tailored tufted neutral furniture, warm walnut side tables, pleated cream drapes, brass table lamps, bordered area rug, symmetric framed artwork, refined understated elegance',
};

const ROOM_FURNITURE_HINTS: Record<string, string> = {
  Bedroom:
    'dressed queen/king bed with headboard centered logically on the main solid wall, matching nightstands with warm lamps, soft rug under bed, floor-length curtains framing existing windows without blocking them, framed artwork, potted plant',
  'Living Room':
    'well-proportioned sofa or sectional, coffee table, accent armchair, textured area rug, side table with lamp, floor-length curtains if windows exist, large indoor plant, subtle wall art, keeping balcony doors and walkways open',
  Kitchen:
    'counter stools if there is an island/breakfast counter, subtle fruit bowl, ceramic vase, coffee maker, wooden cutting board, small herb pot, keeping all existing cabinets, countertops, sink, and appliances untouched',
  Bathroom:
    'rolled spa towels, woven basket, amber soap dispenser, small ceramic tray, eucalyptus stem vase, soft bath mat, keeping all existing fixtures, tiles, mirror, and shower glass untouched',
  'Dining Room':
    'dining table with 4 to 6 chairs properly scaled to the room, simple ceramic centerpiece, soft rug under table, framed art on blank wall, warm pendant feel',
  Balcony:
    'compact outdoor lounge chairs, small round bistro table, ceramic planters with lush greenery, subtle warm lantern, preserving railing and view',
  Study:
    'clean wooden desk, ergonomic accent chair, warm desk lamp, minimal bookshelf or wall art, small plant, tidy neutral rug',
};

export interface StagingRecord {
  id: string;
  property_id: number;
  original_url: string;
  room_type: string;
  style: string;
  furnished_url: string;
  status: 'pending' | 'approved' | 'rejected';
  source: 'ai_gemini' | 'manual_upload';
  created_at: string;
  note?: string;
}

function loadEnvKey(varName: string): string {
  if (process.env[varName]) return process.env[varName]!.trim();
  for (const envPath of [path.join(__dirname, '.env'), path.join(BASE_DIR, '.env')]) {
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (k === varName && v) return v;
    }
  }
  return '';
}

function ensureDirs() {
  fs.mkdirSync(STAGED_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
}

function readStore(): StagingRecord[] {
  ensureDirs();
  if (!fs.existsSync(STORE_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as StagingRecord[];
  } catch {
    return [];
  }
}

function writeStore(items: StagingRecord[]) {
  ensureDirs();
  fs.writeFileSync(STORE_PATH, JSON.stringify(items, null, 2), 'utf-8');
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 40 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function mimeFromExt(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function extFromMime(mime: string): string {
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  return '.jpg';
}

async function loadImageAsBase64(imageUrl: string): Promise<{ data: string; mime: string }> {
  if (imageUrl.startsWith('data:')) {
    const m = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('Invalid data URL');
    return { mime: m[1], data: m[2] };
  }
  if (imageUrl.startsWith('/uploads/')) {
    const rel = imageUrl.replace(/^\/uploads\//, '').replace(/\.\./g, '');
    const full = path.join(UPLOADS_DIR, rel);
    if (!fs.existsSync(full)) throw new Error('Original image file not found on disk');
    return {
      mime: mimeFromExt(full),
      data: fs.readFileSync(full).toString('base64'),
    };
  }
  const resp = await fetch(imageUrl);
  if (!resp.ok) throw new Error('Could not download original image');
  const buf = Buffer.from(await resp.arrayBuffer());
  const mime = resp.headers.get('content-type') || 'image/jpeg';
  return { mime, data: buf.toString('base64') };
}

/**
 * Pure Node.js cloud AI Virtual Staging plugin (ZERO Python AI/ML on laptop!).
 * Calls Google's cloud Gemini REST API directly using GEMINI_API_KEY and stores
 * AI-generated images separately in /uploads/staged/ and database/room_stagings.json.
 */
export function viteStagingPlugin(): Plugin {
  return {
    name: 'aavasa-node-virtual-staging',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        const parsed = new URL(rawUrl, 'http://localhost');
        const pathname = parsed.pathname;

        // Serve separately stored AI-staged images from /uploads/staged/*
        if (pathname.startsWith('/uploads/staged/')) {
          ensureDirs();
          const name = path.basename(pathname);
          const filePath = path.join(STAGED_DIR, name);
          if (fs.existsSync(filePath)) {
            res.statusCode = 200;
            res.setHeader('Content-Type', mimeFromExt(filePath));
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }

        if (!pathname.startsWith('/api/staging')) {
          next();
          return;
        }

        const apiKey = loadEnvKey('GEMINI_API_KEY');
        const colabUrl = loadEnvKey('COLAB_STAGING_URL').replace(/\/+$/, '');

        try {
          if (pathname === '/api/staging/status' && req.method === 'GET') {
            sendJson(res, 200, {
              configured: Boolean(colabUrl || apiKey),
              colab_configured: Boolean(colabUrl),
              gemini_configured: Boolean(apiKey),
              active_furnish_provider: colabUrl
                ? 'AAVASA Colab T4 GPU (RealVisXL V5.0 + Depth ControlNet 1080p HD)'
                : apiKey
                ? 'Google Gemini Cloud (Nano Banana 2.1)'
                : 'None (use Pair Photo)',
              room_detect_provider: apiKey ? 'Gemini 3.5 Flash-Lite (Cloud)' : 'Manual dropdown',
              engine: 'Pure Node.js (Zero local Python)',
              styles: Object.keys(STYLE_PROMPTS),
              room_types: Object.keys(ROOM_FURNITURE_HINTS),
            });
            return;
          }

          if (pathname === '/api/staging/list' && req.method === 'GET') {
            const propId = parsed.searchParams.get('property_id');
            const includePending = parsed.searchParams.get('include_pending') === 'true';
            let items = readStore();
            if (propId) items = items.filter((i) => String(i.property_id) === propId);
            if (!includePending) items = items.filter((i) => i.status === 'approved');
            sendJson(res, 200, items);
            return;
          }

          if (pathname === '/api/staging/analyze' && req.method === 'POST') {
            if (!apiKey) {
              sendJson(res, 503, {
                detail: 'Cloud AI staging needs GEMINI_API_KEY in frontend/.env (free from Google AI Studio). Zero Python needed!',
              });
              return;
            }
            const body = JSON.parse(await readBody(req)) as { image_url: string };
            const img = await loadImageAsBase64(body.image_url);
            const analyzePrompt = [
              'You are an expert real-estate architect identifying EMPTY or furnished indoor room photographs.',
              'Inspect architectural and structural clues carefully. NEVER blindly guess Living Room for an empty room!',
              'Room rules:',
              '- Bedroom: compact or enclosed rectangular room, single or double standard window (not huge floor-to-ceiling sliding balcony doors), flush-mount dome light or ceiling fan, carpet/matte tile, wardrobe/closet doors or niche, single hinged bedroom door, bed/bedside wall outlets, or empty room framed like a bedroom.',
              '- Living Room: noticeably wide/open-plan room, large sliding glass balcony doors or expansive panoramic windows, visible kitchen island/pass-through or entry hallway, recessed ceiling downlights across a broad ceiling, or higher TV/media wall outlets.',
              '- Kitchen: cabinets, countertops, sink, backsplash, range hood, stove/hob.',
              '- Bathroom: vanity, sink, mirror, shower/tub, toilet, wet-zone tiles.',
              '- Dining Room: open space adjacent to kitchen with centered pendant/chandelier.',
              '- Balcony: outdoor railing, exterior flooring, open sky/view.',
              '- Study: very small nook/room with narrow window or built-in desk/shelf alcove.',
              'Reply ONLY with raw JSON (no markdown): {"room_type":"Bedroom|Living Room|Kitchen|Bathroom|Dining Room|Balcony|Study","confidence":0-100,"reason":"one short architectural clue"}',
            ].join('\n');

            const resp = await fetch(
              'https://generativelanguage.googleapis.com/v1beta/interactions',
              {
                method: 'POST',
                headers: {
                  'x-goog-api-key': apiKey,
                  'Content-Type': 'application/json',
                  'Api-Revision': '2026-05-20',
                },
                body: JSON.stringify({
                  model: 'gemini-3.5-flash-lite',
                  input: [
                    { type: 'text', text: analyzePrompt },
                    { type: 'image', mime_type: img.mime, data: img.data },
                  ],
                }),
              },
            );
            const json = (await resp.json()) as Record<string, unknown>;
            if (!resp.ok) {
              sendJson(res, resp.status, { detail: 'Gemini analysis request failed', error: json });
              return;
            }
            const outText = extractTextFromInteraction(json).trim();
            let parsedRoom = '';
            let confidence: number | null = null;
            let reason = '';
            try {
              const cleaned = outText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
              const obj = JSON.parse(cleaned) as { room_type?: string; confidence?: number; reason?: string };
              parsedRoom = obj.room_type || '';
              confidence = typeof obj.confidence === 'number' ? obj.confidence : null;
              reason = obj.reason || '';
            } catch {
              parsedRoom = outText;
            }
            const lowerCandidate = parsedRoom.toLowerCase();
            const match = Object.keys(ROOM_FURNITURE_HINTS).find((r) =>
              lowerCandidate.includes(r.toLowerCase()),
            ) || (/\b(master|guest|bed|suite|sleeping)\b/i.test(outText) ? 'Bedroom' : undefined);
            if (!match) {
              sendJson(res, 200, {
                room_type: null,
                confidence: null,
                reason: 'Could not determine room type automatically — please pick it manually.',
                raw: outText,
              });
              return;
            }
            sendJson(res, 200, {
              room_type: match,
              confidence,
              reason,
              raw: outText,
            });
            return;
          }

          if (pathname === '/api/staging/furnish' && req.method === 'POST') {
            if (!colabUrl && !apiKey) {
              sendJson(res, 503, {
                detail: 'Set COLAB_STAGING_URL (free Colab T4 notebook) or GEMINI_API_KEY (paid tier) in frontend/.env.',
              });
              return;
            }
            const body = JSON.parse(await readBody(req)) as {
              property_id: number;
              original_url: string;
              room_type: string;
              style: string;
              auto_approve?: boolean;
            };
            const roomType = ROOM_FURNITURE_HINTS[body.room_type] ? body.room_type : 'Living Room';
            const style = STYLE_PROMPTS[body.style] ? body.style : 'Scandinavian';
            const img = await loadImageAsBase64(body.original_url);

            // Option A (FREE): Dedicated AAVASA Google Colab T4 GPU (RealVisXL v3 HD)
            // Uses async job polling (/furnish-start -> /job/{id}) when available so
            // Cloudflare's 100s timeout can NEVER kill a high-res 1080p HD render!
            if (colabUrl) {
              const reqPayload = JSON.stringify({
                image_base64: img.data,
                mime_type: img.mime,
                room_type: roomType,
                style,
                steps: 28,
                strength: 0.60,
                target_hd: 1920,
              });

              const tunnelHeaders = {
                'Content-Type': 'application/json',
                'bypass-tunnel-reminder': 'true',
                'User-Agent': 'AAVASA-Node-Proxy',
              };

              let cJson: { image_base64?: string; mime_type?: string; detail?: string } = {};

              // Try async start endpoint first (zero 524 timeouts!)
              console.log(`[AAVASA Staging] Starting Colab async job: ${roomType} / ${style}`);
              const startResp = await fetch(`${colabUrl}/furnish-start`, {
                method: 'POST',
                headers: tunnelHeaders,
                body: reqPayload,
              });

              if (startResp.status !== 404) {
                const startText = await startResp.text();
                let startJson: { job_id?: string; detail?: string } = {};
                try {
                  startJson = JSON.parse(startText) as typeof startJson;
                } catch {
                  sendJson(res, 502, {
                    detail: `Colab GPU tunnel returned HTTP ${startResp.status}: ${startText.slice(0, 120)}`,
                  });
                  return;
                }
                if (!startResp.ok || !startJson.job_id) {
                  sendJson(res, startResp.ok ? 502 : startResp.status, {
                    detail: startJson.detail || 'Could not start Colab render job.',
                  });
                  return;
                }

                console.log(`[AAVASA Staging] Job started: ${startJson.job_id}`);
                // Poll every 3s for up to 5 minutes; fail fast if tunnel drops repeatedly
                const deadline = Date.now() + 300_000;
                let consecutiveFailures = 0;
                while (Date.now() < deadline) {
                  await new Promise((r) => setTimeout(r, 3000));
                  let pollResp: Response;
                  try {
                    pollResp = await fetch(`${colabUrl}/job/${startJson.job_id}`, {
                      headers: {
                        'bypass-tunnel-reminder': 'true',
                        'User-Agent': 'AAVASA-Node-Proxy',
                      },
                    });
                  } catch (pollErr) {
                    consecutiveFailures++;
                    console.warn(`[AAVASA Staging] Poll network error (${consecutiveFailures}/4):`, pollErr);
                    if (consecutiveFailures >= 4) {
                      sendJson(res, 502, { detail: 'Colab GPU tunnel lost connection while rendering. Restart the tunnel cell in Colab.' });
                      return;
                    }
                    continue;
                  }
                  if (!pollResp.ok) {
                    consecutiveFailures++;
                    console.warn(`[AAVASA Staging] Poll HTTP ${pollResp.status} (${consecutiveFailures}/4)`);
                    if (consecutiveFailures >= 4) {
                      sendJson(res, pollResp.status === 404 ? 404 : 502, {
                        detail:
                          pollResp.status === 404
                            ? 'Colab job disappeared (server restarted?). Please try again.'
                            : `Colab GPU tunnel became unavailable (HTTP ${pollResp.status}). Restart the tunnel cell in Colab.`,
                      });
                      return;
                    }
                    continue;
                  }
                  consecutiveFailures = 0;
                  const job = (await pollResp.json()) as {
                    status: 'queued' | 'running' | 'done' | 'error';
                    result?: { image_base64?: string; mime_type?: string; width?: number; height?: number; latency_sec?: number };
                    error?: string;
                  };
                  if (job.status === 'done' && job.result?.image_base64) {
                    console.log(
                      `[AAVASA Staging] Job ${startJson.job_id} DONE (${job.result.width}x${job.result.height}, ${job.result.latency_sec}s)`,
                    );
                    cJson = job.result;
                    break;
                  }
                  if (job.status === 'error') {
                    sendJson(res, 500, { detail: job.error || 'Colab render failed.' });
                    return;
                  }
                }
                if (!cJson.image_base64) {
                  sendJson(res, 504, { detail: 'Colab render timed out after 5 minutes.' });
                  return;
                }
              } else {
                // Fallback to synchronous /furnish
                const cResp = await fetch(`${colabUrl}/furnish`, {
                  method: 'POST',
                  headers: tunnelHeaders,
                  body: reqPayload,
                });
                const cText = await cResp.text();
                try {
                  cJson = JSON.parse(cText) as typeof cJson;
                } catch {
                  sendJson(res, 504, {
                    detail:
                      cResp.status === 524
                        ? 'Colab GPU took over 100s (Cloudflare timeout). Run the updated Cell 5 in Colab for timeout-proof 1080p HD.'
                        : `Colab GPU returned unexpected HTTP ${cResp.status}.`,
                  });
                  return;
                }
                if (!cResp.ok || !cJson.image_base64) {
                  sendJson(res, cResp.ok ? 502 : cResp.status, {
                    detail: cJson.detail || 'AAVASA Colab GPU server returned no image.',
                  });
                  return;
                }
              }
              ensureDirs();
              const ext = extFromMime(cJson.mime_type || 'image/jpeg');
              const fileName = `${crypto.randomBytes(10).toString('hex')}${ext}`;
              fs.writeFileSync(path.join(STAGED_DIR, fileName), Buffer.from(cJson.image_base64, 'base64'));
              const record: StagingRecord = {
                id: crypto.randomBytes(8).toString('hex'),
                property_id: Number(body.property_id),
                original_url: body.original_url,
                room_type: roomType,
                style,
                furnished_url: `/uploads/staged/${fileName}`,
                status: body.auto_approve ? 'approved' : 'pending',
                source: 'ai_gemini',
                created_at: new Date().toISOString(),
                note: 'Generated on AAVASA Colab ControlNet GPU',
              };
              const store = readStore();
              store.unshift(record);
              writeStore(store);
              sendJson(res, 200, record);
              return;
            }

            // Option B: Paid Google Gemini Cloud (Nano Banana 2.1)

            const prompt = [
              `Virtually stage this EXACT empty ${roomType.toLowerCase()} photograph in ${style}.`,
              `Furniture to add: ${ROOM_FURNITURE_HINTS[roomType]}.`,
              'CRITICAL STRUCTURAL RULES: Preserve the EXACT original walls, wall paint color, ceiling, ceiling light fixtures, flooring, doors, door handles, windows, window views, electrical outlets, baseboards, room dimensions, and camera angle/perspective without moving, adding, or removing any architectural structure.',
              'Add realistic contact shadows, natural sunlight bounce matching the original window direction, and photorealistic textures. Do not add text, watermarks, or split-screen borders.',
            ].join(' ');

            const resp = await fetch(
              'https://generativelanguage.googleapis.com/v1beta/interactions',
              {
                method: 'POST',
                headers: {
                  'x-goog-api-key': apiKey,
                  'Content-Type': 'application/json',
                  'Api-Revision': '2026-05-20',
                },
                body: JSON.stringify({
                  model: 'gemini-nano-banana-2.1',
                  input: [
                    { type: 'text', text: prompt },
                    { type: 'image', mime_type: img.mime, data: img.data },
                  ],
                  response_format: {
                    type: 'image',
                    mime_type: 'image/jpeg',
                  },
                }),
              },
            );
            const json = (await resp.json()) as Record<string, unknown>;
            if (!resp.ok) {
              const errMsg =
                resp.status === 429
                  ? 'Google AI Studio Free Tier has limit 0 for image generation. Enable billing at https://aistudio.google.com/rate-limit (or use Pair Photo).'
                  : 'Cloud Gemini image generation failed';
              sendJson(res, resp.status, {
                detail: errMsg,
                error: json,
              });
              return;
            }
            const outImg = extractImageFromInteraction(json);
            if (!outImg?.data) {
              sendJson(res, 502, { detail: 'No furnished image returned by Gemini API.' });
              return;
            }

            ensureDirs();
            const ext = extFromMime(outImg.mime || 'image/jpeg');
            const fileName = `${crypto.randomBytes(10).toString('hex')}${ext}`;
            fs.writeFileSync(path.join(STAGED_DIR, fileName), Buffer.from(outImg.data, 'base64'));

            const record: StagingRecord = {
              id: crypto.randomBytes(8).toString('hex'),
              property_id: Number(body.property_id),
              original_url: body.original_url,
              room_type: roomType,
              style,
              furnished_url: `/uploads/staged/${fileName}`,
              status: body.auto_approve ? 'approved' : 'pending',
              source: 'ai_gemini',
              created_at: new Date().toISOString(),
            };
            const store = readStore();
            store.unshift(record);
            writeStore(store);
            sendJson(res, 200, record);
            return;
          }

          if (pathname === '/api/staging/save-manual' && req.method === 'POST') {
            const body = JSON.parse(await readBody(req)) as {
              property_id: number;
              original_url: string;
              room_type: string;
              style: string;
              furnished_data_url: string;
              auto_approve?: boolean;
            };
            const m = body.furnished_data_url?.match(/^data:([^;]+);base64,(.+)$/);
            if (!m) {
              sendJson(res, 400, { detail: 'Expected base64 image data URL.' });
              return;
            }
            ensureDirs();
            const ext = extFromMime(m[1]);
            const fileName = `${crypto.randomBytes(10).toString('hex')}${ext}`;
            fs.writeFileSync(path.join(STAGED_DIR, fileName), Buffer.from(m[2], 'base64'));

            const record: StagingRecord = {
              id: crypto.randomBytes(8).toString('hex'),
              property_id: Number(body.property_id),
              original_url: body.original_url,
              room_type: body.room_type || 'Living Room',
              style: body.style || 'Scandinavian',
              furnished_url: `/uploads/staged/${fileName}`,
              status: body.auto_approve ? 'approved' : 'pending',
              source: 'manual_upload',
              created_at: new Date().toISOString(),
            };
            const store = readStore();
            store.unshift(record);
            writeStore(store);
            sendJson(res, 200, record);
            return;
          }

          if (pathname === '/api/staging/review' && req.method === 'POST') {
            const body = JSON.parse(await readBody(req)) as {
              id: string;
              status: 'approved' | 'rejected';
            };
            const store = readStore();
            const item = store.find((i) => i.id === body.id);
            if (!item) {
              sendJson(res, 404, { detail: 'Staging record not found' });
              return;
            }
            item.status = body.status;
            writeStore(store);
            sendJson(res, 200, item);
            return;
          }

          if (pathname === '/api/staging/item' && req.method === 'DELETE') {
            const id = parsed.searchParams.get('id');
            const store = readStore();
            const nextStore = store.filter((i) => i.id !== id);
            writeStore(nextStore);
            sendJson(res, 200, { deleted: true });
            return;
          }

          sendJson(res, 404, { detail: 'Unknown staging endpoint' });
        } catch (err) {
          sendJson(res, 500, {
            detail: err instanceof Error ? err.message : 'Staging error',
          });
        }
      });
    },
  };
}

function extractTextFromInteraction(json: Record<string, unknown>): string {
  const steps = json.steps as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(steps)) {
    for (const step of steps) {
      if (step.type !== 'model_output') continue;
      const content = step.content as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(content)) {
        const t = content.find((c) => c.type === 'text' && typeof c.text === 'string');
        if (t) return String(t.text);
      }
    }
  }
  const outputs = json.outputs as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(outputs)) {
    const t = outputs.find((o) => o.type === 'text' && typeof o.text === 'string');
    if (t) return String(t.text);
  }
  if (typeof json.output_text === 'string') return json.output_text;
  return '';
}

function extractImageFromInteraction(
  json: Record<string, unknown>,
): { data: string; mime?: string } | null {
  const direct = json.output_image as { data?: string; mime_type?: string } | undefined;
  if (direct?.data) return { data: direct.data, mime: direct.mime_type };
  const steps = json.steps as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(steps)) {
    for (const step of steps) {
      if (step.type !== 'model_output') continue;
      const content = step.content as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(content)) {
        const img = content.find((c) => c.type === 'image' && typeof c.data === 'string');
        if (img) return { data: String(img.data), mime: String(img.mime_type || 'image/jpeg') };
      }
    }
  }
  const outputs = json.outputs as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(outputs)) {
    const img = outputs.find((o) => o.type === 'image' && typeof o.data === 'string');
    if (img) return { data: String(img.data), mime: String(img.mime_type || 'image/jpeg') };
  }
  return null;
}
