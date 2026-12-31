import { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo } from "react"
import toast from "react-hot-toast"
import { SURA_LIST } from "../data/surahs.js"

const AppAudioContext = createContext(null)

// Precompute cumulative ayah offsets for O(1) global ayah number lookup (1..6236)
const SURA_OFFSETS = (() => {
  const offsets = {}
  let acc = 0
  for (const s of SURA_LIST) {
    offsets[Number(s.number)] = acc
    acc += Number(s.numberOfAyahs || 0)
  }
  return offsets
})()

function getGlobalAyahNumber(sura, aya) {
  const base = SURA_OFFSETS[Number(sura)]
  if (typeof base !== "number") return null
  return base + Number(aya)
}

export const QURAN_RECITERS = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy", nameTh: "มิชารี อัล-อะฟาซี", everyAyah: "Alafasy_128kbps", quranCom: "Alafasy" },
  { id: "ar.yasseraldossari", name: "Yasser Al-Dosari", nameTh: "ยัสซิร อัด-ดอซะรี", everyAyah: "Yasser_Ad-Dussary_128kbps" },
  { id: "ar.nasseralqatami", name: "Nasser Al-Qatami", nameTh: "นาศิร อัล-เกาะฏอมี", everyAyah: "Nasser_Alqatami_128kbps" },
  { id: "ar.abdurrahmaansudais", name: "Abdurrahman As-Sudais", nameTh: "อับดุรเราะห์มาน อัส-สุดัยส์", everyAyah: "Abdurrahmaan_As-Sudais_192kbps", quranCom: "Sudais" },
  { id: "ar.saoodshuraym", name: "Saood Ash-Shuraym", nameTh: "ซะอูด อัช-ชุรัยม์", everyAyah: "Saood_ash-Shuraym_128kbps", quranCom: "Shuraym" },
  { id: "ar.mahermuaiqly", name: "Maher Al-Muaiqly", nameTh: "มาฮิร อัล-มุอัยกลี", everyAyah: "MaherAlMuaiqly128kbps", quranCom: "Maher" },
  { id: "ar.saadalghamdi", name: "Saad Al-Ghamdi", nameTh: "ซะอ์ด อัล-ฆอมิดี", everyAyah: "Ghamadi_40kbps" },
  { id: "ar.ahmedajamy", name: "Ahmed Al-Ajmy", nameTh: "อะห์มัด อัล-อะญะมี", everyAyah: "ahmed_ibn_ali_al_ajamy_128kbps" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary", nameTh: "มะห์มูด อัล-ฮุศอรี", everyAyah: "Husary_128kbps", quranCom: "Husary" },
  { id: "ar.minshawi", name: "Muhammad Siddiq Al-Minshawi", nameTh: "มุฮัมมัด อัล-มินชาวี", everyAyah: "Minshawy_Murattal_128kbps", quranCom: "Minshawi" },
  { id: "ar.abdulbasitmurattal", name: "Abdul Basit (Murattal)", nameTh: "อับดุลบาซิฏ (มุรัตตัล)", everyAyah: "Abdul_Basit_Murattal_192kbps", quranCom: "AbdulBaset/Murattal" },
  { id: "ar.abdulbasitmujawwad", name: "Abdul Basit (Mujawwad)", nameTh: "อับดุลบาซิฏ (มุญั๊ววัด)", everyAyah: "Abdul_Basit_Mujawwad_128kbps" },
  { id: "ar.shaatree", name: "Abu Bakr Ash-Shatri", nameTh: "อะบู บักร์ อัช-ชาฏิรี", everyAyah: "Abu_Bakr_Ash-Shaatree_128kbps", quranCom: "Shatri" },
  { id: "ar.hanirifai", name: "Hani Ar-Rifai", nameTh: "ฮานี อัร-ริฟาอี", everyAyah: "Hani_Rifai_192kbps" },
  { id: "ar.hudhaify", name: "Ali Al-Hudhaifi", nameTh: "อาลี อัล-หุซัยฟี", everyAyah: "Hudhaify_128kbps" },
  { id: "ar.muhammadayyoub", name: "Muhammad Ayyub", nameTh: "มุฮัมมัด อัยยูบ", everyAyah: "Muhammad_Ayyoub_128kbps" },
]

export function getReciterById(reciterId) {
  return QURAN_RECITERS.find(r => r.id === reciterId) || QURAN_RECITERS[0]
}

function getAudioUrls(sura, aya, reciterId = "ar.alafasy") {
  const reciter = getReciterById(reciterId)
  const suraStr = String(sura).padStart(3, "0")
  const ayaStr = String(aya).padStart(3, "0")
  const globalAyah = getGlobalAyahNumber(sura, aya)
  const urls = []
  if (reciter.everyAyah) {
    urls.push(`https://everyayah.com/data/${reciter.everyAyah}/${suraStr}${ayaStr}.mp3`)
  }
  if (globalAyah) {
    urls.push(`https://cdn.islamic.network/quran/audio/128/${reciter.id}/${globalAyah}.mp3`)
  }
  if (reciter.quranCom) {
    urls.push(`https://verses.quran.com/${reciter.quranCom}/mp3/${suraStr}${ayaStr}.mp3`)
  }
  return urls
}

export function AudioProvider({ children }) {
  const [playingAudio, setPlayingAudio] = useState(null) // { sura, aya, suraName }
  const [audioState, setAudioState] = useState("stopped") // "playing" | "paused" | "stopped"
  const [autoplayNext, setAutoplayNext] = useState(false)
  const [reciterId, setReciterIdState] = useState(() => {
    try {
      const saved = localStorage.getItem("talib_quran_reciter")
      if (saved && QURAN_RECITERS.some(r => r.id === saved)) return saved
    } catch { /* ignore */ }
    return QURAN_RECITERS[0].id
  })
  const [playbackRate, setPlaybackRateState] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("talib_quran_rate"))
      if (Number.isFinite(saved) && saved >= 0.75 && saved <= 2) return saved
    } catch { /* ignore */ }
    return 1
  })
  const [ambientOpen, setAmbientOpen] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [muted, setMuted] = useState(false)
  const [volume, setVolumeState] = useState(1)

  const autoplayNextRef = useRef(false)
  const reciterIdRef = useRef(reciterId)
  const playbackRateRef = useRef(playbackRate)
  const audioRef = useRef(null)
  const preloadRef = useRef(null)
  const playlistRef = useRef([])
  const currentMetaRef = useRef(null)
  const playRef = useRef(null)

  useEffect(() => {
    autoplayNextRef.current = autoplayNext
  }, [autoplayNext])

  useEffect(() => {
    reciterIdRef.current = reciterId
  }, [reciterId])

  useEffect(() => {
    playbackRateRef.current = playbackRate
    if (audioRef.current) {
      try { audioRef.current.playbackRate = playbackRate } catch { /* ignore */ }
    }
  }, [playbackRate])

  const setPlaybackRate = useCallback((rate) => {
    const next = Math.max(0.75, Math.min(2, Number(rate) || 1))
    playbackRateRef.current = next
    setPlaybackRateState(next)
    try { localStorage.setItem("talib_quran_rate", String(next)) } catch { /* ignore */ }
    if (audioRef.current) {
      try { audioRef.current.playbackRate = next } catch { /* ignore */ }
    }
  }, [])

  // Lazily create a single persistent HTMLAudioElement so iOS/Android preserve background playback
  const getPersistentAudio = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio()
      el.preload = "auto"
      el.setAttribute("playsinline", "true")
      el.addEventListener("timeupdate", () => {
        setCurrentTime(Number.isFinite(el.currentTime) ? el.currentTime : 0)
      })
      el.addEventListener("loadedmetadata", () => {
        setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      })
      el.addEventListener("durationchange", () => {
        setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      })
      audioRef.current = el
    }
    return audioRef.current
  }, [])

  const seek = useCallback((seconds) => {
    const el = audioRef.current
    if (!el || !Number.isFinite(seconds)) return
    const dur = Number.isFinite(el.duration) ? el.duration : 0
    const target = Math.max(0, dur > 0 ? Math.min(dur, seconds) : seconds)
    try {
      el.currentTime = target
      setCurrentTime(target)
    } catch { /* ignore */ }
  }, [])

  const setVolume = useCallback((val) => {
    const next = Math.max(0, Math.min(1, Number(val)))
    setVolumeState(next)
    setMuted(next === 0)
    if (audioRef.current) {
      audioRef.current.volume = next
      audioRef.current.muted = next === 0
    }
  }, [])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      if (audioRef.current) audioRef.current.muted = next
      return next
    })
  }, [])

  const updateMediaSession = useCallback((meta, playbackState) => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
    try {
      if (meta && typeof window !== "undefined" && "MediaMetadata" in window) {
        const reciter = getReciterById(reciterIdRef.current)
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: `ซูเราะฮ์ ${meta.suraName || meta.sura} · อายะฮ์ที่ ${meta.aya}`,
          artist: reciter.name,
          album: "อัลกุรอาน · Talib Club",
          artwork: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
        })
      }
      navigator.mediaSession.playbackState = playbackState
    } catch { /* ignore unsupported mediaSession props */ }
  }, [])

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.removeAttribute("src")
      audioRef.current.load()
    }
    currentMetaRef.current = null
    setAudioState("stopped")
    setPlayingAudio(null)
    setCurrentTime(0)
    setDuration(0)
    updateMediaSession(null, "none")
  }, [updateMediaSession])

  const preloadNextAyah = useCallback((sura, aya) => {
    const list = playlistRef.current
    const idx = list.findIndex(item => Number(item.sura) === Number(sura) && Number(item.aya) === Number(aya))
    if (idx !== -1 && idx < list.length - 1) {
      const nextVerse = list[idx + 1]
      const urls = getAudioUrls(nextVerse.sura, nextVerse.aya, reciterIdRef.current)
      if (!preloadRef.current) {
        preloadRef.current = new Audio()
        preloadRef.current.preload = "auto"
      }
      if (preloadRef.current.src !== urls[0]) {
        preloadRef.current.src = urls[0]
        preloadRef.current.load()
      }
    }
  }, [])

  const handleStep = useCallback((delta) => {
    const cur = currentMetaRef.current
    if (!cur) return
    const list = playlistRef.current
    const idx = list.findIndex(item => Number(item.sura) === Number(cur.sura) && Number(item.aya) === Number(cur.aya))
    const targetIdx = idx + delta
    if (idx !== -1 && targetIdx >= 0 && targetIdx < list.length) {
      const target = list[targetIdx]
      const targetSuraName = SURA_LIST.find(s => Number(s.number) === Number(target.sura))?.englishName || cur.suraName
      playRef.current?.(target.sura, target.aya, targetSuraName, list, autoplayNextRef.current)
    } else if (delta > 0) {
      stop()
    }
  }, [stop])

  const play = useCallback((sura, aya, suraName, playlist = [], forceAutoplay = null) => {
    if (typeof forceAutoplay === "boolean") {
      autoplayNextRef.current = forceAutoplay
      setAutoplayNext(forceAutoplay)
    }

    const numSura = Number(sura)
    const numAya = Number(aya)
    if (!numSura || !numAya) return

    playlistRef.current = Array.isArray(playlist) && playlist.length > 0
      ? playlist
      : [{ sura: numSura, aya: numAya }]

    const resolvedName = suraName || SURA_LIST.find(s => Number(s.number) === numSura)?.englishName || `ซูเราะฮ์ที่ ${numSura}`
    const meta = { sura: numSura, aya: numAya, suraName: resolvedName }
    currentMetaRef.current = meta
    setPlayingAudio(meta)
    setAudioState("playing")
    updateMediaSession(meta, "playing")

    const urls = getAudioUrls(numSura, numAya, reciterIdRef.current)
    let fallbackIdx = 0
    const audio = getPersistentAudio()

    const startSource = (srcUrl) => {
      audio.onended = null
      audio.onerror = null
      setCurrentTime(0)
      setDuration(0)
      audio.src = srcUrl
      audio.playbackRate = playbackRateRef.current
      audio.load()

      audio.onerror = () => {
        if (fallbackIdx + 1 < urls.length) {
          fallbackIdx += 1
          startSource(urls[fallbackIdx])
        } else {
          toast.error("ไม่สามารถโหลดเสียงอ่านอายะฮ์นี้ได้ กรุณาตรวจสอบอินเทอร์เน็ต", { id: "quran-audio-err" })
          if (autoplayNextRef.current) {
            handleStep(1)
          } else {
            stop()
          }
        }
      }

      audio.onended = () => {
        if (autoplayNextRef.current) {
          handleStep(1)
        } else {
          stop()
        }
      }

      const playPromise = audio.play()
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          // Ignore AbortError caused by rapid track switching
          if (err?.name === "AbortError") return
          if (fallbackIdx + 1 < urls.length) {
            fallbackIdx += 1
            startSource(urls[fallbackIdx])
          } else {
            console.error("Audio playback failed", err)
            toast.error("เบราว์เซอร์บล็อกเสียงอัตโนมัติ กรุณากดเล่นอีกครั้ง", { id: "quran-audio-err" })
            setAudioState("paused")
            updateMediaSession(meta, "paused")
          }
        })
      }
    }

    startSource(urls[0])
    preloadNextAyah(numSura, numAya)
  }, [getPersistentAudio, handleStep, preloadNextAyah, stop, updateMediaSession])

  useEffect(() => {
    playRef.current = play
  }, [play])

  const pause = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      setAudioState("paused")
      updateMediaSession(currentMetaRef.current, "paused")
    }
  }, [updateMediaSession])

  const resume = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.play().then(() => {
        setAudioState("playing")
        updateMediaSession(currentMetaRef.current, "playing")
      }).catch(err => {
        console.error("Audio resume failed", err)
        stop()
      })
    }
  }, [stop, updateMediaSession])

  // Register Lock Screen / Background Media Session controls
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
    const ms = navigator.mediaSession
    try {
      ms.setActionHandler("play", () => resume())
      ms.setActionHandler("pause", () => pause())
      ms.setActionHandler("stop", () => stop())
      ms.setActionHandler("nexttrack", () => handleStep(1))
      ms.setActionHandler("previoustrack", () => handleStep(-1))
    } catch { /* some browsers omit certain handlers */ }
  }, [resume, pause, stop, handleStep])

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.onended = null
        audioRef.current.onerror = null
      }
    }
  }, [])

  const setReciter = useCallback((nextId) => {
    if (!QURAN_RECITERS.some(r => r.id === nextId)) return
    reciterIdRef.current = nextId
    setReciterIdState(nextId)
    try { localStorage.setItem("talib_quran_reciter", nextId) } catch { /* ignore */ }
    const cur = currentMetaRef.current
    if (cur && playRef.current) {
      playRef.current(cur.sura, cur.aya, cur.suraName, playlistRef.current, autoplayNextRef.current)
    }
  }, [])

  const contextValue = useMemo(() => ({
    playingAudio,
    audioState,
    autoplayNext,
    setAutoplayNext,
    reciterId,
    setReciter,
    reciters: QURAN_RECITERS,
    playbackRate,
    setPlaybackRate,
    currentTime,
    duration,
    seek,
    volume,
    muted,
    setVolume,
    toggleMute,
    ambientOpen,
    setAmbientOpen,
    nextTrack: () => handleStep(1),
    prevTrack: () => handleStep(-1),
    play,
    pause,
    resume,
    stop
  }), [playingAudio, audioState, autoplayNext, reciterId, setReciter, playbackRate, setPlaybackRate, currentTime, duration, seek, volume, muted, setVolume, toggleMute, ambientOpen, handleStep, play, pause, resume, stop])

  return (
    <AppAudioContext.Provider value={contextValue}>
      {children}
    </AppAudioContext.Provider>
  )
}

export function useAudio() {
  const context = useContext(AppAudioContext)
  if (!context) {
    throw new Error("useAudio must be used within an AudioProvider")
  }
  return context
}
