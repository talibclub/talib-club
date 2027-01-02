import { useState, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { useAudio } from "../context/AudioContext.jsx"
import { SURA_LIST } from "../data/surahs.js"
import { getSurahTheme } from "../data/quranThemes.js"
import { useUserCollection, useUserDoc } from "../lib/contentStore.js"
import toast from "react-hot-toast"
import { confirmAction } from "../utils/feedback.jsx"
import DOMPurify from "dompurify"
import { getOfflineItem, setOfflineItem } from "../lib/offlineStore.js"

import "./quran/Quran.css"
import {
  JUZ_STARTS,
  normalizeSuraNumber,
  normalizeAyahNumber,
  stripTajweedTags,
  stripAllTags,
  cleanTajweedTags
} from "./quran/utils/quranUtils.js"
import { useQuranSettings } from "./quran/hooks/useQuranSettings.js"

import QuranHeader from "./quran/components/QuranHeader.jsx"
import QuranSidebar from "./quran/components/QuranSidebar.jsx"
import QuranSmartSearchPanel from "./quran/components/QuranSmartSearchPanel.jsx"
import VerseList from "./quran/components/VerseList.jsx"
import MushafView from "./quran/components/MushafView.jsx"
import SurahMindmap from "./quran/components/SurahMindmap.jsx"
import AyahMenuModal from "./quran/components/AyahMenuModal.jsx"
import BookmarkModal from "./quran/components/BookmarkModal.jsx"
import KhatamPlannerModal from "./quran/components/KhatamPlannerModal.jsx"
import { computeKhatamPlan, loadKhatamPlan } from "../utils/khatamPlanner.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"

export default function Quran({ initialSura, initialAyah, authState }) {
  const [selectedSura, setSelectedSura] = useState(() => {
    const url = new URL(window.location.href);
    const suraParam = url.searchParams.get("sura");
    if (suraParam) return normalizeSuraNumber(suraParam);
    return normalizeSuraNumber(initialSura);
  });
  const readingAreaRef = useRef(null)

  const scrollToReadingArea = () => {
    if (readingAreaRef.current) {
      readingAreaRef.current.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem("quran-sidebar-collapsed") === "true"
  })
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const [showMobileSettings, setShowMobileSettings] = useState(false)
  const [focusReading, setFocusReading] = useState(false)
  const [benefitsExpanded, setBenefitsExpanded] = useState(false)
  const [showColophon, setShowColophon] = useState(false)
  const [mushafChromeVisible, setMushafChromeVisible] = useState(false)
  const [showObjective, setShowObjective] = useState(false)
  const [khatamOpen, setKhatamOpen] = useState(false)
  const [khatamProgressPct, setKhatamProgressPct] = useState(() => {
    const saved = loadKhatamPlan()
    return saved ? computeKhatamPlan(saved).progressPct : 0
  })
  const [hifzMode, setHifzMode] = useState(false)
  const [hifzMaskMode, setHifzMaskMode] = useState("first_word") // "show" | "first_word" | "cloze" | "full"
  const [revealedAyahs, setRevealedAyahs] = useState({})
  const [revealedWordCounts, setRevealedWordCounts] = useState({}) // aya -> number of extra words peeked
  const [loopStartAya, setLoopStartAya] = useState(1)
  const [loopEndAya, setLoopEndAya] = useState(5)
  const [repeatPerAyah, setRepeatPerAyah] = useState(3)
  const [echoPauseSec, setEchoPauseSec] = useState(0)
  const [masteredAyahs, setMasteredAyahs] = useState(() => {
    try {
      const saved = localStorage.getItem("talib_hifz_mastered_v1")
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })
  const [scrollPercent, setScrollPercent] = useState(0)
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [searchHasRun, setSearchHasRun] = useState(false)
  const [targetScrollAyah, setTargetScrollAyah] = useState(() => {
    const url = new URL(window.location.href);
    const ayahParam = url.searchParams.get("ayah");
    if (ayahParam) return normalizeAyahNumber(ayahParam);
    return normalizeAyahNumber(initialAyah);
  });
  const [reloadKey, setReloadKey] = useState(0)
  const [quranBenefits, setQuranBenefits] = useState(null)

  // Navigation Mode: "surah" | "juz" | "page"
  const [navMode, setNavMode] = useState("surah")
  const [pageInput, setPageInput] = useState("")

  // Page-based reading states (in-memory cache + prefetch so 3D Mushaf flip fires instantaneously!)
  const [selectedPage, setSelectedPage] = useState(null)
  const [pageVerses, setPageVerses] = useState([])
  const [pageLoading, setPageLoading] = useState(false)
  const pageCacheRef = useRef(new Map())

  useEffect(() => {
    localStorage.setItem("quran-sidebar-collapsed", sidebarCollapsed)
  }, [sidebarCollapsed])



  useEffect(() => {
    setBenefitsExpanded(false)
    setShowObjective(false)
  }, [selectedSura])

  useEffect(() => {
    let active = true

    if (!quranBenefits) {
      fetch("/quranBenefits.json")
        .then(res => {
          if (!res.ok) {
            throw new Error(`Failed to load Quran benefits: ${res.status}`)
          }
          return res.json()
        })
        .then(data => {
          if (active) setQuranBenefits(data)
        })
        .catch(err => {
          console.error("Failed to load Quran benefits data", err)
        })
    }

    return () => {
      active = false
    }
  }, [quranBenefits])

  // Synchronize Quran selection (selectedSura and targetScrollAyah) with the browser URL query parameters
  useEffect(() => {
    const url = new URL(window.location.href)
    const isQuranPage = url.pathname === "/quran"
    const isMemberQuran = url.pathname === "/member" && url.searchParams.get("view") === "quran"

    if (isQuranPage || isMemberQuran) {
      const prevSura = url.searchParams.get("sura")
      const prevAyah = url.searchParams.get("ayah")

      let changed = false
      if (prevSura !== String(selectedSura)) {
        url.searchParams.set("sura", String(selectedSura))
        url.searchParams.delete("ayah") // Clear ayah on surah change
        changed = true
      }

      if (targetScrollAyah && prevAyah !== String(targetScrollAyah)) {
        url.searchParams.set("ayah", targetScrollAyah)
        changed = true
      }
      if (!targetScrollAyah && prevAyah) {
        url.searchParams.delete("ayah")
        changed = true
      }

      if (changed) {
        window.history.replaceState(window.history.state, "", url.pathname + url.search)
      }
    }
  }, [selectedSura, targetScrollAyah])

  // Track window scroll for progress bar and scroll-to-top button
  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const totalHeight = document.documentElement.scrollHeight - window.innerHeight
          if (totalHeight > 0) {
            setScrollPercent((window.scrollY / totalHeight) * 100)
          }
          setShowScrollTop(window.scrollY > 300)
          ticking = false;
        });
        ticking = true;
      }
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  // Fetch verses for 15-line Medina Mushaf page-based reading (keeps previous page mounted for true 3D flip + prefetches neighbors!)
  useEffect(() => {
    if (!selectedPage) return
    let active = true

    const fetchPageData = async (pNum) => {
      if (pageCacheRef.current.has(pNum)) return pageCacheRef.current.get(pNum)
      try {
        const cached = await getOfflineItem('quran_pages_v3', pNum)
        if (cached && cached.length > 0 && cached[0]?.words?.[0]?.codeV2) {
          pageCacheRef.current.set(pNum, cached)
          return cached
        }
      } catch { /* ignore */ }

      try {
        const quranComUrl = `https://api.quran.com/api/v4/verses/by_page/${pNum}?words=true&word_fields=code_v2,line_number,text_uthmani&per_page=50`
        const res = await fetch(quranComUrl)
        if (!res.ok) throw new Error("Quran.com API error")
        const data = await res.json()
        if (data.verses && data.verses.length > 0) {
          const versesMapped = data.verses.map(v => {
            const parts = v.verse_key.split(":")
            const suraNum = parseInt(parts[0], 10)
            const ayaNum = parseInt(parts[1], 10)
            const suraInfo = SURA_LIST.find(s => s.number === suraNum)
            const words = (v.words || []).map((w) => ({
              id: w.id,
              text: cleanTajweedTags(w.text_uthmani || ""),
              codeV2: w.code_v2 || "",
              line: w.line_number,
              type: w.char_type_name,
            }))
            const joinedText = cleanTajweedTags(words.map((w) => w.text).join(" "))
            return {
              id: v.id,
              sura: suraNum,
              aya: ayaNum,
              juz: v.juz_number || null,
              words,
              arabic_text: joinedText,
              arabic_text_tajweed: joinedText,
              suraName: suraInfo ? suraInfo.englishName : ""
            }
          })
          pageCacheRef.current.set(pNum, versesMapped)
          setOfflineItem('quran_pages_v3', pNum, versesMapped).catch(() => {})
          return versesMapped
        }
      } catch { /* fallback below */ }

      const res = await fetch(`https://api.alquran.cloud/v1/page/${pNum}/quran-simple`)
      const data = await res.json()
      if (data.code === 200 && data.data?.ayahs) {
        const versesMapped = data.data.ayahs.map(aya => {
          const cleanText = cleanTajweedTags(aya.text || "")
          return {
            id: aya.number,
            sura: aya.surah.number,
            aya: aya.numberInSurah,
            arabic_text: cleanText,
            arabic_text_tajweed: cleanText,
            suraName: aya.surah.englishName
          }
        })
        pageCacheRef.current.set(pNum, versesMapped)
        return versesMapped
      }
      return null
    }

    if (pageCacheRef.current.has(selectedPage)) {
      const hit = pageCacheRef.current.get(selectedPage)
      setPageVerses(hit)
      if (hit[0]?.sura) setSelectedSura(hit[0].sura)
      setPageLoading(false)
    } else {
      // Do NOT clear pageVerses here so MushafView stays mounted and animates the 3D leaf cleanly!
      setPageLoading(true)
      fetchPageData(selectedPage)
        .then((mapped) => {
          if (!active) return
          if (mapped && mapped.length > 0) {
            setPageVerses(mapped)
            setSelectedSura(mapped[0].sura)
          }
          setPageLoading(false)
        })
        .catch(() => {
          if (!active) return
          setPageLoading(false)
          toast.error("ไม่สามารถโหลดข้อมูลหน้าได้")
        })
    }

    // Quietly prefetch next & previous Mushaf pages for 0ms instant page flips
    if (selectedPage < 604) fetchPageData(selectedPage + 1).catch(() => {})
    if (selectedPage > 1) fetchPageData(selectedPage - 1).catch(() => {})

    return () => {
      active = false
    }
  }, [selectedPage])

  const [search, setSearch] = useState("")
  const {
    mode, setMode,
    translationKey, setTranslationKey,
    arabicSize, setArabicSize,
    thaiSize, setThaiSize,
    quranFont,
    tajweedEnabled, setTajweedEnabled,
    showTajweedLegend, setShowTajweedLegend
  } = useQuranSettings()

  // Immersive Pure Mushaf Mode: hide top & bottom navigation bars by default so the Mushaf fills the screen cleanly;
  // user can tap "เมนู" in the Mushaf header anytime to reveal or re-hide them.
  useEffect(() => {
    if (mode === "mushaf") {
      setMushafChromeVisible(false)
      document.body.classList.add("mushaf-immersive")
    } else {
      document.body.classList.remove("mushaf-immersive", "mushaf-chrome-visible")
    }
    return () => {
      document.body.classList.remove("mushaf-immersive", "mushaf-chrome-visible")
    }
  }, [mode])

  useEffect(() => {
    if (mode === "mushaf") {
      document.body.classList.toggle("mushaf-chrome-visible", mushafChromeVisible)
    }
  }, [mode, mushafChromeVisible])

  // Reset selectedPage if mode leaves mushaf, or auto-open the authentic 15-line Medina page when entering mushaf
  useEffect(() => {
    if (mode !== "mushaf") {
      setSelectedPage(null)
      return
    }
    if (selectedPage) return
    let active = true
    fetch(`https://api.quran.com/api/v4/chapters/${selectedSura}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        const startPage = Array.isArray(data?.chapter?.pages) ? Number(data.chapter.pages[0]) : null
        if (startPage && startPage >= 1 && startPage <= 604) {
          setSelectedPage(startPage)
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [mode, selectedSura])

  const [verses, setVerses] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const cache = useRef({}) // Cache fetches
  const inFlightModalRequests = useRef(new Map()) // Deduplication for modal fetches

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768)

  // Search & Navigation States
  const [sidebarTab, setSidebarTab] = useState("surah") // "surah" | "search"
  const [keywordQuery, setKeywordQuery] = useState("")
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState(null)
  const uid = authState?.user?.uid
  const lastReadDocId = uid ? `${uid}_last_read` : null

  const { items: savedVerses, saveItem, deleteItem } = useUserCollection("quran_bookmarks", uid)
  const { item: remoteLastRead, saveItem: saveLastRead, deleteItem: deleteLastRead } = useUserDoc(
    "quran_last_read",
    uid,
    lastReadDocId
  )

  const [lastRead, setLastRead] = useState(() => {
    try {
      const local = localStorage.getItem("quran-last-read")
      return local ? JSON.parse(local) : null
    } catch {
      return null
    }
  })

  useEffect(() => {
    if (uid && remoteLastRead) {
      setLastRead(remoteLastRead)
      localStorage.setItem("quran-last-read", JSON.stringify(remoteLastRead))
    }
  }, [remoteLastRead, uid])

  const updateLastRead = async (suraNum, ayahNum) => {
    const isAlreadyBookmarked = lastRead?.sura === suraNum && lastRead?.aya === ayahNum

    if (isAlreadyBookmarked) {
      // Rollback state first before async delete
      const prevLastRead = lastRead
      setLastRead(null)
      localStorage.removeItem("quran-last-read")
      if (uid) {
        try {
          await deleteLastRead(`${uid}_last_read`)
          toast.success("ยกเลิกการคั่นหน้าแล้ว")
        } catch (err) {
          // Restore state on failure
          console.error("Failed to delete last read", err)
          setLastRead(prevLastRead)
          localStorage.setItem("quran-last-read", JSON.stringify(prevLastRead))
          toast.error("ยกเลิกคั่นหน้าไม่สำเร็จ")
        }
      } else {
        toast.success("ยกเลิกการคั่นหน้าแล้ว")
      }
      return
    }

    const suraInfo = SURA_LIST.find(s => s.number === suraNum)
    const newItem = {
      id: uid ? `${uid}_last_read` : "local_last_read",
      uid: uid || "guest",
      sura: suraNum,
      aya: ayahNum,
      suraName: suraInfo ? suraInfo.englishName : "",
      suraThaiName: suraInfo ? suraInfo.englishNameTranslation : "",
      updatedAt: new Date().toISOString()
    }

    // For non-logged-in users, save locally only
    if (!uid) {
      setLastRead(newItem)
      localStorage.setItem("quran-last-read", JSON.stringify(newItem))
      toast.success(`คั่นหน้าการอ่านที่ อายะฮ์ [${suraNum}:${ayahNum}] เรียบร้อย 📖`)
      return
    }

    // For logged-in users, save to Firebase first before updating state
    try {
      await saveLastRead(newItem)
      // Only update state after Firebase save succeeds
      setLastRead(newItem)
      localStorage.setItem("quran-last-read", JSON.stringify(newItem))
      toast.success(`คั่นหน้าการอ่านที่ อายะฮ์ [${suraNum}:${ayahNum}] เรียบร้อย 📖`)
    } catch (err) {
      console.error("Failed to save last read to Firestore", err)
      toast.error("บันทึกการคั่นหน้าไม่สำเร็จ")
      // State not updated on failure, user sees old value
    }
  }

  const handleSelectPage = async (pageNumber) => {
    const pNum = Number(pageNumber)
    if (isNaN(pNum) || pNum < 1 || pNum > 604) {
      toast.error("กรุณาระบุเลขหน้าตั้งแต่ 1 ถึง 604")
      return
    }
    
    if (mode === "mushaf") {
      setSelectedPage(pNum)
      setTargetScrollAyah(null)
    } else {
      try {
        const res = await fetch(`https://api.alquran.cloud/v1/page/${pNum}/quran-simple`)
        const data = await res.json()
        if (data.code === 200 && data.data?.ayahs?.length > 0) {
          const firstAyah = data.data.ayahs[0]
          setSelectedSura(firstAyah.surah.number)
          setTargetScrollAyah(firstAyah.numberInSurah)
        }
      } catch (err) {
        console.error("Failed to fetch page metadata", err)
      }
    }
    setPageInput("")
    if (isMobile) setIsMobileNavOpen(false)
    window.setTimeout(scrollToReadingArea, 80)
  }

  const performSearch = async (query) => {
    if (!query.trim()) return
    setSearchLoading(true)
    setSearchError(null)
    try {
      const res = await fetch(`https://api.alquran.cloud/v1/search/${encodeURIComponent(query)}/all/th.thai`)
      const data = await res.json()
      if (data.code === 200 && data.status === "OK" && data.data?.matches) {
        setSearchResults(data.data.matches)
      } else {
        setSearchResults([])
      }
      setSearchHasRun(true)
    } catch (err) {
      console.error(err)
      setSearchError("ไม่พบข้อมูล หรือการเชื่อมต่อเครือข่ายขัดข้อง")
    } finally {
      setSearchLoading(false)
    }
  }

  // Debounced Live Search Effect
  useEffect(() => {
    if (!keywordQuery.trim()) {
      setSearchResults([])
      setSearchHasRun(false)
      setSearchError(null)
      return
    }

    setSearchHasRun(false) // Reset immediately when typing starts

    const delayDebounceFn = setTimeout(() => {
      performSearch(keywordQuery)
    }, 600) // 600ms debounce

    return () => clearTimeout(delayDebounceFn)
  }, [keywordQuery])

  const handleKeywordSearch = (e) => {
    if (e) e.preventDefault()
    performSearch(keywordQuery)
  }

  const [activeBookmarkModal, setActiveBookmarkModal] = useState(null)
  const [modalNotes, setModalNotes] = useState("")
  const [activeAyahMenu, setActiveAyahMenu] = useState(null)

  // --- Global Audio Recitation Context ---
  const { playingAudio, audioState, autoplayNext, setAutoplayNext, loopRange, loopStatus, setLoopRange, clearLoopRange, play, pause, resume, stop } = useAudio()

  useEffect(() => {
    return () => {
      clearLoopRange()
      stop()
    }
  }, [clearLoopRange, stop])

  // Sync Hifz loop defaults when surah changes
  useEffect(() => {
    const suraInfo = SURA_LIST.find((s) => Number(s.number) === Number(selectedSura))
    const maxAya = suraInfo?.numberOfAyahs || 7
    setRevealedAyahs({})
    setRevealedWordCounts({})
    setLoopStartAya(1)
    setLoopEndAya(Math.min(5, maxAya))
    clearLoopRange()
  }, [selectedSura, clearLoopRange])

  const handleToggleHifzMode = () => {
    setHifzMode((prev) => {
      const next = !prev
      if (next) {
        if (mode === "mushaf" || mode === "mindmap") {
          setSelectedPage(null)
          setMode("translation")
        }
        setHifzMaskMode("first_word")
        setRevealedAyahs({})
        setRevealedWordCounts({})
        toast.success("เปิดโหมดท่องจำแล้ว — เลือกรูปแบบซ่อนคำหรือตั้งฟังซ้ำพร้อมเว้นจังหวะตามอ่านได้เลย")
      } else {
        clearLoopRange()
      }
      return next
    })
  }

  const handleToggleRevealAyah = (ayaNum) => {
    setRevealedAyahs((prev) => ({ ...prev, [ayaNum]: !prev[ayaNum] }))
  }

  const handlePeekNextWord = (ayaNum) => {
    setRevealedWordCounts((prev) => ({ ...prev, [ayaNum]: (prev[ayaNum] || 0) + 1 }))
  }

  const handleToggleMastered = (suraNum, ayaNum) => {
    const key = `${suraNum}:${ayaNum}`
    setMasteredAyahs((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      if (!next[key]) delete next[key]
      try { localStorage.setItem("talib_hifz_mastered_v1", JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }

  const handleStartHifzLoop = () => {
    const maxAya = currentSuraInfo?.numberOfAyahs || verses.length || 1
    const start = Math.max(1, Math.min(maxAya, Number(loopStartAya) || 1))
    const end = Math.max(start, Math.min(maxAya, Number(loopEndAya) || start))
    setLoopStartAya(start)
    setLoopEndAya(end)
    setLoopRange({ sura: selectedSura, startAya: start, endAya: end, repeatPerAyah, echoPauseSec })
    if (verses.length > 0) {
      play(selectedSura, start, currentSuraInfo?.englishName || "", verses, true)
    }
    toast.success(`เริ่มฝึกวนซ้ำอายะฮ์ที่ ${start}–${end} (ซ้ำอายะฮ์ละ ${repeatPerAyah}×${echoPauseSec > 0 ? ` · เว้น ${echoPauseSec} วิ` : ""})`)
  }

  const handleStopHifzLoop = () => {
    clearLoopRange()
    pause()
    toast("หยุดการเล่นวนซ้ำแล้ว")
  }
  
  const [modalDetails, setModalDetails] = useState({ loading: false, translation: "", tafsir: "", error: null })

  // Fetch translation & tafsir dynamically for activeAyahMenu in Mushaf mode
  // Deduplicate simultaneous requests for the same ayah
  useEffect(() => {
    let active = true

    if (!activeAyahMenu) {
      setModalDetails({ loading: false, translation: "", tafsir: "", error: null })
      return
    }

    const { sura, aya } = activeAyahMenu
    const match = verses.find(item => item.sura === sura && item.aya === aya)
    if (match && match.translation && match.tafsir) {
      if (active) {
        setModalDetails({
          loading: false,
          translation: match.translation,
          tafsir: match.tafsir,
          error: null
        })
      }
      return
    }

    if (active) {
      setModalDetails({ loading: true, translation: "", tafsir: "", error: null })
    }

    // Deduplication key for modal requests
    const dedupeKey = `modal_${translationKey}_${sura}_${aya}`

    // Check if this request is already in flight
    const inFlightRequest = inFlightModalRequests.current.get(dedupeKey)
    if (inFlightRequest) {
      // Return the existing promise instead of creating a new one
      inFlightRequest
        .then(([transData, tafsirData]) => {
          if (!active) return
          setModalDetails({
            loading: false,
            translation: transData.result?.translation || "",
            tafsir: tafsirData.result?.translation || "",
            error: null
          })
        })
        .catch(err => {
          if (!active) return
          console.error("Failed to fetch modal details (deduped)", err)
          setModalDetails({
            loading: false,
            translation: "",
            tafsir: "",
            error: "ไม่สามารถโหลดข้อมูลคำแปลและตัฟซีรได้"
          })
        })
        .finally(() => {
          // Clean up from dedup map when complete
          inFlightModalRequests.current.delete(dedupeKey)
        })
      return
    }

    // Create new request
    const fetchPromise = Promise.all([
      fetch(`https://quranenc.com/api/v1/translation/aya/${translationKey}/${sura}/${aya}`).then(res => {
        if (!res.ok) throw new Error("Failed to load translation")
        return res.json()
      }),
      fetch(`https://quranenc.com/api/v1/translation/aya/thai_mokhtasar/${sura}/${aya}`).then(res => {
        if (!res.ok) throw new Error("Failed to load tafsir")
        return res.json()
      })
    ])

    // Store in flight request
    inFlightModalRequests.current.set(dedupeKey, fetchPromise)

    fetchPromise
      .then(([transData, tafsirData]) => {
        if (!active) return
        setModalDetails({
          loading: false,
          translation: transData.result?.translation || "",
          tafsir: tafsirData.result?.translation || "",
          error: null
        })
      })
      .catch(err => {
        if (!active) return
        console.error("Failed to fetch modal details", err)
        setModalDetails({
          loading: false,
          translation: "",
          tafsir: "",
          error: "ไม่สามารถโหลดข้อมูลคำแปลและตัฟซีรได้"
        })
      })
      .finally(() => {
        // Clean up from dedup map when complete
        inFlightModalRequests.current.delete(dedupeKey)
      })

    return () => { active = false }
  }, [activeAyahMenu, translationKey, verses])

  const getVerseTranslation = (suraNum, ayaNum) => {
    const list = selectedPage ? pageVerses : verses
    const match = list.find(item => item.sura === suraNum && item.aya === ayaNum)
    return match ? match.translation : ""
  }

  const getVerseTafsir = (suraNum, ayaNum) => {
    const list = selectedPage ? pageVerses : verses
    const match = list.find(item => item.sura === suraNum && item.aya === ayaNum)
    return match ? match.tafsir : ""
  }



  // Auto scroll to active reciting verse
  useEffect(() => {
    if (playingAudio && audioState === "playing") {
      const elementId = mode === "mushaf"
        ? `mushaf-ayah-${playingAudio.sura}-${playingAudio.aya}`
        : `ayah-${playingAudio.aya}`
      const element = document.getElementById(elementId)
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" })
      }
    }
  }, [playingAudio, audioState, mode])

  // Track mobile resize
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  // Sync with dashboard triggers
  useEffect(() => {
    if (initialSura) {
      setSelectedPage(null)
      setSelectedSura(normalizeSuraNumber(initialSura))
    }
  }, [initialSura])

  useEffect(() => {
    if (initialAyah) {
      setTargetScrollAyah(normalizeAyahNumber(initialAyah))
    }
  }, [initialAyah])


  const handleJumpToAyah = (suraNum, ayahNum) => {
    setSelectedPage(null)
    if (mode === "mushaf") setMode("translation")
    setSelectedSura(Number(suraNum))
    setTargetScrollAyah(Number(ayahNum))
    window.setTimeout(scrollToReadingArea, 80)
  }

  const handleSelectSearchResult = (match) => {
    handleJumpToAyah(match.surah.number, match.numberInSurah)
  }

  const handleOpenBookmarkModal = (v, existingBookmark) => {
    if (!uid) {
      toast.error("กรุณาเข้าสู่ระบบก่อนเพื่อทำบันทึกข้อคิด")
      return
    }

    setActiveBookmarkModal({
      verseId: v.id,
      sura: selectedSura,
      aya: v.aya,
      suraName: currentSuraInfo.englishName,
      arabicText: v.arabic_text_tajweed || v.arabic_text || "",
      translation: v.translation,
      tafsir: v.tafsir,
      bookmarkId: existingBookmark?.id || null
    })
    setModalNotes(existingBookmark?.notes || "")
  }

  const handleSaveBookmark = async () => {
    if (!activeBookmarkModal || activeBookmarkModal.isSaving) return
    setActiveBookmarkModal(prev => ({ ...prev, isSaving: true }))
    const toastId = toast.loading("กำลังบันทึก...")

    try {
      const suraNum = Number(activeBookmarkModal.sura)
      const ayaNum = Number(activeBookmarkModal.aya)
      const isNew = !activeBookmarkModal.bookmarkId
      const id = activeBookmarkModal.bookmarkId || `${uid}_sura_${suraNum}_aya_${ayaNum}`

      await saveItem({
        id,
        uid,
        sura: suraNum,
        aya: ayaNum,
        suraName: activeBookmarkModal.suraName,
        arabicText: activeBookmarkModal.arabicText || "",
        translation: activeBookmarkModal.translation || "",
        tafsir: activeBookmarkModal.tafsir || "",
        notes: modalNotes,
      })

      toast.success(isNew ? "บันทึกอายะฮ์สำเร็จ" : "อัปเดตข้อคิดแล้ว", { id: toastId })
      setActiveBookmarkModal(null)
    } catch (err) {
      setActiveBookmarkModal(prev => prev ? { ...prev, isSaving: false } : null)
      toast.error("บันทึกผิดพลาดกรุณาลองใหม่", { id: toastId })
    }
  }

  const handleDeleteBookmark = async () => {
    if (!activeBookmarkModal?.bookmarkId) return
    const ok = await confirmAction({
      title: "ลบอายะฮ์ที่บันทึก?",
      message: "คุณต้องการลบข้อบันทึกสำหรับอายะฮ์นี้ใช่หรือไม่?",
      confirmText: "ลบออก",
      danger: true
    })

    if (ok) {
      const toastId = toast.loading("กำลังลบ...")
      try {
        await deleteItem(activeBookmarkModal.bookmarkId)
        toast.success("ลบรายการบันทึกแล้ว", { id: toastId })
        setActiveBookmarkModal(null)
      } catch (err) {
        toast.error("ลบไม่สำเร็จ", { id: toastId })
      }
    }
  }

  const getBookmarkForVerse = (ayaNumber) => {
    if (!uid) return null
    return savedVerses.find(
      v => v.uid === uid && Number(v.sura) === Number(selectedSura) && Number(v.aya) === Number(ayaNumber)
    )
  }

  // Filter Surahs (supports Thai name, Thai meaning, English name, Arabic, and Surah number)
  const filteredSurahs = SURA_LIST.filter(s => {
    const query = search.toLowerCase().trim()
    return !query ||
      s.englishName.toLowerCase().includes(query) ||
      s.englishNameTranslation.toLowerCase().includes(query) ||
      (s.thaiName && s.thaiName.toLowerCase().includes(query)) ||
      (s.thaiMeaning && s.thaiMeaning.toLowerCase().includes(query)) ||
      s.name.includes(query) ||
      String(s.number) === query
  })

  const currentSuraInfo = SURA_LIST.find(s => s.number === selectedSura) || SURA_LIST[0]

  // Fetch Sura verses
  useEffect(() => {
    let active = true
    const cacheKey = `${translationKey}-${selectedSura}`

    if (cache.current[cacheKey]) {
      setVerses(cache.current[cacheKey])
      setError(null)
      return
    }

    setLoading(true)
    setError(null)

    const loadSuraOffline = async () => {
      try {
        const cached = await getOfflineItem('quran_translations', cacheKey)
        if (cached && cached.length > 0 && active) {
          cache.current[cacheKey] = cached
          setVerses(cached)
          setLoading(false)
          return true
        }
      } catch (err) {
        console.warn("Offline sura fetch failed", err)
      }
      return false
    }

    const fetchSuraOnline = () => {
      const transUrl = `https://quranenc.com/api/v1/translation/sura/${translationKey}/${selectedSura}`
      const tafsirUrl = `https://quranenc.com/api/v1/translation/sura/thai_mokhtasar/${selectedSura}`
      const quranComUrl = `https://api.quran.com/api/v4/quran/verses/uthmani_tajweed?chapter_number=${selectedSura}`

      Promise.all([
        fetch(transUrl).then(res => {
          if (!res.ok) throw new Error("ไม่สามารถเชื่อมต่อคำแปลความหมายจากระบบ QuranEnc ได้")
          return res.json()
        }),
        fetch(tafsirUrl).then(res => {
          if (!res.ok) throw new Error("ไม่สามารถเชื่อมต่อบทอธิบายความหมายย่อ (Tafsir) ได้")
          return res.json()
        }),
        fetch(quranComUrl)
          .then(res => {
            if (!res.ok) throw new Error("Failed to fetch Tajweed from Quran.com")
            return res.json()
          })
          .catch(err => {
            console.warn("Quran.com Tajweed API failed, falling back to QuranEnc Arabic text", err)
            return null
          })
      ])
        .then(([transData, tafsirData, tajweedData]) => {
          if (!active) return

          const merged = transData.result.map((aya, idx) => {
            const tafsirAya = tafsirData.result[idx] || {}

            let tajweedText = null
            if (tajweedData && tajweedData.verses) {
              const matchingTajweed = tajweedData.verses.find(v => {
                const parts = v.verse_key.split(":")
                return parseInt(parts[1]) === parseInt(aya.aya)
              })
              if (matchingTajweed) {
                tajweedText = matchingTajweed.text_uthmani_tajweed
              }
            }

            return {
              id: aya.id,
              sura: aya.sura,
              aya: aya.aya,
              arabic_text: cleanTajweedTags(aya.arabic_text || ""),
              arabic_text_tajweed: cleanTajweedTags(tajweedText || aya.arabic_text || ""),
              translation: aya.translation,
              tafsir: tafsirAya.translation || ""
            }
          })

          cache.current[cacheKey] = merged
          setVerses(merged)
          setLoading(false)
          setOfflineItem('quran_translations', cacheKey, merged).catch(() => {})
        })
        .catch(err => {
          if (!active) return
          console.error(err)
          setError(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลกรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต")
          setLoading(false)
        })
    }

    loadSuraOffline().then(found => {
      if (!found) fetchSuraOnline()
    })

    return () => {
      active = false
    }
  }, [selectedSura, translationKey, reloadKey])

  useEffect(() => {
    if (targetScrollAyah && !loading && verses.length > 0) {
      const element = document.getElementById(`ayah-${targetScrollAyah}`)
      if (element) {
        let timer2
        const timer1 = setTimeout(() => {
          element.scrollIntoView({ behavior: "smooth", block: "center" })
          element.classList.add("pulse-highlight")
          timer2 = setTimeout(() => {
            element.classList.remove("pulse-highlight")
            setTargetScrollAyah(null)
          }, 3000)
        }, 350)
        return () => {
          clearTimeout(timer1)
          if (timer2) clearTimeout(timer2)
        }
      }
    }
  }, [targetScrollAyah, loading, verses])

  const getArabicNumber = (num) => {
    const arabicDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"]
    return String(num).split("").map(digit => arabicDigits[Number(digit)] || digit).join("")
  }

  const hasBismillah = selectedSura !== 1 && selectedSura !== 9

  useEffect(() => {
    if (!isMobileNavOpen) return
    const handleKey = (e) => {
      if (e.key === "Escape") setIsMobileNavOpen(false)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [isMobileNavOpen])

  return (
    <div className="quran-container">
      <SEOHead
        title={selectedSura === 1
          ? "อัลกุรอานแปลไทย 114 ซูเราะฮ์ พร้อมตัฟซีรและเสียงอ่าน | Talib Club"
          : `ซูเราะฮ์ ${currentSuraInfo.thaiName || currentSuraInfo.englishName} (${currentSuraInfo.englishName}) | อัลกุรอาน Talib Club`}
        description="ระบบอ่านพระมหาคัมภีร์อัลกุรอานภาษาไทย ครบ 114 ซูเราะฮ์ โหมดมุศฮัฟ 15 บรรทัด คำแปลความหมายรายอายะฮ์ เสียงอ่าน 30 กอรี และตัฟซีรอัลมุคตะศ็อร"
        canonical={selectedSura === 1 ? `${BASE_URL}/quran` : `${BASE_URL}/quran?sura=${selectedSura}`}
      />

      {/* LAST READ BANNER (hidden in Focus Mode) */}
      {!focusReading && lastRead && (
        <div className="card" style={{
          padding: "10px 16px",
          marginBottom: 14,
          background: "var(--teal-bg)",
          borderColor: "rgba(45, 190, 160, 0.2)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          textAlign: "left",
          borderRadius: 14,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <i className="ti ti-flag-2" style={{ color: "var(--teal)", fontSize: 16 }}></i>
            <span style={{ fontSize: 12, fontWeight: 500 }}>
              อ่านค้างไว้ล่าสุด: <strong>ซูเราะฮ์ {lastRead.suraName} ({lastRead.suraThaiName}) อายะฮ์ที่ {lastRead.aya}</strong>
            </span>
          </div>
          <button
            className="btn btn-teal"
            style={{ padding: "5px 14px", fontSize: 11 }}
            onClick={() => {
              setSelectedPage(null)
              setSelectedSura(lastRead.sura)
              setTargetScrollAyah(lastRead.aya)
            }}
          >
            ย้อนกลับไปอ่านจุดเดิม
          </button>
        </div>
      )}

      {/* CONTENT LAYOUT */}
      <div style={{ display: "flex", gap: (sidebarCollapsed || focusReading || (mode === "mushaf" && !mushafChromeVisible)) && !isMobile ? 0 : 24, flexDirection: isMobile ? "column" : "row", position: "relative" }}>
        {!focusReading && !(mode === "mushaf" && !mushafChromeVisible) && (
        <QuranSidebar 
          isMobile={isMobile}
          sidebarCollapsed={sidebarCollapsed}
          setSidebarCollapsed={setSidebarCollapsed}
          sidebarTab={sidebarTab}
          setSidebarTab={setSidebarTab}
          navMode={navMode}
          setNavMode={setNavMode}
          search={search}
          setSearch={setSearch}
          filteredSurahs={filteredSurahs}
          selectedSura={selectedSura}
          setSelectedSura={setSelectedSura}
          selectedPage={selectedPage}
          setSelectedPage={setSelectedPage}
          setTargetScrollAyah={setTargetScrollAyah}
          targetScrollAyah={targetScrollAyah}
          JUZ_STARTS={JUZ_STARTS}
          handleSelectPage={handleSelectPage}
          pageInput={pageInput}
          setPageInput={setPageInput}
          handleKeywordSearch={handleKeywordSearch}
          keywordQuery={keywordQuery}
          setKeywordQuery={setKeywordQuery}
          searchLoading={searchLoading}
          searchError={searchError}
          searchResults={searchResults}
          searchHasRun={searchHasRun}
          handleSelectSearchResult={handleSelectSearchResult}
          handleJumpToAyah={handleJumpToAyah}
          translationKey={translationKey}
          setIsMobileNavOpen={setIsMobileNavOpen}
          mode={mode}
          currentSuraInfo={currentSuraInfo}
          showMobileSettings={showMobileSettings}
          setShowMobileSettings={setShowMobileSettings}
        />
        )}
        {/* MAIN PANEL */}
        <div style={{ flex: 1, minWidth: 0 }}>

          {focusReading ? (
            <div style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              alignItems: isMobile ? "stretch" : "center",
              justifyContent: "space-between",
              gap: 10,
              padding: isMobile ? "12px 14px" : "10px 16px",
              marginBottom: 14,
              borderRadius: 14,
              background: "var(--card)",
              border: "0.5px solid var(--br)",
              maxWidth: 820,
              marginInline: "auto"
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={selectedSura <= 1}
                    onClick={() => {
                      setSelectedPage(null)
                      setTargetScrollAyah(null)
                      setSelectedSura(s => Math.max(1, s - 1))
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }}
                    style={{ width: 30, height: 30, padding: 0, justifyContent: "center", borderRadius: 99, flexShrink: 0 }}
                    title="ซูเราะฮ์ก่อนหน้า"
                    aria-label="ซูเราะฮ์ก่อนหน้า"
                  >
                    <i className="ti ti-chevron-left" />
                  </button>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {currentSuraInfo.number}. {currentSuraInfo.englishName}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={selectedSura >= 114}
                    onClick={() => {
                      setSelectedPage(null)
                      setTargetScrollAyah(null)
                      setSelectedSura(s => Math.min(114, s + 1))
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }}
                    style={{ width: 30, height: 30, padding: 0, justifyContent: "center", borderRadius: 99, flexShrink: 0 }}
                    title="ซูเราะฮ์ถัดไป"
                    aria-label="ซูเราะฮ์ถัดไป"
                  >
                    <i className="ti ti-chevron-right" />
                  </button>
                </div>
                <span style={{ fontFamily: "'Amiri', serif", fontSize: 22, color: "var(--teal)", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                  {currentSuraInfo.name}
                </span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(3, minmax(0, 1fr))" : "auto auto auto", gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ padding: "6px 10px", fontSize: 11.5, justifyContent: "center", whiteSpace: "nowrap" }}
                  onClick={() => {
                    const isThisSurah = Number(playingAudio?.sura) === Number(selectedSura)
                    if (isThisSurah && audioState === "playing") {
                      pause()
                    } else if (isThisSurah && audioState === "paused") {
                      resume()
                    } else if (verses.length > 0) {
                      play(verses[0].sura, verses[0].aya, currentSuraInfo.englishName, verses, true)
                    }
                  }}
                >
                  <i className={`ti ${Number(playingAudio?.sura) === Number(selectedSura) && audioState === "playing" ? "ti-player-pause" : "ti-player-play"}`} />
                  {Number(playingAudio?.sura) === Number(selectedSura) && audioState === "playing" ? "หยุด" : "ฟังเสียง"}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ padding: "6px 10px", fontSize: 11.5, justifyContent: "center", whiteSpace: "nowrap" }}
                  onClick={() => setMode(m => (m === "mindmap" ? "translation" : "mindmap"))}
                >
                  <i className={`ti ${mode === "mindmap" ? "ti-book-2" : "ti-sitemap"}`} />
                  {mode === "mindmap" ? "อ่านอายะฮ์" : "แผนภาพ"}
                </button>
                <button
                  type="button"
                  className="btn btn-teal btn-sm"
                  style={{ padding: "6px 10px", fontSize: 11.5, justifyContent: "center", whiteSpace: "nowrap" }}
                  onClick={() => setFocusReading(false)}
                >
                  <i className="ti ti-arrows-minimize" /> ออกโฟกัส
                </button>
              </div>
            </div>
          ) : !(mode === "mushaf" && !mushafChromeVisible) ? (
          <QuranHeader
            currentSuraInfo={currentSuraInfo}
            selectedPage={selectedPage}
            playingAudio={playingAudio}
            audioState={audioState}
            autoplayNext={autoplayNext}
            pause={pause}
            resume={resume}
            pageVerses={pageVerses}
            verses={verses}
            play={play}
            selectedSura={selectedSura}
            showObjective={showObjective}
            setShowObjective={setShowObjective}
            isMobile={isMobile}
            showMobileSettings={showMobileSettings}
            mode={mode}
            setMode={setMode}
            arabicSize={arabicSize}
            setArabicSize={setArabicSize}
            thaiSize={thaiSize}
            setThaiSize={setThaiSize}
            tajweedEnabled={tajweedEnabled}
            setTajweedEnabled={setTajweedEnabled}
            translationKey={translationKey}
            setTranslationKey={setTranslationKey}
            setSelectedPage={setSelectedPage}
            showTajweedLegend={showTajweedLegend}
            setShowTajweedLegend={setShowTajweedLegend}
            onEnterFocus={() => setFocusReading(true)}
            sidebarCollapsed={sidebarCollapsed}
            onExpandSidebar={() => setSidebarCollapsed(false)}
            onOpenKhatam={() => setKhatamOpen(true)}
            khatamProgressPct={khatamProgressPct}
            hifzMode={hifzMode}
            onToggleHifz={handleToggleHifzMode}
          />
          ) : null}

          {/* HIFZ STUDIO (Tarteel + Quran Companion Inspired: Masking Modes + Per-Ayah Repeat + Echo Pause + Mastery Progress) */}
          {hifzMode && mode !== "mushaf" && mode !== "mindmap" && !loading && verses.length > 0 && (() => {
            const masteredCount = verses.filter((v) => masteredAyahs[`${v.sura}:${v.aya}`]).length
            const masteryPct = Math.round((masteredCount / Math.max(1, verses.length)) * 100)
            const isLoopActive = Boolean(loopRange && Number(loopRange.sura) === Number(selectedSura))
            return (
              <div className="hifz-studio-card">
                {/* Header + Mastery Progress */}
                <div className="hifz-studio-head">
                  <div className="hifz-studio-title">
                    <span className="hifz-icon-badge"><i className="ti ti-brain" /></span>
                    <div>
                      <strong>โหมดท่องจำอัลกุรอาน (Hifz Studio)</strong>
                      <span>จำได้แล้ว {masteredCount} / {verses.length} อายะฮ์ ({masteryPct}%)</span>
                    </div>
                  </div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {hifzMaskMode !== "show" && (Object.keys(revealedAyahs).some((k) => revealedAyahs[k]) || Object.keys(revealedWordCounts).length > 0) && (
                      <button
                        type="button"
                        onClick={() => { setRevealedAyahs({}); setRevealedWordCounts({}) }}
                        className="btn btn-outline btn-sm"
                        style={{ height: 28, padding: "0 10px", fontSize: 11, borderRadius: 999 }}
                      >
                        ซ่อนใหม่ทั้งหมด
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleHifzMode}
                      className="hifz-close-btn"
                      title="ปิดโหมดท่องจำ"
                      aria-label="ปิดโหมดท่องจำ"
                    >
                      <i className="ti ti-x" style={{ fontSize: 14 }} />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="hifz-progress-track" aria-hidden="true">
                  <div className="hifz-progress-fill" style={{ width: `${masteryPct}%` }} />
                </div>

                {/* Step 1: Memory Test Mode */}
                <div className="hifz-row">
                  <span className="hifz-row-label">
                    <i className="ti ti-eye-off" /> การซ่อนคำ:
                  </span>
                  <div className="hifz-pills">
                    {[
                      { id: "show", label: "เปิดทั้งหมด" },
                      { id: "first_word", label: "เหลือคำแรก" },
                      { id: "cloze", label: "เว้นคำสลับ" },
                      { id: "full", label: "ซ่อนทั้งหมด" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`hifz-pill ${hifzMaskMode === opt.id ? "active" : ""}`}
                        onClick={() => {
                          setHifzMaskMode(opt.id)
                          setRevealedAyahs({})
                          setRevealedWordCounts({})
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Step 2: Balanced 3-Column Settings Grid */}
                <div className="hifz-settings-grid">
                  <div className="hifz-setting-cell">
                    <span className="hifz-row-label"><i className="ti ti-repeat" /> ช่วงอายะฮ์</span>
                    <div className="hifz-range-inputs">
                      <input
                        type="number"
                        min={1}
                        max={currentSuraInfo.numberOfAyahs}
                        value={loopStartAya}
                        onChange={(e) => setLoopStartAya(Math.max(1, Math.min(currentSuraInfo.numberOfAyahs, Number(e.target.value) || 1)))}
                        aria-label="อายะฮ์เริ่มต้น"
                        className="hifz-num-inp"
                      />
                      <span className="hifz-range-sep">ถึง</span>
                      <input
                        type="number"
                        min={loopStartAya}
                        max={currentSuraInfo.numberOfAyahs}
                        value={loopEndAya}
                        onChange={(e) => setLoopEndAya(Math.max(loopStartAya, Math.min(currentSuraInfo.numberOfAyahs, Number(e.target.value) || loopStartAya)))}
                        aria-label="อายะฮ์สิ้นสุด"
                        className="hifz-num-inp"
                      />
                    </div>
                  </div>

                  <div className="hifz-setting-cell">
                    <span className="hifz-row-label"><i className="ti ti-refresh" /> ซ้ำอายะฮ์ละ</span>
                    <div className="hifz-pills hifz-pills-fill">
                      {[1, 3, 5, 7].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`hifz-pill compact ${repeatPerAyah === n ? "active" : ""}`}
                          onClick={() => setRepeatPerAyah(n)}
                        >
                          {n}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="hifz-setting-cell">
                    <span className="hifz-row-label"><i className="ti ti-hourglass-low" /> เว้นจังหวะตามอ่าน</span>
                    <div className="hifz-pills hifz-pills-fill">
                      {[0, 3, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`hifz-pill compact ${echoPauseSec === sec ? "active" : ""}`}
                          onClick={() => setEchoPauseSec(sec)}
                        >
                          {sec === 0 ? "ไม่เว้น" : `${sec} วิ`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Step 3: Symmetrical Action Footer Bar */}
                <div className="hifz-action-bar">
                  <span className="hifz-action-summary">
                    {isLoopActive
                      ? (loopStatus?.waitingEcho
                          ? `กำลังเว้นจังหวะให้คุณอ่านตาม (${echoPauseSec} วิ)...`
                          : `กำลังฝึกวนซ้ำ อายะฮ์ ${loopRange.startAya}–${loopRange.endAya} · รอบ ${loopStatus?.repeatDone || 1}/${loopStatus?.repeatTotal || 1}`)
                      : `พร้อมฝึกอายะฮ์ ${loopStartAya}–${loopEndAya} · ซ้ำ ${repeatPerAyah}×/อายะฮ์ · ${echoPauseSec === 0 ? "ไม่เว้นจังหวะ" : `เว้นตามอ่าน ${echoPauseSec} วิ`}`}
                  </span>

                  {isLoopActive ? (
                    <button
                      type="button"
                      onClick={handleStopHifzLoop}
                      className="btn btn-outline btn-sm hifz-cta-stop"
                    >
                      <i className="ti ti-player-stop-filled" style={{ fontSize: 12 }} />
                      <span>
                        {loopStatus?.waitingEcho
                          ? "หยุดวนซ้ำ"
                          : `หยุดวนซ้ำ (รอบ ${loopStatus?.repeatDone || 1}/${loopStatus?.repeatTotal || 1})`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartHifzLoop}
                      className="btn btn-teal btn-sm hifz-cta-play"
                    >
                      <i className="ti ti-player-play-filled" style={{ fontSize: 12 }} />
                      <span>เริ่มฝึกวนซ้ำ</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })()}

          {/* LOADING & ERROR STATES */}
          {loading && verses.length === 0 && (
            <div className="card" style={{ padding: 40, textAlign: "center" }}>
              <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)", marginBottom: 8 }}></i>
              <div style={{ fontSize: 13, color: "var(--t2)" }}>กำลังโหลดพระดำรัสและไฟล์ข้อมูลอายะฮ์...</div>
            </div>
          )}

          {error && (
            <div className="card" style={{ padding: 24, borderColor: "rgba(220, 38, 38, 0.3)", background: "rgba(220, 38, 38, 0.03)", textAlign: "center" }}>
              <i className="ti ti-alert-triangle" style={{ fontSize: 24, color: "var(--red)", marginBottom: 8 }}></i>
              <div style={{ fontSize: 13, color: "var(--text)", fontWeight: 500, marginBottom: 4 }}>เกิดข้อผิดพลาด</div>
              <p style={{ fontSize: 12, color: "var(--t2)", marginBottom: 12 }}>{error}</p>
              <button className="btn btn-teal" style={{ fontSize: 11, padding: "5px 14px" }} onClick={() => setReloadKey(key => key + 1)}>ลองอีกครั้ง</button>
            </div>
          )}

          {/* MINDMAP DIAGRAM MODE */}
          {mode === "mindmap" && (
            <div ref={readingAreaRef} className="card" style={{
              padding: isMobile ? "16px" : "24px 28px",
              maxWidth: 820,
              marginInline: "auto",
              width: "100%",
              border: "0.5px solid var(--br)",
              borderRadius: "20px",
              boxShadow: isMobile ? "0 2px 8px rgba(0,0,0,0.05)" : "var(--shadow)",
            }}>
              <SurahMindmap
                suraNumber={selectedSura}
                verses={verses}
                onJumpToAyah={(ayahNum) => {
                  setSelectedPage(null)
                  setMode("translation")
                  setTargetScrollAyah(String(ayahNum))
                  setTimeout(() => scrollToReadingArea(), 120)
                }}
              />
            </div>
          )}

          {/* READING AREA */}
          {mode !== "mindmap" && !error && (verses.length > 0 || (mode === "mushaf" && selectedPage)) && (
            <div ref={readingAreaRef} className={mode === "mushaf" ? "" : "card"} style={
              mode === "mushaf"
                ? {
                    padding: 0,
                    maxWidth: 820,
                    marginInline: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                    position: "relative",
                  }
                : {
                    padding: isMobile ? "14px 12px" : "28px 32px",
                    maxWidth: 820,
                    marginInline: "auto",
                    width: "100%",
                    border: "0.5px solid var(--br)",
                    borderRadius: "20px",
                    boxShadow: isMobile ? "0 2px 8px rgba(0,0,0,0.05)" : "var(--shadow)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    position: "relative",
                    overflow: "hidden"
                  }
            }>
              {/* Sleek Top Loading Bar */}
              {loading && (
                <div style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "3px",
                  background: "linear-gradient(90deg, transparent, var(--teal), transparent)",
                  backgroundSize: "200% 100%",
                  animation: "loadingBar 1.5s infinite linear",
                  zIndex: 5
                }} />
              )}

              <div style={{
                opacity: loading ? 0.55 : 1,
                transition: "opacity 0.25s ease",
                pointerEvents: loading ? "none" : "auto",
                display: "flex",
                flexDirection: "column",
                gap: 16
              }}>

                {/* BISMILLAH PREPEND */}
                {hasBismillah && !selectedPage && (
                  <div style={{
                    textAlign: "center",
                    margin: "12px 0 24px",
                    fontSize: `${arabicSize + 2}px`,
                    fontFamily: "'Amiri', serif",
                    color: "var(--text)",
                    lineHeight: 1.5,
                    direction: "rtl"
                  }}>
                    بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                  </div>
                )}

                {/* MUSHAF MODE (TALIB EDITORIAL 15-LINE MEDINA PAGE) */}
                {mode === "mushaf" ? (
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {selectedPage ? (
                      pageLoading && pageVerses.length === 0 ? (
                        <div className="card" style={{ padding: 48, textAlign: "center", borderRadius: 20 }}>
                          <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)", marginBottom: 8 }}></i>
                          <div style={{ fontSize: 12, color: "var(--t2)" }}>กำลังโหลดหน้า {selectedPage}...</div>
                        </div>
                      ) : (
                        <div style={{
                          position: "relative",
                          opacity: pageLoading ? 0.55 : 1,
                          transition: "opacity 0.25s ease",
                          pointerEvents: pageLoading ? "none" : "auto"
                        }}>
                          <MushafView
                            verses={pageVerses}
                            arabicSize={arabicSize}
                            quranFont={quranFont}
                            isMobile={isMobile}
                            lastRead={lastRead}
                            tajweedEnabled={tajweedEnabled}
                            setActiveAyahMenu={setActiveAyahMenu}
                            pageNumber={selectedPage}
                            onPrevPage={selectedPage > 1 ? () => {
                              setSelectedPage((prev) => Math.max(1, prev - 1))
                              scrollToReadingArea()
                            } : null}
                            onNextPage={selectedPage < 604 ? () => {
                              setSelectedPage((prev) => Math.min(604, prev + 1))
                              scrollToReadingArea()
                            } : null}
                            onJumpPage={(p) => {
                              setSelectedPage(p)
                              scrollToReadingArea()
                            }}
                            chromeVisible={mushafChromeVisible}
                            onToggleChrome={() => setMushafChromeVisible((v) => !v)}
                            onPlayPage={() => {
                              if (!pageVerses.length) return
                              const first = pageVerses[0]
                              const isPlayingPage =
                                audioState === "playing" &&
                                playingAudio &&
                                pageVerses.some(
                                  (v) =>
                                    Number(v.sura) === Number(playingAudio.sura) &&
                                    Number(v.aya) === Number(playingAudio.aya)
                                )
                              if (isPlayingPage) {
                                pause()
                              } else {
                                const info = SURA_LIST.find((s) => Number(s.number) === Number(first.sura))
                                play(first.sura, first.aya, info?.thaiName || info?.englishName || "", pageVerses, true)
                              }
                            }}
                            emptyMessage="ไม่พบข้อมูลหน้านี้ กรุณาลองเลือกหน้าใหม่อีกครั้ง"
                          />
                        </div>
                      )
                    ) : (
                      <MushafView
                        verses={verses}
                        arabicSize={arabicSize}
                        quranFont={quranFont}
                        isMobile={isMobile}
                        lastRead={lastRead}
                        tajweedEnabled={tajweedEnabled}
                        setActiveAyahMenu={setActiveAyahMenu}
                        onPlayPage={() => {
                          if (!verses.length) return
                          play(
                            verses[0].sura,
                            verses[0].aya,
                            currentSuraInfo.thaiName || currentSuraInfo.englishName || "",
                            verses,
                            true
                          )
                        }}
                      />
                    )}
                  </div>
                ) : (

                  <>
                    {/* TRANSLATION & TAFSIR MODES (VERSE LIST) */}
                    <VerseList
                    verses={verses}
                    selectedPage={selectedPage}
                    pageVerses={pageVerses}
                    updateLastRead={updateLastRead}
                    lastRead={lastRead}
                    handleOpenBookmarkModal={handleOpenBookmarkModal}
                    getBookmarkForVerse={getBookmarkForVerse}
                    arabicSize={arabicSize}
                    quranFont={quranFont}
                    tajweedEnabled={tajweedEnabled}
                    thaiSize={thaiSize}
                    mode={mode}
                    isMobile={isMobile}
                    hifzMode={hifzMode}
                    hifzMaskMode={hifzMaskMode}
                    revealedAyahs={revealedAyahs}
                    revealedWordCounts={revealedWordCounts}
                    masteredAyahs={masteredAyahs}
                    onToggleRevealAyah={handleToggleRevealAyah}
                    onPeekNextWord={handlePeekNextWord}
                    onToggleMastered={handleToggleMastered}
                    loopRange={loopRange}
                  />
                  </>
                )}
              </div>
            </div>
          )}

          {/* PREV / NEXT SURAH NAVIGATION BAR (hidden in Pure Mushaf mode) */}
          {mode !== "mushaf" && !selectedPage && (() => {
            const prevSura = selectedSura > 1 ? SURA_LIST.find(s => Number(s.number) === Number(selectedSura) - 1) : null
            const nextSura = selectedSura < 114 ? SURA_LIST.find(s => Number(s.number) === Number(selectedSura) + 1) : null
            const goSurah = (num) => {
              setSelectedPage(null)
              setTargetScrollAyah(null)
              setSelectedSura(num)
              window.scrollTo({ top: 0, behavior: "smooth" })
            }
            return (
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 10,
                marginTop: 16,
                maxWidth: 820,
                marginInline: "auto",
                width: "100%",
              }}>
                <button
                  type="button"
                  className="card"
                  disabled={!prevSura}
                  onClick={() => prevSura && goSurah(prevSura.number)}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 16,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    cursor: prevSura ? "pointer" : "not-allowed",
                    opacity: prevSura ? 1 : 0.4,
                    textAlign: "left",
                    border: "0.5px solid var(--br)",
                    background: "var(--card)",
                  }}
                >
                  <i className="ti ti-chevron-left" style={{ fontSize: 18, color: "var(--teal)", flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, color: "var(--t3)" }}>ซูเราะฮ์ก่อนหน้า</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {prevSura ? `${prevSura.number}. ${prevSura.thaiName || prevSura.englishName}` : "เริ่มต้นอัลกุรอาน"}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="card"
                  disabled={!nextSura}
                  onClick={() => nextSura && goSurah(nextSura.number)}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 16,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 10,
                    cursor: nextSura ? "pointer" : "not-allowed",
                    opacity: nextSura ? 1 : 0.4,
                    textAlign: "right",
                    border: "0.5px solid var(--br)",
                    background: "var(--card)",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, color: "var(--t3)" }}>ซูเราะฮ์ถัดไป</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {nextSura ? `${nextSura.number}. ${nextSura.thaiName || nextSura.englishName}` : "จบอัลกุรอาน"}
                    </div>
                  </div>
                  <i className="ti ti-chevron-right" style={{ fontSize: 18, color: "var(--teal)", flexShrink: 0 }} />
                </button>
              </div>
            )
          })()}

          {/* VERSE BENEFITS (فوائد الآيات — hidden in Pure Mushaf mode) */}
          {mode !== "mushaf" && !loading && !error && verses.length > 0 && (() => {
            const suraBenefits = quranBenefits?.[selectedSura] || [];
            if (suraBenefits.length === 0) return null;
            return (
              <div
                className="card"
                style={{
                  marginTop: 12,
                  maxWidth: 820,
                  marginInline: "auto",
                  width: "100%",
                  borderRadius: 16,
                  padding: "14px 18px",
                  border: "0.5px solid var(--br)",
                  background: "var(--card)",
                }}
              >
                <div
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
                  onClick={() => setBenefitsExpanded(!benefitsExpanded)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <i className="ti ti-bulb" style={{ color: "var(--quran-teal)", fontSize: 18 }}></i>
                    <div style={{ textAlign: "left" }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: "var(--quran-text)", display: "block" }}>
                        ประโยชน์และข้อคิดที่ได้รับจากโองการต่างๆ ในซูเราะฮ์นี้
                      </span>
                      <span style={{ fontSize: 10, color: "var(--quran-t2)" }}>
                        فوائد الآيات وهداياتها (ตัฟซีรอัลมุคตะศ็อร)
                      </span>
                    </div>
                  </div>
                  <i className={`ti ${benefitsExpanded ? "ti-chevron-up" : "ti-chevron-down"}`} style={{ color: "var(--quran-t2)", fontSize: 16 }}></i>
                </div>

                {benefitsExpanded && (
                  <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 14 }}>
                    {suraBenefits.map((b, idx) => (
                      <div
                        key={idx}
                        style={{
                          borderBottom: idx === suraBenefits.length - 1 ? "none" : "0.5px solid var(--quran-br)",
                          paddingBottom: idx === suraBenefits.length - 1 ? 0 : 12,
                          display: "flex",
                          flexDirection: "column",
                          gap: 6
                        }}
                      >
                        {/* Arabic Benefit */}
                        <div
                          style={{
                            fontFamily: "'Amiri', serif",
                            fontSize: 20,
                            direction: "rtl",
                            textAlign: "right",
                            lineHeight: 1.5,
                            color: "var(--quran-teal)"
                          }}
                        >
                          {b.arabic}
                        </div>

                        {/* Thai Benefit */}
                        <div style={{ fontSize: "12.5px", lineHeight: 1.6, color: "var(--quran-text)", fontWeight: 400, textAlign: "left" }}>
                          • {b.thai}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* COLLAPSIBLE EDITORIAL COLOPHON & SOURCE ATTRIBUTION (Hidden by default so reading stays serene) */}
          {mode !== "mushaf" && (
            <footer
              style={{
                marginTop: 24,
                maxWidth: 820,
                marginInline: "auto",
                width: "100%",
                textAlign: "center",
              }}
            >
              <button
                type="button"
                onClick={() => setShowColophon((v) => !v)}
                aria-expanded={showColophon}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "none",
                  background: "transparent",
                  color: "var(--t3)",
                  fontSize: 11.5,
                  fontWeight: 400,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <i className="ti ti-info-circle" style={{ fontSize: 13.5, opacity: 0.75 }} />
                <span>แหล่งอ้างอิงตัวบทและคำแปลอัลกุรอาน</span>
                <i className={`ti ${showColophon ? "ti-chevron-up" : "ti-chevron-down"}`} style={{ fontSize: 13, opacity: 0.7 }} />
              </button>

              {showColophon && (
                <div
                  style={{
                    marginTop: 10,
                    padding: "14px 16px",
                    borderRadius: 16,
                    background: "var(--card)",
                    border: "0.5px solid var(--br)",
                    textAlign: "left",
                    fontSize: 12,
                    color: "var(--t2)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      paddingBottom: 10,
                      marginBottom: 4,
                      borderBottom: "0.5px solid var(--br2)",
                    }}
                  >
                    <span style={{ fontWeight: 600, color: "var(--text)", fontSize: 12 }}>
                      แหล่งอ้างอิงและมาตรฐานข้อมูล
                    </span>
                    <span style={{ fontSize: 10.5, color: "var(--t3)" }}>
                      คงต้นฉบับไม่ดัดแปลง
                    </span>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {[
                      {
                        role: "ตัวบท & ฟอนต์มุศฮัฟ",
                        source: "King Fahd Complex",
                        href: "https://qurancomplex.gov.sa",
                      },
                      {
                        role: "คำแปลภาษาไทย",
                        source: "QuranEnc · Rowwad",
                        href: "https://quranenc.com",
                      },
                      {
                        role: "ตัฟซีรย่อภาษาไทย",
                        source: "Al-Mukhtasar fi Tafsir",
                        href: "https://quranenc.com",
                      },
                      {
                        role: "เสียงอ่าน 30 กอรี",
                        source: "MP3Quran · EveryAyah · AlQuran.cloud",
                        href: "https://everyayah.com",
                      },
                    ].map((row, idx, arr) => (
                      <div
                        key={row.role}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          padding: "8px 0",
                          borderBottom: idx === arr.length - 1 ? "none" : "0.5px solid var(--br2)",
                        }}
                      >
                        <span style={{ fontSize: 11.5, color: "var(--t3)" }}>{row.role}</span>
                        <a
                          href={row.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: 11.5,
                            fontWeight: 500,
                            color: "var(--teal)",
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            textAlign: "right",
                          }}
                        >
                          <span>{row.source}</span>
                          <i className="ti ti-external-link" style={{ fontSize: 12, opacity: 0.75 }} />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </footer>
          )}

        </div>
      </div>

      <KhatamPlannerModal
        open={khatamOpen}
        onClose={() => {
          setKhatamOpen(false)
          const saved = loadKhatamPlan()
          setKhatamProgressPct(saved ? computeKhatamPlan(saved).progressPct : 0)
        }}
        currentMushafPage={selectedPage || 0}
        onOpenMushafPage={(pageNum) => {
          const saved = loadKhatamPlan()
          setKhatamProgressPct(saved ? computeKhatamPlan(saved).progressPct : 0)
          setMode("mushaf")
          setSelectedPage(Math.max(1, Math.min(604, Number(pageNum) || 1)))
          window.setTimeout(scrollToReadingArea, 80)
        }}
      />

      <BookmarkModal
        activeBookmarkModal={activeBookmarkModal}
        setActiveBookmarkModal={setActiveBookmarkModal}
        modalNotes={modalNotes}
        setModalNotes={setModalNotes}
        tajweedEnabled={tajweedEnabled}
        handleDeleteBookmark={handleDeleteBookmark}
        handleSaveBookmark={handleSaveBookmark}
      />

      <AyahMenuModal
        activeAyahMenu={activeAyahMenu}
        setActiveAyahMenu={setActiveAyahMenu}
        quranFont={quranFont}
        tajweedEnabled={tajweedEnabled}
        selectedPage={selectedPage}
        pageVerses={pageVerses}
        verses={verses}
        modalDetails={modalDetails}
        updateLastRead={updateLastRead}
        lastRead={lastRead}
        getBookmarkForVerse={getBookmarkForVerse}
        getVerseTranslation={getVerseTranslation}
        handleOpenBookmarkModal={handleOpenBookmarkModal}
      />

      {/* MOBILE BOTTOM SHEET NAVIGATION DRAWER (Unified Single-Bar Talib Club Design) */}
      {isMobile && isMobileNavOpen && createPortal(
        (() => {
          const mobilePanel = sidebarTab === "search" ? "search" : navMode
          const selectMobilePanel = (panel) => {
            if (panel === "search") {
              setSidebarTab("search")
            } else {
              setSidebarTab("surah")
              setNavMode(panel)
            }
          }
          const drawerTabs = [
            { id: "surah", label: "ซูเราะฮ์" },
            { id: "juz", label: "ยุซอ์" },
            { id: "page", label: "หน้า" },
            { id: "search", label: "ค้นหา" },
          ]

          return (
            <div
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0, 0, 0, 0.45)",
                backdropFilter: "blur(4px)",
                zIndex: 100000,
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
              }}
              onClick={() => setIsMobileNavOpen(false)}
            >
              <div
                style={{
                  width: "100%",
                  maxHeight: "86vh",
                  background: "var(--card)",
                  borderRadius: "22px 22px 0 0",
                  display: "flex",
                  flexDirection: "column",
                  padding: "12px 16px max(20px, env(safe-area-inset-bottom, 0px))",
                  gap: 12,
                  animation: "slideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1)",
                  boxShadow: "0 -12px 40px rgba(0,0,0,0.18)",
                  border: "0.5px solid var(--br)",
                  borderBottom: "none",
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Drag Handle */}
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <div style={{ width: 38, height: 4, borderRadius: 99, background: "var(--br)" }} />
                </div>

                {/* Title + Close */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ fontSize: 15, fontWeight: 600, color: "var(--text)", margin: 0 }}>
                    สารบัญอัลกุรอาน
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsMobileNavOpen(false)}
                    aria-label="ปิด"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      border: "0.5px solid var(--br)",
                      background: "var(--bg2)",
                      color: "var(--t2)",
                      display: "grid",
                      placeItems: "center",
                      cursor: "pointer",
                    }}
                  >
                    <i className="ti ti-x" style={{ fontSize: 16 }} />
                  </button>
                </div>

                {/* Single Unified 4-Column Segmented Bar (Zero Double-Stacked Tabs) */}
                <div
                  role="tablist"
                  aria-label="โหมดสารบัญอัลกุรอาน"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                    gap: 3,
                    padding: 3,
                    borderRadius: 12,
                    background: "var(--bg2)",
                    border: "0.5px solid var(--br2)",
                  }}
                >
                  {drawerTabs.map((t) => {
                    const active = mobilePanel === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => selectMobilePanel(t.id)}
                        style={{
                          height: 32,
                          borderRadius: 9,
                          border: "none",
                          background: active ? "var(--card)" : "transparent",
                          color: active ? "var(--teal)" : "var(--t2)",
                          boxShadow: active ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                          fontSize: 12,
                          fontWeight: active ? 600 : 400,
                          cursor: "pointer",
                          fontFamily: "inherit",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {t.label}
                      </button>
                    )
                  })}
                </div>

                {/* Drawer Panel Content */}
                <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, gap: 10 }}>
                  {mobilePanel === "surah" && (
                    <>
                      <div style={{ position: "relative" }}>
                        <i
                          className="ti ti-search"
                          style={{
                            position: "absolute",
                            left: 12,
                            top: "50%",
                            transform: "translateY(-50%)",
                            color: "var(--t3)",
                            fontSize: 14,
                            pointerEvents: "none",
                          }}
                        />
                        <input
                          placeholder="ค้นหาชื่อซูเราะฮ์ (ไทย / อังกฤษ / เลข)..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          style={{
                            width: "100%",
                            paddingLeft: 34,
                            paddingRight: 12,
                            height: 38,
                            fontSize: 13,
                            borderRadius: 11,
                            border: "0.5px solid var(--br)",
                            backgroundColor: "var(--bg2)",
                          }}
                        />
                      </div>

                      <div className="quran-sidebar" style={{ overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
                        {filteredSurahs.map((s) => {
                          const isSelected = selectedSura === s.number
                          return (
                            <div key={s.number} style={{ display: "flex", flexDirection: "column" }}>
                              <div
                                className={`surah-item ${isSelected ? "active" : ""}`}
                                onClick={() => {
                                  setSelectedPage(null)
                                  setSelectedSura(s.number)
                                  setTargetScrollAyah(null)
                                }}
                                style={{
                                  padding: "10px 12px",
                                  borderRadius: 12,
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                                  <span
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 600,
                                      width: 26,
                                      height: 26,
                                      borderRadius: 8,
                                      background: isSelected ? "var(--teal)" : "var(--bg2)",
                                      color: isSelected ? "#fff" : "var(--t3)",
                                      display: "grid",
                                      placeItems: "center",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {s.number}
                                  </span>
                                  <div style={{ textAlign: "left", minWidth: 0 }}>
                                    <div style={{ fontSize: 13, fontWeight: isSelected ? 600 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                      {s.thaiName || s.englishName}
                                    </div>
                                    <div style={{ fontSize: 10.5, color: "var(--t3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                      {s.englishName} · {s.thaiMeaning || s.englishNameTranslation}
                                    </div>
                                  </div>
                                </div>
                                <div style={{ textAlign: "right", flexShrink: 0 }}>
                                  <div style={{ fontSize: 15, fontFamily: "'Amiri', serif", lineHeight: 1.2 }}>{s.name}</div>
                                  <div style={{ fontSize: 9.5, color: "var(--t3)" }}>{s.numberOfAyahs} อายะฮ์</div>
                                </div>
                              </div>

                              {isSelected && (
                                <div
                                  style={{
                                    margin: "4px 2px 8px",
                                    padding: 12,
                                    borderRadius: 12,
                                    background: "var(--bg2)",
                                    border: "0.5px solid var(--br2)",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 10,
                                  }}
                                >
                                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                    <span style={{ fontSize: 11, color: "var(--t2)", fontWeight: 500 }}>
                                      แตะเลขเพื่อกระโดดไปอายะฮ์ (1–{s.numberOfAyahs})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setIsMobileNavOpen(false)}
                                      style={{
                                        border: "none",
                                        background: "var(--teal)",
                                        color: "#fff",
                                        borderRadius: 999,
                                        padding: "4px 12px",
                                        fontSize: 11,
                                        fontWeight: 600,
                                        cursor: "pointer",
                                        fontFamily: "inherit",
                                      }}
                                    >
                                      เปิดซูเราะฮ์นี้
                                    </button>
                                  </div>
                                  <div
                                    style={{
                                      display: "grid",
                                      gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                                      gap: 5,
                                      maxHeight: 150,
                                      overflowY: "auto",
                                    }}
                                  >
                                    {Array.from({ length: s.numberOfAyahs }, (_, i) => i + 1).map((a) => (
                                      <button
                                        key={a}
                                        type="button"
                                        onClick={() => {
                                          setTargetScrollAyah(a)
                                          setIsMobileNavOpen(false)
                                        }}
                                        style={{
                                          width: "100%",
                                          aspectRatio: "1/1",
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          borderRadius: 8,
                                          fontSize: 11.5,
                                          fontWeight: targetScrollAyah === a ? 600 : 500,
                                          background: targetScrollAyah === a ? "var(--teal)" : "var(--card)",
                                          color: targetScrollAyah === a ? "#fff" : "var(--text)",
                                          border: targetScrollAyah === a ? "none" : "0.5px solid var(--br)",
                                          cursor: "pointer",
                                        }}
                                      >
                                        {a}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                        {filteredSurahs.length === 0 && (
                          <div style={{ padding: 28, textAlign: "center", fontSize: 12, color: "var(--t3)" }}>
                            ไม่พบซูเราะฮ์ที่ตรงกับคำค้นหา
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {mobilePanel === "juz" && (
                    <div className="quran-sidebar" style={{ overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 3 }}>
                      {JUZ_STARTS.map((j) => (
                        <div
                          key={j.juz}
                          className="surah-item"
                          onClick={() => {
                            setSelectedPage(null)
                            setSelectedSura(j.sura)
                            setTargetScrollAyah(j.ayah)
                            setIsMobileNavOpen(false)
                          }}
                          style={{
                            padding: "11px 12px",
                            borderRadius: 12,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div style={{ textAlign: "left" }}>
                            <div style={{ fontSize: 13, fontWeight: 500 }}>ยุซอ์ที่ {j.juz}</div>
                            <div style={{ fontSize: 11, color: "var(--teal)" }}>
                              เริ่มซูเราะฮ์ที่ {j.sura} · อายะฮ์ {j.ayah}
                            </div>
                          </div>
                          <i className="ti ti-chevron-right" style={{ fontSize: 14, color: "var(--t3)" }} />
                        </div>
                      ))}
                    </div>
                  )}

                  {mobilePanel === "page" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "4px 2px" }}>
                      <div>
                        <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500, display: "block", marginBottom: 6 }}>
                          พิมพ์เลขหน้ามุศฮัฟ (1 – 604)
                        </span>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            if (pageInput) handleSelectPage(pageInput)
                          }}
                          style={{ display: "flex", gap: 8 }}
                        >
                          <input
                            placeholder="เช่น 50"
                            type="number"
                            inputMode="numeric"
                            min="1"
                            max="604"
                            value={pageInput}
                            onChange={(e) => setPageInput(e.target.value)}
                            style={{
                              flex: 1,
                              height: 40,
                              fontSize: 14,
                              borderRadius: 11,
                              border: "0.5px solid var(--br)",
                              backgroundColor: "var(--bg2)",
                              padding: "0 14px",
                            }}
                          />
                          <button className="btn btn-teal" style={{ height: 40, fontSize: 13, padding: "0 20px", borderRadius: 11 }} type="submit">
                            ไปหน้านี้
                          </button>
                        </form>
                      </div>

                      <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12 }}>
                        <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500, display: "block", marginBottom: 8 }}>
                          ทางลัดหน้ายอดนิยม
                        </span>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                          {[
                            { label: "อัล-ฟาติหะฮ์", page: 1 },
                            { label: "อายะตุลกุรซีย์", page: 42 },
                            { label: "อัล-กะฮ์ฟิ", page: 293 },
                            { label: "ยาซีน", page: 440 },
                            { label: "อัล-มุลก์", page: 562 },
                            { label: "ยุซอ์อัมมะ", page: 582 },
                          ].map((item) => (
                            <button
                              key={item.page}
                              type="button"
                              onClick={() => handleSelectPage(item.page)}
                              style={{
                                padding: "10px 12px",
                                borderRadius: 12,
                                border: "0.5px solid var(--br)",
                                background: "var(--bg2)",
                                color: "var(--text)",
                                fontSize: 12.5,
                                textAlign: "left",
                                cursor: "pointer",
                                fontFamily: "inherit",
                                display: "flex",
                                flexDirection: "column",
                                gap: 2,
                              }}
                            >
                              <span style={{ fontWeight: 500 }}>{item.label}</span>
                              <span style={{ fontSize: 10.5, color: "var(--t3)" }}>หน้า {item.page}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {mobilePanel === "search" && (
                    <QuranSmartSearchPanel
                      compact
                      keywordQuery={keywordQuery}
                      setKeywordQuery={setKeywordQuery}
                      handleKeywordSearch={handleKeywordSearch}
                      searchLoading={searchLoading}
                      searchError={searchError}
                      searchResults={searchResults}
                      searchHasRun={searchHasRun}
                      handleSelectSearchResult={(match) => {
                        handleSelectSearchResult(match)
                        setIsMobileNavOpen(false)
                      }}
                      onJumpToAyah={(sura, aya) => {
                        handleJumpToAyah(sura, aya)
                        setIsMobileNavOpen(false)
                      }}
                      translationKey={translationKey}
                    />
                  )}
                </div>
              </div>
            </div>
          )
        })(),
        document.body
      )}

      {/* Minimal Scroll-to-Top Button (Mobile — hidden in Mushaf mode and when audio plays) */}
      {isMobile && showScrollTop && !playingAudio && mode !== "mushaf" && createPortal(
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          style={{
            position: "fixed",
            bottom: "82px",
            right: "16px",
            width: "38px",
            height: "38px",
            borderRadius: "50%",
            background: "color-mix(in srgb, var(--card) 92%, transparent)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            color: "var(--t2)",
            border: "0.5px solid var(--br)",
            boxShadow: "0 6px 18px rgba(0, 0, 0, 0.1)",
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
            zIndex: 999,
            transition: "transform 0.16s ease, color 0.16s ease",
          }}
          aria-label="กลับขึ้นด้านบน"
          title="กลับขึ้นด้านบน"
        >
          <i className="ti ti-arrow-up" style={{ fontSize: 17 }} />
        </button>,
        document.body
      )}

    </div>
  )
}

