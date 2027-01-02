import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useAudio } from "../context/AudioContext.jsx"
import { SURA_LIST } from "../data/surahs.js"
import { normalizeQuranGlyphs } from "../pages/quran/utils/quranUtils.js"
import IslamicShareCardModal from "./IslamicShareCardModal.jsx"
import AppSelect from "./AppSelect.jsx"
import AudioScrubBar from "./AudioScrubBar.jsx"

// Strictly visually-verified 100% pure nature stock videos (Mixkit Free License — lightweight fast-start MP4 streams
// 0.4–3.4 MB instead of 10–48 MB so clips start moving in <1s, backed by instant HD poster frames).
// Zero humans, zero awrah, zero animals/birds, zero indoor objects — only serene natural landscapes.
const AMBIENT_VIDEOS = [
  {
    id: "night-sky",
    label: "ราตรีแห่งดวงดาว",
    icon: "ti-sparkles",
    videoUrl: "https://assets.mixkit.co/videos/46119/46119-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/46119/46119-thumb-720-0.jpg",
    fallbackBg: "radial-gradient(circle at 50% 30%, #152b47 0%, #070d18 100%)",
  },
  {
    id: "moon",
    label: "คืนจันทร์เพ็ญ",
    icon: "ti-moon-stars",
    videoUrl: "https://assets.mixkit.co/videos/48025/48025-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/48025/48025-thumb-720-0.jpg",
    fallbackBg: "radial-gradient(circle at 50% 30%, #1c2840 0%, #090e1a 100%)",
  },
  {
    id: "sunset",
    label: "อาทิตย์อัสดง",
    icon: "ti-sunset-2",
    videoUrl: "https://assets.mixkit.co/videos/15169/15169-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/15169/15169-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #3d2219 0%, #160e18 100%)",
  },
  {
    id: "desert",
    label: "ทะเลทรายซาฮารา",
    icon: "ti-sun-high",
    videoUrl: "https://assets.mixkit.co/videos/4149/4149-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/4149/4149-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #3b2819 0%, #1a110b 100%)",
  },
  {
    id: "rain",
    label: "ฝนพรำกลางป่า",
    icon: "ti-cloud-rain",
    videoUrl: "https://assets.mixkit.co/videos/6890/6890-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/6890/6890-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #0d1f22 0%, #071214 100%)",
  },
  {
    id: "ocean",
    label: "เกลียวคลื่นทะเล",
    icon: "ti-ripple",
    videoUrl: "https://assets.mixkit.co/videos/7271/7271-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/7271/7271-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #0f2538 0%, #07161e 100%)",
  },
  {
    id: "waterfall",
    label: "น้ำตกกลางป่า",
    icon: "ti-droplet",
    videoUrl: "https://assets.mixkit.co/videos/45315/45315-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/45315/45315-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #0d2a23 0%, #071512 100%)",
  },
  {
    id: "river",
    label: "สายน้ำไหลเอื่อย",
    icon: "ti-wave-sine",
    videoUrl: "https://assets.mixkit.co/videos/51600/51600-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/51600/51600-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #102a2e 0%, #071417 100%)",
  },
  {
    id: "clouds",
    label: "เมฆลอยกลางฟ้า",
    icon: "ti-cloud",
    videoUrl: "https://assets.mixkit.co/videos/51105/51105-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/51105/51105-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #1b2d42 0%, #0e1824 100%)",
  },
  {
    id: "mountains",
    label: "ขุนเขาธรรมชาติ",
    icon: "ti-mountain",
    videoUrl: "https://assets.mixkit.co/videos/4132/4132-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/4132/4132-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #1c2c2b 0%, #0c1414 100%)",
  },
  {
    id: "forest",
    label: "ผืนป่าสงบ",
    icon: "ti-trees",
    videoUrl: "https://assets.mixkit.co/videos/40657/40657-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/40657/40657-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #0d261c 0%, #06130e 100%)",
  },
  {
    id: "snow",
    label: "หิมะโปรยป่าสน",
    icon: "ti-snowflake",
    videoUrl: "https://assets.mixkit.co/videos/23813/23813-360.mp4",
    posterUrl: "https://assets.mixkit.co/videos/23813/23813-thumb-720-0.jpg",
    fallbackBg: "linear-gradient(180deg, #1b2936 0%, #0c141c 100%)",
  },
]

const AMBIENT_PLAYBACK_RATE = 0.62 // Serene slow-cinema pace: stretches each nature clip ~1.6x longer (6+ min continuous journey)
const CROSSFADE_LEAD_SEC = 1.5
const AYAH_TEXT_CACHE = new Map()

const SPEED_OPTIONS = [
  { value: "0.85", label: "0.85x" },
  { value: "1", label: "1.0x" },
  { value: "1.15", label: "1.15x" },
  { value: "1.25", label: "1.25x" },
  { value: "1.5", label: "1.5x" },
]

export default function QuranAmbientPlayer({ open, onClose }) {
  const {
    playingAudio,
    audioState,
    autoplayNext,
    setAutoplayNext,
    reciterId,
    setReciter,
    reciters,
    playbackRate,
    setPlaybackRate,
    currentTime,
    duration,
    seek,
    muted,
    toggleMute,
    nextTrack,
    prevTrack,
    pause,
    resume,
  } = useAudio()

  // "journey" = Continuous 6+ min crossfading sequence across all 12 pure-nature scenes
  const [sceneMode, setSceneMode] = useState(() => {
    try {
      const saved = localStorage.getItem("talib_quran_ambient_video")
      if (saved === "journey" || (saved && AMBIENT_VIDEOS.some((v) => v.id === saved))) return saved
    } catch { /* ignore */ }
    return "journey"
  })
  const [journeyIndex, setJourneyIndex] = useState(0)

  // Dual-buffer seamless crossfade slots (eliminates short harsh loop jumps)
  const initialIndex = sceneMode === "journey"
    ? 0
    : Math.max(0, AMBIENT_VIDEOS.findIndex((v) => v.id === sceneMode))
  const [slots, setSlots] = useState(() => [
    AMBIENT_VIDEOS[initialIndex],
    AMBIENT_VIDEOS[(initialIndex + 1) % AMBIENT_VIDEOS.length],
  ])
  const [activeSlot, setActiveSlot] = useState(0)
  const [fadingOutSlot, setFadingOutSlot] = useState(null)
  const [slotReady, setSlotReady] = useState([false, false])
  const [ayahText, setAyahText] = useState({ ar: "", th: "" })
  const [loadingText, setLoadingText] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const videoRefs = useRef([null, null])
  const crossfadingRef = useRef(false)

  const activeScene = slots[activeSlot] || AMBIENT_VIDEOS[0]
  const sceneModeRef = useRef(sceneMode)
  const journeyIdxRef = useRef(journeyIndex)
  const activeSlotRef = useRef(activeSlot)

  useEffect(() => {
    sceneModeRef.current = sceneMode
    journeyIdxRef.current = journeyIndex
    activeSlotRef.current = activeSlot
  }, [sceneMode, journeyIndex, activeSlot])

  useEffect(() => {
    try { localStorage.setItem("talib_quran_ambient_video", sceneMode) } catch { /* ignore */ }
    crossfadingRef.current = false
    const startIdx = sceneMode === "journey"
      ? journeyIdxRef.current % AMBIENT_VIDEOS.length
      : Math.max(0, AMBIENT_VIDEOS.findIndex((v) => v.id === sceneMode))
    const nextIdx = sceneMode === "journey"
      ? (startIdx + 1) % AMBIENT_VIDEOS.length
      : startIdx
    setSlots([AMBIENT_VIDEOS[startIdx], AMBIENT_VIDEOS[nextIdx]])
    setActiveSlot(0)
    setFadingOutSlot(null)
    setSlotReady([false, false])
  }, [sceneMode])

  useEffect(() => {
    if (!open) return
    const prevHtml = document.documentElement.style.overflow
    const prevBody = document.body.style.overflow
    document.documentElement.style.overflow = "hidden"
    document.body.style.overflow = "hidden"
    return () => {
      document.documentElement.style.overflow = prevHtml
      document.body.style.overflow = prevBody
    }
  }, [open])

  // Warm up current scene poster as soon as Quran audio starts playing
  useEffect(() => {
    if (!playingAudio || typeof window === "undefined") return
    if (activeScene?.posterUrl) {
      const img = new window.Image()
      img.src = activeScene.posterUrl
    }
  }, [playingAudio, activeScene?.posterUrl])

  // Keep active video playing gently at serene 0.62x slow-cinema speed
  useEffect(() => {
    if (!open) return
    const el = videoRefs.current[activeSlot]
    if (!el) return
    el.muted = true
    el.playbackRate = AMBIENT_PLAYBACK_RATE
    const p = el.play()
    if (p && typeof p.catch === "function") p.catch(() => {})
  }, [open, activeSlot, slots])

  // Seamless dual-buffer crossfade into the next nature clip (or smooth overlap loop if locked to 1 scene)
  const triggerCrossfade = () => {
    if (crossfadingRef.current) return
    crossfadingRef.current = true

    const cur = activeSlotRef.current
    const nxt = cur === 0 ? 1 : 0
    const nextEl = videoRefs.current[nxt]

    if (nextEl) {
      try {
        nextEl.currentTime = 0
        nextEl.muted = true
        nextEl.playbackRate = AMBIENT_PLAYBACK_RATE
        const p = nextEl.play()
        if (p && typeof p.catch === "function") p.catch(() => {})
      } catch { /* ignore */ }
    }

    setFadingOutSlot(cur)
    setActiveSlot(nxt)

    // After the 1.4s crossfade completes, preload the subsequent scene into the hidden buffer
    window.setTimeout(() => {
      setFadingOutSlot(null)
      if (sceneModeRef.current === "journey") {
        const nextJourney = (journeyIdxRef.current + 1) % AMBIENT_VIDEOS.length
        setJourneyIndex(nextJourney)
        const upcomingScene = AMBIENT_VIDEOS[(nextJourney + 1) % AMBIENT_VIDEOS.length]
        setSlots((prev) => {
          const copy = [...prev]
          copy[cur] = upcomingScene
          return copy
        })
      }
      const oldEl = videoRefs.current[cur]
      if (oldEl) {
        try {
          oldEl.pause()
          oldEl.currentTime = 0
        } catch { /* ignore */ }
      }
      crossfadingRef.current = false
    }, 1500)
  }

  const handleTimeUpdate = (slotIdx) => {
    if (slotIdx !== activeSlotRef.current || crossfadingRef.current) return
    const el = videoRefs.current[slotIdx]
    if (!el || !Number.isFinite(el.duration) || el.duration <= 2) return
    const remaining = (el.duration - el.currentTime) / (el.playbackRate || 1)
    if (remaining <= CROSSFADE_LEAD_SEC) {
      triggerCrossfade()
    }
  }

  // Fetch Arabic + Thai text for the currently playing ayah (with instant in-memory cache)
  useEffect(() => {
    if (!open || !playingAudio?.sura || !playingAudio?.aya) return
    let active = true
    const { sura, aya } = playingAudio
    const cacheKey = `${sura}:${aya}`
    if (AYAH_TEXT_CACHE.has(cacheKey)) {
      setAyahText(AYAH_TEXT_CACHE.get(cacheKey))
      setLoadingText(false)
      return
    }
    setLoadingText(true)
    fetch(`https://api.alquran.cloud/v1/ayah/${sura}:${aya}/editions/quran-uthmani,th.thai`)
      .then((res) => res.json())
      .then((json) => {
        if (!active) return
        const data = json?.data
        if (Array.isArray(data)) {
          const payload = {
            ar: normalizeQuranGlyphs(data[0]?.text || ""),
            th: data[1]?.text || "",
          }
          AYAH_TEXT_CACHE.set(cacheKey, payload)
          setAyahText(payload)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingText(false)
      })
    return () => { active = false }
  }, [open, playingAudio?.sura, playingAudio?.aya])

  if (!open || !playingAudio) return null

  const suraInfo = SURA_LIST.find((s) => Number(s.number) === Number(playingAudio.sura))
  const suraLabel = `ซูเราะฮ์ ${playingAudio.suraName || suraInfo?.englishName || playingAudio.sura} [${playingAudio.sura}:${playingAudio.aya}]`

  return createPortal(
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100010,
        color: "#f8fafc",
        fontFamily: "'Prompt', sans-serif",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: activeScene.fallbackBg,
      }}
    >
      {/* Instant HD Nature Poster Backdrop (renders immediately at 0ms while lightweight MP4 starts streaming) */}
      {activeScene.posterUrl && (
        <img
          src={activeScene.posterUrl}
          alt=""
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            zIndex: 0,
            transform: "scale(1.02)",
          }}
        />
      )}

      {/* Dual-Buffer Seamless Crossfade Nature Videos (0.62x serene pace + 1.4s dissolve, zero harsh loop cuts) */}
      {[0, 1].map((slotIdx) => {
        const clip = slots[slotIdx]
        if (!clip) return null
        const isFront = activeSlot === slotIdx
        const isOutgoing = fadingOutSlot === slotIdx
        return (
          <video
            key={`slot-${slotIdx}-${clip.id}`}
            ref={(el) => { videoRefs.current[slotIdx] = el }}
            src={clip.videoUrl}
            poster={clip.posterUrl}
            autoPlay={isFront}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = AMBIENT_PLAYBACK_RATE
            }}
            onLoadedData={() =>
              setSlotReady((prev) => (prev[slotIdx] ? prev : prev.map((v, i) => (i === slotIdx ? true : v))))
            }
            onPlaying={() =>
              setSlotReady((prev) => (prev[slotIdx] ? prev : prev.map((v, i) => (i === slotIdx ? true : v))))
            }
            onTimeUpdate={() => handleTimeUpdate(slotIdx)}
            onEnded={() => {
              if (slotIdx === activeSlotRef.current) triggerCrossfade()
            }}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              zIndex: isFront ? 1 : 0,
              opacity: isFront ? (slotReady[slotIdx] ? 1 : 0) : (isOutgoing ? 1 : 0),
              transition: isFront ? "opacity 1.4s ease-in-out" : "none",
            }}
          />
        )
      })}

      {/* Cinematic Atmospheric Vignette Scrim for effortless text legibility */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 50% 45%, rgba(6,10,14,0.34) 0%, rgba(6,10,14,0.70) 100%)",
          zIndex: 2,
        }}
      />

      {/* Top Bar */}
      <div
        style={{
          position: "relative",
          zIndex: 3,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "18px 20px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 10.5, opacity: 0.72, letterSpacing: "0.08em", textTransform: "uppercase" }}>
            AMBIENT MODE · {sceneMode === "journey" ? `ต่อเนื่อง · ${activeScene.label}` : activeScene.label}
          </div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{suraLabel}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.22)",
              background: "rgba(255,255,255,0.12)",
              backdropFilter: "blur(12px)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 500,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontFamily: "inherit",
            }}
          >
            <i className="ti ti-share-3" /> การ์ดแชร์
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดโหมดบรรยากาศ"
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              border: "1px solid rgba(255,255,255,0.22)",
              background: "rgba(255,255,255,0.12)",
              backdropFilter: "blur(12px)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <i className="ti ti-x" style={{ fontSize: 18 }} />
          </button>
        </div>
      </div>

      {/* Center Ayah Display */}
      <div
        style={{
          position: "relative",
          zIndex: 3,
          maxWidth: 800,
          width: "100%",
          margin: "0 auto",
          padding: "0 28px",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {loadingText && !ayahText.ar ? (
          <div style={{ fontSize: 13.5, opacity: 0.72 }}>กำลังโหลดตัวบทอายะฮ์...</div>
        ) : (
          <>
            <div
              dir="rtl"
              style={{
                fontFamily: "'UthmanicHafs', 'Amiri', 'Noto Naskh Arabic', serif",
                fontSize: "clamp(26px, 4.6vw, 46px)",
                lineHeight: 2.0,
                color: "#fcfaf5",
                textShadow: "0 4px 24px rgba(0,0,0,0.55)",
              }}
            >
              {ayahText.ar}
            </div>
            {ayahText.th && (
              <p
                style={{
                  margin: 0,
                  fontSize: "clamp(14px, 1.9vw, 18px)",
                  lineHeight: 1.8,
                  color: "rgba(248, 250, 252, 0.92)",
                  textShadow: "0 2px 14px rgba(0,0,0,0.5)",
                  fontWeight: 300,
                }}
              >
                {ayahText.th}
              </p>
            )}
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div
        style={{
          position: "relative",
          zIndex: 3,
          padding: "16px 20px 26px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
        }}
      >
        {/* Real Video Scene Switcher (Continuous 6+ min Journey + 12 curated pure-nature scenes) */}
        <div
          style={{
            display: "flex",
            gap: 6,
            overflowX: "auto",
            maxWidth: "min(920px, 100%)",
            padding: "2px 6px",
            scrollbarWidth: "none",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <button
            type="button"
            onClick={() => setSceneMode("journey")}
            style={{
              flexShrink: 0,
              padding: "6px 13px",
              borderRadius: 999,
              border: sceneMode === "journey"
                ? "1px solid rgba(94, 234, 212, 0.85)"
                : "1px solid rgba(255,255,255,0.20)",
              background: sceneMode === "journey"
                ? "rgba(45, 190, 160, 0.30)"
                : "rgba(8, 12, 16, 0.44)",
              backdropFilter: "blur(12px)",
              color: "#fff",
              fontSize: 12,
              fontWeight: sceneMode === "journey" ? 600 : 400,
              whiteSpace: "nowrap",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontFamily: "inherit",
            }}
          >
            <i className="ti ti-infinity" style={{ fontSize: 14 }} />
            ธรรมชาติต่อเนื่อง (6+ นาที)
          </button>
          <button
            type="button"
            title="สุ่มฉากบรรยากาศ"
            aria-label="สุ่มฉากบรรยากาศ"
            onClick={() => {
              const others = AMBIENT_VIDEOS.filter((v) => v.id !== activeScene.id)
              const pick = others[Math.floor(Math.random() * others.length)]
              if (pick) setSceneMode(pick.id)
            }}
            style={{
              flexShrink: 0,
              padding: "6px 11px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.22)",
              background: "rgba(255,255,255,0.12)",
              backdropFilter: "blur(12px)",
              color: "#fff",
              fontSize: 12,
              whiteSpace: "nowrap",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontFamily: "inherit",
            }}
          >
            <i className="ti ti-arrows-shuffle" style={{ fontSize: 14 }} />
            สุ่ม
          </button>
          {AMBIENT_VIDEOS.map((v) => {
            const active = sceneMode === v.id
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSceneMode(v.id)}
                style={{
                  flexShrink: 0,
                  padding: "6px 13px",
                  borderRadius: 999,
                  border: active
                    ? "1px solid rgba(94, 234, 212, 0.85)"
                    : "1px solid rgba(255,255,255,0.18)",
                  background: active
                    ? "rgba(45, 190, 160, 0.30)"
                    : "rgba(8, 12, 16, 0.42)",
                  backdropFilter: "blur(12px)",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: active ? 600 : 400,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontFamily: "inherit",
                }}
              >
                <i className={`ti ${v.icon}`} style={{ fontSize: 14 }} />
                {v.label}
              </button>
            )
          })}
        </div>

        {/* YouTube / Spotify Interactive Timeline Scrub Bar */}
        <div style={{ width: "100%", maxWidth: 520, padding: "0 4px" }}>
          <AudioScrubBar
            currentTime={currentTime}
            duration={duration}
            onSeek={seek}
            variant="glass"
          />
        </div>

        {/* Balanced 2-Row Frosted Cinema Transport Dock */}
        <div
          style={{
            width: "100%",
            maxWidth: 520,
            padding: "12px 14px",
            borderRadius: 24,
            background: "rgba(8, 12, 16, 0.64)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid rgba(255,255,255,0.16)",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.35)",
            display: "flex",
            flexDirection: "column",
            gap: 11,
          }}
        >
          {/* Row 1: Symmetrical Primary Transport Controls */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", justifyContent: "flex-start" }}>
              <button
                type="button"
                onClick={() => setAutoplayNext(!autoplayNext)}
                title={autoplayNext ? "ปิดการเล่นต่อเนื่อง" : "เปิดการเล่นต่อเนื่อง"}
                style={{
                  height: 32,
                  padding: "0 11px",
                  borderRadius: 999,
                  border: autoplayNext
                    ? "1px solid rgba(94, 234, 212, 0.72)"
                    : "1px solid rgba(255,255,255,0.18)",
                  background: autoplayNext ? "rgba(45,190,160,0.22)" : "rgba(255,255,255,0.06)",
                  color: autoplayNext ? "#5eead4" : "rgba(255,255,255,0.78)",
                  fontSize: 11.5,
                  fontWeight: autoplayNext ? 600 : 400,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
              >
                <i className="ti ti-repeat" style={{ fontSize: 14 }} />
                <span>ต่อเนื่อง</span>
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
              <button
                type="button"
                onClick={prevTrack}
                aria-label="อายะฮ์ก่อนหน้า"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  border: "none",
                  background: "rgba(255,255,255,0.14)",
                  color: "#fff",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className="ti ti-player-skip-back" style={{ fontSize: 16 }} />
              </button>

              <button
                type="button"
                onClick={() => (audioState === "playing" ? pause() : resume())}
                aria-label={audioState === "playing" ? "หยุดชั่วคราว" : "เล่นต่อ"}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "50%",
                  border: "none",
                  background: "#2dbea0",
                  color: "#04241d",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                  fontSize: 20,
                  boxShadow: "0 6px 20px rgba(45, 190, 160, 0.35)",
                }}
              >
                <i
                  className={`ti ${
                    audioState === "playing" ? "ti-player-pause-filled" : "ti-player-play-filled"
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={nextTrack}
                aria-label="อายะฮ์ถัดไป"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  border: "none",
                  background: "rgba(255,255,255,0.14)",
                  color: "#fff",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className="ti ti-player-skip-forward" style={{ fontSize: 16 }} />
              </button>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"}
                title={muted ? "เปิดเสียง" : "ปิดเสียง"}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  border: "1px solid rgba(255,255,255,0.16)",
                  background: muted ? "rgba(248,113,113,0.22)" : "rgba(255,255,255,0.10)",
                  color: muted ? "#fca5a5" : "#fff",
                  display: "grid",
                  placeItems: "center",
                  cursor: "pointer",
                }}
              >
                <i className={`ti ${muted ? "ti-volume-off" : "ti-volume"}`} style={{ fontSize: 16 }} />
              </button>
            </div>
          </div>

          {/* Row 2: Reciter & Speed Selectors — Even Full-Width Balance */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              paddingTop: 10,
              borderTop: "0.5px solid rgba(255,255,255,0.12)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <AppSelect
                value={reciterId}
                onChange={setReciter}
                ariaLabel="เลือกนักอ่านกุรอาน"
                icon="ti-microphone"
                size="sm"
                variant="glass"
                preferUp
                fullWidth
                minMenuWidth={270}
                options={reciters.map((r) => ({
                  value: r.id,
                  label: r.nameTh,
                  sublabel: [r.countryTh, r.styleTh, r.name].filter(Boolean).join(" · "),
                }))}
              />
            </div>

            <div style={{ flexShrink: 0 }}>
              <AppSelect
                value={String(playbackRate)}
                onChange={(val) => setPlaybackRate(Number(val))}
                ariaLabel="ความเร็วเสียงอ่าน"
                size="sm"
                variant="glass"
                preferUp
                minMenuWidth={96}
                options={SPEED_OPTIONS}
              />
            </div>
          </div>
        </div>
      </div>

      <IslamicShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        kind="quran"
        badgeText="AL-QUR'AN"
        arabicText={ayahText.ar}
        translationText={ayahText.th}
        referenceText={suraLabel}
      />
    </div>,
    document.body
  )
}
