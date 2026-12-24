import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import toast from "react-hot-toast"
import {
  DEFAULT_YT_CHANNEL,
  checkYtSearchHealth,
  fetchChannelVideos,
  fetchTranscriptionStats,
  fetchVideoMatches,
  fetchVideoTranscript,
  formatSeconds,
  getMatchBadgeInfo,
  getYouTubeWatchUrl,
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
    label: "ตรงคำ",
    shortLabel: "ตรงคำ",
    icon: "ti-target",
    desc: "ค้นหาคำตรงตัวและคำพ้องไทย-อาหรับ แม่นยำและเร็วที่สุด",
    placeholder: "พิมพ์คำที่ต้องการค้นหา เช่น ซุนนะฮ์, การอาบน้ำละหมาด, السنة...",
  },
  {
    id: "smart",
    label: "อัจฉริยะ",
    shortLabel: "อัจฉริยะ",
    icon: "ti-sparkles",
    desc: "ค้นหาทั้งคำตรงตัวและบริบทความหมายที่ใกล้เคียง (Semantic)",
    placeholder: "พิมพ์คำหรือหัวข้อ เช่น มารยาทในการแสวงหาความรู้, วิธีขอดุอาอ์ให้ถูกตอบรับ...",
  },
  {
    id: "ai",
    label: "AI จำเลือนราง",
    shortLabel: "AI จำเลือนราง",
    icon: "ti-brain",
    desc: "จำได้คร่าวๆ หรือจำแค่ชื่อผู้บรรยายกับเนื้อหาบางส่วน ให้ AI ช่วยแกะรอยหาคลิป",
    placeholder: "พิมพ์สิ่งที่จำได้ เช่น คลิปที่อาจารย์พูดเรื่องคนที่เป็นหนี้แล้วเสียชีวิต...",
  },
]

const QUICK_TOPICS = [
  "ซุนนะฮ์",
  "ดุอาอ์",
  "การอาบน้ำละหมาด",
  "ความศรัทธา",
  "วันกิยามะฮ์",
  "อะกีดะฮ์",
  "การแสวงหาความรู้",
]

const HISTORY_KEY = "talib_yt_search_history_v1"
const MAX_HISTORY = 8

function readHistory() {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : []
  } catch {
    return []
  }
}

export default function YouTubeTranscriptSearch({ authState, initialQuery = "", initialMode = "exact", onSyncUrl }) {
  const validInitialMode = SEARCH_MODES.some((m) => m.id === initialMode) ? initialMode : "exact"

  const [query, setQuery] = useState(initialQuery)
  const [mode, setMode] = useState(validInitialMode)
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
  const [lastSearchedQuery, setLastSearchedQuery] = useState("")
  const [lastSearchedMode, setLastSearchedMode] = useState(validInitialMode)
  const [loadingMatchesMap, setLoadingMatchesMap] = useState({})
  const [expandedClipsMap, setExpandedClipsMap] = useState({})

  // History
  const [history, setHistory] = useState(() => readHistory())

  // Video filter within default channel
  const [filterOpen, setFilterOpen] = useState(false)
  const [channelVideos, setChannelVideos] = useState([])
  const [channelVideosLoading, setChannelVideosLoading] = useState(false)
  const [channelVideosError, setChannelVideosError] = useState(null)
  const [videoFilterQuery, setVideoFilterQuery] = useState("")
  const [selectedVideoIds, setSelectedVideoIds] = useState([]) // empty = search all videos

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

  // Check proxy health & load stats on mount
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
        }
      })
      .catch(() => {
        // Non-fatal; user will see error if they actually search
      })
    return () => controller.abort()
  }, [])

  // Load channel video list lazily only when user opens the video filter panel
  useEffect(() => {
    if (!filterOpen || channelVideos.length > 0 || channelVideosLoading || !apiConfigured) return
    const controller = new AbortController()
    setChannelVideosLoading(true)
    setChannelVideosError(null)
    fetchChannelVideos(DEFAULT_YT_CHANNEL, 5000, controller.signal)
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
  }, [filterOpen, channelVideos.length, channelVideosLoading, apiConfigured])

  const pushHistory = useCallback((term) => {
    const cleaned = String(term || "").trim()
    if (!cleaned) return
    setHistory((prev) => {
      const next = [cleaned, ...prev.filter((h) => h.toLowerCase() !== cleaned.toLowerCase())].slice(0, MAX_HISTORY)
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const clearHistory = () => {
    setHistory([])
    try {
      window.localStorage.removeItem(HISTORY_KEY)
    } catch {
      // ignore
    }
  }

  const runSearch = useCallback(
    async ({ overrideQuery, overrideMode, nextPage = 1, append = false } = {}) => {
      const q = String(overrideQuery !== undefined ? overrideQuery : query).trim()
      const m = overrideMode || mode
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
      setError(null)
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
        setHasSearched(true)
        setExpandedClipsMap({})
        setLastSearchedQuery(q)
        setLastSearchedMode(m)
        pushHistory(q)
        onSyncUrl?.({ q, mode: m })
      }

      try {
        const data = await searchTranscripts({
          query: q,
          mode: m,
          channelName: DEFAULT_YT_CHANNEL,
          videoIds: selectedVideoIds,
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
    [query, mode, selectedVideoIds, pushHistory, onSyncUrl]
  )

  // Auto-run search if user navigated directly via /media?tab=search&q=...
  useEffect(() => {
    if (initialQuery && !autoRanInitialRef.current) {
      autoRanInitialRef.current = true
      runSearch({ overrideQuery: initialQuery, overrideMode: validInitialMode })
    }
  }, [initialQuery, validInitialMode, runSearch])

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

  return (
    <div className="yts-root">
      {/* Header strip: stats + subview switcher (Search / Bookmarks) */}
      <div className="yts-top-strip">
        <div className="yts-stats-pill">
          <i className="ti ti-database-search" />
          {stats?.transcribed_count ? (
            <span>
              ค้นหาได้จาก <strong>{Number(stats.transcribed_count).toLocaleString()}</strong> คลิปของช่องสำนักพิมพ์อัซซาบิกูน
              {stats.total_segments ? ` (${Number(stats.total_segments).toLocaleString()} ช่วงข้อความ)` : ""}
            </span>
          ) : (
            <span>ฐานข้อมูลคำบรรยายจากช่อง YouTube สำนักพิมพ์อัซซาบิกูน</span>
          )}
        </div>

        <div className="yts-subview-pills">
          <button
            type="button"
            className={`yts-subpill ${subView === "search" ? "active" : ""}`}
            onClick={() => setSubView("search")}
          >
            <i className="ti ti-search" /> ค้นหา
          </button>
          <button
            type="button"
            className={`yts-subpill ${subView === "bookmarks" ? "active" : ""}`}
            onClick={() => setSubView("bookmarks")}
          >
            <i className="ti ti-bookmark" /> บุ๊กมาร์ก
            {bookmarks.length > 0 && <span className="yts-count-badge">{bookmarks.length}</span>}
          </button>
        </div>
      </div>

      {/* Config notice if YT_SEARCH_API_URL is not yet configured */}
      {!apiConfigured && (
        <div className="yts-notice-banner">
          <i className="ti ti-plug-connected-x" />
          <div>
            <strong>ยังไม่ได้เชื่อมต่อปลายทาง API ค้นหาคำบรรยาย</strong>
            <p>
              กรุณาตั้งค่า Environment Variable <code>YT_SEARCH_API_URL</code> ชี้ไปยัง URL ของ Backend <code>youtube-search</code> (ใน <code>.env</code> หรือ Vercel Settings) เพื่อเปิดใช้งานการค้นหา
            </p>
          </div>
        </div>
      )}

      {subView === "bookmarks" ? (
        <div className="yts-bookmarks-section">
          <div className="yts-bookmarks-head">
            <div>
              <h3>ช่วงเวลาที่บันทึกไว้ ({bookmarks.length})</h3>
              <p>
                {isCloudSynced
                  ? "ซิงก์กับบัญชีสมาชิกตอลิบแล้ว — เปิดดูข้ามเครื่องได้"
                  : "บันทึกไว้ในเบราว์เซอร์เครื่องนี้ (เข้าสู่ระบบตอลิบเพื่อซิงก์ข้ามเครื่อง)"}
              </p>
            </div>
          </div>

          {bookmarks.length === 0 ? (
            <div className="empty yts-empty">
              <i className="ti ti-bookmark-off" style={{ fontSize: 32, opacity: 0.45, marginBottom: 8, display: "block" }} />
              ยังไม่มีช่วงเวลาที่บันทึกไว้ กดไอคอนบุ๊กมาร์กที่ผลการค้นหาเพื่อเก็บไว้อ่านหรือฟังย้อนหลังได้เลย
            </div>
          ) : (
            <div className="yts-bookmark-grid">
              {bookmarks.map((bm) => (
                <div key={`${bm.video_id}:${bm.start}`} className="card yts-bookmark-card">
                  <div className="yts-bookmark-top">
                    <button
                      type="button"
                      className="yts-time-pill clickable"
                      onClick={() =>
                        handleOpenPlayer({
                          videoId: bm.video_id,
                          title: bm.video_title,
                          start: bm.start,
                          timestamp: bm.timestamp,
                          text: bm.text,
                        })
                      }
                    >
                      <i className="ti ti-player-play" /> {bm.timestamp || formatSeconds(bm.start)}
                    </button>
                    <div className="yts-line-actions">
                      <button
                        type="button"
                        className="yts-mini-icon-btn"
                        title="อ่านสคริปต์เต็ม"
                        onClick={() =>
                          handleOpenTranscript({
                            videoId: bm.video_id,
                            title: bm.video_title,
                            start: bm.start,
                          })
                        }
                      >
                        <i className="ti ti-file-text" />
                      </button>
                      <button
                        type="button"
                        className="yts-mini-icon-btn danger"
                        title="ลบบุ๊กมาร์ก"
                        onClick={() => removeBookmark(bm.video_id, bm.start)}
                      >
                        <i className="ti ti-trash" />
                      </button>
                    </div>
                  </div>
                  <div className="yts-bookmark-title">{bm.video_title}</div>
                  {bm.text && <p className="yts-bookmark-quote">“{bm.text}”</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* 3-Mode Selector */}
          <div className="yts-mode-grid" role="tablist" aria-label="เลือกโหมดการค้นหา">
            {SEARCH_MODES.map((m) => {
              const active = mode === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`yts-mode-card ${active ? "active" : ""} mode-${m.id}`}
                  onClick={() => {
                    setMode(m.id)
                    if (lastSearchedQuery) {
                      onSyncUrl?.({ q: lastSearchedQuery, mode: m.id })
                    }
                  }}
                >
                  <div className="yts-mode-card-head">
                    <span className="yts-mode-icon">
                      <i className={`ti ${m.icon}`} />
                    </span>
                    <span className="yts-mode-name">{m.label}</span>
                  </div>
                  <p className="yts-mode-desc">{m.desc}</p>
                </button>
              )
            })}
          </div>

          {/* Search Input Form */}
          <form
            className="yts-search-form"
            onSubmit={(e) => {
              e.preventDefault()
              runSearch()
            }}
          >
            <div className="yts-search-input-wrap">
              <i className={`ti ${activeModeObj.icon} yts-search-leading-icon`} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={activeModeObj.placeholder}
                className="yts-search-input"
                aria-label="คำค้นหาในคำบรรยายวิดีโอ"
              />
              {query && (
                <button
                  type="button"
                  className="yts-clear-btn"
                  onClick={() => setQuery("")}
                  aria-label="ล้างคำค้นหา"
                >
                  <i className="ti ti-x" />
                </button>
              )}
            </div>

            <div className="yts-search-actions">
              <button
                type="button"
                className={`yts-filter-toggle ${filterOpen || selectedVideoIds.length > 0 ? "active" : ""}`}
                onClick={() => setFilterOpen((v) => !v)}
                title="กรองเลือกเฉพาะบางคลิป"
              >
                <i className="ti ti-filter" />
                <span className="yts-filter-toggle-label">กรองคลิป</span>
                {selectedVideoIds.length > 0 && (
                  <span className="yts-count-badge">{selectedVideoIds.length}</span>
                )}
              </button>

              <button type="submit" className="btn btn-primary yts-submit-btn" disabled={loading}>
                {loading ? (
                  <>
                    <i className="ti ti-loader-2 spin" /> กำลังค้นหา...
                  </>
                ) : (
                  <>
                    <i className="ti ti-search" /> ค้นหา
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Expandable Video Filter Panel */}
          {filterOpen && (
            <div className="yts-filter-panel">
              <div className="yts-filter-panel-head">
                <div>
                  <strong>จำกัดการค้นหาเฉพาะคลิปที่เลือก</strong>
                  <span className="yts-filter-hint">
                    {selectedVideoIds.length === 0
                      ? "ไม่ได้เลือก = ค้นหาทุกคลิปในช่องอัตโนมัติ"
                      : `เลือกไว้ ${selectedVideoIds.length} คลิป`}
                  </span>
                </div>
                {selectedVideoIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline yts-mini-btn"
                    onClick={() => setSelectedVideoIds([])}
                  >
                    ล้างที่เลือก (ค้นทุกคลิป)
                  </button>
                )}
              </div>

              <div className="yts-inline-search" style={{ marginBottom: 10 }}>
                <i className="ti ti-search" />
                <input
                  value={videoFilterQuery}
                  onChange={(e) => setVideoFilterQuery(e.target.value)}
                  placeholder="พิมพ์ชื่อคลิปเพื่อกรองรายการ..."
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

          {/* Quick Topics & Recent Search History */}
          <div className="yts-chips-area">
            <div className="yts-chip-row">
              <span className="yts-chip-label">หัวข้อแนะนำ:</span>
              {QUICK_TOPICS.map((topic) => (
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
              <div className="yts-chip-row">
                <span className="yts-chip-label">ค้นหาล่าสุด:</span>
                {history.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="yts-history-chip"
                    onClick={() => {
                      setQuery(item)
                      runSearch({ overrideQuery: item })
                    }}
                  >
                    <i className="ti ti-history" /> {item}
                  </button>
                ))}
                <button type="button" className="yts-clear-history" onClick={clearHistory}>
                  ล้างประวัติ
                </button>
              </div>
            )}
          </div>

          {/* Error Banner */}
          {error && (
            <div className="yts-error-banner" role="alert">
              <i className="ti ti-alert-triangle" />
              <span>{error}</span>
            </div>
          )}

          {/* Loading State */}
          {loading && (
            <div className="yts-loading-state">
              <div className="yts-loading-banner">
                <i className="ti ti-loader-2 spin" />
                <div>
                  <strong>
                    {mode === "ai"
                      ? "AI กำลังวิเคราะห์ความจำและคัดกรองคลิปที่ตรงที่สุด..."
                      : mode === "smart"
                        ? "กำลังค้นหาทั้งคำตรงตัวและความหมายที่ใกล้เคียง..."
                        : "กำลังค้นหาคำบรรยายจากทุกคลิป..."}
                  </strong>
                  {mode === "ai" && <span>โหมด AI อาจใช้เวลาประมาณ 5–15 วินาทีเพื่อให้ได้ผลที่แม่นยำที่สุด</span>}
                </div>
              </div>
              <div className="yts-skeleton-list">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="card yts-skeleton-card">
                    <div className="skeleton-shimmer yts-sk-thumb" />
                    <div className="yts-sk-body">
                      <div className="skeleton-shimmer" style={{ height: 18, width: "75%", borderRadius: 6 }} />
                      <div className="skeleton-shimmer" style={{ height: 14, width: "45%", borderRadius: 6 }} />
                      <div className="skeleton-shimmer" style={{ height: 52, width: "100%", borderRadius: 10 }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Results Area */}
          {!loading && hasSearched && !error && (
            <div className="yts-results-section">
              {/* Summary Bar */}
              <div className="yts-results-summary">
                <span>
                  พบทั้งหมด <strong>{totalVideos.toLocaleString()}</strong> คลิป สำหรับ “{lastSearchedQuery}” (โหมด{" "}
                  {SEARCH_MODES.find((m) => m.id === lastSearchedMode)?.label || lastSearchedMode})
                </span>
              </div>

              {/* AI Hint & Expanded Terms */}
              {aiHint && (
                <div className="yts-ai-hint">
                  <i className="ti ti-bulb" />
                  <div>
                    <strong>บทวิเคราะห์จาก AI:</strong> {aiHint}
                  </div>
                </div>
              )}

              {expandedQueries.length > 1 && (
                <div className="yts-expanded-terms">
                  <span>คำที่ระบบใช้ค้นหาร่วมด้วย:</span>
                  {expandedQueries.slice(0, 8).map((term) => (
                    <span key={term} className="yts-term-tag">
                      {term}
                    </span>
                  ))}
                </div>
              )}

              {results.length === 0 ? (
                <div className="empty yts-empty">
                  <i className="ti ti-mood-empty" style={{ fontSize: 34, opacity: 0.45, marginBottom: 8, display: "block" }} />
                  <div>ไม่พบช่วงเวลาที่ตรงกับ “{lastSearchedQuery}” ในโหมดนี้</div>
                  {lastSearchedMode === "exact" && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ marginTop: 12 }}
                      onClick={() => {
                        setMode("smart")
                        runSearch({ overrideQuery: lastSearchedQuery, overrideMode: "smart" })
                      }}
                    >
                      <i className="ti ti-sparkles" /> ลองค้นด้วยโหมดอัจฉริยะแทน
                    </button>
                  )}
                  {lastSearchedMode === "smart" && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ marginTop: 12 }}
                      onClick={() => {
                        setMode("ai")
                        runSearch({ overrideQuery: lastSearchedQuery, overrideMode: "ai" })
                      }}
                    >
                      <i className="ti ti-brain" /> ลองให้ AI จำเลือนรางช่วยค้นหา
                    </button>
                  )}
                </div>
              ) : (
                <div className="yts-results-list">
                  {results.map((item) => {
                    const thumb =
                      item.thumbnail || `https://img.youtube.com/vi/${item.video_id}/mqdefault.jpg`
                    const matches = Array.isArray(item.matches) ? item.matches : []
                    const firstMatch = matches[0]
                    const totalClipMatches = Number(item.match_count || matches.length)
                    const canExpandMore = totalClipMatches > matches.length && !expandedClipsMap[item.video_id]

                    return (
                      <article key={item.video_id} className="card yts-result-card">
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

                          <div className="yts-result-meta">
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

                            <div className="yts-meta-badges">
                              <span className="yts-badge neutral">
                                <i className="ti ti-clock" /> เจอ {totalClipMatches} ช่วงเวลา
                              </span>
                              {item.title_matched && (
                                <span className="yts-badge accent">
                                  <i className="ti ti-heading" /> ตรงกับชื่อคลิป
                                </span>
                              )}
                            </div>

                            {item.ai_reason && (
                              <div className="yts-ai-reason">
                                <i className="ti ti-sparkles" />
                                <span>{item.ai_reason}</span>
                              </div>
                            )}

                            <div className="yts-result-toolbar">
                              <button
                                type="button"
                                className="yts-text-btn"
                                onClick={() =>
                                  handleOpenTranscript({
                                    videoId: item.video_id,
                                    title: item.title,
                                    start: firstMatch?.start ?? null,
                                  })
                                }
                              >
                                <i className="ti ti-file-text" /> อ่านสคริปต์เต็ม
                              </button>
                              <a
                                href={getYouTubeWatchUrl(item.video_id, firstMatch?.start || 0)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="yts-text-btn"
                              >
                                <i className="ti ti-brand-youtube" /> เปิดใน YouTube
                              </a>
                            </div>
                          </div>
                        </div>

                        {/* Matched Timestamps */}
                        <div className="yts-matches-list">
                          {matches.map((m, idx) => {
                            const startSec = Math.max(0, Math.floor(Number(m.start) || 0))
                            const ts = m.timestamp || formatSeconds(startSec)
                            const badge = getMatchBadgeInfo(m.match_type)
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
                                  title="กดเพื่อเล่นคลิปตรงวินาทีนี้ในแอพ"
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
                                  <span className={`yts-match-type tone-${badge.tone}`}>{badge.label}</span>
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

                        {canExpandMore && (
                          <button
                            type="button"
                            className="yts-expand-matches-btn"
                            disabled={loadingMatchesMap[item.video_id]}
                            onClick={() => handleLoadAllClipMatches(item)}
                          >
                            {loadingMatchesMap[item.video_id] ? (
                              <>
                                <i className="ti ti-loader-2 spin" /> กำลังโหลดช่วงเวลาทั้งหมด...
                              </>
                            ) : (
                              <>
                                <i className="ti ti-chevrons-down" /> ดูช่วงเวลาทั้งหมดในคลิปนี้ ({totalClipMatches} จุด)
                              </>
                            )}
                          </button>
                        )}
                      </article>
                    )
                  })}
                </div>
              )}

              {hasMore && (
                <div className="yts-loadmore-wrap">
                  <button
                    type="button"
                    className="btn btn-outline yts-loadmore-btn"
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
                      <>
                        <i className="ti ti-plus" /> โหลดผลลัพธ์เพิ่มเติม
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Initial Empty Welcome State */}
          {!loading && !hasSearched && !error && (
            <div className="yts-welcome-card">
              <div className="yts-welcome-icon">
                <i className="ti ti-brand-youtube" />
              </div>
              <h3>ค้นหาคำพูดในคลิปการบรรยายได้ลึกถึงระดับวินาที</h3>
              <p>
                ค้นหาความรู้จากคลังวิดีโอของ<strong>ช่องสำนักพิมพ์อัซซาบิกูน</strong> ได้ 3 โหมด: <strong>ตรงคำ</strong> เพื่อค้นหาเป๊ะๆ,{" "}
                <strong>อัจฉริยะ</strong> เพื่อค้นหาตามความหมาย หรือ <strong>AI จำเลือนราง</strong> เมื่อจำเนื้อหาได้แค่คร่าวๆ
                แล้วกดฟังตรงวินาทีนั้นได้ทันที
              </p>
            </div>
          )}
        </>
      )}

      {/* Embedded YouTube Player Modal */}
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

      {/* Full Transcript Modal */}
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
