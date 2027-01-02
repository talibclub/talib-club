import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useSearchParams } from "react-router-dom"
import { doc, getDoc, updateDoc } from "firebase/firestore"
import toast from "react-hot-toast"
import { db } from "../lib/firebase.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import {
  AUTHENTIC_DUAS,
  DUA_CATEGORIES,
  ADHKAR_EDITIONS,
  getMorningAdhkar,
  getEveningAdhkar,
  getAfterPrayerWird,
  getSleepAdhkar,
} from "../data/duas.js"
import { getDuaAudioUrl } from "../data/duaAudio.js"
import { usePWA } from "../hooks/usePWA.js"
import { detectDevicePlatform, openInstallPicker } from "../utils/appInstall.js"
import IslamicShareCardModal from "../components/IslamicShareCardModal.jsx"
import AudioScrubBar from "../components/AudioScrubBar.jsx"
import {
  downloadAdhkarOfflinePack,
  getOfflinePackStatus,
  clearOfflinePack,
} from "../utils/offlinePack.js"
import "../styles/duas.css"

const DUA_SPEED_OPTIONS = [1.0, 1.15, 1.25, 1.4]

const AR_SIZES = {
  sm: "clamp(20px, 5vw, 24px)",
  md: "clamp(23px, 5.8vw, 28px)",
  lg: "clamp(26px, 6.6vw, 33px)",
  xl: "clamp(30px, 7.5vw, 38px)",
}
const AR_SIZE_OPTIONS = [
  { id: "sm", label: "เล็ก" },
  { id: "md", label: "กลาง" },
  { id: "lg", label: "ใหญ่" },
  { id: "xl", label: "ใหญ่มาก" },
]

const AR_ORNAMENT_RE = /(۝|۞|ۚ|ۗ|ۖ|ۙ|ۛ)/g
const AR_ORNAMENT_SET = new Set(["۝", "۞", "ۚ", "ۗ", "ۖ", "ۙ", "ۛ"])

// Highlight Qur'anic verse/waqf ornaments in warm gold/emerald for joyful, effortless Arabic reading
function renderStyledArabic(text) {
  if (!text) return null
  const parts = String(text).split(AR_ORNAMENT_RE)
  return parts.map((part, idx) =>
    AR_ORNAMENT_SET.has(part)
      ? <span key={idx} className="ar-ornament">{part}</span>
      : part
  )
}

function getTodayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

const GUIDED_MODES = new Set(["morning", "evening", "after_prayer", "sleep"])

const MODE_META = {
  morning: {
    label: "อัซการ์ยามเช้า",
    shortLabel: "เช้า",
    seoTitle: "อัซการ์ยามเช้าฉบับสมบูรณ์ | Talib Club",
    badge: "อัซการ์ยามเช้า",
    ornament: "✦ ❖ ✦",
    sourceTag: null,
  },
  evening: {
    label: "อัซการ์ยามเย็น",
    shortLabel: "เย็น",
    seoTitle: "อัซการ์ยามเย็นฉบับสมบูรณ์ | Talib Club",
    badge: "อัซการ์ยามเย็น",
    ornament: "✦ ☾ ✦",
    sourceTag: null,
  },
  after_prayer: {
    label: "วิริดหลังละหมาด",
    shortLabel: "หลังละหมาด",
    seoTitle: "วิริดและอัซการ์หลังละหมาดฟัรฎู (หิสนุลมุสลิม) | Talib Club",
    badge: "วิริดหลังละหมาด",
    ornament: "✦ ۞ ✦",
    sourceTag: "หิสนุลมุสลิม · บทที่ 25",
  },
  sleep: {
    label: "อัซการ์ก่อนนอน",
    shortLabel: "ก่อนนอน",
    seoTitle: "อัซการ์ก่อนนอนฉบับสมบูรณ์ (หิสนุลมุสลิม) | Talib Club",
    badge: "อัซการ์ก่อนนอน",
    ornament: "✦ ☽ ✦",
    sourceTag: "หิสนุลมุสลิม · บทที่ 28",
  },
  all: {
    label: "คลังดุอาอ์",
    shortLabel: "คลังดุอาอ์",
    seoTitle: "คลังดุอาอ์และอัซการ์ศอเฮียะฮ์ | Talib Club",
    badge: "คลังดุอาอ์และอัซการ์",
    ornament: "❖",
    sourceTag: null,
  },
}

function getInitialMode(paramMode) {
  if (paramMode && MODE_META[paramMode]) return paramMode
  const hour = new Date().getHours()
  if (hour >= 15 || hour < 3) return "evening"
  return "morning"
}

const DUA_BOOKMARK_PREFIX = "talib_dua_bookmarks_v1:"

function readDuaBookmarks(uid) {
  try {
    const raw = localStorage.getItem(`${DUA_BOOKMARK_PREFIX}${uid || "guest"}`)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeDuaBookmarks(uid, list) {
  try {
    localStorage.setItem(`${DUA_BOOKMARK_PREFIX}${uid || "guest"}`, JSON.stringify(list))
  } catch { /* ignore */ }
}

export default function Duas({ go, theme, setTheme, authState }) {
  const uid = authState?.user?.uid || null
  const [searchParams, setSearchParams] = useSearchParams()
  const [mode, setMode] = useState(() => getInitialMode(searchParams.get("mode")))
  const [edition, setEdition] = useState(() => {
    try {
      const saved = localStorage.getItem("talib_adhkar_edition")
      if (saved && ADHKAR_EDITIONS.some(e => e.id === saved)) return saved
    } catch { /* ignore */ }
    return "hisn"
  })
  const [focusIdx, setFocusIdx] = useState(0)
  const [category, setCategory] = useState("all")
  const [search, setSearch] = useState("")
  const [offlineStatus, setOfflineStatus] = useState(() => getOfflinePackStatus())
  const [offlineProgress, setOfflineProgress] = useState(null)

  const handleDownloadOfflineAdhkar = async () => {
    if (offlineProgress) return
    setOfflineProgress({ completed: 0, total: 1, pct: 0 })
    try {
      const { cachedCount, total } = await downloadAdhkarOfflinePack((p) => setOfflineProgress(p))
      setOfflineStatus(getOfflinePackStatus())
      if (cachedCount > 0) {
        toast.success(`บันทึกเสียงอัซการ์และดุอาอ์ออฟไลน์แล้ว (${cachedCount}/${total} ไฟล์)`)
      } else {
        toast.error("ไม่สามารถโหลดไฟล์ออฟไลน์ได้ กรุณาตรวจสอบอินเทอร์เน็ต")
      }
    } finally {
      setOfflineProgress(null)
    }
  }

  const handleClearOfflineAdhkar = async () => {
    await clearOfflinePack("adhkar")
    setOfflineStatus(getOfflinePackStatus())
    toast.success("ล้างแคชเสียงอัซการ์ออฟไลน์แล้ว")
  }

  // Clean modal sheets
  const [openSheet, setOpenSheet] = useState(null) // null | "settings" | "index" | "edition" | "install"
  const [showTranslit, setShowTranslit] = useState(false)
  const [showTranslation, setShowTranslation] = useState(false)
  const [peekMeaningId, setPeekMeaningId] = useState(null)
  const [autoAdvance, setAutoAdvance] = useState(true)
  const [arSize, setArSize] = useState("md")
  const [tapPulse, setTapPulse] = useState(false)
  const { isInstalled } = usePWA()
  const isAndroid = detectDevicePlatform() === "android"

  const hasTtsSupport = typeof window !== "undefined" && Boolean(window.speechSynthesis)
  const canPlayDuaAudio = useCallback((duaId) => Boolean(getDuaAudioUrl(duaId, mode)) || hasTtsSupport, [hasTtsSupport, mode])

  const todayKey = getTodayKey()
  const storageKey = `talib_adhkar_progress_${todayKey}_${mode}`

  const autoAdvanceRef = useRef(null)
  const touchStartRef = useRef(null)
  const audioRef = useRef(null)
  const audioTimerRef = useRef(null)
  const audioSessionRef = useRef({ active: false, continuous: false, id: null, round: 0, totalRounds: 1 })
  const [playingId, setPlayingId] = useState(null)
  const [audioLoadingId, setAudioLoadingId] = useState(null)
  const [duaAudioPaused, setDuaAudioPaused] = useState(false)
  const [duaAudioMuted, setDuaAudioMuted] = useState(false)
  const [isContinuousPlay, setIsContinuousPlay] = useState(false)
  const [audioRoundInfo, setAudioRoundInfo] = useState(null) // { round, total }
  const [duaAudioTime, setDuaAudioTime] = useState(0)
  const [duaAudioDuration, setDuaAudioDuration] = useState(0)
  const [shareDua, setShareDua] = useState(null)
  const audioMutedRef = useRef(false)
  const [audioSpeed, setAudioSpeed] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("talib_dua_speed"))
      if (DUA_SPEED_OPTIONS.includes(saved)) return saved
    } catch { /* ignore */ }
    return 1.15
  })
  const audioSpeedRef = useRef(audioSpeed)

  useEffect(() => {
    audioSpeedRef.current = audioSpeed
    try { localStorage.setItem("talib_dua_speed", String(audioSpeed)) } catch { /* ignore */ }
    if (audioRef.current) {
      try { audioRef.current.playbackRate = audioSpeed } catch { /* ignore */ }
    }
  }, [audioSpeed])

  const cycleAudioSpeed = useCallback(() => {
    setAudioSpeed((cur) => {
      const idx = DUA_SPEED_OPTIONS.indexOf(cur)
      return DUA_SPEED_OPTIONS[(idx + 1) % DUA_SPEED_OPTIONS.length]
    })
  }, [])

  const toggleMuteDuaAudio = useCallback(() => {
    setDuaAudioMuted((prev) => {
      const next = !prev
      audioMutedRef.current = next
      if (audioRef.current) {
        try { audioRef.current.muted = next } catch { /* ignore */ }
      }
      return next
    })
  }, [])

  const stopAudio = useCallback(() => {
    audioSessionRef.current = { active: false, continuous: false, id: null, round: 0, totalRounds: 1 }
    if (audioTimerRef.current) {
      clearTimeout(audioTimerRef.current)
      audioTimerRef.current = null
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.src = ""
      } catch { /* ignore */ }
      audioRef.current = null
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try { window.speechSynthesis.cancel() } catch { /* ignore */ }
    }
    setPlayingId(null)
    setAudioLoadingId(null)
    setDuaAudioPaused(false)
    setIsContinuousPlay(false)
    setAudioRoundInfo(null)
    setDuaAudioTime(0)
    setDuaAudioDuration(0)
  }, [])

  const togglePauseDuaAudio = useCallback(() => {
    const el = audioRef.current
    if (el) {
      if (el.paused) {
        el.play().then(() => setDuaAudioPaused(false)).catch(() => {})
      } else {
        el.pause()
        setDuaAudioPaused(true)
      }
      return
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume()
        setDuaAudioPaused(false)
      } else if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause()
        setDuaAudioPaused(true)
      }
    }
  }, [])

  const seekDuaAudio = useCallback((sec) => {
    const el = audioRef.current
    if (!el || !Number.isFinite(sec)) return
    const dur = Number.isFinite(el.duration) ? el.duration : 0
    const target = Math.max(0, dur > 0 ? Math.min(dur, sec) : sec)
    try {
      el.currentTime = target
      setDuaAudioTime(target)
    } catch { /* ignore */ }
  }, [])

  const startPlayOneRound = useCallback((dua, arOverride, onRoundFinished) => {
    const url = getDuaAudioUrl(dua.id, mode)
    const arText = arOverride || (mode === "evening" && dua.arEvening ? dua.arEvening : dua.ar) || ""

    const runTts = () => {
      if (typeof window === "undefined" || !window.speechSynthesis || !arText) {
        toast.error("อุปกรณ์นี้ไม่รองรับการเล่นเสียงอ่าน")
        stopAudio()
        return
      }
      try {
        window.speechSynthesis.cancel()
        const utter = new window.SpeechSynthesisUtterance(String(arText))
        utter.lang = "ar-SA"
        const voices = window.speechSynthesis.getVoices?.() || []
        const arabicVoice =
          voices.find((v) => /^ar(-SA|-EG|-AE)?$/i.test(v.lang)) ||
          voices.find((v) => /^ar/i.test(v.lang))
        if (arabicVoice) utter.voice = arabicVoice
        utter.rate = Math.min(1.5, Math.max(0.85, audioSpeedRef.current))
        utter.onstart = () => {
          setAudioLoadingId(null)
          setPlayingId(dua.id)
        }
        utter.onend = () => {
          if (audioSessionRef.current.active && audioSessionRef.current.id === dua.id) {
            onRoundFinished()
          }
        }
        utter.onerror = () => {
          stopAudio()
        }
        setAudioLoadingId(null)
        setPlayingId(dua.id)
        window.speechSynthesis.speak(utter)
      } catch {
        stopAudio()
      }
    }

    if (!url) {
      runTts()
      return
    }

    try {
      const audio = new window.Audio(url)
      audio.playbackRate = audioSpeedRef.current
      audio.muted = audioMutedRef.current
      audioRef.current = audio
      setDuaAudioPaused(false)
      setDuaAudioTime(0)
      setDuaAudioDuration(0)
      setAudioLoadingId(dua.id)
      audio.ontimeupdate = () => {
        if (audioRef.current !== audio) return
        setDuaAudioTime(Number.isFinite(audio.currentTime) ? audio.currentTime : 0)
      }
      audio.onloadedmetadata = () => {
        if (audioRef.current !== audio) return
        setDuaAudioDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
      }
      audio.onplaying = () => {
        if (audioRef.current !== audio) return
        setAudioLoadingId(null)
        setPlayingId(dua.id)
      }
      audio.onended = () => {
        if (audioRef.current !== audio) return
        audioRef.current = null
        if (audioSessionRef.current.active && audioSessionRef.current.id === dua.id) {
          onRoundFinished()
        }
      }
      audio.onerror = () => {
        if (audioRef.current !== audio) return
        audioRef.current = null
        runTts()
      }
      const playPromise = audio.play()
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          if (audioRef.current !== audio) return
          audioRef.current = null
          runTts()
        })
      }
    } catch {
      runTts()
    }
  }, [mode, stopAudio])

  const [counts, setCounts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}")
    } catch {
      return {}
    }
  })

  const incrementCountQuiet = useCallback((dua) => {
    if (!dua?.id) return
    setCounts((prev) => {
      const cur = prev[dua.id] || 0
      const target = dua.count || 1
      if (cur >= target) return prev
      const next = cur + 1
      const updated = { ...prev, [dua.id]: next }
      try { localStorage.setItem(storageKey, JSON.stringify(updated)) } catch { /* ignore */ }
      return updated
    })
  }, [storageKey])

  const playDhikrAtRef = useRef(null)

  const playDhikrAt = useCallback((list, idx, continuous) => {
    const dua = list[idx]
    if (!dua) {
      stopAudio()
      if (continuous) toast.success("ฟังอัซการ์ครบทุกบทแล้ว อัลฮัมดุลิลลาฮ์")
      return
    }
    const target = Math.max(1, Number(dua.count || 1))
    // In continuous playlist mode, repeat exact count for <=10x adhkar (e.g. 3x, 7x) and 1x for 100x items so the playlist flows smoothly
    const totalRounds = continuous ? (target <= 10 ? target : 1) : target
    const arText = (mode === "evening" && dua.arEvening) ? dua.arEvening : (dua.ar || "")

    const runRound = (roundNum) => {
      audioSessionRef.current = { active: true, continuous, id: dua.id, round: roundNum, totalRounds }
      setIsContinuousPlay(continuous)
      setAudioRoundInfo(totalRounds > 1 ? { round: roundNum, total: totalRounds } : null)

      startPlayOneRound(dua, arText, () => {
        if (!audioSessionRef.current.active) return
        if (GUIDED_MODES.has(mode)) {
          incrementCountQuiet(dua)
        }
        if (roundNum < totalRounds) {
          audioTimerRef.current = setTimeout(() => {
            if (audioSessionRef.current.active) runRound(roundNum + 1)
          }, 500)
        } else if (continuous) {
          const nextIdx = idx + 1
          if (nextIdx < list.length) {
            audioTimerRef.current = setTimeout(() => {
              if (!audioSessionRef.current.active) return
              setFocusIdx(nextIdx)
              playDhikrAtRef.current?.(list, nextIdx, true)
            }, 700)
          } else {
            stopAudio()
            toast.success("ฟังอัซการ์ครบทุกบทแล้ว อัลฮัมดุลิลลาฮ์")
          }
        } else {
          stopAudio()
        }
      })
    }

    runRound(1)
  }, [mode, startPlayOneRound, incrementCountQuiet, stopAudio])

  useEffect(() => {
    playDhikrAtRef.current = playDhikrAt
  }, [playDhikrAt])

  const togglePlayDua = useCallback((e, dua, arOverride) => {
    e?.stopPropagation?.()
    if (!dua?.id) return
    if (!isContinuousPlay && (playingId === dua.id || audioLoadingId === dua.id)) {
      stopAudio()
      return
    }
    stopAudio()
    // For single dua in All Duas library (count=1) or single dhikr in Focus Mode (repeats exact count)
    const arText = arOverride || (mode === "evening" && dua.arEvening ? dua.arEvening : dua.ar) || ""
    const target = GUIDED_MODES.has(mode) ? Math.max(1, Number(dua.count || 1)) : 1
    const runRound = (roundNum) => {
      audioSessionRef.current = { active: true, continuous: false, id: dua.id, round: roundNum, totalRounds: target }
      setIsContinuousPlay(false)
      setAudioRoundInfo(target > 1 ? { round: roundNum, total: target } : null)
      startPlayOneRound(dua, arText, () => {
        if (!audioSessionRef.current.active) return
        if (GUIDED_MODES.has(mode)) incrementCountQuiet(dua)
        if (roundNum < target) {
          audioTimerRef.current = setTimeout(() => {
            if (audioSessionRef.current.active) runRound(roundNum + 1)
          }, 500)
        } else {
          stopAudio()
        }
      })
    }
    runRound(1)
  }, [mode, playingId, audioLoadingId, isContinuousPlay, stopAudio, startPlayOneRound, incrementCountQuiet])

  const togglePlayContinuous = useCallback((e, list, startIdx) => {
    e?.stopPropagation?.()
    if (isContinuousPlay) {
      stopAudio()
      return
    }
    stopAudio()
    playDhikrAt(list, startIdx, true)
  }, [isContinuousPlay, stopAudio, playDhikrAt])

  // Stop audio when switching mode, edition, or leaving page
  useEffect(() => {
    stopAudio()
  }, [mode, edition, stopAudio])

  useEffect(() => () => stopAudio(), [stopAudio])

  useEffect(() => {
    if (!tapPulse) return
    const t = setTimeout(() => setTapPulse(false), 240)
    return () => clearTimeout(t)
  }, [tapPulse])

  // Saved / bookmarked duas for คลังดุอาอ์ (isolated per uid/guest + synced to Firestore when signed in)
  const [bookmarkedIds, setBookmarkedIds] = useState(() => readDuaBookmarks(uid))

  useEffect(() => {
    setBookmarkedIds(readDuaBookmarks(uid))
    if (!uid) return
    let cancelled = false
    getDoc(doc(db, "users", uid))
      .then((snap) => {
        if (cancelled) return
        const remote = snap.exists() && Array.isArray(snap.data()?.duaBookmarks)
          ? snap.data().duaBookmarks
          : []
        setBookmarkedIds(remote)
        writeDuaBookmarks(uid, remote)
      })
      .catch(() => { /* fallback to local cache */ })
    return () => { cancelled = true }
  }, [uid])

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds])

  const toggleBookmark = useCallback((dua) => {
    if (!dua?.id) return
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(10)
    }
    setBookmarkedIds(prev => {
      const exists = prev.includes(dua.id)
      const next = exists ? prev.filter(id => id !== dua.id) : [dua.id, ...prev]
      writeDuaBookmarks(uid, next)
      if (uid) {
        updateDoc(doc(db, "users", uid), { duaBookmarks: next }).catch(() => {})
      }
      toast.success(
        exists
          ? "นำออกจากบุ๊กมาร์กแล้ว"
          : (uid ? "บันทึกดุอาอ์ลงบัญชีแล้ว" : "บันทึกดุอาอ์ไว้ในเครื่องนี้แล้ว"),
        { duration: 1500 }
      )
      return next
    })
  }, [uid])

  useEffect(() => {
    const m = searchParams.get("mode")
    if (m && MODE_META[m]) {
      setMode(m)
      setFocusIdx(0)
    }
  }, [searchParams])

  useEffect(() => {
    try {
      setCounts(JSON.parse(localStorage.getItem(storageKey) || "{}") )
    } catch {
      setCounts({})
    }
  }, [storageKey])

  useEffect(() => {
    return () => {
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
    }
  }, [])

  const switchMode = (nextMode) => {
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
    stopAudio()
    setMode(nextMode)
    setFocusIdx(0)
    setOpenSheet(null)
    setSearchParams({ mode: nextMode }, { replace: nextMode === mode })
    window.scrollTo(0, 0)
  }

  const morningList = useMemo(() => getMorningAdhkar(edition), [edition])
  const eveningList = useMemo(() => getEveningAdhkar(edition), [edition])
  const afterPrayerList = useMemo(() => getAfterPrayerWird(), [])
  const sleepList = useMemo(() => getSleepAdhkar(), [])
  const activeEditionObj = useMemo(
    () => ADHKAR_EDITIONS.find(e => e.id === edition) || ADHKAR_EDITIONS[0],
    [edition]
  )
  const activeModeMeta = MODE_META[mode] || MODE_META.morning
  const isMorningOrEvening = mode === "morning" || mode === "evening"

  const categoryCounts = useMemo(() => {
    const map = { all: AUTHENTIC_DUAS.length, saved: bookmarkedIds.length }
    for (const d of AUTHENTIC_DUAS) {
      map[d.category] = (map[d.category] || 0) + 1
    }
    return map
  }, [bookmarkedIds.length])

  const selectEdition = (nextEdition) => {
    setEdition(nextEdition)
    setFocusIdx(0)
    setOpenSheet(null)
    try { localStorage.setItem("talib_adhkar_edition", nextEdition) } catch { /* ignore */ }
    const edObj = ADHKAR_EDITIONS.find(e => e.id === nextEdition)
    if (edObj) toast.success(`เปลี่ยนเป็น${edObj.fullLabel}`, { duration: 1800 })
    window.scrollTo(0, 0)
  }

  const activeList = useMemo(() => {
    if (mode === "morning") return morningList
    if (mode === "evening") return eveningList
    if (mode === "after_prayer") return afterPrayerList
    if (mode === "sleep") return sleepList
    const q = search.trim().toLowerCase()
    return AUTHENTIC_DUAS.filter(d => {
      if (category === "saved" && !bookmarkedSet.has(d.id)) return false
      if (category !== "all" && category !== "saved" && d.category !== category) return false
      if (!q) return true
      return (
        d.title.toLowerCase().includes(q) ||
        d.th.toLowerCase().includes(q) ||
        d.translit.toLowerCase().includes(q) ||
        d.ar.includes(q) ||
        d.source.toLowerCase().includes(q)
      )
    })
  }, [mode, morningList, eveningList, afterPrayerList, sleepList, category, search, bookmarkedSet])

  const isGuidedAdhkar = GUIDED_MODES.has(mode)
  const safeFocusIdx = Math.min(focusIdx, Math.max(0, activeList.length - 1))
  const currentDua = isGuidedAdhkar ? activeList[safeFocusIdx] : null

  const completedInMode = useMemo(() => {
    return activeList.filter(d => (counts[d.id] || 0) >= d.count).length
  }, [activeList, counts])

  const progressPct = activeList.length ? Math.round((completedInMode / activeList.length) * 100) : 0
  const allCompleted = isGuidedAdhkar && activeList.length > 0 && completedInMode === activeList.length

  const tapCount = useCallback((dua, allowAutoAdvance = false) => {
    if (!dua) return
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(14)
    }
    setTapPulse(true)
    setCounts(prev => {
      const cur = prev[dua.id] || 0
      const next = cur >= dua.count ? 0 : cur + 1
      const updated = { ...prev, [dua.id]: next }
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated))
      } catch { /* ignore */ }

      if (next === dua.count && allowAutoAdvance && autoAdvance) {
        if (safeFocusIdx < activeList.length - 1) {
          if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current)
          autoAdvanceRef.current = setTimeout(() => {
            setFocusIdx(idx => Math.min(idx + 1, activeList.length - 1))
            window.scrollTo({ top: 0, behavior: "smooth" })
          }, 360)
        }
      }
      return updated
    })
  }, [storageKey, safeFocusIdx, activeList.length, autoAdvance])

  // Keyboard navigation in Focus Mode (Left/Right/Space)
  useEffect(() => {
    if (!isGuidedAdhkar || openSheet) return
    const onKey = (e) => {
      if (e.target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(e.target.tagName)) return
      if (e.key === "ArrowRight") {
        setFocusIdx(i => Math.min(i + 1, activeList.length - 1))
      } else if (e.key === "ArrowLeft") {
        setFocusIdx(i => Math.max(i - 1, 0))
      } else if (e.key === " ") {
        e.preventDefault()
        tapCount(currentDua, true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [isGuidedAdhkar, openSheet, activeList.length, currentDua, tapCount])

  const onTouchStart = (e) => {
    if (e.touches.length !== 1) return
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }

  const onTouchEnd = (e) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y
    touchStartRef.current = null
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        setFocusIdx(i => Math.min(i + 1, activeList.length - 1))
      } else {
        setFocusIdx(i => Math.max(i - 1, 0))
      }
    }
  }

  const resetProgress = () => {
    setCounts({})
    setFocusIdx(0)
    try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
    toast.success("รีเซ็ตตัวนับวันนี้แล้ว")
  }

  const copyDua = async (e, dua, arText, thText) => {
    if (e) e.stopPropagation()
    const text = [
      dua.title,
      "",
      arText,
      "",
      `คำแปล: ${thText}`,
      `ที่มา: ${dua.source} (${dua.grade})`,
    ].join("\n")
    try {
      await navigator.clipboard.writeText(text)
      toast.success("คัดลอกบทดุอาอ์แล้ว")
    } catch {
      toast.error("คัดลอกไม่สำเร็จ")
    }
  }

  return (
    <div className={`adhkar-app ${isGuidedAdhkar ? `is-focus-mode theme-${mode}` : ""}`}>
      <SEOHead
        title={activeModeMeta.seoTitle}
        description="อัซการ์ยามเช้า ยามเย็น วิริดหลังละหมาด และอัซการ์ก่อนนอนฉบับสมบูรณ์ตามหิสนุลมุสลิม ตรวจสอบความศอเฮียะฮ์จาก Al-Maktaba Al-Shamela พร้อมเสียงอ่านจริง"
        canonical={`${BASE_URL}/duas`}
      />

      {/* Minimal Distraction-Free App Top Bar */}
      <header className="adhkar-topbar">
        <button
          type="button"
          className="adhkar-top-btn"
          onClick={() => (go ? go("home") : window.history.back())}
          title="กลับหน้าหลัก"
          aria-label="กลับหน้าหลัก"
        >
          <i className="ti ti-arrow-left" style={{ fontSize: 20 }} />
        </button>

        <div className="adhkar-mode-pills" role="tablist" aria-label="เลือกโหมดอัซการ์">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "morning"}
            className={`adhkar-mode-pill ${mode === "morning" ? "active" : ""}`}
            onClick={() => switchMode("morning")}
          >
            <i className="ti ti-sun-high" /> เช้า
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "evening"}
            className={`adhkar-mode-pill ${mode === "evening" ? "active" : ""}`}
            onClick={() => switchMode("evening")}
          >
            <i className="ti ti-moon-stars" /> เย็น
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "after_prayer"}
            className={`adhkar-mode-pill ${mode === "after_prayer" ? "active" : ""}`}
            onClick={() => switchMode("after_prayer")}
          >
            <i className="ti ti-building-mosque" /> หลังละหมาด
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "sleep"}
            className={`adhkar-mode-pill ${mode === "sleep" ? "active" : ""}`}
            onClick={() => switchMode("sleep")}
          >
            <i className="ti ti-bed" /> ก่อนนอน
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "all"}
            className={`adhkar-mode-pill ${mode === "all" ? "active" : ""}`}
            onClick={() => switchMode("all")}
          >
            <i className="ti ti-book-2" /> คลังดุอาอ์
          </button>
        </div>

        <div className="adhkar-top-right">
          {(!isInstalled || isAndroid) && (
            <button
              type="button"
              className="adhkar-top-btn"
              onClick={() => openInstallPicker({ source: "duas" })}
              title="ติดตั้งแอปลงมือถือ"
              aria-label="ติดตั้งแอปลงมือถือ"
            >
              <i className="ti ti-download" style={{ fontSize: 18 }} />
            </button>
          )}
          {isGuidedAdhkar && (
            <button
              type="button"
              className={`adhkar-top-btn ${openSheet === "index" ? "active" : ""}`}
              onClick={() => setOpenSheet(s => (s === "index" ? null : "index"))}
              title="สารบัญบทอัซการ์ทั้งหมด"
              aria-label="สารบัญบทอัซการ์ทั้งหมด"
            >
              <i className="ti ti-list-check" style={{ fontSize: 19 }} />
            </button>
          )}
          <button
            type="button"
            className={`adhkar-top-btn ${openSheet === "settings" ? "active" : ""}`}
            onClick={() => setOpenSheet(s => (s === "settings" ? null : "settings"))}
            title="ตั้งค่าการอ่าน"
            aria-label="ตั้งค่าการอ่าน"
          >
            Aa
          </button>
          {setTheme && (
            <button
              type="button"
              className="adhkar-top-btn"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              title={theme === "dark" ? "สลับโหมดสว่าง" : "สลับโหมดมืด"}
              aria-label="สลับโหมดสี"
            >
              <i className={`ti ${theme === "dark" ? "ti-sun" : "ti-moon"}`} style={{ fontSize: 18 }} />
            </button>
          )}
        </div>
      </header>

      {/* Thin Progress Line */}
      {isGuidedAdhkar && (
        <div className="adhkar-progress-line" aria-hidden="true">
          <div className={`adhkar-progress-fill theme-${mode}`} style={{ width: `${progressPct}%` }} />
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════
          PURE FOCUS ADHKAR READER (Morning / Evening)
         ═══════════════════════════════════════════════════════ */}
      {isGuidedAdhkar && currentDua && (() => {
        const currentCount = counts[currentDua.id] || 0
        const done = currentCount >= currentDua.count
        const barPct = Math.min(100, Math.round((currentCount / Math.max(1, currentDua.count)) * 100))
        const titleText = mode === "evening" && currentDua.titleEvening ? currentDua.titleEvening : currentDua.title
        const arText = mode === "evening" && currentDua.arEvening ? currentDua.arEvening : currentDua.ar
        const translitText = mode === "evening" && currentDua.translitEvening ? currentDua.translitEvening : currentDua.translit
        const thText = mode === "evening" && currentDua.thEvening ? currentDua.thEvening : currentDua.th

        return (
          <>
            <div
              className="adhkar-focus-stage"
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              onClick={() => {
                if (!allCompleted) tapCount(currentDua, true)
              }}
            >
              {allCompleted && safeFocusIdx === activeList.length - 1 ? (
                <div className="adhkar-done-card" onClick={(e) => e.stopPropagation()}>
                  <div className="adhkar-done-icon">
                    <i className="ti ti-check" />
                  </div>
                  <h2 style={{ margin: "0 0 8px", fontSize: 20, color: "var(--text)" }}>
                    มาชาอัลลอฮ์! ครบทุกบทแล้ว
                  </h2>
                  <p style={{ margin: "0 0 20px", fontSize: 13.5, color: "var(--t2)", lineHeight: 1.7 }}>
                    ท่านอ่าน{activeModeMeta.label}ครบทั้ง {activeList.length} บทตามหิสนุลมุสลิมแล้ว ขออัลลอฮ์ทรงตอบรับและคุ้มครองท่าน
                  </p>
                  <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setFocusIdx(0)}>
                      ทบทวนตั้งแต่บทแรก
                    </button>
                    <button type="button" className="btn btn-teal btn-sm" onClick={resetProgress}>
                      รีเซ็ตเพื่ออ่านใหม่
                    </button>
                  </div>
                </div>
              ) : (
                <div key={`${mode}-${currentDua.id}`} className={`adhkar-reading-card ${tapPulse ? "is-pulsing" : ""} ${done ? "is-complete" : ""}`}>
                  <div className="adhkar-focus-meta" onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div className="adhkar-edition-wrap">
                        {isMorningOrEvening ? (
                          <button
                            type="button"
                            className="adhkar-edition-chip"
                            onClick={() => setOpenSheet(s => (s === "edition" ? null : "edition"))}
                            title="เปลี่ยนเวอร์ชันการเรียบเรียงอัซการ์"
                          >
                            <span>{activeEditionObj.label}</span>
                            <i className="ti ti-chevron-down" style={{ fontSize: 13 }} />
                          </button>
                        ) : (
                          <span className="adhkar-edition-chip is-static">
                            <span>{activeModeMeta.sourceTag}</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        className="adhkar-focus-step"
                        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }}
                        onClick={() => setOpenSheet(s => (s === "index" ? null : "index"))}
                      >
                        <span>บทที่ {safeFocusIdx + 1} / {activeList.length}</span>
                        <span style={{ opacity: 0.6 }}>·</span>
                        <span>เสร็จแล้ว {completedInMode}</span>
                      </button>
                    </div>

                    <div className="adhkar-card-head-actions">
                      <button
                        type="button"
                        className={`adhkar-audio-btn ${!isContinuousPlay && playingId === currentDua.id ? "playing" : ""}`}
                        onClick={(e) => togglePlayDua(e, currentDua, arText)}
                        title={
                          !isContinuousPlay && playingId === currentDua.id
                            ? "หยุดเสียงอ่านบทนี้"
                            : `ฟังเสียงอ่านบทนี้ (${currentDua.count || 1} ครั้ง)`
                        }
                        aria-label="ฟังเสียงอ่านบทนี้"
                      >
                        <i
                          className={`ti ${
                            !isContinuousPlay && audioLoadingId === currentDua.id
                              ? "ti-loader-2 spin"
                              : !isContinuousPlay && playingId === currentDua.id
                                ? "ti-player-stop-filled"
                                : "ti-volume"
                          }`}
                          style={{ fontSize: 15 }}
                        />
                        <span>
                          {!isContinuousPlay && playingId === currentDua.id
                            ? audioRoundInfo
                              ? `หยุด (${audioRoundInfo.round}/${audioRoundInfo.total})`
                              : "หยุด"
                            : currentDua.count > 1
                              ? `ฟัง (${currentDua.count}×)`
                              : "ฟังบทนี้"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={`adhkar-audio-btn ${isContinuousPlay ? "playing" : ""}`}
                        onClick={(e) => togglePlayContinuous(e, activeList, safeFocusIdx)}
                        title={isContinuousPlay ? "หยุดฟังต่อเนื่อง" : "ฟังอัซการ์ต่อเนื่องยาวๆ จนจบ"}
                        aria-label={isContinuousPlay ? "หยุดฟังต่อเนื่อง" : "ฟังต่อเนื่อง"}
                      >
                        <i
                          className={`ti ${
                            isContinuousPlay && audioLoadingId
                              ? "ti-loader-2 spin"
                              : isContinuousPlay
                                ? "ti-player-stop-filled"
                                : "ti-playlist"
                          }`}
                          style={{ fontSize: 15 }}
                        />
                        <span>
                          {isContinuousPlay
                            ? audioRoundInfo
                              ? `หยุด (${audioRoundInfo.round}/${audioRoundInfo.total})`
                              : "หยุดทั้งหมด"
                            : "ฟังยาวๆ"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="adhkar-top-btn"
                        onClick={() => setShareDua({
                          badge: activeModeMeta.badge,
                          title: titleText,
                          ar: arText,
                          translit: translitText,
                          th: thText,
                          source: currentDua.source || "",
                        })}
                        title="สร้างการ์ดแชร์บทนี้"
                        aria-label="สร้างการ์ดแชร์บทนี้"
                      >
                        <i className="ti ti-share-3" style={{ fontSize: 16 }} />
                      </button>
                      <button
                        type="button"
                        className="adhkar-top-btn"
                        onClick={(e) => copyDua(e, currentDua, arText, thText)}
                        title="คัดลอกบทนี้"
                        aria-label="คัดลอกบทนี้"
                      >
                        <i className="ti ti-copy" style={{ fontSize: 16 }} />
                      </button>
                    </div>
                  </div>

                  <h1 className="adhkar-focus-title">{titleText}</h1>

                  <div className="adhkar-ornament-rule" aria-hidden="true">
                    <span>{activeModeMeta.ornament}</span>
                  </div>

                  <div
                    className="adhkar-arabic-pure"
                    style={{ fontSize: AR_SIZES[arSize] }}
                  >
                    {renderStyledArabic(arText)}
                  </div>

                  <div className="adhkar-ornament-rule" aria-hidden="true">
                    <span>❖</span>
                  </div>

                  {showTranslit && (
                    <p className="adhkar-translit-pure">{translitText}</p>
                  )}

                  {(showTranslation || peekMeaningId === currentDua.id) ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      {!showTranslit && peekMeaningId === currentDua.id && (
                        <p className="adhkar-translit-pure">{translitText}</p>
                      )}
                      <p className="adhkar-th-pure">{thText}</p>
                      {!showTranslation && (
                        <div style={{ textAlign: "center", marginBottom: 14 }}>
                          <button
                            type="button"
                            className="adhkar-peek-btn"
                            onClick={() => setPeekMeaningId(null)}
                          >
                            ซ่อนความหมาย <i className="ti ti-chevron-up" style={{ fontSize: 13 }} />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ textAlign: "center", marginBottom: 18 }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="adhkar-peek-btn"
                        onClick={() => setPeekMeaningId(currentDua.id)}
                      >
                        <i className="ti ti-book-2" style={{ fontSize: 14 }} />
                        ดูคำอ่าน &amp; ความหมาย
                      </button>
                    </div>
                  )}

                  <div className="adhkar-source-quiet" onClick={(e) => e.stopPropagation()}>
                    <span>{currentDua.source} · {currentDua.grade}</span>
                    {currentDua.shamelaUrl && (
                      <a href={currentDua.shamelaUrl} target="_blank" rel="noreferrer">
                        <span>{currentDua.shamelaLabel}</span>
                        <i className="ti ti-external-link" style={{ fontSize: 12 }} />
                      </a>
                    )}
                  </div>

                  <div className="adhkar-tap-hint">
                    แตะการ์ดหรือปุ่มด้านล่างเพื่อนับ · ปัดซ้าย–ขวาเพื่อเปลี่ยนบท
                  </div>
                </div>
              )}
            </div>

            {/* Ergonomic Fixed Bottom Thumb Bar + Unified Quran-Style Floating Audio Dock */}
            <div className="adhkar-bottom-dock">
              {(playingId || audioLoadingId) && (() => {
                const activeAudioId = playingId || audioLoadingId
                const activeAudioIdx = activeList.findIndex((d) => d.id === activeAudioId)
                const playingDua = activeAudioIdx >= 0 ? activeList[activeAudioIdx] : currentDua
                const hasPrev = activeAudioIdx > 0
                const hasNext = activeAudioIdx >= 0 && activeAudioIdx < activeList.length - 1
                const skipTrack = (delta) => {
                  const nextIdx = activeAudioIdx + delta
                  if (nextIdx < 0 || nextIdx >= activeList.length) return
                  setFocusIdx(nextIdx)
                  stopAudio()
                  playDhikrAt(activeList, nextIdx, isContinuousPlay)
                }
                return (
                  <div
                    className="dua-floating-player"
                    onClick={(e) => e.stopPropagation()}
                    role="region"
                    aria-label="เครื่องเล่นเสียงอัซการ์"
                  >
                    {duaAudioDuration > 0 && (
                      <AudioScrubBar
                        currentTime={duaAudioTime}
                        duration={duaAudioDuration}
                        onSeek={seekDuaAudio}
                        compact
                      />
                    )}
                    <div className="dua-fp-row">
                      <div className="dua-fp-info">
                        <div className="dua-fp-icon">
                          <i className={`ti ${audioLoadingId ? "ti-loader-2 spin" : "ti-wave-sine"}`} />
                        </div>
                        <div className="dua-fp-meta">
                          <strong>{playingDua?.title || "กำลังเล่นเสียงอัซการ์"}</strong>
                          <span>
                            {activeModeMeta.label}
                            {activeAudioIdx >= 0 ? ` · บทที่ ${activeAudioIdx + 1}/${activeList.length}` : ""}
                            {audioRoundInfo ? ` · รอบ ${audioRoundInfo.round}/${audioRoundInfo.total}` : ""}
                          </span>
                        </div>
                      </div>

                      <div className="dua-fp-transport">
                        <button
                          type="button"
                          className="dua-fp-icon-btn"
                          disabled={!hasPrev}
                          onClick={() => skipTrack(-1)}
                          title="บทก่อนหน้า"
                          aria-label="บทก่อนหน้า"
                        >
                          <i className="ti ti-player-skip-back-filled" />
                        </button>
                        <button
                          type="button"
                          className="dua-fp-play-btn"
                          onClick={togglePauseDuaAudio}
                          title={duaAudioPaused ? "เล่นต่อ" : "หยุดชั่วคราว"}
                          aria-label={duaAudioPaused ? "เล่นต่อ" : "หยุดชั่วคราว"}
                        >
                          <i className={`ti ${duaAudioPaused ? "ti-player-play-filled" : "ti-player-pause-filled"}`} />
                        </button>
                        <button
                          type="button"
                          className="dua-fp-icon-btn"
                          disabled={!hasNext}
                          onClick={() => skipTrack(1)}
                          title="บทถัดไป"
                          aria-label="บทถัดไป"
                        >
                          <i className="ti ti-player-skip-forward-filled" />
                        </button>
                      </div>

                      <div className="dua-fp-utils">
                        <button
                          type="button"
                          className="dua-fp-speed"
                          onClick={cycleAudioSpeed}
                          title="ปรับความเร็วเสียง"
                        >
                          {audioSpeed}x
                        </button>
                        <button
                          type="button"
                          className={`dua-fp-icon-btn ${isContinuousPlay ? "is-active" : ""}`}
                          onClick={(e) => togglePlayContinuous(e, activeList, activeAudioIdx >= 0 ? activeAudioIdx : safeFocusIdx)}
                          title={isContinuousPlay ? "เล่นต่อเนื่อง: เปิด" : "เล่นต่อเนื่อง: ปิด"}
                          aria-label="เล่นต่อเนื่อง"
                        >
                          <i className="ti ti-repeat" />
                        </button>
                        <button
                          type="button"
                          className={`dua-fp-icon-btn ${duaAudioMuted ? "is-muted" : ""}`}
                          onClick={toggleMuteDuaAudio}
                          title={duaAudioMuted ? "เปิดเสียง" : "ปิดเสียง"}
                          aria-label={duaAudioMuted ? "เปิดเสียง" : "ปิดเสียง"}
                        >
                          <i className={`ti ${duaAudioMuted ? "ti-volume-off" : "ti-volume"}`} />
                        </button>
                        <button
                          type="button"
                          className="dua-fp-icon-btn"
                          onClick={stopAudio}
                          title="ปิดเครื่องเล่น"
                          aria-label="ปิดเครื่องเล่น"
                        >
                          <i className="ti ti-x" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })()}

              <div className="adhkar-dock-inner">
                <button
                  type="button"
                  className="adhkar-arrow-btn"
                  disabled={safeFocusIdx === 0}
                  onClick={() => { setFocusIdx(i => Math.max(0, i - 1)); window.scrollTo(0, 0) }}
                  aria-label="บทก่อนหน้า"
                >
                  <i className="ti ti-chevron-left" />
                </button>

                <button
                  type="button"
                  className={`adhkar-tap-bar ${done ? "done" : ""}`}
                  onClick={() => tapCount(currentDua, true)}
                  aria-label={`นับจำนวนครั้ง ${currentCount} จาก ${currentDua.count}`}
                >
                  <div className="adhkar-tap-bar-fill" style={{ width: `${barPct}%` }} />
                  <span className="adhkar-tap-bar-content">
                    {done ? (
                      <span className="adhkar-tap-done-label">
                        <i className="ti ti-check" style={{ fontSize: 16 }} />
                        ครบแล้ว
                      </span>
                    ) : (
                      <>
                        <span className="adhkar-tap-count-big">{currentCount}</span>
                        <span className="adhkar-tap-count-total">/ {currentDua.count}</span>
                      </>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  className="adhkar-arrow-btn"
                  disabled={safeFocusIdx >= activeList.length - 1}
                  onClick={() => { setFocusIdx(i => Math.min(activeList.length - 1, i + 1)); window.scrollTo(0, 0) }}
                  aria-label="บทถัดไป"
                >
                  <i className="ti ti-chevron-right" />
                </button>
              </div>
            </div>
          </>
        )
      })()}

      {/* ═══════════════════════════════════════════════════════
          FULL LIBRARY MODE (คลังดุอาอ์ทั้งหมด 70 บท)
         ═══════════════════════════════════════════════════════ */}
      {!isGuidedAdhkar && (
        <div className="adhkar-library-wrap">
          <div className="notebook-search-box" style={{ marginBottom: 12 }}>
            <i className="ti ti-search" style={{ color: "var(--t3)", fontSize: 15 }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`ค้นหาจาก ${AUTHENTIC_DUAS.length} บทดุอาอ์และอัซการ์ศอเฮียะฮ์...`}
              aria-label="ค้นหาบทดุอาอ์"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} style={{ background: "none", border: "none", color: "var(--t3)", cursor: "pointer" }} aria-label="ล้างคำค้นหา">
                <i className="ti ti-x" style={{ fontSize: 14 }} />
              </button>
            )}
          </div>

          <div className="pro-filter-strip" role="tablist" aria-label="หมวดหมู่ดุอาอ์" style={{ marginBottom: 16 }}>
            <button
              type="button"
              role="tab"
              aria-selected={category === "saved"}
              onClick={() => setCategory("saved")}
              className={`pro-filter-pill ${category === "saved" ? "active" : ""}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <i className={`ti ${category === "saved" ? "ti-bookmark-filled" : "ti-bookmark"}`} style={{ fontSize: 14 }} />
              <span>ที่บันทึกไว้</span>
              <span style={{ fontSize: 11, opacity: 0.7 }}>({categoryCounts.saved || 0})</span>
            </button>
            {DUA_CATEGORIES.map(c => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={category === c.id}
                onClick={() => setCategory(c.id)}
                className={`pro-filter-pill ${category === c.id ? "active" : ""}`}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <i className={`ti ${c.icon}`} style={{ fontSize: 14 }} />
                <span>{c.label}</span>
                <span style={{ fontSize: 11, opacity: 0.7 }}>({categoryCounts[c.id] || 0})</span>
              </button>
            ))}
          </div>

          {activeList.length === 0 ? (
            <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--t3)" }}>
              {category === "saved"
                ? "ยังไม่มีบทดุอาอ์ที่บันทึกไว้ กดปุ่ม “บันทึก” บนการ์ดที่ต้องการเก็บไว้อ่านได้เลย"
                : "ไม่พบบทดุอาอ์ที่ตรงกับคำค้นหา"}
            </div>
          ) : (
            <div className="duas-list-stack">
              {activeList.map((dua) => {
                const isSaved = bookmarkedSet.has(dua.id)
                return (
                  <article key={dua.id} className={`dua-editorial-card ${isSaved ? "is-saved" : ""}`}>
                    <div className="dua-ed-head">
                      <div>
                        <h2 className="dua-ed-title">{dua.title}</h2>
                        <div className="dua-ed-meta">
                          <span className="dua-ed-grade">{dua.grade}</span>
                          <span>·</span>
                          <span>{dua.when}</span>
                          {dua.count > 1 && (
                            <>
                              <span>·</span>
                              <span>อ่าน {dua.count} ครั้ง</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <button
                          type="button"
                          className="adhkar-top-btn"
                          onClick={() => setShareDua({
                            badge: dua.categoryLabel || "ดุอาอ์และอัซกัร",
                            title: dua.title,
                            ar: dua.ar,
                            translit: dua.translit,
                            th: dua.th,
                            source: dua.source || "",
                          })}
                          title="สร้างการ์ดแชร์บทดุอาอ์"
                          aria-label="สร้างการ์ดแชร์บทดุอาอ์"
                        >
                          <i className="ti ti-share-3" style={{ fontSize: 15 }} />
                        </button>
                        <button
                          type="button"
                          className="adhkar-top-btn"
                          onClick={(e) => copyDua(e, dua, dua.ar, dua.th)}
                          aria-label="คัดลอกบทดุอาอ์"
                        >
                          <i className="ti ti-copy" style={{ fontSize: 16 }} />
                        </button>
                      </div>
                    </div>

                    <div className="dua-ed-arabic" style={{ fontSize: AR_SIZES[arSize] }}>
                      {dua.ar}
                    </div>

                    {showTranslit && <p className="dua-ed-translit">{dua.translit}</p>}
                    {(showTranslation || peekMeaningId === dua.id) ? (
                      <>
                        {!showTranslit && peekMeaningId === dua.id && <p className="dua-ed-translit">{dua.translit}</p>}
                        <p className="dua-ed-th">{dua.th}</p>
                      </>
                    ) : null}

                    <div className="dua-ed-source-line">
                      <span>{dua.source}</span>
                      {dua.shamelaUrl && (
                        <a href={dua.shamelaUrl} target="_blank" rel="noreferrer">
                          <span>Shamela</span>
                          <i className="ti ti-external-link" style={{ fontSize: 12 }} />
                        </a>
                      )}
                    </div>

                    <div className="dua-ed-footer">
                      <div className="dua-ed-footer-left">
                        {!showTranslation && (
                          <button
                            type="button"
                            className="dua-action-pill"
                            onClick={() => setPeekMeaningId(id => (id === dua.id ? null : dua.id))}
                          >
                            <i className={`ti ${peekMeaningId === dua.id ? "ti-chevron-up" : "ti-book-2"}`} style={{ fontSize: 14 }} />
                            <span>{peekMeaningId === dua.id ? "ซ่อนความหมาย" : "ดูความหมาย"}</span>
                          </button>
                        )}
                      </div>
                      <div className="dua-ed-footer-actions">
                        {canPlayDuaAudio(dua.id) && (
                          <button
                            type="button"
                            className={`dua-action-pill ${playingId === dua.id ? "playing" : ""}`}
                            onClick={(e) => togglePlayDua(e, dua)}
                            aria-pressed={playingId === dua.id}
                            aria-label={playingId === dua.id ? "หยุดเสียงอ่าน" : "ฟังเสียงอ่านบทดุอาอ์นี้"}
                          >
                            <i
                              className={`ti ${
                                audioLoadingId === dua.id
                                  ? "ti-loader-2 spin"
                                  : playingId === dua.id
                                    ? "ti-player-stop-filled"
                                    : "ti-volume"
                              }`}
                              style={{ fontSize: 14 }}
                            />
                            <span>{playingId === dua.id ? "หยุด" : "ฟังเสียง"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className={`dua-action-pill ${isSaved ? "saved" : ""}`}
                          onClick={() => toggleBookmark(dua)}
                          aria-pressed={isSaved}
                          aria-label={isSaved ? "นำออกจากบุ๊กมาร์ก" : "บันทึกบทดุอาอ์นี้"}
                        >
                          <i className={`ti ${isSaved ? "ti-bookmark-filled" : "ti-bookmark"}`} style={{ fontSize: 14 }} />
                          <span>{isSaved ? "บันทึกแล้ว" : "บันทึก"}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Portaled Overlays (Click-Away + Popovers + Index Drawer) so position:fixed ALWAYS sticks to viewport even when scrolled down */}
      {openSheet && typeof document !== "undefined" && createPortal(
        <>
          <div
            className={`adhkar-click-away ${openSheet === "edition" || openSheet === "settings" ? "has-backdrop" : ""}`}
            onClick={() => setOpenSheet(null)}
            aria-hidden="true"
          />

          {openSheet === "edition" && (
            <div className="adhkar-popover-panel is-centered-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="เลือกฉบับเรียบเรียงอัซการ์">
              <div className="adhkar-sheet-handle" aria-hidden="true" />
              <div className="adhkar-sheet-head">
                <h3>เลือกฉบับเรียบเรียงอัซการ์</h3>
                <button type="button" className="adhkar-top-btn" onClick={() => setOpenSheet(null)} aria-label="ปิด">
                  <i className="ti ti-x" />
                </button>
              </div>
              <div className="adhkar-edition-list">
                {ADHKAR_EDITIONS.map(ed => {
                  const isSelected = ed.id === edition
                  const mCount = getMorningAdhkar(ed.id).length
                  const eCount = getEveningAdhkar(ed.id).length
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      className={`adhkar-edition-card ${isSelected ? "selected" : ""}`}
                      onClick={() => selectEdition(ed.id)}
                    >
                      <div className="adhkar-edition-card-top">
                        <strong>{ed.fullLabel}</strong>
                        <span className="adhkar-edition-counts">
                          เช้า {mCount} · เย็น {eCount}
                        </span>
                      </div>
                      <p>{ed.desc}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {openSheet === "install" && (
            <div className="adhkar-popover-panel" onClick={(e) => e.stopPropagation()}>
              <div className="adhkar-sheet-head">
                <h3>ติดตั้งอัซการ์ลงหน้าจอมือถือ</h3>
                <button type="button" className="adhkar-top-btn" onClick={() => setOpenSheet(null)} aria-label="ปิด">
                  <i className="ti ti-x" />
                </button>
              </div>
              <div style={{ fontSize: 12.5, color: "var(--t2)", lineHeight: 1.75, display: "flex", flexDirection: "column", gap: 8 }}>
                <div><strong>iPhone (Safari):</strong> กดปุ่มแชร์ด้านล่าง → เลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong></div>
                <div><strong>Android (Chrome):</strong> กดเมนูจุด 3 จุดมุมขวาบน → เลือก <strong>ติดตั้งแอป / เพิ่มลงหน้าจอหลัก</strong> (กดค้างที่ไอคอนเพื่อเข้าอัซการ์เช้า–เย็นได้ใน 1 แตะ)</div>
              </div>
            </div>
          )}

          {openSheet === "settings" && (
            <div className="adhkar-popover-panel" onClick={(e) => e.stopPropagation()}>
              <div className="adhkar-sheet-head">
                <h3>ตั้งค่าการอ่าน</h3>
                <button type="button" className="adhkar-top-btn" onClick={() => setOpenSheet(null)} aria-label="ปิด">
                  <i className="ti ti-x" />
                </button>
              </div>

              <div className="adhkar-setting-row">
                <span>ขนาดอาหรับ</span>
                <div style={{ display: "flex", gap: 5 }}>
                  {AR_SIZE_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`adhkar-toggle-pill ${arSize === opt.id ? "on" : ""}`}
                      onClick={() => setArSize(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="adhkar-setting-row">
                <span>แสดงคำอ่านไทยตลอด</span>
                <button
                  type="button"
                  className={`adhkar-toggle-pill ${showTranslit ? "on" : ""}`}
                  onClick={() => setShowTranslit(v => !v)}
                >
                  {showTranslit ? "เปิด" : "ปิด"}
                </button>
              </div>

              <div className="adhkar-setting-row">
                <span>แสดงความหมายตลอด</span>
                <button
                  type="button"
                  className={`adhkar-toggle-pill ${showTranslation ? "on" : ""}`}
                  onClick={() => setShowTranslation(v => !v)}
                >
                  {showTranslation ? "เปิด" : "ปิด"}
                </button>
              </div>

              <div className="adhkar-setting-row">
                <span>เลื่อนบทอัตโนมัติ</span>
                <button
                  type="button"
                  className={`adhkar-toggle-pill ${autoAdvance ? "on" : ""}`}
                  onClick={() => setAutoAdvance(v => !v)}
                >
                  {autoAdvance ? "เปิด" : "ปิด"}
                </button>
              </div>

              <div style={{ borderTop: "0.5px solid var(--br2)", marginTop: 10, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <i className="ti ti-cloud-download" style={{ color: "var(--teal)", fontSize: 15 }} />
                    โหลดเสียงออฟไลน์
                  </span>
                  {offlineStatus.adhkarReady && !offlineProgress && (
                    <span style={{ fontSize: 11, color: "var(--teal)", fontWeight: 500 }}>
                      พร้อมแล้ว ({offlineStatus.adhkarCount})
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "var(--t3)", lineHeight: 1.5 }}>
                  {offlineProgress
                    ? `กำลังบันทึกไฟล์เสียง ${offlineProgress.completed}/${offlineProgress.total} (${offlineProgress.pct}%)`
                    : "เก็บไฟล์เสียงอัซการ์เช้า–เย็นและดุอาอ์ไว้ฟังได้แม้ไม่มีอินเทอร์เน็ต"}
                </div>
                {offlineProgress && (
                  <div style={{ height: 5, borderRadius: 99, background: "var(--br2)", overflow: "hidden" }}>
                    <div style={{ width: `${offlineProgress.pct}%`, height: "100%", background: "var(--teal)", transition: "width 0.15s ease" }} />
                  </div>
                )}
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    disabled={Boolean(offlineProgress)}
                    onClick={handleDownloadOfflineAdhkar}
                    className="btn btn-teal btn-sm"
                    style={{ flex: 1, height: 32, fontSize: 11.5, borderRadius: 999, justifyContent: "center" }}
                  >
                    <i className={`ti ${offlineProgress ? "ti-loader-2 spin" : "ti-download"}`} style={{ fontSize: 13 }} />
                    {offlineProgress ? `${offlineProgress.pct}%` : offlineStatus.adhkarReady ? "อัปเดตแพ็กเกจ" : "โหลดเก็บไว้"}
                  </button>
                  {offlineStatus.adhkarReady && !offlineProgress && (
                    <button
                      type="button"
                      onClick={handleClearOfflineAdhkar}
                      className="btn btn-outline btn-sm"
                      style={{ height: 32, padding: "0 11px", fontSize: 11.5, borderRadius: 999 }}
                    >
                      ล้าง
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {openSheet === "index" && isGuidedAdhkar && (
            <aside className="adhkar-side-drawer" onClick={(e) => e.stopPropagation()} aria-label="สารบัญบทอัซการ์">
              <div className="adhkar-side-drawer-head">
                <div>
                  <h3>
                    {`${activeModeMeta.label} (${completedInMode}/${activeList.length})`}
                  </h3>
                  <div style={{ fontSize: 11.5, color: "var(--teal)", marginTop: 2 }}>
                    {isMorningOrEvening ? activeEditionObj.label : activeModeMeta.sourceTag}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {completedInMode > 0 && (
                    <button type="button" className="adhkar-toggle-pill" onClick={resetProgress}>
                      รีเซ็ต
                    </button>
                  )}
                  <button type="button" className="adhkar-top-btn" onClick={() => setOpenSheet(null)} aria-label="ปิด">
                    <i className="ti ti-x" />
                  </button>
                </div>
              </div>

              <div className="adhkar-side-drawer-body">
                <div className="adhkar-index-list">
                  {activeList.map((d, idx) => {
                    const c = counts[d.id] || 0
                    const dDone = c >= d.count
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className={`adhkar-index-item ${idx === safeFocusIdx ? "current" : ""} ${dDone ? "done" : ""}`}
                        onClick={() => {
                          setFocusIdx(idx)
                          setOpenSheet(null)
                          window.scrollTo(0, 0)
                        }}
                      >
                        <span className="adhkar-index-num">
                          {dDone ? <i className="ti ti-check" style={{ fontSize: 13 }} /> : idx + 1}
                        </span>
                        <span className="adhkar-index-title">{d.title}</span>
                        <span className="adhkar-index-badge">{c}/{d.count}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </aside>
          )}
        </>,
        document.body
      )}

      {/* Floating Bottom Audio Player Dock in Library Mode (Portaled to document.body to escape .tc-route-view transform) */}
      {!isGuidedAdhkar && (playingId || audioLoadingId) && typeof document !== "undefined" && createPortal((() => {
        const activeAudioId = playingId || audioLoadingId
        const activeAudioIdx = activeList.findIndex((d) => d.id === activeAudioId)
        const playingDua =
          (activeAudioIdx >= 0 ? activeList[activeAudioIdx] : null) ||
          AUTHENTIC_DUAS.find((d) => d.id === activeAudioId)
        const hasPrev = activeAudioIdx > 0
        const hasNext = activeAudioIdx >= 0 && activeAudioIdx < activeList.length - 1
        const skipLibraryTrack = (delta) => {
          const nextIdx = activeAudioIdx + delta
          if (nextIdx < 0 || nextIdx >= activeList.length) return
          const nextDua = activeList[nextIdx]
          if (nextDua) togglePlayDua(null, nextDua)
        }
        return (
          <div
            className="dua-floating-player is-fixed"
            onClick={(e) => e.stopPropagation()}
            role="region"
            aria-label="เครื่องเล่นเสียงดุอาอ์"
          >
            {duaAudioDuration > 0 && (
              <AudioScrubBar
                currentTime={duaAudioTime}
                duration={duaAudioDuration}
                onSeek={seekDuaAudio}
                compact
              />
            )}
            <div className="dua-fp-row">
              <div className="dua-fp-info">
                <div className="dua-fp-icon">
                  <i className={`ti ${audioLoadingId ? "ti-loader-2 spin" : "ti-wave-sine"}`} />
                </div>
                <div className="dua-fp-meta">
                  <strong>{playingDua?.title || "กำลังเล่นเสียงดุอาอ์"}</strong>
                  <span>{playingDua?.when || "คลังดุอาอ์และอัซการ์ศอเฮียะฮ์"}</span>
                </div>
              </div>

              <div className="dua-fp-transport">
                <button
                  type="button"
                  className="dua-fp-icon-btn"
                  disabled={!hasPrev}
                  onClick={() => skipLibraryTrack(-1)}
                  title="บทก่อนหน้า"
                  aria-label="บทก่อนหน้า"
                >
                  <i className="ti ti-player-skip-back-filled" />
                </button>
                <button
                  type="button"
                  className="dua-fp-play-btn"
                  onClick={togglePauseDuaAudio}
                  title={duaAudioPaused ? "เล่นต่อ" : "หยุดชั่วคราว"}
                  aria-label={duaAudioPaused ? "เล่นต่อ" : "หยุดชั่วคราว"}
                >
                  <i className={`ti ${duaAudioPaused ? "ti-player-play-filled" : "ti-player-pause-filled"}`} />
                </button>
                <button
                  type="button"
                  className="dua-fp-icon-btn"
                  disabled={!hasNext}
                  onClick={() => skipLibraryTrack(1)}
                  title="บทถัดไป"
                  aria-label="บทถัดไป"
                >
                  <i className="ti ti-player-skip-forward-filled" />
                </button>
              </div>

              <div className="dua-fp-utils">
                <button
                  type="button"
                  className="dua-fp-speed"
                  onClick={cycleAudioSpeed}
                  title="ปรับความเร็วเสียง"
                >
                  {audioSpeed}x
                </button>
                <button
                  type="button"
                  className={`dua-fp-icon-btn ${duaAudioMuted ? "is-muted" : ""}`}
                  onClick={toggleMuteDuaAudio}
                  title={duaAudioMuted ? "เปิดเสียง" : "ปิดเสียง"}
                  aria-label={duaAudioMuted ? "เปิดเสียง" : "ปิดเสียง"}
                >
                  <i className={`ti ${duaAudioMuted ? "ti-volume-off" : "ti-volume"}`} />
                </button>
                <button
                  type="button"
                  className="dua-fp-icon-btn"
                  onClick={stopAudio}
                  title="ปิดเครื่องเล่น"
                  aria-label="ปิดเครื่องเล่น"
                >
                  <i className="ti ti-x" />
                </button>
              </div>
            </div>
          </div>
        )
      })(), document.body)}

      <IslamicShareCardModal
        open={Boolean(shareDua)}
        onClose={() => setShareDua(null)}
        kind="dua"
        badgeText={shareDua?.badge}
        titleText={shareDua?.title}
        arabicText={shareDua?.ar}
        transliteration={shareDua?.translit}
        translationText={shareDua?.th}
        referenceText={shareDua?.source}
      />
    </div>
  )
}
