// Client helper for Talib Club's /api/yt-search proxy.
// Works seamlessly on web (same-origin) and Capacitor mobile builds.

export const DEFAULT_YT_CHANNEL = "all"

export const FALLBACK_YT_CHANNELS = [
  { handle: "@AssabiqoonPublisher", name: "สำนักพิมพ์อัซซาบิกูน" },
  { handle: "@MuslimsFriendFoundation", name: "มูลนิธิเพื่อนมุสลิม" },
]

function getProxyBase() {
  if (typeof window !== "undefined") {
    const protocol = window.location?.protocol || ""
    if (protocol === "capacitor:" || protocol === "file:") {
      return (import.meta.env.VITE_API_ORIGIN || "https://talibclub.org").replace(/\/+$/, "")
    }
  }
  return ""
}

async function requestProxy(action, { method = "POST", body, params, signal } = {}) {
  const base = getProxyBase()
  const qs = new URLSearchParams({ action })
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v))
    }
  }
  const url = `${base}/api/yt-search?${qs.toString()}`

  const res = await fetch(url, {
    method,
    headers: method === "POST" ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
    body: method === "POST" ? JSON.stringify(body || {}) : undefined,
    signal,
  })

  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    const err = new Error(data?.error || `เกิดข้อผิดพลาด (${res.status})`)
    err.status = res.status
    err.code = data?.code || null
    err.retryAfter = data?.retry_after || null
    throw err
  }

  return data
}

export function checkYtSearchHealth(signal) {
  return requestProxy("health", { method: "GET", signal })
}

export function fetchTranscriptionStats(signal) {
  return requestProxy("transcription-stats", { method: "GET", signal })
}

export function fetchChannels(signal) {
  return requestProxy("channels", { method: "GET", signal })
}

const CHANNEL_VIDEOS_MEM_CACHE = new Map() // key -> { ts, data }
const CHANNEL_VIDEOS_TTL_MS = 10 * 60 * 1000

export async function fetchChannelVideos(channelName = DEFAULT_YT_CHANNEL, limit = 5000, signal) {
  const cacheKey = `${channelName}:${limit}`
  const cached = CHANNEL_VIDEOS_MEM_CACHE.get(cacheKey)
  if (cached && Date.now() - cached.ts < CHANNEL_VIDEOS_TTL_MS) {
    return cached.data
  }
  // Use GET so Vercel Edge CDN & browser cache serve the video catalog in <100ms
  const data = await requestProxy("channel-videos", {
    method: "GET",
    params: { channel: channelName, limit },
    signal,
  })
  CHANNEL_VIDEOS_MEM_CACHE.set(cacheKey, { ts: Date.now(), data })
  return data
}

export function searchTranscripts({
  query,
  mode = "exact",
  channelName = DEFAULT_YT_CHANNEL,
  videoIds = [],
  page = 1,
  pageSize = 20,
  signal,
}) {
  return requestProxy("search", {
    method: "POST",
    body: {
      query,
      mode,
      channel_name: channelName,
      video_ids: videoIds,
      page,
      page_size: pageSize,
    },
    signal,
  })
}

export function fetchVideoMatches({ videoId, query, expandedQueries = [], signal }) {
  return requestProxy("video-matches", {
    method: "POST",
    body: {
      video_id: videoId,
      query,
      expanded_queries: expandedQueries,
    },
    signal,
  })
}

export function fetchVideoTranscript(videoId, signal) {
  return requestProxy("video-transcript", {
    method: "POST",
    body: { video_id: videoId },
    signal,
  })
}

export function formatSeconds(seconds) {
  const secs = Math.max(0, Math.floor(Number(seconds) || 0))
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

export function getYouTubeWatchUrl(videoId, startSeconds = 0) {
  const sec = Math.max(0, Math.floor(Number(startSeconds) || 0))
  return sec > 0
    ? `https://youtu.be/${encodeURIComponent(videoId)}?t=${sec}`
    : `https://youtu.be/${encodeURIComponent(videoId)}`
}

export function getYouTubeEmbedUrl(videoId, startSeconds = 0) {
  const sec = Math.max(0, Math.floor(Number(startSeconds) || 0))
  const params = new URLSearchParams({
    start: String(sec),
    autoplay: "1",
    rel: "0",
    modestbranding: "1",
  })
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`
}

export function getMatchBadgeInfo(matchType) {
  switch (String(matchType || "").toLowerCase()) {
    case "exact":
      return { label: "ตรงคำ", tone: "exact" }
    case "partial":
      return { label: "ใกล้เคียง", tone: "partial" }
    case "semantic":
      return { label: "ความหมาย", tone: "semantic" }
    case "fuzzy":
    case "fts":
      return { label: "คำใกล้เคียง", tone: "fuzzy" }
    default:
      return { label: "ตรงบริบท", tone: "semantic" }
  }
}

export function splitHighlightParts(text, terms = []) {
  const source = String(text || "")
  const cleaned = [...new Set(
    (terms || [])
      .map((t) => String(t || "").trim())
      .filter((t) => t.length >= 2)
  )]
    .sort((a, b) => b.length - a.length)
    .slice(0, 12)

  if (!source || cleaned.length === 0) return [{ text: source, match: false }]

  const escaped = cleaned.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  const regex = new RegExp(`(${escaped.join("|")})`, "gi")
  const parts = source.split(regex)
  if (parts.length <= 1) return [{ text: source, match: false }]

  const lowerSet = new Set(cleaned.map((t) => t.toLowerCase()))
  return parts
    .filter((p) => p !== "")
    .map((part) => ({
      text: part,
      match: lowerSet.has(part.toLowerCase()),
    }))
}

const VALID_RESULT_TYPES = new Set(["title", "transcript", "both"])
const VALID_SEARCH_MODES = new Set(["exact", "smart", "ai"])

export function getItemResultType(item) {
  const raw = String(item?.result_type || "").toLowerCase()
  if (VALID_RESULT_TYPES.has(raw)) return raw
  const hasMatches = Array.isArray(item?.matches) && item.matches.length > 0
  if (item?.title_matched && hasMatches) return "both"
  if (item?.title_matched && !hasMatches) return "title"
  return "transcript"
}

export function computeResultCounts(items = [], apiCounts = null) {
  if (
    apiCounts &&
    typeof apiCounts === "object" &&
    typeof apiCounts.all === "number" &&
    typeof apiCounts.title === "number" &&
    typeof apiCounts.transcript === "number"
  ) {
    return {
      all: apiCounts.all,
      title: apiCounts.title,
      transcript: apiCounts.transcript,
    }
  }
  let title = 0
  let transcript = 0
  for (const item of items) {
    const t = getItemResultType(item)
    if (t === "title" || t === "both") title += 1
    if (t === "transcript" || t === "both") transcript += 1
  }
  return { all: items.length, title, transcript }
}

export function resolveSuggestedMode({ currentMode, suggestedMode, suggestedReason }) {
  const normalized = String(suggestedMode || "").toLowerCase()
  if (VALID_SEARCH_MODES.has(normalized) && normalized !== currentMode) {
    return {
      mode: normalized,
      reason: typeof suggestedReason === "string" && suggestedReason.trim() ? suggestedReason.trim() : null,
    }
  }
  if (currentMode === "exact") return { mode: "smart", reason: null }
  if (currentMode === "smart") return { mode: "ai", reason: null }
  return { mode: null, reason: null }
}
