import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import toast from "react-hot-toast"
import {
  DEFAULT_YT_CHANNEL,
  FALLBACK_YT_CHANNELS,
  checkYtSearchHealth,
  computeResultCounts,
  fetchChannelVideos,
  fetchChannels,
  fetchTranscriptionStats,
  fetchVideoMatches,
  fetchVideoTranscript,
  formatSeconds,
  getItemResultType,
  getYouTubeWatchUrl,
  resolveSuggestedMode,
  searchTranscripts,
  splitHighlightParts,
} from "./ytSearchApi.js"
import { useYtBookmarks } from "./useYtBookmarks.js"
import YtPlayerModal from "./YtPlayerModal.jsx"
import YtTranscriptModal from "./YtTranscriptModal.jsx"
import "./YouTubeTranscriptSearch.css"

const SEARCH_MODES = [
  {
    id: "exact",
    label: "จำคำพูดได้",
    icon: "ti-quote",
    placeholder: "พิมพ์คำที่ได้ยินในคลิป เช่น ซุนนะฮ์, อาบน้ำละหมาด, السنة...",
    examples: ["ซุนนะฮ์", "ดุอาอ์", "การอาบน้ำละหมาด", "วันกิยามะฮ์", "อะกีดะฮ์"],
  },
  {
    id: "smart",
    label: "จำหัวข้อได้",
    icon: "ti-sparkles",
    placeholder: "พิมพ์หัวข้อหรือเรื่องที่พูด เช่น มารยาทการแสวงหาความรู้, วิธีขอดุอาอ์...",
    examples: ["มารยาทการแสวงหาความรู้", "วิธีขอดุอาอ์ให้ถูกตอบรับ", "การเลี้ยงลูกตามแนวทางอิสลาม", "ความอดทนต่อบททดสอบ"],
  },
  {
    id: "ai",
    label: "จำได้คร่าวๆ (AI)",
    icon: "ti-brain",
    placeholder: "เล่าสิ่งที่จำได้ เช่น คลิปที่อาจารย์พูดเรื่องคนเป็นหนี้แล้วเสียชีวิต...",
    examples: [
      "คลิปที่อาจารย์พูดเรื่องคนเป็นหนี้แล้วเสียชีวิต",
      "อาจารย์พูดเรื่องการเลือกคู่ครอง",
      "เรื่องคนทำความดีแต่ไม่มีความบริสุทธิ์ใจ",
    ],
  },
]

const HISTORY_PREFIX = "talib_yt_search_history_v2:"
const MAX_HISTORY = 6

function getHistoryKey(uid) {
  return `${HISTORY_PREFIX}${uid || "guest"}`
}

function readHistory(uid) {
  try {
    const raw = window.localStorage.getItem(getHistoryKey(uid))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : []
  } catch {
    return []
  }
}

export default function YouTubeTranscriptSearch({
  authState,
  initialQuery = "",
  initialMode = "exact",
  initialChannel = DEFAULT_YT_CHANNEL,
  onSyncUrl,
}) {
  const validInitialMode = SEARCH_MODES.some((m) => m.id === initialMode) ? initialMode : "exact"

  const [query, setQuery] = useState(initialQuery)
  const [mode, setMode] = useState(validInitialMode)
  const [channels, setChannels] = useState(FALLBACK_YT_CHANNELS)
  const [selectedChannel, setSelectedChannel] = useState(initialChannel || DEFAULT_YT_CHANNEL)
  const [subView, setSubView] = useState("search") // "search" | "bookmarks"

  // Server health & stats
  const [apiConfigured, setApiConfigured] = useState(true)
  const [stats, setStats] = useState(null)

  // Search state
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState(null)
  const [results, setResults] = useState([])
  const [totalVideos, setTotalVideos] = useState(0)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [aiHint, setAiHint] = useState("")
  const [expandedQueries, setExpandedQueries] = useState([])
  const [resultCounts, setResultCounts] = useState(null)
  const [resultFilter, setResultFilter] = useState("all") // "all" | "title" | "transcript"
  const [suggestedMode, setSuggestedMode] = useState(null)
  const [suggestedReason, setSuggestedReason] = useState(null)
  const [lastSearchedQuery, setLastSearchedQuery] = useState("")
  const [lastSearchedMode, setLastSearchedMode] = useState(validInitialMode)
  const [loadingMatchesMap, setLoadingMatchesMap] = useState({})
  const [expandedClipsMap, setExpandedClipsMap] = useState({})

  const uid = authState?.user?.uid || null

  // History (strictly scoped per user uid or guest)
  const [history, setHistory] = useState(() => readHistory(uid))

  useEffect(() => {
    setHistory(readHistory(uid))
  }, [uid])

  // Video filter within default channel
  const [filterOpen, setFilterOpen] = useState(false)
  const [channelVideos, setChannelVideos] = useState([])
  const [channelVideosLoading, setChannelVideosLoading] = useState(false)
  const [channelVideosError, setChannelVideosError] = useState(null)
  const [videoFilterQuery, setVideoFilterQuery] = useState("")
  const [selectedVideoIds, setSelectedVideoIds] = useState([])

  // Embedded Player Modal
  const [playerState, setPlayerState] = useState(null)

  // Full Transcript Modal
  const [transcriptModal, setTranscriptModal] = useState({
    open: false,
    videoId: "",
    title: "",
    highlightStart: null,
    lines: [],
    loading: false,
    error: null,
  })
  const transcriptCacheRef = useRef({})
  const searchAbortRef = useRef(null)
  const autoRanInitialRef = useRef(false)

  const { bookmarks, isBookmarked, toggleBookmark, removeBookmark, isCloudSynced } = useYtBookmarks(authState)

  const activeModeObj = useMemo(
    () => SEARCH_MODES.find((m) => m.id === mode) || SEARCH_MODES[0],
    [mode]
  )

  useEffect(() => {
    const controller = new AbortController()
    checkYtSearchHealth(controller.signal)
      .then((info) => {
        const ok = Boolean(info?.configured)
        setApiConfigured(ok)
        if (ok) {
          fetchTranscriptionStats(controller.signal)
            .then((s) => setStats(s))
            .catch(() => {})
          fetchChannels(controller.signal)
            .then((res) => {
              const list = Array.isArray(res?.channels) ? res.channels.filter((c) => c?.handle && c?.name) : []
              if (list.length > 0) setChannels(list)
            })
            .catch(() => {})
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  // Reset cached video list when channel changes so the video filter panel matches the active channel
  useEffect(() => {
    setChannelVideos([])
    setSelectedVideoIds([])
  }, [selectedChannel])

  useEffect(() => {
    if (!filterOpen || channelVideos.length > 0 || channelVideosLoading || !apiConfigured) return
    const controller = new AbortController()
    setChannelVideosLoading(true)
    setChannelVideosError(null)
    fetchChannelVideos(selectedChannel, 5000, controller.signal)
      .then((data) => {
        const list = Array.isArray(data?.videos) ? data.videos : []
        setChannelVideos(list)
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          setChannelVideosError(err?.message || "ไม่สามารถโหลดรายการคลิปได้")
        }
      })
      .finally(() => setChannelVideosLoading(false))
    return () => controller.abort()
  }, [filterOpen, channelVideos.length, channelVideosLoading, apiConfigured, selectedChannel])

  const pushHistory = useCallback((term) => {
    const cleaned = String(term || "").trim()
    if (!cleaned) return
    setHistory((prev) => {
      const next = [cleaned, ...prev.filter((h) => h.toLowerCase() !== cleaned.toLowerCase())].slice(0, MAX_HISTORY)
      try {
        window.localStorage.setItem(getHistoryKey(uid), JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [uid])

  const clearHistory = () => {
    setHistory([])
    try {
      window.localStorage.removeItem(getHistoryKey(uid))
    } catch {
      // ignore
    }
  }

  const runSearch = useCallback(
    async ({ overrideQuery, overrideMode, overrideChannel, nextPage = 1, append = false } = {}) => {
      const q = String(overrideQuery !== undefined ? overrideQuery : query).trim()
      const m = overrideMode || mode
      const ch = overrideChannel !== undefined ? overrideChannel : selectedChannel
      if (!q) {
        toast.error("กรุณาพิมพ์คำที่ต้องการค้นหา")
        return
      }

      if (searchAbortRef.current) {
        searchAbortRef.current.abort()
      }
      const controller = new AbortController()
      searchAbortRef.current = controller

      setSubView("search")
      setFilterOpen(false)
      setError(null)
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
        setHasSearched(true)
        setExpandedClipsMap({})
        setResultFilter("all")
        setResultCounts(null)
        setSuggestedMode(null)
        setSuggestedReason(null)
        setLastSearchedQuery(q)
        setLastSearchedMode(m)
        pushHistory(q)
        onSyncUrl?.({ q, mode: m, channel: ch })
      }

      try {
        const data = await searchTranscripts({
          query: q,
          mode: m,
          channelName: ch,
          videoIds: overrideChannel !== undefined && overrideChannel !== selectedChannel ? [] : selectedVideoIds,
          page: nextPage,
          pageSize: 20,
          signal: controller.signal,
        })

        const incoming = Array.isArray(data?.results) ? data.results : []
        if (append) {
          setResults((prev) => {
            const seen = new Set(prev.map((r) => r.video_id))
            const deduped = incoming.filter((r) => !seen.has(r.video_id))
            return [...prev, ...deduped]
          })
        } else {
          setResults(incoming)
          setAiHint(data?.ai_hint || "")
          setExpandedQueries(Array.isArray(data?.expanded_queries) ? data.expanded_queries : [])
          setResultCounts(data?.result_counts || null)
          setSuggestedMode(data?.suggested_mode || null)
          setSuggestedReason(data?.suggested_reason || null)
        }
        setTotalVideos(Number(data?.total_videos ?? incoming.length))
        setPage(Number(data?.page ?? nextPage))
        setHasMore(Boolean(data?.has_more))
      } catch (err) {
        if (err?.name === "AbortError") return
        if (err?.code === "not_configured") {
          setApiConfigured(false)
        }
        setError(err?.message || "ไม่สามารถค้นหาได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง")
        if (!append) {
          setResults([])
          setTotalVideos(0)
          setHasMore(false)
        }
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [query, mode, selectedChannel, selectedVideoIds, pushHistory, onSyncUrl]
  )

  useEffect(() => {
    if (initialQuery && !autoRanInitialRef.current) {
      autoRanInitialRef.current = true
      runSearch({ overrideQuery: initialQuery, overrideMode: validInitialMode, overrideChannel: initialChannel || DEFAULT_YT_CHANNEL })
    }
  }, [initialQuery, validInitialMode, initialChannel, runSearch])

  const handleResetSearch = () => {
    setQuery("")
    setHasSearched(false)
    setResults([])
    setError(null)
    setAiHint("")
    setExpandedQueries([])
    setResultCounts(null)
    setResultFilter("all")
    setSuggestedMode(null)
    setSuggestedReason(null)
    setLastSearchedQuery("")
    onSyncUrl?.({ q: "", mode, channel: selectedChannel })
  }

  const handleLoadAllClipMatches = async (resultItem) => {
    const vid = resultItem.video_id
    if (loadingMatchesMap[vid]) return
    setLoadingMatchesMap((prev) => ({ ...prev, [vid]: true }))
    try {
      const data = await fetchVideoMatches({
        videoId: vid,
        query: lastSearchedQuery || query,
        expandedQueries,
      })
      const fullMatches = Array.isArray(data?.matches) ? data.matches : []
      if (fullMatches.length > 0) {
        setResults((prev) =>
          prev.map((r) =>
            r.video_id === vid
              ? { ...r, matches: fullMatches, match_count: Math.max(r.match_count || 0, fullMatches.length) }
              : r
          )
        )
        setExpandedClipsMap((prev) => ({ ...prev, [vid]: true }))
      } else {
        toast("ไม่พบช่วงเวลาเพิ่มเติมในคลิปนี้")
      }
    } catch (err) {
      toast.error(err?.message || "ไม่สามารถโหลดช่วงเวลาเพิ่มเติมได้")
    } finally {
      setLoadingMatchesMap((prev) => ({ ...prev, [vid]: false }))
    }
  }

  const handleOpenTranscript = async ({ videoId, title, start = null }) => {
    setPlayerState(null)
    const cached = transcriptCacheRef.current[videoId]
    if (cached) {
      setTranscriptModal({
        open: true,
        videoId,
        title,
        highlightStart: start,
        lines: cached,
        loading: false,
        error: null,
      })
      return
    }

    setTranscriptModal({
      open: true,
      videoId,
      title,
      highlightStart: start,
      lines: [],
      loading: true,
      error: null,
    })

    try {
      const data = await fetchVideoTranscript(videoId)
      const lines = Array.isArray(data?.transcript) ? data.transcript : []
      transcriptCacheRef.current[videoId] = lines
      setTranscriptModal((prev) =>
        prev.videoId === videoId ? { ...prev, lines, loading: false, error: null } : prev
      )
    } catch (err) {
      setTranscriptModal((prev) =>
        prev.videoId === videoId
          ? { ...prev, loading: false, error: err?.message || "ไม่พบสคริปต์ฉบับเต็มของคลิปนี้" }
          : prev
      )
    }
  }

  const handleOpenPlayer = ({ videoId, title, start, timestamp, text, matches = [] }) => {
    setTranscriptModal((prev) => (prev.open ? { ...prev, open: false } : prev))
    setPlayerState({
      videoId,
      title: title || "วิดีโอการบรรยาย",
      start: Math.max(0, Math.floor(Number(start) || 0)),
      timestamp: timestamp || formatSeconds(start),
      text: text || "",
      matches,
    })
  }

  const copyMatchLink = (videoId, title, match) => {
    const ts = match.timestamp || formatSeconds(match.start)
    const link = getYouTubeWatchUrl(videoId, match.start)
    const payload = `“${match.text}”\n— ${title || "วิดีโอการบรรยาย"} (${ts})\n${link}`
    navigator.clipboard?.writeText(payload).then(
      () => toast.success("คัดลอกข้อความและลิงก์แล้ว"),
      () => toast.error("ไม่สามารถคัดลอกได้")
    )
  }

  const filteredChannelVideos = useMemo(() => {
    const q = videoFilterQuery.trim().toLowerCase()
    if (!q) return channelVideos.slice(0, 120)
    return channelVideos.filter((v) => String(v.title || "").toLowerCase().includes(q)).slice(0, 120)
  }, [channelVideos, videoFilterQuery])

  const selectedSet = useMemo(() => new Set(selectedVideoIds), [selectedVideoIds])

  const toggleVideoFilterId = (vid) => {
    setSelectedVideoIds((prev) => (prev.includes(vid) ? prev.filter((id) => id !== vid) : [...prev, vid]))
  }

  const highlightTerms = useMemo(
    () => [lastSearchedQuery, ...expandedQueries].filter(Boolean),
    [lastSearchedQuery, expandedQueries]
  )

  const effectiveCounts = useMemo(
    () => computeResultCounts(results, resultCounts),
    [results, resultCounts]
  )

  const resolvedSuggestion = useMemo(
    () =>
      resolveSuggestedMode({
        currentMode: lastSearchedMode,
        suggestedMode,
        suggestedReason,
      }),
    [lastSearchedMode, suggestedMode, suggestedReason]
  )

  const suggestedModeObj = useMemo(
    () => (resolvedSuggestion.mode ? SEARCH_MODES.find((m) => m.id === resolvedSuggestion.mode) || null : null),
    [resolvedSuggestion.mode]
  )

  const filteredResults = useMemo(() => {
    if (resultFilter === "title") {
      return results.filter((item) => {
        const t = getItemResultType(item)
        return t === "title" || t === "both"
      })
    }
    if (resultFilter === "transcript") {
      return results.filter((item) => {
        const t = getItemResultType(item)
        return t === "transcript" || t === "both"
      })
    }
    return results
  }, [results, resultFilter])

  const groupedAllResults = useMemo(() => {
    if (resultFilter !== "all") return null
    const titleOnly = []
    const withTranscript = []
    for (const item of results) {
      const t = getItemResultType(item)
      const hasMatches = Array.isArray(item.matches) && item.matches.length > 0
      if (t === "title" || !hasMatches) {
        titleOnly.push(item)
      } else {
        withTranscript.push(item)
      }
    }
    if (titleOnly.length > 0 && withTranscript.length > 0) {
      return { titleOnly, withTranscript }
    }
    return null
  }, [results, resultFilter])

  const channelNameByHandle = useMemo(() => {
    const map = {}
    for (const ch of channels) {
      if (ch?.handle) map[ch.handle] = ch.name || ch.handle
    }
    return map
  }, [channels])

  const activeChannelObj = useMemo(
    () => (selectedChannel === "all" ? null : channels.find((c) => c.handle === selectedChannel) || null),
    [channels, selectedChannel]
  )

  const handleSelectChannel = (chHandle) => {
    if (chHandle === selectedChannel) return
    setSelectedChannel(chHandle)
    if (hasSearched && (lastSearchedQuery || query.trim())) {
      runSearch({
        overrideQuery: query.trim() || lastSearchedQuery,
        overrideMode: mode,
        overrideChannel: chHandle,
      })
    } else {
      onSyncUrl?.({ q: "", mode, channel: chHandle })
    }
  }

  const renderResultCard = (item) => {
    const thumb = item.thumbnail || `https://img.youtube.com/vi/${item.video_id}/mqdefault.jpg`
    const matches = Array.isArray(item.matches) ? item.matches : []
    const firstMatch = matches[0]
    const itemType = getItemResultType(item)
    const isTitleMatched = itemType === "title" || itemType === "both"
    const totalClipMatches = Number(item.match_count || matches.length)
    const canExpandMore = totalClipMatches > matches.length && !expandedClipsMap[item.video_id]
    const itemChannelLabel =
      item.channel_name || (item.channel_handle ? channelNameByHandle[item.channel_handle] || item.channel_handle : "")

    return (
      <article key={item.video_id} className="yts-result-item">
        <div className="yts-result-head">
          <button
            type="button"
            className="yts-thumb-btn"
            onClick={() =>
              handleOpenPlayer({
                videoId: item.video_id,
                title: item.title,
                start: firstMatch?.start || 0,
                timestamp: firstMatch?.timestamp,
                text: firstMatch?.text,
                matches,
              })
            }
            aria-label={`เล่นวิดีโอ ${item.title || item.video_id}`}
          >
            <img src={thumb} alt={item.title || "ภาพปกคลิป"} loading="lazy" />
            <span className="yts-thumb-play">
              <i className="ti ti-player-play-filled" />
            </span>
          </button>

          <div className="yts-result-info">
            <h3
              className="yts-result-title"
              onClick={() =>
                handleOpenPlayer({
                  videoId: item.video_id,
                  title: item.title,
                  start: firstMatch?.start || 0,
                  timestamp: firstMatch?.timestamp,
                  text: firstMatch?.text,
                  matches,
                })
              }
            >
              {item.title || `วิดีโอ (${item.video_id})`}
            </h3>

            <div className="yts-inline-meta">
              {itemChannelLabel && (
                <span className="yts-channel-tag">
                  <i className="ti ti-brand-youtube" /> {itemChannelLabel}
                </span>
              )}
              {isTitleMatched && <span className="yts-title-tag">ตรงชื่อคลิป</span>}
              {matches.length > 0 && (
                <>
                  {(itemChannelLabel || isTitleMatched) && <span className="yts-dot">·</span>}
                  <span>{totalClipMatches} ช่วงเวลา</span>
                </>
              )}
              {(itemChannelLabel || isTitleMatched || matches.length > 0) && <span className="yts-dot">·</span>}
              <button
                type="button"
                className="yts-inline-link"
                onClick={() =>
                  handleOpenTranscript({
                    videoId: item.video_id,
                    title: item.title,
                    start: firstMatch?.start ?? null,
                  })
                }
              >
                สคริปต์เต็ม
              </button>
              <span className="yts-dot">·</span>
              <a
                href={getYouTubeWatchUrl(item.video_id, firstMatch?.start || 0)}
                target="_blank"
                rel="noopener noreferrer"
                className="yts-inline-link"
              >
                YouTube
              </a>
            </div>

            {item.ai_reason && <p className="yts-ai-reason">{item.ai_reason}</p>}
          </div>
        </div>

        {matches.length > 0 && (
          <div className="yts-matches-list">
            {matches.map((m, idx) => {
              const startSec = Math.max(0, Math.floor(Number(m.start) || 0))
              const ts = m.timestamp || formatSeconds(startSec)
              const saved = isBookmarked(item.video_id, startSec)
              const parts = splitHighlightParts(m.text, highlightTerms)

              return (
                <div key={`${startSec}-${idx}`} className="yts-match-row">
                  <button
                    type="button"
                    className="yts-time-pill clickable"
                    onClick={() =>
                      handleOpenPlayer({
                        videoId: item.video_id,
                        title: item.title,
                        start: startSec,
                        timestamp: ts,
                        text: m.text,
                        matches,
                      })
                    }
                    title="กดเพื่อเล่นคลิปตรงวินาทีนี้"
                  >
                    <i className="ti ti-player-play" /> {ts}
                  </button>

                  <div
                    className="yts-match-text"
                    onClick={() =>
                      handleOpenPlayer({
                        videoId: item.video_id,
                        title: item.title,
                        start: startSec,
                        timestamp: ts,
                        text: m.text,
                        matches,
                      })
                    }
                  >
                    {parts.map((p, i) =>
                      p.match ? (
                        <mark key={i} className="yts-mark">
                          {p.text}
                        </mark>
                      ) : (
                        <span key={i}>{p.text}</span>
                      )
                    )}
                  </div>

                  <div className="yts-line-actions">
                    <button
                      type="button"
                      className={`yts-mini-icon-btn ${saved ? "saved" : ""}`}
                      onClick={() =>
                        toggleBookmark({
                          videoId: item.video_id,
                          videoTitle: item.title,
                          text: m.text,
                          start: startSec,
                          timestamp: ts,
                        })
                      }
                      title={saved ? "ลบออกจากบุ๊กมาร์ก" : "บันทึกช่วงเวลานี้"}
                      aria-label="บันทึกช่วงเวลา"
                    >
                      <i className={`ti ${saved ? "ti-bookmark-filled" : "ti-bookmark"}`} />
                    </button>
                    <button
                      type="button"
                      className="yts-mini-icon-btn"
                      onClick={() => copyMatchLink(item.video_id, item.title, m)}
                      title="คัดลอกข้อความและลิงก์"
                      aria-label="คัดลอก"
                    >
                      <i className="ti ti-copy" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {canExpandMore && (
          <button
            type="button"
            className="yts-expand-link"
            disabled={loadingMatchesMap[item.video_id]}
            onClick={() => handleLoadAllClipMatches(item)}
          >
            {loadingMatchesMap[item.video_id] ? (
              <>
                <i className="ti ti-loader-2 spin" /> กำลังโหลด...
              </>
            ) : (
              <>
                ดูอีก {totalClipMatches - matches.length} ช่วงเวลา <i className="ti ti-chevron-down" />
              </>
            )}
          </button>
        )}
      </article>
    )
  }

  const isIdle = !hasSearched && !loading && subView === "search"

  return (
    <div className={`yts-root ${isIdle ? "is-idle" : ""}`}>
      {/* Clean, serene multi-channel header */}
      <header className="yts-header">
        <h1>ค้นคำพูดในคลิปบรรยาย</h1>
        <p>
          {activeChannelObj ? (
            <>
              ค้นหาเนื้อหาการบรรยายลึกถึงระดับวินาทีจากช่อง{" "}
              <a
                href={`https://www.youtube.com/${activeChannelObj.handle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="yts-channel-link"
              >
                {activeChannelObj.name} <i className="ti ti-arrow-up-right" />
              </a>
            </>
          ) : (
            <>
              ค้นหาเนื้อหาการบรรยายลึกถึงระดับวินาทีจาก
              {stats?.transcribed_count ? ` ${Number(stats.transcribed_count).toLocaleString()} คลิป ` : " "}
              รวม {channels.length} ช่อง (
              {channels.map((ch, idx) => (
                <span key={ch.handle}>
                  {idx > 0 && " · "}
                  <a
                    href={`https://www.youtube.com/${ch.handle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="yts-channel-link"
                  >
                    {ch.name}
                  </a>
                </span>
              ))}
              )
            </>
          )}
        </p>

        {/* Channel Filter Selector */}
        {channels.length > 1 && (
          <div className="yts-channel-bar" role="radiogroup" aria-label="เลือกช่อง YouTube">
            <button
              type="button"
              role="radio"
              aria-checked={selectedChannel === "all"}
              className={`yts-channel-pill ${selectedChannel === "all" ? "active" : ""}`}
              onClick={() => handleSelectChannel("all")}
            >
              ทุกช่อง
            </button>
            {channels.map((ch) => (
              <button
                key={ch.handle}
                type="button"
                role="radio"
                aria-checked={selectedChannel === ch.handle}
                className={`yts-channel-pill ${selectedChannel === ch.handle ? "active" : ""}`}
                onClick={() => handleSelectChannel(ch.handle)}
              >
                {ch.name}
              </button>
            ))}
          </div>
        )}
      </header>

      {!apiConfigured && (
        <div className="yts-notice-banner">
          <i className="ti ti-plug-connected-x" />
          <div>
            <strong>ยังไม่ได้เชื่อมต่อปลายทาง API ค้นหาคำบรรยาย</strong>
            <p>
              กรุณาตั้งค่า <code>YT_SEARCH_API_URL</code> ใน <code>.env</code> หรือ Vercel Settings
            </p>
          </div>
        </div>
      )}

      {/* Mode Selector ABOVE the Search Bar so users pick intent before typing */}
      <div className="yts-nav-strip">
        <div className="yts-mode-group">
          <span className="yts-mode-prompt">จำได้แบบไหน:</span>
          <div className="yts-mode-tabs" role="tablist" aria-label="เลือกวิธีค้นหา">
            {SEARCH_MODES.map((m) => {
              const active = subView === "search" && mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`yts-mode-tab ${active ? "active" : ""}`}
                  onClick={() => {
                    setSubView("search")
                    setMode(m.id)
                    if (hasSearched && (lastSearchedQuery || query.trim())) {
                      runSearch({ overrideQuery: query.trim() || lastSearchedQuery, overrideMode: m.id })
                    }
                  }}
                >
                  <i className={`ti ${m.icon}`} />
                  <span>{m.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <button
          type="button"
          className={`yts-bookmark-link ${subView === "bookmarks" ? "active" : ""}`}
          onClick={() => setSubView((v) => (v === "bookmarks" ? "search" : "bookmarks"))}
        >
          <i className={`ti ${subView === "bookmarks" ? "ti-bookmark-filled" : "ti-bookmark"}`} />
          <span>บุ๊กมาร์ก{bookmarks.length > 0 ? ` (${bookmarks.length})` : ""}</span>
        </button>
      </div>

      {/* Single Clean Search Bar */}
      {subView === "search" && (
        <form
          className="yts-search-bar"
          onSubmit={(e) => {
            e.preventDefault()
            runSearch()
          }}
        >
          <i className={`ti ${activeModeObj.icon} yts-bar-icon`} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={activeModeObj.placeholder}
            className="yts-bar-input"
            aria-label="คำค้นหาในคำบรรยายวิดีโอ"
          />
          {query && (
            <button
              type="button"
              className="yts-bar-clear"
              onClick={handleResetSearch}
              aria-label="ล้างคำค้นหา"
            >
              <i className="ti ti-x" />
            </button>
          )}
          <button
            type="button"
            className={`yts-bar-filter ${filterOpen || selectedVideoIds.length > 0 ? "active" : ""}`}
            onClick={() => setFilterOpen((v) => !v)}
            title="กรองเลือกเฉพาะบางคลิป"
            aria-label="กรองคลิป"
          >
            <i className="ti ti-adjustments-horizontal" />
            {selectedVideoIds.length > 0 && (
              <span className="yts-filter-dot">{selectedVideoIds.length}</span>
            )}
          </button>
          <button type="submit" className="yts-bar-submit" disabled={loading}>
            {loading ? <i className="ti ti-loader-2 spin" /> : "ค้นหา"}
          </button>
        </form>
      )}

      {/* Expandable Video Filter Panel */}
      {filterOpen && subView === "search" && (
        <div className="yts-filter-panel">
          <div className="yts-filter-panel-head">
            <span>
              <strong>กรองเฉพาะคลิปที่ต้องการ</strong>
              {selectedVideoIds.length > 0 && ` · เลือกไว้ ${selectedVideoIds.length} คลิป`}
            </span>
            {selectedVideoIds.length > 0 && (
              <button
                type="button"
                className="yts-quiet-btn"
                onClick={() => setSelectedVideoIds([])}
              >
                ล้างที่เลือก
              </button>
            )}
          </div>

          <div className="yts-inline-search">
            <i className="ti ti-search" />
            <input
              value={videoFilterQuery}
              onChange={(e) => setVideoFilterQuery(e.target.value)}
              placeholder="พิมพ์ชื่อคลิปเพื่อกรอง..."
            />
          </div>

          {channelVideosLoading ? (
            <div className="yts-center-state compact">
              <i className="ti ti-loader-2 spin" /> กำลังโหลดรายการคลิป...
            </div>
          ) : channelVideosError ? (
            <div className="yts-center-state compact error">{channelVideosError}</div>
          ) : (
            <div className="yts-video-checklist">
              {filteredChannelVideos.map((v) => {
                const checked = selectedSet.has(v.id)
                return (
                  <label key={v.id} className={`yts-video-check-item ${checked ? "checked" : ""}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleVideoFilterId(v.id)}
                    />
                    <span>{v.title}</span>
                  </label>
                )
              })}
              {filteredChannelVideos.length === 0 && (
                <div className="yts-center-state compact">ไม่พบชื่อคลิปที่ตรงกัน</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bookmarks Sub-view */}
      {subView === "bookmarks" ? (
        <section className="yts-bookmarks-section">
          <div className="yts-bookmarks-head">
            <div>
              <h2 className="yts-bookmarks-title">
                ช่วงเวลาที่บันทึกไว้ <span>({bookmarks.length})</span>
              </h2>
              <span className="yts-bookmarks-meta">
                <i className={`ti ${isCloudSynced ? "ti-cloud-check" : "ti-device-laptop"}`} />
                {isCloudSynced
                  ? "ซิงก์กับบัญชีสมาชิกตอลิบแล้ว — เปิดดูข้ามเครื่องได้"
                  : "บันทึกไว้ในเครื่องนี้ (เข้าสู่ระบบเพื่อซิงก์ข้ามเครื่อง)"}
              </span>
            </div>
            <button
              type="button"
              className="yts-inline-link"
              onClick={() => setSubView("search")}
            >
              <i className="ti ti-arrow-left" /> กลับไปค้นหา
            </button>
          </div>

          {bookmarks.length === 0 ? (
            <div className="yts-center-state yts-bookmarks-empty">
              <i className="ti ti-bookmark-off" style={{ fontSize: 30, opacity: 0.35 }} />
              <span>ยังไม่มีช่วงเวลาที่บันทึกไว้</span>
              <p>กดไอคอนบุ๊กมาร์กที่ผลการค้นหาหรือในหน้าต่างเล่นคลิป เพื่อเก็บช่วงเวลาสำคัญไว้ฟังย้อนหลัง</p>
            </div>
          ) : (
            <div className="yts-bookmark-list">
              {bookmarks.map((bm) => {
                const startSec = Math.max(0, Math.floor(Number(bm.start) || 0))
                const ts = bm.timestamp || formatSeconds(startSec)
                const thumb = `https://img.youtube.com/vi/${bm.video_id}/mqdefault.jpg`
                const playPayload = {
                  videoId: bm.video_id,
                  title: bm.video_title,
                  start: startSec,
                  timestamp: ts,
                  text: bm.text,
                }

                return (
                  <article key={`${bm.video_id}:${startSec}`} className="yts-bookmark-item">
                    <button
                      type="button"
                      className="yts-thumb-btn yts-bm-thumb"
                      onClick={() => handleOpenPlayer(playPayload)}
                      aria-label={`เล่น ${bm.video_title} ที่ ${ts}`}
                    >
                      <img src={thumb} alt={bm.video_title || "ภาพปกคลิป"} loading="lazy" />
                      <span className="yts-thumb-play">
                        <i className="ti ti-player-play-filled" />
                      </span>
                      <span className="yts-thumb-ts">{ts}</span>
                    </button>

                    <div className="yts-bm-body">
                      <h3 className="yts-result-title" onClick={() => handleOpenPlayer(playPayload)}>
                        {bm.video_title || `วิดีโอ (${bm.video_id})`}
                      </h3>

                      {bm.text && (
                        <blockquote className="yts-bm-quote" onClick={() => handleOpenPlayer(playPayload)}>
                          “{bm.text}”
                        </blockquote>
                      )}

                      <div className="yts-bm-actions">
                        <button
                          type="button"
                          className="yts-time-pill clickable"
                          onClick={() => handleOpenPlayer(playPayload)}
                        >
                          <i className="ti ti-player-play" /> เล่น {ts}
                        </button>
                        <button
                          type="button"
                          className="yts-inline-link"
                          onClick={() =>
                            handleOpenTranscript({
                              videoId: bm.video_id,
                              title: bm.video_title,
                              start: startSec,
                            })
                          }
                        >
                          สคริปต์เต็ม
                        </button>
                        <span className="yts-dot">·</span>
                        <button
                          type="button"
                          className="yts-inline-link"
                          onClick={() =>
                            copyMatchLink(bm.video_id, bm.video_title, {
                              start: startSec,
                              timestamp: ts,
                              text: bm.text || bm.video_title,
                            })
                          }
                        >
                          คัดลอก
                        </button>
                        <span className="yts-dot">·</span>
                        <a
                          href={getYouTubeWatchUrl(bm.video_id, startSec)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="yts-inline-link"
                        >
                          YouTube
                        </a>
                        <span className="yts-dot">·</span>
                        <button
                          type="button"
                          className="yts-inline-link danger"
                          onClick={() => removeBookmark(bm.video_id, bm.start)}
                        >
                          ลบ
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Discovery chips ONLY when idle — examples adapt to the selected mode so users learn by example */}
          {isIdle && (
            <div className="yts-discovery">
              <div className="yts-chip-row">
                {(activeModeObj.examples || []).map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className="yts-topic-chip"
                    onClick={() => {
                      setQuery(topic)
                      runSearch({ overrideQuery: topic })
                    }}
                  >
                    {topic}
                  </button>
                ))}
              </div>

              {history.length > 0 && (
                <div className="yts-history-row">
                  <span className="yts-history-label">ล่าสุด:</span>
                  {history.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="yts-history-link"
                      onClick={() => {
                        setQuery(item)
                        runSearch({ overrideQuery: item })
                      }}
                    >
                      {item}
                    </button>
                  ))}
                  <button type="button" className="yts-quiet-btn" onClick={clearHistory}>
                    ล้าง
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="yts-error-banner" role="alert">
              <i className="ti ti-alert-triangle" />
              <span>{error}</span>
            </div>
          )}

          {loading && (
            <div className="yts-loading-state">
              {mode === "ai" && (
                <div className="yts-loading-note">
                  <i className="ti ti-loader-2 spin" /> AI กำลังวิเคราะห์และคัดกรองคลิปที่ตรงที่สุด (ประมาณ 5–15 วินาที)...
                </div>
              )}
              <div className="yts-skeleton-list">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="yts-skeleton-item">
                    <div className="skeleton-shimmer yts-sk-thumb" />
                    <div className="yts-sk-body">
                      <div className="skeleton-shimmer" style={{ height: 16, width: "70%", borderRadius: 6 }} />
                      <div className="skeleton-shimmer" style={{ height: 12, width: "35%", borderRadius: 6 }} />
                      <div className="skeleton-shimmer" style={{ height: 40, width: "100%", borderRadius: 8 }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && hasSearched && !error && (
            <div className="yts-results-section">
              <div className="yts-results-meta">
                <span>
                  พบ <strong>{totalVideos.toLocaleString()}</strong> คลิป สำหรับ “{lastSearchedQuery}”
                </span>
                {suggestedModeObj && (
                  <button
                    type="button"
                    className="yts-inline-link"
                    title={resolvedSuggestion.reason || undefined}
                    onClick={() => {
                      setMode(suggestedModeObj.id)
                      runSearch({ overrideQuery: lastSearchedQuery, overrideMode: suggestedModeObj.id })
                    }}
                  >
                    ยังไม่เจอ? ลองแบบ “{suggestedModeObj.label}” →
                  </button>
                )}
              </div>

              {results.length > 0 && (
                <div className="yts-result-filters" role="tablist" aria-label="กรองประเภทผลลัพธ์">
                  {[
                    { id: "all", label: "ทั้งหมด", count: effectiveCounts.all },
                    { id: "title", label: "ตรงชื่อคลิป", count: effectiveCounts.title },
                    { id: "transcript", label: "พบในคำพูด", count: effectiveCounts.transcript },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={resultFilter === tab.id}
                      className={`yts-filter-pill ${resultFilter === tab.id ? "active" : ""}`}
                      onClick={() => setResultFilter(tab.id)}
                    >
                      <span>{tab.label}</span>
                      <span className="yts-filter-count">{tab.count.toLocaleString()}</span>
                    </button>
                  ))}
                </div>
              )}

              {aiHint && (
                <div className="yts-ai-hint">
                  <i className="ti ti-sparkles" />
                  <span>{aiHint}</span>
                </div>
              )}

              {results.length === 0 ? (
                <div className="yts-center-state">
                  <span>ไม่พบคลิปที่ตรงกับ “{lastSearchedQuery}” ในโหมดนี้</span>
                  {resolvedSuggestion.reason && (
                    <p className="yts-suggest-reason">{resolvedSuggestion.reason}</p>
                  )}
                  {suggestedModeObj && (
                    <button
                      type="button"
                      className="yts-fallback-btn"
                      onClick={() => {
                        setMode(suggestedModeObj.id)
                        runSearch({ overrideQuery: lastSearchedQuery, overrideMode: suggestedModeObj.id })
                      }}
                    >
                      <i className={`ti ${suggestedModeObj.icon}`} /> ลองค้นแบบ “{suggestedModeObj.label}”
                    </button>
                  )}
                </div>
              ) : groupedAllResults ? (
                <div className="yts-grouped-results">
                  <div className="yts-result-group">
                    <div className="yts-group-heading">
                      <i className="ti ti-heading" /> ตรงชื่อคลิป ({groupedAllResults.titleOnly.length})
                    </div>
                    <div className="yts-results-list">
                      {groupedAllResults.titleOnly.map(renderResultCard)}
                    </div>
                  </div>

                  <div className="yts-result-group">
                    <div className="yts-group-heading">
                      <i className="ti ti-quote" /> พบในคำพูด ({groupedAllResults.withTranscript.length})
                    </div>
                    <div className="yts-results-list">
                      {groupedAllResults.withTranscript.map(renderResultCard)}
                    </div>
                  </div>
                </div>
              ) : filteredResults.length === 0 ? (
                <div className="yts-center-state">
                  <span>
                    {resultFilter === "title"
                      ? "ไม่มีคลิปที่ตรงกับชื่อคลิปในหน้านี้"
                      : "ไม่มีคลิปที่พบในคำพูดในหน้านี้"}
                  </span>
                </div>
              ) : (
                <div className="yts-results-list">
                  {filteredResults.map(renderResultCard)}
                </div>
              )}

              {hasMore && (
                <div className="yts-loadmore-wrap">
                  <button
                    type="button"
                    className="yts-fallback-btn"
                    disabled={loadingMore}
                    onClick={() =>
                      runSearch({
                        overrideQuery: lastSearchedQuery,
                        overrideMode: lastSearchedMode,
                        nextPage: page + 1,
                        append: true,
                      })
                    }
                  >
                    {loadingMore ? (
                      <>
                        <i className="ti ti-loader-2 spin" /> กำลังโหลดเพิ่ม...
                      </>
                    ) : (
                      "โหลดผลลัพธ์เพิ่มเติม"
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <YtPlayerModal
        video={playerState}
        onClose={() => setPlayerState(null)}
        onSelectMatch={(m) =>
          setPlayerState((prev) =>
            prev
              ? {
                  ...prev,
                  start: Math.max(0, Math.floor(Number(m.start) || 0)),
                  timestamp: m.timestamp || formatSeconds(m.start),
                  text: m.text || "",
                }
              : null
          )
        }
        onOpenTranscript={({ videoId, title, start }) => handleOpenTranscript({ videoId, title, start })}
        isBookmarked={isBookmarked}
        onToggleBookmark={toggleBookmark}
      />

      <YtTranscriptModal
        open={transcriptModal.open}
        videoId={transcriptModal.videoId}
        title={transcriptModal.title}
        highlightStart={transcriptModal.highlightStart}
        queryTerms={highlightTerms}
        lines={transcriptModal.lines}
        loading={transcriptModal.loading}
        error={transcriptModal.error}
        onClose={() => setTranscriptModal((prev) => ({ ...prev, open: false }))}
        onPlayAt={(payload) => handleOpenPlayer(payload)}
        isBookmarked={isBookmarked}
        onToggleBookmark={toggleBookmark}
      />
    </div>
  )
}
