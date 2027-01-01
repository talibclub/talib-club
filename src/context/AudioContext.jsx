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
  // Classic & Beloved Default
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy", nameTh: "มิชารี อัล-อะฟาซี", countryTh: "คูเวต", styleTh: "ยอดนิยม", everyAyah: "Alafasy_128kbps", quranCom: "Alafasy" },

  // Viral & Distinctive-Melody Reciters (MP3Quran Ayah-Timed — Gapless Studio Audio)
  { id: "mp3q.islamsobhi", name: "Islam Sobhi", nameTh: "อิสลาม ศุบฮี", countryTh: "อียิปต์", styleTh: "ละมุน·ไวรัล", mp3quranId: 253, mp3quranFolder: "https://cdn.mp3quran.net/audio/islam-sobhi/r1/" },
  { id: "mp3q.raadalkurdi", name: "Raad Al-Kurdi", nameTh: "เราะอ์ด อัล-กุรดี", countryTh: "อิรัก (เคอร์ดิสถาน)", styleTh: "ทำนองเคิร์ด·ไวรัล", mp3quranId: 221, mp3quranFolder: "https://cdn.mp3quran.net/audio/raad-kurdi/r1/" },
  { id: "mp3q.baderalturki", name: "Bader Al-Turki", nameTh: "บัดร์ อัต-ตุรกี", countryTh: "ซาอุดีอาระเบีย", styleTh: "นุ่มลึก·ฮิต", mp3quranId: 254, mp3quranFolder: "https://cdn.mp3quran.net/audio/badr-turki/r1/" },
  { id: "mp3q.mansoursalemi", name: "Mansour Al-Salemi", nameTh: "มันศูร อัส-ซาลิมี", countryTh: "ซาอุดีอาระเบีย", styleTh: "เศร้าซึ้ง·ไวรัล", mp3quranId: 245, mp3quranFolder: "https://cdn.mp3quran.net/audio/mansour-salimi/r1/" },
  { id: "mp3q.idrisabkar", name: "Idris Abkar", nameTh: "อิดรีส อับกัร", countryTh: "ซาอุดีอาระเบีย", styleTh: "ซึ้งกินใจ", mp3quranId: 12, mp3quranFolder: "https://cdn.mp3quran.net/audio/idrees-abkar/r1/" },
  { id: "mp3q.noreensiddiq", name: "Noreen Muhammad Siddiq", nameTh: "นูรีน ศิดดีก", countryTh: "ซูดาน", styleTh: "ทำนองซูดาน", mp3quranId: 138, mp3quranFolder: "https://cdn.mp3quran.net/audio/noreen-siddiq/r1/" },
  { id: "mp3q.bandarbaleela", name: "Bandar Baleela", nameTh: "บันดัร บะลีละฮ์", countryTh: "ซาอุดีอาระเบีย", styleTh: "มัสยิดหะรอม", mp3quranId: 217, mp3quranFolder: "https://cdn.mp3quran.net/audio/bandar-baleela/r1/" },
  { id: "mp3q.khalidaljalil", name: "Khalid Al-Jalil", nameTh: "คอลิด อัล-ญะลีล", countryTh: "ซาอุดีอาระเบีย", styleTh: "ทรงพลัง·ซึ้ง", mp3quranId: 20, mp3quranFolder: "https://cdn.mp3quran.net/audio/khalid-jalil/r1/" },
  { id: "mp3q.luhaidan", name: "Muhammad Al-Luhaidan", nameTh: "มุฮัมมัด อัล-ลุหัยดาน", countryTh: "ซาอุดีอาระเบีย", styleTh: "ทำนองซึ้ง", mp3quranId: 107, mp3quranFolder: "https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/" },

  // Distinctive Regional & Maqam Reciters (EveryAyah 100% Full Quran)
  { id: "ar.yasseraldossari", name: "Yasser Al-Dosari", nameTh: "ยัสซิร อัด-ดอซะรี", countryTh: "ซาอุดีอาระเบีย", styleTh: "ซึ้ง·มัสยิดหะรอม", everyAyah: "Yasser_Ad-Dussary_128kbps" },
  { id: "ar.nasseralqatami", name: "Nasser Al-Qatami", nameTh: "นาศิร อัล-เกาะฏอมี", countryTh: "ซาอุดีอาระเบีย", styleTh: "อบอุ่น·ซึ้ง", everyAyah: "Nasser_Alqatami_128kbps" },
  { id: "ar.faresabbad", name: "Fares Abbad", nameTh: "ฟาริส อับบาด", countryTh: "เยเมน", styleTh: "ทำนองเยเมน", everyAyah: "Fares_Abbad_64kbps" },
  { id: "ar.alijaber", name: "Ali Jaber", nameTh: "อาลี ญาบิร", countryTh: "ซาอุดีอาระเบีย", styleTh: "ฮิญาซีคลาสสิก", everyAyah: "Ali_Jaber_64kbps" },
  { id: "ar.azizalili", name: "Aziz Alili", nameTh: "อะซีซ อะลีลี", countryTh: "บอสเนีย", styleTh: "ทำนองบอลข่าน", everyAyah: "aziz_alili_128kbps" },
  { id: "ar.karimmansoori", name: "Karim Mansoori", nameTh: "กะรีม มันศูรี", countryTh: "อิหร่าน", styleTh: "ทำนองอิหร่าน", everyAyah: "Karim_Mansoori_40kbps" },
  { id: "ar.minshawymujawwad", name: "Al-Minshawi (Mujawwad)", nameTh: "อัล-มินชาวี (มุญั๊ววัด)", countryTh: "อียิปต์", styleTh: "มุญั๊ววัด·ซึ้ง", everyAyah: "Minshawy_Mujawwad_192kbps" },

  // Classic World-Renowned Reciters
  { id: "ar.abdurrahmaansudais", name: "Abdurrahman As-Sudais", nameTh: "อับดุรเราะห์มาน อัส-สุดัยส์", countryTh: "ซาอุดีอาระเบีย", styleTh: "มัสยิดหะรอม", everyAyah: "Abdurrahmaan_As-Sudais_192kbps", quranCom: "Sudais" },
  { id: "ar.saoodshuraym", name: "Saood Ash-Shuraym", nameTh: "ซะอูด อัช-ชุรัยม์", countryTh: "ซาอุดีอาระเบีย", styleTh: "มัสยิดหะรอม", everyAyah: "Saood_ash-Shuraym_128kbps", quranCom: "Shuraym" },
  { id: "ar.mahermuaiqly", name: "Maher Al-Muaiqly", nameTh: "มาฮิร อัล-มุอัยกลี", countryTh: "ซาอุดีอาระเบีย", styleTh: "มัสยิดหะรอม", everyAyah: "MaherAlMuaiqly128kbps", quranCom: "Maher" },
  { id: "ar.saadalghamdi", name: "Saad Al-Ghamdi", nameTh: "ซะอ์ด อัล-ฆอมิดี", countryTh: "ซาอุดีอาระเบีย", styleTh: "นุ่มนวล", everyAyah: "Ghamadi_40kbps" },
  { id: "ar.ahmedajamy", name: "Ahmed Al-Ajmy", nameTh: "อะห์มัด อัล-อะญะมี", countryTh: "ซาอุดีอาระเบีย", styleTh: "หนักแน่น", everyAyah: "ahmed_ibn_ali_al_ajamy_128kbps" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary", nameTh: "มะห์มูด อัล-ฮุศอรี", countryTh: "อียิปต์", styleTh: "มาตรฐานตัจวีด", everyAyah: "Husary_128kbps", quranCom: "Husary" },
  { id: "ar.minshawi", name: "Muhammad Siddiq Al-Minshawi", nameTh: "มุฮัมมัด อัล-มินชาวี", countryTh: "อียิปต์", styleTh: "มุรัตตัล", everyAyah: "Minshawy_Murattal_128kbps", quranCom: "Minshawi" },
  { id: "ar.abdulbasitmurattal", name: "Abdul Basit (Murattal)", nameTh: "อับดุลบาซิฏ (มุรัตตัล)", countryTh: "อียิปต์", styleTh: "มุรัตตัล", everyAyah: "Abdul_Basit_Murattal_192kbps", quranCom: "AbdulBaset/Murattal" },
  { id: "ar.abdulbasitmujawwad", name: "Abdul Basit (Mujawwad)", nameTh: "อับดุลบาซิฏ (มุญั๊ววัด)", countryTh: "อียิปต์", styleTh: "มุญั๊ววัด", everyAyah: "Abdul_Basit_Mujawwad_128kbps" },
  { id: "ar.shaatree", name: "Abu Bakr Ash-Shatri", nameTh: "อะบู บักร์ อัช-ชาฏิรี", countryTh: "ซาอุดีอาระเบีย", styleTh: "มุรัตตัล", everyAyah: "Abu_Bakr_Ash-Shaatree_128kbps", quranCom: "Shatri" },
  { id: "ar.hanirifai", name: "Hani Ar-Rifai", nameTh: "ฮานี อัร-ริฟาอี", countryTh: "ซาอุดีอาระเบีย", styleTh: "ซึ้งนุ่ม", everyAyah: "Hani_Rifai_192kbps" },
  { id: "ar.hudhaify", name: "Ali Al-Hudhaifi", nameTh: "อาลี อัล-หุซัยฟี", countryTh: "ซาอุดีอาระเบีย", styleTh: "มัสยิดนะบะวีย์", everyAyah: "Hudhaify_128kbps" },
  { id: "ar.muhammadayyoub", name: "Muhammad Ayyub", nameTh: "มุฮัมมัด อัยยูบ", countryTh: "ซาอุดีอาระเบีย", styleTh: "มัสยิดนะบะวีย์", everyAyah: "Muhammad_Ayyoub_128kbps" },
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
  if (globalAyah && reciter.id.startsWith("ar.")) {
    urls.push(`https://cdn.islamic.network/quran/audio/128/${reciter.id}/${globalAyah}.mp3`)
  }
  if (reciter.quranCom) {
    urls.push(`https://verses.quran.com/${reciter.quranCom}/mp3/${suraStr}${ayaStr}.mp3`)
  }
  if (urls.length === 0) {
    urls.push(`https://everyayah.com/data/Alafasy_128kbps/${suraStr}${ayaStr}.mp3`)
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
  const [loopRange, setLoopRangeState] = useState(null) // { sura, startAya, endAya, repeatPerAyah, echoPauseSec } | null
  const [loopStatus, setLoopStatus] = useState(null) // { repeatDone, repeatTotal, waitingEcho } | null
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [muted, setMuted] = useState(false)
  const [volume, setVolumeState] = useState(1)

  const autoplayNextRef = useRef(false)
  const loopRangeRef = useRef(null)
  const repeatCounterRef = useRef({ key: "", count: 0 })
  const echoTimerRef = useRef(null)
  const reciterIdRef = useRef(reciterId)
  const playbackRateRef = useRef(playbackRate)
  const audioRef = useRef(null)
  const preloadRef = useRef(null)
  const playlistRef = useRef([])
  const currentMetaRef = useRef(null)
  const playRef = useRef(null)
  const handleStepRef = useRef(null)
  const stopRef = useRef(null)
  const updateMediaSessionRef = useRef(null)
  const timingCacheRef = useRef(new Map()) // `${readId}:${sura}` -> array of { ayah, start_time, end_time }
  const segmentRef = useRef(null) // active mp3quran segment { startSec, endSec, sura, aya, readId, folderUrl, timingList }
  const playRequestIdRef = useRef(0)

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

  const clearEchoTimer = useCallback(() => {
    if (echoTimerRef.current) {
      clearTimeout(echoTimerRef.current)
      echoTimerRef.current = null
    }
  }, [])

  const setLoopRange = useCallback((range) => {
    clearEchoTimer()
    repeatCounterRef.current = { key: "", count: 0 }
    if (!range || !Number(range.sura)) {
      loopRangeRef.current = null
      setLoopRangeState(null)
      setLoopStatus(null)
      return
    }
    const startAya = Math.max(1, Math.round(Number(range.startAya) || 1))
    const endAya = Math.max(startAya, Math.round(Number(range.endAya) || startAya))
    const repeatPerAyah = Math.max(1, Math.min(20, Math.round(Number(range.repeatPerAyah) || 1)))
    const echoPauseSec = Math.max(0, Math.min(15, Math.round(Number(range.echoPauseSec) || 0)))
    const normalized = { sura: Number(range.sura), startAya, endAya, repeatPerAyah, echoPauseSec }
    loopRangeRef.current = normalized
    setLoopRangeState(normalized)
    setLoopStatus({ repeatDone: 1, repeatTotal: repeatPerAyah, waitingEcho: false })
  }, [clearEchoTimer])

  const clearLoopRange = useCallback(() => {
    clearEchoTimer()
    repeatCounterRef.current = { key: "", count: 0 }
    loopRangeRef.current = null
    setLoopRangeState(null)
    setLoopStatus(null)
  }, [clearEchoTimer])

  // Lazily create a single persistent HTMLAudioElement so iOS/Android preserve background playback
  const getPersistentAudio = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio()
      el.preload = "auto"
      el.setAttribute("playsinline", "true")
      el.addEventListener("timeupdate", () => {
        const seg = segmentRef.current
        if (seg) {
          const curAbs = Number.isFinite(el.currentTime) ? el.currentTime : seg.startSec
          const segDur = Math.max(0.1, seg.endSec - seg.startSec)
          const rel = Math.max(0, Math.min(segDur, curAbs - seg.startSec))
          setCurrentTime(rel)
          setDuration(segDur)

          if (curAbs >= seg.endSec - 0.08 && !el.paused) {
            const activeLoop = loopRangeRef.current
            const isLoopingThisSura = activeLoop && Number(activeLoop.sura) === Number(seg.sura)
            if (isLoopingThisSura) {
              el.pause()
              handleStepRef.current?.(1)
              return
            }

            if (autoplayNextRef.current) {
              const list = playlistRef.current
              const curIdx = list.findIndex(
                (item) => Number(item.sura) === Number(seg.sura) && Number(item.aya) === Number(seg.aya)
              )
              const nextItem = curIdx !== -1 && curIdx + 1 < list.length ? list[curIdx + 1] : null
              if (nextItem && Number(nextItem.sura) === Number(seg.sura)) {
                const nextEntry = seg.timingList.find((t) => Number(t.ayah) === Number(nextItem.aya))
                if (nextEntry && Number(nextEntry.end_time) > Number(nextEntry.start_time)) {
                  const nextStart = Number(nextEntry.start_time) / 1000
                  const nextEnd = Number(nextEntry.end_time) / 1000
                  segmentRef.current = {
                    ...seg,
                    aya: Number(nextItem.aya),
                    startSec: nextStart,
                    endSec: nextEnd,
                  }
                  const nextMeta = {
                    sura: Number(nextItem.sura),
                    aya: Number(nextItem.aya),
                    suraName: currentMetaRef.current?.suraName || `ซูเราะฮ์ที่ ${nextItem.sura}`,
                  }
                  currentMetaRef.current = nextMeta
                  setPlayingAudio(nextMeta)
                  setCurrentTime(0)
                  setDuration(Math.max(0.1, nextEnd - nextStart))
                  updateMediaSessionRef.current?.(nextMeta, "playing")
                  if (Math.abs(el.currentTime - nextStart) > 0.75) {
                    try { el.currentTime = nextStart } catch { /* ignore */ }
                  }
                  return
                }
              }
              handleStepRef.current?.(1)
            } else {
              el.pause()
              stopRef.current?.()
            }
          }
          return
        }

        setCurrentTime(Number.isFinite(el.currentTime) ? el.currentTime : 0)
      })
      el.addEventListener("loadedmetadata", () => {
        if (segmentRef.current) {
          const seg = segmentRef.current
          setDuration(Math.max(0.1, seg.endSec - seg.startSec))
          return
        }
        setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      })
      el.addEventListener("durationchange", () => {
        if (segmentRef.current) return
        setDuration(Number.isFinite(el.duration) ? el.duration : 0)
      })
      audioRef.current = el
    }
    return audioRef.current
  }, [])

  const seek = useCallback((seconds) => {
    const el = audioRef.current
    if (!el || !Number.isFinite(seconds)) return
    const seg = segmentRef.current
    if (seg) {
      const segDur = Math.max(0.1, seg.endSec - seg.startSec)
      const targetRel = Math.max(0, Math.min(segDur, seconds))
      try {
        el.currentTime = seg.startSec + targetRel
        setCurrentTime(targetRel)
      } catch { /* ignore */ }
      return
    }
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

  useEffect(() => {
    updateMediaSessionRef.current = updateMediaSession
  }, [updateMediaSession])

  const stop = useCallback(() => {
    clearEchoTimer()
    playRequestIdRef.current += 1
    segmentRef.current = null
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.onloadedmetadata = null
      audioRef.current.removeAttribute("src")
      audioRef.current.load()
    }
    currentMetaRef.current = null
    setAudioState("stopped")
    setPlayingAudio(null)
    setCurrentTime(0)
    setDuration(0)
    setLoopStatus((prev) => (prev ? { ...prev, waitingEcho: false } : null))
    updateMediaSession(null, "none")
  }, [clearEchoTimer, updateMediaSession])

  useEffect(() => {
    stopRef.current = stop
  }, [stop])

  const preloadNextAyah = useCallback((sura, aya) => {
    const reciter = getReciterById(reciterIdRef.current)
    if (reciter.mp3quranId) return // MP3Quran plays directly from the same chapter audio stream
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
    clearEchoTimer()
    const list = playlistRef.current
    const activeLoop = loopRangeRef.current
    if (delta > 0 && activeLoop && Number(activeLoop.sura) === Number(cur.sura)) {
      const repeatTotal = Math.max(1, Number(activeLoop.repeatPerAyah) || 1)
      const echoSec = Math.max(0, Number(activeLoop.echoPauseSec) || 0)
      const ayahKey = `${cur.sura}:${cur.aya}`
      const doneSoFar = repeatCounterRef.current.key === ayahKey ? repeatCounterRef.current.count + 1 : 1
      const targetSuraName = SURA_LIST.find(s => Number(s.number) === Number(cur.sura))?.englishName || cur.suraName

      const triggerNextPlay = () => {
        if (doneSoFar < repeatTotal) {
          repeatCounterRef.current = { key: ayahKey, count: doneSoFar }
          setLoopStatus({ repeatDone: doneSoFar + 1, repeatTotal, waitingEcho: false })
          playRef.current?.(cur.sura, cur.aya, targetSuraName, list, true)
          return
        }
        repeatCounterRef.current = { key: "", count: 0 }
        const nextAya = Number(cur.aya) >= Number(activeLoop.endAya) ? Number(activeLoop.startAya) : Number(cur.aya) + 1
        setLoopStatus({ repeatDone: 1, repeatTotal, waitingEcho: false })
        playRef.current?.(cur.sura, nextAya, targetSuraName, list, true)
      }

      if (echoSec > 0) {
        setLoopStatus({ repeatDone: Math.min(doneSoFar, repeatTotal), repeatTotal, waitingEcho: true })
        echoTimerRef.current = setTimeout(() => {
          echoTimerRef.current = null
          if (!loopRangeRef.current) return
          triggerNextPlay()
        }, echoSec * 1000)
        return
      }
      triggerNextPlay()
      return
    }
    const idx = list.findIndex(item => Number(item.sura) === Number(cur.sura) && Number(item.aya) === Number(cur.aya))
    const targetIdx = idx + delta
    if (idx !== -1 && targetIdx >= 0 && targetIdx < list.length) {
      const target = list[targetIdx]
      const targetSuraName = SURA_LIST.find(s => Number(s.number) === Number(target.sura))?.englishName || cur.suraName
      playRef.current?.(target.sura, target.aya, targetSuraName, list, autoplayNextRef.current)
    } else if (delta > 0) {
      stop()
    }
  }, [clearEchoTimer, stop])

  useEffect(() => {
    handleStepRef.current = handleStep
  }, [handleStep])

  const fetchMp3QuranTiming = useCallback(async (readId, sura) => {
    const cacheKey = `${readId}:${sura}`
    if (timingCacheRef.current.has(cacheKey)) {
      return timingCacheRef.current.get(cacheKey)
    }
    const res = await fetch(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${sura}&read=${readId}`)
    if (!res.ok) throw new Error(`timing ${res.status}`)
    const data = await res.json()
    const list = Array.isArray(data) ? data : []
    timingCacheRef.current.set(cacheKey, list)
    return list
  }, [])

  const play = useCallback((sura, aya, suraName, playlist = [], forceAutoplay = null) => {
    if (typeof forceAutoplay === "boolean") {
      autoplayNextRef.current = forceAutoplay
      setAutoplayNext(forceAutoplay)
    }

    const numSura = Number(sura)
    const numAya = Number(aya)
    if (!numSura || !numAya) return

    const reqId = ++playRequestIdRef.current

    playlistRef.current = Array.isArray(playlist) && playlist.length > 0
      ? playlist
      : [{ sura: numSura, aya: numAya }]

    const resolvedName = suraName || SURA_LIST.find(s => Number(s.number) === numSura)?.englishName || `ซูเราะฮ์ที่ ${numSura}`
    const meta = { sura: numSura, aya: numAya, suraName: resolvedName }
    currentMetaRef.current = meta
    setPlayingAudio(meta)
    setAudioState("playing")
    updateMediaSession(meta, "playing")

    const audio = getPersistentAudio()
    const reciter = getReciterById(reciterIdRef.current)

    const playDirectUrls = (urls) => {
      if (playRequestIdRef.current !== reqId) return
      segmentRef.current = null
      let fallbackIdx = 0

      const startSource = (srcUrl) => {
        if (playRequestIdRef.current !== reqId) return
        audio.onended = null
        audio.onerror = null
        audio.onloadedmetadata = null
        setCurrentTime(0)
        setDuration(0)
        audio.src = srcUrl
        audio.playbackRate = playbackRateRef.current
        audio.load()

        audio.onerror = () => {
          if (playRequestIdRef.current !== reqId) return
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
          if (playRequestIdRef.current !== reqId) return
          const activeLoop = loopRangeRef.current
          const isLoopingThisSura = activeLoop && Number(activeLoop.sura) === Number(currentMetaRef.current?.sura)
          if (autoplayNextRef.current || isLoopingThisSura) {
            handleStep(1)
          } else {
            stop()
          }
        }

        const playPromise = audio.play()
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch((err) => {
            if (playRequestIdRef.current !== reqId) return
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
    }

    // MP3Quran Ayah-Timed Reciter (gapless chapter MP3 + millisecond timestamps)
    if (reciter.mp3quranId && reciter.mp3quranFolder) {
      const suraStr = String(numSura).padStart(3, "0")
      const chapterUrl = `${reciter.mp3quranFolder}${suraStr}.mp3`

      fetchMp3QuranTiming(reciter.mp3quranId, numSura)
        .then((timingList) => {
          if (playRequestIdRef.current !== reqId) return
          const entry = timingList.find((t) => Number(t.ayah) === numAya)
          if (!entry || Number(entry.end_time) <= Number(entry.start_time)) {
            toast("กอรีท่านนี้ยังไม่มีบันทึกอายะฮ์นี้ ใช้เสียงมิชารีชั่วคราว", { id: "reciter-fallback" })
            playDirectUrls(getAudioUrls(numSura, numAya, "ar.alafasy"))
            return
          }

          const startSec = Number(entry.start_time) / 1000
          const endSec = Number(entry.end_time) / 1000
          const segDur = Math.max(0.1, endSec - startSec)

          segmentRef.current = {
            startSec,
            endSec,
            sura: numSura,
            aya: numAya,
            readId: reciter.mp3quranId,
            folderUrl: reciter.mp3quranFolder,
            timingList,
          }
          setCurrentTime(0)
          setDuration(segDur)

          audio.onended = () => {
            if (playRequestIdRef.current !== reqId) return
            const activeLoop = loopRangeRef.current
            const isLoopingThisSura = activeLoop && Number(activeLoop.sura) === Number(currentMetaRef.current?.sura)
            if (autoplayNextRef.current || isLoopingThisSura) {
              handleStep(1)
            } else {
              stop()
            }
          }

          audio.onerror = () => {
            if (playRequestIdRef.current !== reqId) return
            toast("ไม่สามารถโหลดไฟล์เสียงกอรีท่านนี้ได้ ใช้เสียงมิชารีชั่วคราว", { id: "reciter-fallback" })
            playDirectUrls(getAudioUrls(numSura, numAya, "ar.alafasy"))
          }

          const startFromSegment = () => {
            if (playRequestIdRef.current !== reqId) return
            try { audio.currentTime = startSec } catch { /* ignore */ }
            audio.playbackRate = playbackRateRef.current
            const p = audio.play()
            if (p && typeof p.catch === "function") {
              p.catch((err) => {
                if (playRequestIdRef.current !== reqId || err?.name === "AbortError") return
                setAudioState("paused")
                updateMediaSession(meta, "paused")
              })
            }
          }

          if (audio.src === chapterUrl && audio.readyState >= 1) {
            audio.onloadedmetadata = null
            startFromSegment()
          } else {
            audio.onloadedmetadata = () => {
              audio.onloadedmetadata = null
              startFromSegment()
            }
            audio.src = chapterUrl
            audio.load()
          }
        })
        .catch(() => {
          if (playRequestIdRef.current !== reqId) return
          playDirectUrls(getAudioUrls(numSura, numAya, "ar.alafasy"))
        })
      return
    }

    playDirectUrls(getAudioUrls(numSura, numAya, reciterIdRef.current))
  }, [fetchMp3QuranTiming, getPersistentAudio, handleStep, preloadNextAyah, stop, updateMediaSession])

  useEffect(() => {
    playRef.current = play
  }, [play])

  const pause = useCallback(() => {
    clearEchoTimer()
    setLoopStatus((prev) => (prev ? { ...prev, waitingEcho: false } : null))
    if (audioRef.current) {
      audioRef.current.pause()
      setAudioState("paused")
      updateMediaSession(currentMetaRef.current, "paused")
    }
  }, [clearEchoTimer, updateMediaSession])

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
        audioRef.current.onloadedmetadata = null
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
    loopRange,
    loopStatus,
    setLoopRange,
    clearLoopRange,
    nextTrack: () => handleStep(1),
    prevTrack: () => handleStep(-1),
    play,
    pause,
    resume,
    stop
  }), [playingAudio, audioState, autoplayNext, reciterId, setReciter, playbackRate, setPlaybackRate, currentTime, duration, seek, volume, muted, setVolume, toggleMute, ambientOpen, loopRange, loopStatus, setLoopRange, clearLoopRange, handleStep, play, pause, resume, stop])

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
