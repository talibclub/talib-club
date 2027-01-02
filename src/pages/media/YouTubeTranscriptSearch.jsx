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
import { getBookmarkKey, useYtBookmarks } from "./useYtBookmarks.js"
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

const BEGINNER_TOPICS = [
  { label: "ใจไม่สงบ / บททดสอบ", sub: "ความเครียดและบททดสอบ", icon: "ti-heart-handshake", tone: "teal", query: "บททดสอบ ใจไม่สงบ ความเครียด", mode: "ai" },
  { label: "การเงิน / ดอกเบี้ย", sub: "หุก่มการเงินและริบา", icon: "ti-coins", tone: "amber", query: "ดอกเบี้ย", mode: "smart" },
  { label: "ครอบครัว / แต่งงาน", sub: "ชีวิตคู่และการครองเรือน", icon: "ti-home-heart", tone: "rose", query: "แต่งงาน ครอบครัว", mode: "smart" },
  { label: "ละหมาด / มือใหม่", sub: "พื้นฐานและวิธีปฏิบัติ", icon: "ti-sparkles", tone: "teal", query: "การละหมาด", mode: "smart" },
  { label: "สงสัยเรื่องพระเจ้า", sub: "หลักฐานการมีอยู่ของอัลลอฮ์", icon: "ti-bulb", tone: "indigo", query: "พิสูจน์การมีอยู่ของพระเจ้า", mode: "ai" },
  { label: "แนะนำหนังสือ", sub: "ตำราและแนวทางการอ่าน", icon: "ti-book-2", tone: "emerald", query: "แนะนำหนังสือ", mode: "smart" },
]

const AI_AUTO_DETECT_REGEX =
  /(ทำไม|อย่างไร|ยังไง|ผิดไหม|ได้ไหม|คืออะไร|ต้องทำไง|แบบไหน|จำได้ว่า|คลิปไหน|เคยพูด)/

function shouldAutoSwitchToAi(q) {
  const text = String(q || "").trim()
  return text.length >= 28 || AI_AUTO_DETECT_REGEX.test(text)
}

function getPlaylistKey(pl, index = 0) {
  return String(pl?.playlist_id || pl?.id || pl?.title || index)
}

function YtsDropdown({
  value,
  options,
  placeholder,
  icon,
  searchable = false,
  searchPlaceholder = "ค้นหา...",
  onChange,
  ariaLabel,
  active = false,
  menuAlign = "left",
  maxWidth,
}) {
  const [open, setOpen] = useState(false)
  const [filterText, setFilterText] = useState("")
  const wrapRef = useRef(null)
  const searchInputRef = useRef(null)

  useEffect(() => {
    if (!open) {
      setFilterText("")
      return
    }
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    if (searchable) {
      setTimeout(() => searchInputRef.current?.focus(), 20)
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open, searchable])

  const selectedOption = options.find((opt) => opt.value === value) || null
  const displayLabel = selectedOption ? selectedOption.label : placeholder

  const visibleOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => String(opt.label || "").toLowerCase().includes(q))
  }, [options, filterText])

  return (
    <div className={`yts-dd ${open ? "is-open" : ""}`} ref={wrapRef} style={maxWidth ? { maxWidth } : undefined}>
      <button
        type="button"
        className={`yts-dd-trigger ${active ? "is-active" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        {icon && <i className={`ti ${icon} yts-dd-lead-icon`} />}
        <span className="yts-dd-label">{displayLabel}</span>
        <i className={`ti ti-chevron-down yts-dd-caret ${open ? "rotated" : ""}`} />
      </button>

      {open && (
        <div className={`yts-dd-menu align-${menuAlign}`} role="listbox" aria-label={ariaLabel}>
          {searchable && options.length > 6 && (
            <div className="yts-dd-search">
              <i className="ti ti-search" />
              <input
                ref={searchInputRef}
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={searchPlaceholder}
              />
            </div>
          )}

          <div className="yts-dd-list">
            {visibleOptions.length === 0 ? (
              <div className="yts-dd-empty">ไม่พบรายการที่ตรงกัน</div>
            ) : (
              visibleOptions.map((opt) => {
                const isSelected = opt.value === value
                return (
                  <button
                    key={opt.value === "" ? "__empty__" : opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`yts-dd-item ${isSelected ? "selected" : ""}`}
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                  >
                    <span className="yts-dd-item-text">{opt.label}</span>
                    <span className="yts-dd-item-right">
                      {opt.badge && <span className="yts-dd-badge">{opt.badge}</span>}
                      {isSelected && <i className="ti ti-check yts-dd-check" />}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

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
  const [refineSuggestions, setRefineSuggestions] = useState([])
  const [aiCluesOpen, setAiCluesOpen] = useState(false)
  const [relatedPlaylists, setRelatedPlaylists] = useState([])
  const [selectedPlaylist, setSelectedPlaylist] = useState(null)
  const [activeInlineClip, setActiveInlineClip] = useState(null)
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

  // Bookmarks UI controls (search, pagination, bulk select/delete)
  const [bmSearch, setBmSearch] = useState("")
  const [bmVisibleCount, setBmVisibleCount] = useState(8)
  const [bmSelectMode, setBmSelectMode] = useState(false)
  const [bmSelectedKeys, setBmSelectedKeys] = useState([])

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

  const {
    bookmarks,
    isBookmarked,
    toggleBookmark,
    removeBookmark,
    removeManyBookmarks,
    clearAllBookmarks,
    importGuestBookmarks,
    guestBookmarkCount,
    isCloudSynced,
    accountLabel,
  } = useYtBookmarks(authState)

  const filteredBookmarks = useMemo(() => {
    const q = bmSearch.trim().toLowerCase()
    if (!q) return bookmarks
    return bookmarks.filter(
      (b) =>
        String(b.video_title || "").toLowerCase().includes(q) ||
        String(b.text || "").toLowerCase().includes(q)
    )
  }, [bookmarks, bmSearch])

  const visibleBookmarks = useMemo(
    () => filteredBookmarks.slice(0, bmVisibleCount),
    [filteredBookmarks, bmVisibleCount]
  )

  const toggleBmKey = (key) => {
    setBmSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const toggleSelectAllBm = () => {
    const allKeys = filteredBookmarks.map((b) => getBookmarkKey(b.video_id, b.start))
    if (bmSelectedKeys.length === allKeys.length && allKeys.length > 0) {
      setBmSelectedKeys([])
    } else {
      setBmSelectedKeys(allKeys)
    }
  }

  const handleBulkDeleteBm = () => {
    if (bmSelectedKeys.length === 0) return
    removeManyBookmarks(bmSelectedKeys)
    setBmSelectedKeys([])
    setBmSelectMode(false)
  }

  const handleClearAllBm = () => {
    if (!window.confirm(`ต้องการลบบุ๊กมาร์กทั้งหมด ${bookmarks.length} รายการใช่หรือไม่?`)) return
    clearAllBookmarks()
    setBmSelectedKeys([])
    setBmSelectMode(false)
  }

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

  // Reset selection when channel changes & load channel videos cleanly (no self-abort loop!)
  const loadedChannelVideosRef = useRef(null)
  const [channelVideosRetryTick, setChannelVideosRetryTick] = useState(0)

  useEffect(() => {
    setChannelVideos([])
    setSelectedVideoIds([])
    setChannelVideosError(null)
    loadedChannelVideosRef.current = null
  }, [selectedChannel])

  useEffect(() => {
    if (!filterOpen || !apiConfigured) return
    if (loadedChannelVideosRef.current === selectedChannel) return

    let active = true
    const controller = new AbortController()
    setChannelVideosLoading(true)
    setChannelVideosError(null)

    fetchChannelVideos(selectedChannel, 5000, controller.signal)
      .then((data) => {
        if (!active) return
        const list = Array.isArray(data?.videos) ? data.videos : []
        loadedChannelVideosRef.current = selectedChannel
        setChannelVideos(list)
      })
      .catch((err) => {
        if (!active || err?.name === "AbortError") return
        setChannelVideosError(err?.message || "ไม่สามารถโหลดรายการคลิปได้")
      })
      .finally(() => {
        if (active) setChannelVideosLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [filterOpen, apiConfigured, selectedChannel, channelVideosRetryTick])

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
    async ({
      overrideQuery,
      overrideMode,
      overrideChannel,
      overrideVideoIds,
      overridePlaylist,
      skipAutoDetect = false,
      nextPage = 1,
      append = false,
    } = {}) => {
      const q = String(overrideQuery !== undefined ? overrideQuery : query).trim()
      let m = overrideMode || mode
      const ch = overrideChannel !== undefined ? overrideChannel : selectedChannel
      if (!q) {
        toast.error("กรุณาพิมพ์คำที่ต้องการค้นหา")
        return
      }

      if (!append && !skipAutoDetect && m !== "ai" && shouldAutoSwitchToAi(q)) {
        m = "ai"
        setMode("ai")
        toast("สลับเป็นโหมด AI อัตโนมัติเพื่อค้นหาจากประโยคให้แม่นยำขึ้น", { icon: "✨" })
      }

      if (searchAbortRef.current) {
        searchAbortRef.current.abort()
      }
      const controller = new AbortController()
      searchAbortRef.current = controller

      const isPlaylistUpdate = overridePlaylist !== undefined
      const effectivePlaylist = append
        ? selectedPlaylist
        : isPlaylistUpdate
          ? overridePlaylist
          : null

      const effectiveVideoIds =
        overrideVideoIds !== undefined
          ? overrideVideoIds
          : effectivePlaylist?.video_ids?.length
            ? effectivePlaylist.video_ids
            : overrideChannel !== undefined && overrideChannel !== selectedChannel
              ? []
              : selectedVideoIds

      setSubView("search")
      setFilterOpen(false)
      setError(null)
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
        setHasSearched(true)
        setActiveInlineClip(null)
        setAiCluesOpen(false)
        setExpandedClipsMap({})
        setResultFilter("all")
        setResultCounts(null)
        setSuggestedMode(null)
        setSuggestedReason(null)
        setSelectedPlaylist(effectivePlaylist)
        if (!isPlaylistUpdate) {
          setRelatedPlaylists([])
        }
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
          videoIds: effectiveVideoIds,
          page: nextPage,
          pageSize: 20,
          signal: controller.signal,
        })

        if (searchAbortRef.current !== controller) return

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
          setRefineSuggestions(Array.isArray(data?.refine_suggestions) ? data.refine_suggestions : [])
          const incomingPlaylists = Array.isArray(data?.related_playlists) ? data.related_playlists : []
          if (!effectivePlaylist || incomingPlaylists.length > 0) {
            setRelatedPlaylists(incomingPlaylists)
          }
          setResultCounts(data?.result_counts || null)
          setSuggestedMode(data?.suggested_mode || null)
          setSuggestedReason(data?.suggested_reason || null)
        }
        setTotalVideos(Number(data?.total_videos ?? incoming.length))
        setPage(Number(data?.page ?? nextPage))
        setHasMore(Boolean(data?.has_more))
      } catch (err) {
        if (err?.name === "AbortError" || searchAbortRef.current !== controller) return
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
        if (searchAbortRef.current === controller) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [query, mode, selectedChannel, selectedVideoIds, selectedPlaylist, pushHistory, onSyncUrl]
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
    setRefineSuggestions([])
    setAiCluesOpen(false)
    setRelatedPlaylists([])
    setSelectedPlaylist(null)
    setActiveInlineClip(null)
    setResultCounts(null)
    setResultFilter("all")
    setSuggestedMode(null)
    setSuggestedReason(null)
    setLastSearchedQuery("")
    onSyncUrl?.({ q: "", mode, channel: selectedChannel })
  }

  const handleToggleInlineClip = ({ key, videoId, start }) => {
    setActiveInlineClip((prev) =>
      prev && prev.key === key ? null : { key, videoId, start: Math.max(0, Math.floor(Number(start) || 0)) }
    )
  }

  const handleSelectPlaylist = (playlistKey) => {
    if (!playlistKey) {
      if (selectedPlaylist) {
        runSearch({
          overrideQuery: lastSearchedQuery || query.trim(),
          overrideMode: lastSearchedMode,
          overrideVideoIds: selectedVideoIds,
          overridePlaylist: null,
          skipAutoDetect: true,
        })
      }
      return
    }
    const found = relatedPlaylists.find((pl, idx) => getPlaylistKey(pl, idx) === playlistKey)
    if (!found) return
    const ids = Array.isArray(found.video_ids) ? found.video_ids : []
    runSearch({
      overrideQuery: lastSearchedQuery || query.trim(),
      overrideMode: lastSearchedMode,
      overrideVideoIds: ids,
      overridePlaylist: { ...found, _key: playlistKey },
      skipAutoDetect: true,
    })
  }

  const handleClearPlaylist = () => {
    if (!selectedPlaylist) return
    runSearch({
      overrideQuery: lastSearchedQuery || query.trim(),
      overrideMode: lastSearchedMode,
      overrideVideoIds: selectedVideoIds,
      overridePlaylist: null,
      skipAutoDetect: true,
    })
  }

  const handleApplyRefineHint = (hint) => {
    const cleanHint = String(hint || "").trim()
    if (!cleanHint) return
    const base = String(lastSearchedQuery || query).trim()
    const nextQuery = base ? `${base} ${cleanHint}` : cleanHint
    setQuery(nextQuery)
    setMode("ai")
    runSearch({
      overrideQuery: nextQuery,
      overrideMode: "ai",
      skipAutoDetect: true,
    })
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
    setActiveInlineClip(null)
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
    setActiveInlineClip(null)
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

  const channelDropdownOptions = useMemo(
    () => [
      { value: "all", label: `ทุกช่อง (${channels.length} ช่อง)` },
      ...channels.map((ch) => ({ value: ch.handle, label: ch.name })),
    ],
    [channels]
  )

  const compactChannelOptions = useMemo(
    () => [
      { value: "all", label: "ทุกช่อง" },
      ...channels.map((ch) => ({ value: ch.handle, label: ch.name })),
    ],
    [channels]
  )

  const seriesDropdownOptions = useMemo(
    () => [
      { value: "", label: `ทุกชุดซีรีส์ (ทั้งหมด ${relatedPlaylists.length} ชุด)` },
      ...relatedPlaylists.map((pl, idx) => ({
        value: getPlaylistKey(pl, idx),
        label: pl.title,
        badge: `${Number(pl.match_count || 0)} คลิป`,
      })),
    ],
    [relatedPlaylists]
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
              const inlineKey = `${item.video_id}:${startSec}:${idx}`
              const isInlineOpen = activeInlineClip?.key === inlineKey

              return (
                <div key={`${startSec}-${idx}`} className="yts-match-entry">
                  <div className={`yts-match-row ${isInlineOpen ? "is-playing" : ""}`}>
                    <button
                      type="button"
                      className={`yts-time-pill clickable ${isInlineOpen ? "active" : ""}`}
                      onClick={() =>
                        handleToggleInlineClip({
                          key: inlineKey,
                          videoId: item.video_id,
                          start: startSec,
                        })
                      }
                      title={isInlineOpen ? "ปิดคลิปที่กำลังเล่น" : "กดเพื่อฟังช่วงนี้"}
                    >
                      <i className={`ti ${isInlineOpen ? "ti-player-stop-filled" : "ti-player-play"}`} /> {ts}
                    </button>

                    <div
                      className="yts-match-text"
                      onClick={() =>
                        handleToggleInlineClip({
                          key: inlineKey,
                          videoId: item.video_id,
                          start: startSec,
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

                  {isInlineOpen && (
                    <div className="yts-inline-player">
                      <div className="yts-inline-player-bar">
                        <span className="yts-inline-player-label">
                          <i className="ti ti-brand-youtube" /> กำลังเล่นช่วง {ts}
                        </span>
                        <div className="yts-inline-player-actions">
                          <button
                            type="button"
                            className="yts-inline-close-btn"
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
                            title="เปิดดูแบบจอใหญ่"
                          >
                            <i className="ti ti-maximize" /> จอใหญ่
                          </button>
                          <button
                            type="button"
                            className="yts-inline-close-btn"
                            onClick={() => setActiveInlineClip(null)}
                          >
                            <i className="ti ti-x" /> ปิดคลิป
                          </button>
                        </div>
                      </div>
                      <div className="yts-inline-player-frame">
                        <iframe
                          src={`https://www.youtube.com/embed/${encodeURIComponent(item.video_id)}?start=${startSec}&autoplay=1&rel=0`}
                          title={`${item.title || item.video_id} (${ts})`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  )}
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
      {/* Compact Header: Title + (Idle Channel Picker) + Bookmarks on 1 clean row */}
      <header className="yts-header">
        <div className="yts-header-row">
          <h1>ค้นคำพูดในคลิปบรรยาย</h1>
          <div className="yts-header-actions">
            {isIdle && channels.length > 1 && (
              <YtsDropdown
                value={selectedChannel}
                options={compactChannelOptions}
                placeholder="ทุกช่อง"
                icon="ti-brand-youtube"
                ariaLabel="เลือกช่อง YouTube"
                active={selectedChannel !== "all"}
                menuAlign="right"
                onChange={handleSelectChannel}
              />
            )}
            <button
              type="button"
              className={`yts-bookmark-link ${subView === "bookmarks" ? "active" : ""}`}
              onClick={() => setSubView((v) => (v === "bookmarks" ? "search" : "bookmarks"))}
            >
              <i className={`ti ${subView === "bookmarks" ? "ti-bookmark-filled" : "ti-bookmark"}`} />
              <span>บุ๊กมาร์ก{bookmarks.length > 0 ? ` (${bookmarks.length})` : ""}</span>
            </button>
          </div>
        </div>

        {isIdle && (
          <p className="yts-header-sub">
            {activeChannelObj ? (
              <>
                ค้นหาลึกถึงระดับวินาทีจากช่อง{" "}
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
                ค้นหาลึกถึงระดับวินาทีจาก
                {stats?.transcribed_count ? ` ${Number(stats.transcribed_count).toLocaleString()} คลิป` : ""}{" "}
                (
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

      {/* Clean 3-Mode Segmented Bar ABOVE Search Bar */}
      {subView === "search" && (
        <div className="yts-mode-segment" role="tablist" aria-label="เลือกวิธีค้นหา">
          {SEARCH_MODES.map((m) => {
            const active = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`yts-seg-btn ${active ? "active" : ""}`}
                onClick={() => {
                  setMode(m.id)
                  if (hasSearched && (lastSearchedQuery || query.trim())) {
                    runSearch({
                      overrideQuery: query.trim() || lastSearchedQuery,
                      overrideMode: m.id,
                      skipAutoDetect: true,
                    })
                  }
                }}
              >
                <i className={`ti ${m.icon}`} />
                <span>{m.label}</span>
              </button>
            )
          })}
        </div>
      )}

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
            <div className="yts-center-state compact error" style={{ flexDirection: "column", gap: 8 }}>
              <span>{channelVideosError}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setChannelVideosRetryTick((n) => n + 1)}
              >
                <i className="ti ti-refresh" /> ลองโหลดใหม่
              </button>
            </div>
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
              <div className="yts-bookmarks-title-row">
                <h2 className="yts-bookmarks-title">
                  บุ๊กมาร์ก <span>({bookmarks.length})</span>
                </h2>
                <span className={`yts-storage-badge ${isCloudSynced ? "cloud" : "local"}`}>
                  <i className={`ti ${isCloudSynced ? "ti-cloud-check" : "ti-device-laptop"}`} />
                  {isCloudSynced ? "ในบัญชี" : "ในเครื่องนี้"}
                </span>
              </div>
              <span className="yts-bookmarks-meta">
                {isCloudSynced
                  ? `ซิงก์กับบัญชี${accountLabel ? ` (${accountLabel})` : "ตอลิบ"} — เปิดดูข้ามเครื่องได้`
                  : "เก็บไว้เฉพาะเบราว์เซอร์เครื่องนี้ (เข้าสู่ระบบเพื่อเก็บในบัญชี)"}
              </span>
            </div>

            <div className="yts-bm-head-actions">
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  className={`yts-bm-manage-btn ${bmSelectMode ? "active" : ""}`}
                  onClick={() => {
                    setBmSelectMode((v) => !v)
                    setBmSelectedKeys([])
                  }}
                >
                  <i className={`ti ${bmSelectMode ? "ti-check" : "ti-checks"}`} />
                  {bmSelectMode ? "เสร็จสิ้น" : "จัดการ"}
                </button>
              )}
              <button
                type="button"
                className="yts-inline-link"
                onClick={() => {
                  setBmSelectMode(false)
                  setBmSelectedKeys([])
                  setSubView("search")
                }}
              >
                <i className="ti ti-arrow-left" /> กลับค้นหา
              </button>
            </div>
          </div>

          {/* Prompt to import guest local bookmarks into the signed-in account */}
          {isCloudSynced && guestBookmarkCount > 0 && (
            <div className="yts-import-banner">
              <span>
                <i className="ti ti-device-laptop" /> พบ <strong>{guestBookmarkCount}</strong> รายการที่เคยบันทึกไว้ในเครื่องนี้ก่อนเข้าสู่ระบบ
              </span>
              <button type="button" className="yts-import-btn" onClick={importGuestBookmarks}>
                ย้ายเข้าบัญชีนี้
              </button>
            </div>
          )}

          {/* Bulk Action Bar (shown in Select Mode) */}
          {bmSelectMode && bookmarks.length > 0 && (
            <div className="yts-bm-bulk-bar">
              <button type="button" className="yts-inline-link" onClick={toggleSelectAllBm}>
                {bmSelectedKeys.length === filteredBookmarks.length && filteredBookmarks.length > 0
                  ? "ยกเลิกเลือกทั้งหมด"
                  : `เลือกทั้งหมด (${filteredBookmarks.length})`}
              </button>
              <div className="yts-bm-bulk-right">
                <button
                  type="button"
                  className="yts-bulk-del-btn"
                  disabled={bmSelectedKeys.length === 0}
                  onClick={handleBulkDeleteBm}
                >
                  <i className="ti ti-trash" /> ลบที่เลือก ({bmSelectedKeys.length})
                </button>
                <button type="button" className="yts-inline-link danger" onClick={handleClearAllBm}>
                  ลบทั้งหมด
                </button>
              </div>
            </div>
          )}

          {/* Search within bookmarks when there are more than 4 items */}
          {bookmarks.length > 4 && (
            <div className="yts-inline-search">
              <i className="ti ti-search" />
              <input
                value={bmSearch}
                onChange={(e) => {
                  setBmSearch(e.target.value)
                  setBmVisibleCount(8)
                }}
                placeholder="ค้นหาในบุ๊กมาร์กที่บันทึกไว้..."
              />
            </div>
          )}

          {bookmarks.length === 0 ? (
            <div className="yts-center-state yts-bookmarks-empty">
              <i className="ti ti-bookmark-off" style={{ fontSize: 30, opacity: 0.35 }} />
              <span>ยังไม่มีช่วงเวลาที่บันทึกไว้</span>
              <p>กดไอคอนบุ๊กมาร์กที่ผลการค้นหาหรือในหน้าต่างเล่นคลิป เพื่อเก็บช่วงเวลาสำคัญไว้ฟังย้อนหลัง</p>
            </div>
          ) : filteredBookmarks.length === 0 ? (
            <div className="yts-center-state">
              <span>ไม่พบบุ๊กมาร์กที่ตรงกับ “{bmSearch}”</span>
            </div>
          ) : (
            <>
              <div className="yts-bookmark-list">
                {visibleBookmarks.map((bm) => {
                  const startSec = Math.max(0, Math.floor(Number(bm.start) || 0))
                  const ts = bm.timestamp || formatSeconds(startSec)
                  const bKey = getBookmarkKey(bm.video_id, startSec)
                  const checked = bmSelectedKeys.includes(bKey)
                  const thumb = `https://img.youtube.com/vi/${bm.video_id}/mqdefault.jpg`
                  const playPayload = {
                    videoId: bm.video_id,
                    title: bm.video_title,
                    start: startSec,
                    timestamp: ts,
                    text: bm.text,
                  }

                  return (
                    <article
                      key={bKey}
                      className={`yts-bookmark-item ${bmSelectMode && checked ? "selected" : ""}`}
                    >
                      {bmSelectMode && (
                        <label className="yts-bm-checkbox">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBmKey(bKey)}
                            aria-label={`เลือก ${bm.video_title}`}
                          />
                        </label>
                      )}

                      <button
                        type="button"
                        className="yts-thumb-btn yts-bm-thumb"
                        onClick={() => (bmSelectMode ? toggleBmKey(bKey) : handleOpenPlayer(playPayload))}
                        aria-label={`เล่น ${bm.video_title} ที่ ${ts}`}
                      >
                        <img src={thumb} alt={bm.video_title || "ภาพปกคลิป"} loading="lazy" />
                        <span className="yts-thumb-play">
                          <i className="ti ti-player-play-filled" />
                        </span>
                        <span className="yts-thumb-ts">{ts}</span>
                      </button>

                      <div className="yts-bm-body">
                        <h3
                          className="yts-result-title"
                          onClick={() => (bmSelectMode ? toggleBmKey(bKey) : handleOpenPlayer(playPayload))}
                        >
                          {bm.video_title || `วิดีโอ (${bm.video_id})`}
                        </h3>

                        {bm.text && (
                          <blockquote
                            className="yts-bm-quote"
                            onClick={() => (bmSelectMode ? toggleBmKey(bKey) : handleOpenPlayer(playPayload))}
                          >
                            “{bm.text}”
                          </blockquote>
                        )}

                        {!bmSelectMode && (
                          <div className="yts-bm-actions">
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
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>

              {filteredBookmarks.length > bmVisibleCount && (
                <div className="yts-loadmore-wrap">
                  <button
                    type="button"
                    className="yts-fallback-btn"
                    onClick={() => setBmVisibleCount((c) => c + 10)}
                  >
                    แสดงเพิ่ม (เหลืออีก {filteredBookmarks.length - bmVisibleCount} รายการ)
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          {/* Clean Idle Discovery: balanced 3×2 starter grid */}
          {isIdle && (
            <div className="yts-discovery">
              <span className="yts-starter-label">เริ่มจากเรื่อง</span>

              <div className="yts-starter-grid">
                {BEGINNER_TOPICS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className={`yts-starter-card tone-${item.tone}`}
                    onClick={() => {
                      setQuery(item.query)
                      setMode(item.mode)
                      runSearch({
                        overrideQuery: item.query,
                        overrideMode: item.mode,
                        skipAutoDetect: true,
                      })
                    }}
                  >
                    <span className="yts-starter-icon">
                      <i className={`ti ${item.icon}`} />
                    </span>
                    <span className="yts-starter-copy">
                      <span className="yts-starter-title">{item.label}</span>
                      <span className="yts-starter-sub">{item.sub}</span>
                    </span>
                    <i className="ti ti-arrow-up-right yts-starter-arrow" />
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
              {/* Clean Filter Toolbar: Channel Dropdown + Result Type Pills + Series Dropdown */}
              <div className="yts-filter-toolbar">
                <div className="yts-result-filters" role="tablist" aria-label="กรองช่องและประเภทผลลัพธ์">
                  {channels.length > 1 && (
                    <YtsDropdown
                      value={selectedChannel}
                      options={compactChannelOptions}
                      placeholder="ทุกช่อง"
                      icon="ti-brand-youtube"
                      ariaLabel="เลือกช่อง YouTube"
                      active={selectedChannel !== "all"}
                      onChange={handleSelectChannel}
                    />
                  )}

                  {results.length > 0 &&
                    [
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

                {/* Series Dropdown from data.related_playlists */}
                {relatedPlaylists.length > 0 && (
                  <div className="yts-series-bar">
                    <YtsDropdown
                      value={selectedPlaylist?._key || ""}
                      options={seriesDropdownOptions}
                      placeholder={`เลือกชุดซีรีส์ (ทั้งหมด ${relatedPlaylists.length} ชุด)`}
                      icon="ti-playlist"
                      searchable
                      searchPlaceholder="ค้นหาชื่อชุดซีรีส์..."
                      ariaLabel="เลือกชุดซีรีส์"
                      active={Boolean(selectedPlaylist)}
                      onChange={handleSelectPlaylist}
                      maxWidth="360px"
                    />

                    {selectedPlaylist && (
                      <span className="yts-series-active-chip">
                        <span className="yts-series-chip-text">{selectedPlaylist.title}</span>
                        <button
                          type="button"
                          className="yts-series-chip-clear"
                          onClick={handleClearPlaylist}
                          aria-label="ล้างตัวกรองชุดซีรีส์"
                          title="ล้างตัวกรองชุดซีรีส์"
                        >
                          ×
                        </button>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="yts-results-meta">
                <span>
                  พบ <strong>{totalVideos.toLocaleString()}</strong> คลิป
                </span>
                {suggestedModeObj && (
                  <button
                    type="button"
                    className="yts-inline-link"
                    title={resolvedSuggestion.reason || undefined}
                    onClick={() => {
                      setMode(suggestedModeObj.id)
                      runSearch({
                        overrideQuery: lastSearchedQuery,
                        overrideMode: suggestedModeObj.id,
                        skipAutoDetect: true,
                      })
                    }}
                  >
                    ลองแบบ “{suggestedModeObj.label}” →
                  </button>
                )}
              </div>

              {(aiHint || expandedQueries.length > 0 || refineSuggestions.length > 0) && (
                <div className="yts-ai-hint-box">
                  <div className="yts-ai-hint-row">
                    <div className="yts-ai-hint-summary">
                      <i className="ti ti-sparkles" />
                      <span title={aiHint || undefined}>
                        {aiHint || "AI ขยายคำค้นหาให้แล้ว"}
                      </span>
                    </div>
                    {(expandedQueries.length > 0 || refineSuggestions.length > 0) && (
                      <button
                        type="button"
                        className="yts-ai-toggle-btn"
                        aria-expanded={aiCluesOpen}
                        onClick={() => setAiCluesOpen((v) => !v)}
                      >
                        {aiCluesOpen ? "ซ่อนเบาะแส ▲" : "เพิ่มเบาะแส ▼"}
                      </button>
                    )}
                  </div>

                  {aiCluesOpen && (expandedQueries.length > 0 || refineSuggestions.length > 0) && (
                    <div className="yts-ai-clues-panel">
                      {expandedQueries.length > 0 && (
                        <div className="yts-ai-clues-group">
                          <span className="yts-ai-clues-label">คำค้นที่ขยายเพิ่ม:</span>
                          <div className="yts-ai-clues-chips">
                            {expandedQueries.map((eq, i) => (
                              <span key={`${eq}-${i}`} className="yts-expanded-tag">
                                {eq}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {refineSuggestions.length > 0 && (
                        <div className="yts-ai-clues-group">
                          <span className="yts-ai-clues-label">เพิ่มเบาะแสเพื่อเจาะจงขึ้น:</span>
                          <div className="yts-ai-clues-chips">
                            {refineSuggestions.map((hint, i) => (
                              <button
                                key={`${hint}-${i}`}
                                type="button"
                                className="yts-refine-btn"
                                onClick={() => handleApplyRefineHint(hint)}
                              >
                                + {hint}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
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
                        runSearch({
                          overrideQuery: lastSearchedQuery,
                          overrideMode: suggestedModeObj.id,
                          skipAutoDetect: true,
                        })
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
