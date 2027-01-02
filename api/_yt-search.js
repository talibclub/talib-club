// Server-side proxy for the external youtube-search Flask API.
// Keeps the upstream URL secret in Vercel env (`YT_SEARCH_API_URL`),
// enforces an allowlist of search-only endpoints (no chat/summarize/admin),
// and applies per-IP, per-mode rate limits to protect Gemini/Pinecone/Turso quotas.

const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'https://talibclub.org';
const DEFAULT_CHANNEL = process.env.YT_SEARCH_DEFAULT_CHANNEL || 'all';

const ALLOWED_MODES = new Set(['exact', 'smart', 'ai']);
const ALLOWED_POST_ACTIONS = new Set([
  'search',
  'video-matches',
  'video-transcript',
  'channel-videos',
]);

// Per-IP per-bucket rate limits (requests per 60s window)
const RATE_LIMITS = {
  'search:exact': 40,
  'search:smart': 20,
  'search:ai': 8,
  'video-matches': 60,
  'video-transcript': 30,
  'channel-videos': 15,
  'transcription-stats': 30,
  'channels': 30,
};

const WINDOW_MS = 60_000;
const rateBuckets = new Map(); // `${ip}:${bucket}` -> { count, resetAt }

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'] || req.headers?.['X-Forwarded-For'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip, bucket) {
  const limit = RATE_LIMITS[bucket] || 30;
  const now = Date.now();
  const key = `${ip}:${bucket}`;

  // Periodic cleanup to keep memory bounded in long-lived instances
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }

  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: limit - 1, resetInSec: 60 };
  }

  entry.count += 1;
  const resetInSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  if (entry.count > limit) {
    return { allowed: false, remaining: 0, resetInSec };
  }
  return { allowed: true, remaining: limit - entry.count, resetInSec };
}

/**
 * Distributed fixed-window rate limiter via Upstash Redis REST API (zero deps).
 * Falls back cleanly to in-memory `checkRateLimit` when UPSTASH_REDIS_REST_*
 * env vars are absent or temporarily unreachable.
 */
async function checkRateLimitDistributed(ip, bucket) {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) {
    return checkRateLimit(ip, bucket);
  }

  const limit = RATE_LIMITS[bucket] || 30;
  const windowSlot = Math.floor(Date.now() / WINDOW_MS);
  const redisKey = `talib:rl:yt:${bucket}:${ip}:${windowSlot}`;
  const resetInSec = Math.max(1, 60 - Math.floor((Date.now() % WINDOW_MS) / 1000));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, '65'],
      ]),
      signal: controller.signal,
    });
    if (!res.ok) return checkRateLimit(ip, bucket);
    const data = await res.json();
    const count = Number(data?.[0]?.result || 0);
    if (!count) return checkRateLimit(ip, bucket);
    if (count > limit) {
      return { allowed: false, remaining: 0, resetInSec };
    }
    return { allowed: true, remaining: Math.max(0, limit - count), resetInSec };
  } catch {
    return checkRateLimit(ip, bucket);
  } finally {
    clearTimeout(timer);
  }
}

function resolveCorsOrigin(req) {
  const origin = req.headers?.origin || '';
  if (!origin) return ALLOWED_ORIGIN;
  if (
    origin === ALLOWED_ORIGIN ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin === 'capacitor://localhost' ||
    origin === 'https://localhost' ||
    origin === 'http://localhost'
  ) {
    return origin;
  }
  return ALLOWED_ORIGIN;
}

function setCorsHeaders(req, res) {
  res.setHeader('Access-Control-Allow-Origin', resolveCorsOrigin(req));
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
}

function sendJson(req, res, status, data, extraHeaders = {}) {
  setCorsHeaders(req, res);
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  return res.status(status).json(data);
}

function parseBody(req) {
  if (!req.body) return {};
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString('utf8'));
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function getUpstreamBase() {
  const raw = (process.env.YT_SEARCH_API_URL || '').trim();
  if (!raw) return '';
  return raw.replace(/\/+$/, '');
}

function buildUpstreamPayload(action, body) {
  if (action === 'search') {
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    if (!query) return { error: 'กรุณาระบุคำค้นหา' };
    const mode = ALLOWED_MODES.has(String(body.mode || '').toLowerCase())
      ? String(body.mode).toLowerCase()
      : 'exact';
    const page = Math.max(1, Math.min(50, Number.parseInt(body.page, 10) || 1));
    const page_size = Math.max(10, Math.min(50, Number.parseInt(body.page_size, 10) || 25));
    const video_ids = Array.isArray(body.video_ids)
      ? body.video_ids
          .filter((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(id))
          .slice(0, 5000)
      : [];
    const channel_name =
      typeof body.channel_name === 'string' && body.channel_name.trim()
        ? body.channel_name.trim().slice(0, 120)
        : DEFAULT_CHANNEL;

    return {
      path: '/api/search',
      bucket: `search:${mode}`,
      timeoutMs: mode === 'ai' ? 55_000 : mode === 'smart' ? 30_000 : 20_000,
      payload: { query, mode, channel_name, video_ids, page, page_size },
    };
  }

  if (action === 'video-matches') {
    const video_id = typeof body.video_id === 'string' ? body.video_id.trim() : '';
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    if (!video_id || !/^[A-Za-z0-9_-]{6,20}$/.test(video_id) || !query) {
      return { error: 'ข้อมูล video_id หรือ query ไม่ถูกต้อง' };
    }
    const expanded_queries = Array.isArray(body.expanded_queries)
      ? body.expanded_queries.filter((s) => typeof s === 'string').slice(0, 20)
      : [];
    return {
      path: '/api/video-matches',
      bucket: 'video-matches',
      timeoutMs: 20_000,
      payload: { video_id, query, expanded_queries },
    };
  }

  if (action === 'video-transcript') {
    const video_id = typeof body.video_id === 'string' ? body.video_id.trim() : '';
    if (!video_id || !/^[A-Za-z0-9_-]{6,20}$/.test(video_id)) {
      return { error: 'รหัสวิดีโอไม่ถูกต้อง' };
    }
    return {
      path: '/api/video-transcript',
      bucket: 'video-transcript',
      timeoutMs: 20_000,
      payload: { video_id, allow_live_fetch: false },
    };
  }

  if (action === 'channel-videos') {
    const channel_name =
      typeof body.channel_name === 'string' && body.channel_name.trim()
        ? body.channel_name.trim().slice(0, 120)
        : DEFAULT_CHANNEL;
    const limit = Math.max(1, Math.min(10000, Number.parseInt(body.limit, 10) || 5000));
    return {
      path: '/api/channel-videos',
      bucket: 'channel-videos',
      timeoutMs: 25_000,
      payload: { channel_name, limit },
    };
  }

  return { error: 'action ไม่รองรับ' };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setCorsHeaders(req, res);
    return res.status(204).end();
  }

  const upstreamBase = getUpstreamBase();
  const action = String(req.query?.action || '').trim().toLowerCase();

  // Health probe: lets frontend know if YT_SEARCH_API_URL is configured
  if (req.method === 'GET' && action === 'health') {
    return sendJson(req, res, 200, {
      configured: Boolean(upstreamBase),
      defaultChannel: DEFAULT_CHANNEL,
    });
  }

  if (!upstreamBase) {
    return sendJson(req, res, 503, {
      error: 'ระบบค้นหาคำบรรยายยังไม่ได้ตั้งค่า YT_SEARCH_API_URL บนเซิร์ฟเวอร์',
      code: 'not_configured',
    });
  }

  const ip = getClientIp(req);
  const extraHeaders = {};
  if (process.env.YT_SEARCH_API_KEY) {
    extraHeaders['X-API-Key'] = process.env.YT_SEARCH_API_KEY;
  }

  // GET /api/yt-search?action=transcription-stats | action=channels | action=channel-videos
  if (
    req.method === 'GET' &&
    (action === 'transcription-stats' || action === 'channels' || action === 'channel-videos')
  ) {
    const rl = await checkRateLimitDistributed(ip, action);
    if (!rl.allowed) {
      return sendJson(
        req,
        res,
        429,
        { error: `ค้นหาถี่เกินไป กรุณารอ ${rl.resetInSec} วินาที`, retry_after: rl.resetInSec },
        { 'Retry-After': String(rl.resetInSec) }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), action === 'channel-videos' ? 25_000 : 15_000);
    try {
      let upstreamRes;
      if (action === 'channel-videos') {
        const built = buildUpstreamPayload('channel-videos', {
          channel_name: req.query?.channel || req.query?.channel_name || DEFAULT_CHANNEL,
          limit: req.query?.limit || 5000,
        });
        upstreamRes = await fetch(`${upstreamBase}${built.path}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...extraHeaders,
          },
          body: JSON.stringify(built.payload),
          signal: controller.signal,
        });
      } else {
        const upstreamPath = action === 'channels' ? '/api/channels' : '/api/transcription-stats';
        upstreamRes = await fetch(`${upstreamBase}${upstreamPath}`, {
          method: 'GET',
          headers: { Accept: 'application/json', ...extraHeaders },
          signal: controller.signal,
        });
      }
      const text = await upstreamRes.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: 'ข้อมูลจากเซิร์ฟเวอร์ค้นหาไม่ถูกต้อง' };
      }
      return sendJson(req, res, upstreamRes.status, data, {
        'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600',
      });
    } catch (err) {
      const isAbort = err?.name === 'AbortError';
      return sendJson(req, res, isAbort ? 504 : 502, {
        error: isAbort
          ? 'เชื่อมต่อเซิร์ฟเวอร์เกินเวลาที่กำหนด'
          : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ค้นหาคำบรรยายได้ชั่วคราว',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  if (req.method !== 'POST') {
    return sendJson(req, res, 405, { error: 'Method not allowed' });
  }

  const body = parseBody(req);
  const resolvedAction = action || String(body.action || '').trim().toLowerCase();
  if (!ALLOWED_POST_ACTIONS.has(resolvedAction)) {
    return sendJson(req, res, 400, { error: 'action ไม่รองรับ' });
  }

  const built = buildUpstreamPayload(resolvedAction, body);
  if (built.error) {
    return sendJson(req, res, 400, { error: built.error });
  }

  const rl = await checkRateLimitDistributed(ip, built.bucket);
  if (!rl.allowed) {
    const modeLabel =
      built.bucket === 'search:ai'
        ? 'โหมด AI'
        : built.bucket === 'search:smart'
          ? 'โหมดอัจฉริยะ'
          : 'การค้นหา';
    return sendJson(
      req,
      res,
      429,
      {
        error: `ใช้งาน${modeLabel}ถี่เกินกำหนด กรุณารออีก ${rl.resetInSec} วินาทีแล้วลองใหม่`,
        retry_after: rl.resetInSec,
      },
      { 'Retry-After': String(rl.resetInSec) }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), built.timeoutMs);

  try {
    const upstreamRes = await fetch(`${upstreamBase}${built.path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...extraHeaders,
      },
      body: JSON.stringify(built.payload),
      signal: controller.signal,
    });

    const text = await upstreamRes.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: 'ไม่สามารถอ่านผลลัพธ์จากเซิร์ฟเวอร์ค้นหาได้' };
    }

    const cacheHeaders =
      resolvedAction === 'channel-videos'
        ? { 'Cache-Control': 'public, max-age=300, s-maxage=900' }
        : { 'Cache-Control': 'no-store' };

    return sendJson(req, res, upstreamRes.status, data, cacheHeaders);
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return sendJson(req, res, isAbort ? 504 : 502, {
      error: isAbort
        ? 'การค้นหาใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้งหรือลองเปลี่ยนโหมดค้นหา'
        : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ค้นหาคำบรรยายได้ชั่วคราว',
    });
  } finally {
    clearTimeout(timer);
  }
}

// Exported for unit testing
export { buildUpstreamPayload, checkRateLimit };
