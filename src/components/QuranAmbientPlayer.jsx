import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useAudio } from "../context/AudioContext.jsx"
import { SURA_LIST } from "../data/surahs.js"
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

  const [sceneId, setSceneId] = useState(() => {
    try {
      const saved = localStorage.getItem("talib_quran_ambient_video")
      if (saved && AMBIENT_VIDEOS.some((v) => v.id === saved)) return saved
    } catch { /* ignore */ }
    return AMBIENT_VIDEOS[0].id
  })
  const [videoReady, setVideoReady] = useState(false)
  const [ayahText, setAyahText] = useState({ ar: "", th: "" })
  const [loadingText, setLoadingText] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const videoRef = useRef(null)

  const scene = AMBIENT_VIDEOS.find((v) => v.id === sceneId) || AMBIENT_VIDEOS[0]

  useEffect(() => {
    try { localStorage.setItem("talib_quran_ambient_video", sceneId) } catch { /* ignore */ }
    setVideoReady(false)
  }, [sceneId])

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

  // Warm up saved scene poster + video as soon as Quran audio starts playing
  useEffect(() => {
    if (!playingAudio || typeof window === "undefined") return
    if (scene.posterUrl) {
      const img = new window.Image()
      img.src = scene.posterUrl
    }
  }, [playingAudio, scene.posterUrl])

  // Ensure video plays smoothly when switching clips
  useEffect(() => {
    if (!open || !videoRef.current) return
    const el = videoRef.current
    el.muted = true
    const p = el.play()
    if (p && typeof p.catch === "function") p.catch(() => {})
  }, [open, scene.videoUrl])

  // Fetch Arabic + Thai text for the currently playing ayah
  useEffect(() => {
    if (!open || !playingAudio?.sura || !playingAudio?.aya) return
    let active = true
    setLoadingText(true)
    const { sura, aya } = playingAudio
    fetch(`https://api.alquran.cloud/v1/ayah/${sura}:${aya}/editions/quran-uthmani,th.thai`)
      .then((res) => res.json())
      .then((json) => {
        if (!active) return
        const data = json?.data
        if (Array.isArray(data)) {
          setAyahText({
            ar: data[0]?.text || "",
            th: data[1]?.text || "",
          })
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
        background: scene.fallbackBg,
      }}
    >
      {/* Instant HD Nature Poster Backdrop (renders immediately at 0ms while lightweight MP4 starts streaming) */}
      {scene.posterUrl && (
        <img
          src={scene.posterUrl}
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

      {/* Fast-Start Looping Nature Video Background */}
      <video
        ref={videoRef}
        key={scene.videoUrl}
        src={scene.videoUrl}
        poster={scene.posterUrl}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        onLoadedData={() => setVideoReady(true)}
        onPlaying={() => setVideoReady(true)}
        onCanPlay={() => setVideoReady(true)}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          zIndex: 0,
          opacity: videoReady ? 1 : 0,
          transition: "opacity 0.35s ease",
        }}
      />

      {/* Cinematic Atmospheric Vignette Scrim for effortless text legibility */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 50% 45%, rgba(6,10,14,0.34) 0%, rgba(6,10,14,0.68) 100%)",
          zIndex: 1,
        }}
      />

      {/* Top Bar */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "18px 24px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 10.5, opacity: 0.7, letterSpacing: "0.08em", textTransform: "uppercase" }}>
            AMBIENT MODE · {scene.label}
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
          zIndex: 2,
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
          zIndex: 2,
          padding: "16px 20px 26px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
        }}
      >
        {/* Real Video Scene Switcher (16 curated royalty-free scenes) */}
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
            title="สุ่มฉากบรรยากาศ"
            aria-label="สุ่มฉากบรรยากาศ"
            onClick={() => {
              const others = AMBIENT_VIDEOS.filter((v) => v.id !== sceneId)
              const pick = others[Math.floor(Math.random() * others.length)]
              if (pick) setSceneId(pick.id)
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
            const active = v.id === sceneId
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSceneId(v.id)}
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
        <div style={{ width: "100%", maxWidth: 620, padding: "0 6px" }}>
          <AudioScrubBar
            currentTime={currentTime}
            duration={duration}
            onSeek={seek}
            variant="glass"
          />
        </div>

        {/* Frosted Transport Dock */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            flexWrap: "wrap",
            padding: "9px 16px",
            borderRadius: 999,
            background: "rgba(8, 12, 16, 0.60)",
            backdropFilter: "blur(18px)",
            border: "1px solid rgba(255,255,255,0.16)",
          }}
        >
          <AppSelect
            value={reciterId}
            onChange={setReciter}
            ariaLabel="เลือกนักอ่านกุรอาน"
            icon="ti-microphone"
            size="sm"
            variant="glass"
            preferUp
            maxWidth={190}
            minMenuWidth={270}
            options={reciters.map((r) => ({
              value: r.id,
              label: r.nameTh,
              sublabel: [r.countryTh, r.styleTh, r.name].filter(Boolean).join(" · "),
            }))}
          />

          <button
            type="button"
            onClick={prevTrack}
            aria-label="อายะฮ์ก่อนหน้า"
            style={{
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "none",
              background: "rgba(255,255,255,0.14)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <i className="ti ti-player-skip-back" />
          </button>

          <button
            type="button"
            onClick={() => (audioState === "playing" ? pause() : resume())}
            aria-label={audioState === "playing" ? "หยุดชั่วคราว" : "เล่นต่อ"}
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              border: "none",
              background: "#2dbea0",
              color: "#04241d",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              fontSize: 18,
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
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "none",
              background: "rgba(255,255,255,0.14)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <i className="ti ti-player-skip-forward" />
          </button>

          <AppSelect
            value={String(playbackRate)}
            onChange={(val) => setPlaybackRate(Number(val))}
            ariaLabel="ความเร็วเสียงอ่าน"
            size="sm"
            variant="glass"
            preferUp
            minMenuWidth={100}
            options={SPEED_OPTIONS}
          />

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "เปิดเสียง" : "ปิดเสียง"}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "none",
              background: "rgba(255,255,255,0.12)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <i className={`ti ${muted ? "ti-volume-off" : "ti-volume"}`} style={{ fontSize: 15 }} />
          </button>

          <button
            type="button"
            onClick={() => setAutoplayNext(!autoplayNext)}
            style={{
              height: 32,
              padding: "0 11px",
              borderRadius: 999,
              border: autoplayNext
                ? "1px solid rgba(94, 234, 212, 0.7)"
                : "1px solid rgba(255,255,255,0.18)",
              background: autoplayNext ? "rgba(45,190,160,0.22)" : "transparent",
              color: autoplayNext ? "#5eead4" : "rgba(255,255,255,0.75)",
              fontSize: 12,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontFamily: "inherit",
            }}
          >
            <i className="ti ti-repeat" style={{ fontSize: 13 }} />
            ต่อเนื่อง
          </button>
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
