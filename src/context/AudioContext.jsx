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

function getAudioUrls(sura, aya) {
  const suraStr = String(sura).padStart(3, "0")
  const ayaStr = String(aya).padStart(3, "0")
  const globalAyah = getGlobalAyahNumber(sura, aya)
  const urls = []
  if (globalAyah) {
    urls.push(`https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyah}.mp3`)
  }
  urls.push(`https://everyayah.com/data/Alafasy_128kbps/${suraStr}${ayaStr}.mp3`)
  urls.push(`https://verses.quran.com/Alafasy/mp3/${suraStr}${ayaStr}.mp3`)
  return urls
}

export function AudioProvider({ children }) {
  const [playingAudio, setPlayingAudio] = useState(null) // { sura, aya, suraName }
  const [audioState, setAudioState] = useState("stopped") // "playing" | "paused" | "stopped"
  const [autoplayNext, setAutoplayNext] = useState(false)
  const autoplayNextRef = useRef(false)
  const audioRef = useRef(null)
  const preloadRef = useRef(null)
  const playlistRef = useRef([])
  const currentMetaRef = useRef(null)
  const playRef = useRef(null)

  useEffect(() => {
    autoplayNextRef.current = autoplayNext
  }, [autoplayNext])

  // Lazily create a single persistent HTMLAudioElement so iOS/Android preserve background playback
  const getPersistentAudio = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio()
      el.preload = "auto"
      el.setAttribute("playsinline", "true")
      audioRef.current = el
    }
    return audioRef.current
  }, [])

  const updateMediaSession = useCallback((meta, playbackState) => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
    try {
      if (meta && typeof window !== "undefined" && "MediaMetadata" in window) {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: `ซูเราะฮ์ ${meta.suraName || meta.sura} · อายะฮ์ที่ ${meta.aya}`,
          artist: "Mishary Rashid Alafasy",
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
    updateMediaSession(null, "none")
  }, [updateMediaSession])

  const preloadNextAyah = useCallback((sura, aya) => {
    const list = playlistRef.current
    const idx = list.findIndex(item => Number(item.sura) === Number(sura) && Number(item.aya) === Number(aya))
    if (idx !== -1 && idx < list.length - 1) {
      const nextVerse = list[idx + 1]
      const urls = getAudioUrls(nextVerse.sura, nextVerse.aya)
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

    const urls = getAudioUrls(numSura, numAya)
    let fallbackIdx = 0
    const audio = getPersistentAudio()

    const startSource = (srcUrl) => {
      audio.onended = null
      audio.onerror = null
      audio.src = srcUrl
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

  const contextValue = useMemo(() => ({
    playingAudio,
    audioState,
    autoplayNext,
    setAutoplayNext,
    play,
    pause,
    resume,
    stop
  }), [playingAudio, audioState, autoplayNext, play, pause, resume, stop])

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
