import { DUA_AUDIO, DUA_AUDIO_EVENING } from "../data/duaAudio.js"
import { setOfflineItem, clearOfflineStore } from "../lib/offlineStore.js"
import { cleanTajweedTags } from "../pages/quran/utils/quranUtils.js"

const OFFLINE_CACHE_NAME = "talib-offline-pack-v1"
const OFFLINE_META_KEY = "talib_offline_pack_meta_v1"

export const OFFLINE_POPULAR_SURAHS = [
  { number: 1, label: "อัล-ฟาติหะฮ์" },
  { number: 18, label: "อัล-กะฮ์ฟิ" },
  { number: 36, label: "ยาซีน" },
  { number: 67, label: "อัล-มุลก์" },
  { number: 112, label: "อัล-อิคลาศ" },
  { number: 113, label: "อัล-ฟะลัก" },
  { number: 114, label: "อัน-นาส" },
]

function readMeta() {
  try {
    const raw = localStorage.getItem(OFFLINE_META_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function writeMeta(patch) {
  const next = { ...readMeta(), ...patch }
  try {
    localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  return next
}

export function getOfflinePackStatus() {
  const meta = readMeta()
  return {
    adhkarReady: Boolean(meta.adhkarDownloadedAt),
    adhkarCount: Number(meta.adhkarCount || 0),
    adhkarDownloadedAt: meta.adhkarDownloadedAt || null,
    surahsReady: Boolean(meta.surahsDownloadedAt),
    surahsCount: Number(meta.surahsCount || 0),
    surahsDownloadedAt: meta.surahsDownloadedAt || null,
  }
}

export function getAdhkarOfflineAudioUrls() {
  const urls = new Set()
  Object.values(DUA_AUDIO_EVENING).forEach((u) => {
    if (u) urls.add(u)
  })
  Object.values(DUA_AUDIO).forEach((u) => {
    if (u) urls.add(u)
  })
  return Array.from(urls)
}

export async function downloadAdhkarOfflinePack(onProgress) {
  const urls = getAdhkarOfflineAudioUrls()
  const total = urls.length
  let completed = 0
  let cachedCount = 0

  const hasCacheApi = typeof window !== "undefined" && "caches" in window
  const cache = hasCacheApi ? await window.caches.open(OFFLINE_CACHE_NAME) : null

  for (const url of urls) {
    try {
      const isLocal = url.startsWith("/")
      const res = await fetch(url, isLocal ? { cache: "force-cache" } : { mode: "no-cors" })
      if (cache && res && (res.ok || res.type === "opaque")) {
        await cache.put(url, res.clone())
        cachedCount += 1
      } else if (res && (res.ok || res.type === "opaque")) {
        cachedCount += 1
      }
    } catch {
      /* skip single failed audio URL without aborting the entire pack */
    } finally {
      completed += 1
      onProgress?.({ completed, total, pct: Math.round((completed / Math.max(1, total)) * 100) })
    }
  }

  writeMeta({
    adhkarDownloadedAt: new Date().toISOString(),
    adhkarCount: cachedCount,
  })
  return { cachedCount, total }
}

export async function downloadPopularSurahsOfflinePack(translationKey = "thai_complex", onProgress) {
  const total = OFFLINE_POPULAR_SURAHS.length
  let completed = 0
  let savedCount = 0

  for (const surah of OFFLINE_POPULAR_SURAHS) {
    try {
      const cacheKey = `${translationKey}-${surah.number}`
      const [transRes, tafsirRes, tajweedRes] = await Promise.all([
        fetch(`https://quranenc.com/api/v1/translation/sura/${translationKey}/${surah.number}`),
        fetch(`https://quranenc.com/api/v1/translation/sura/thai_mokhtasar/${surah.number}`),
        fetch(`https://api.quran.com/api/v4/quran/verses/uthmani_tajweed?chapter_number=${surah.number}`).catch(() => null),
      ])

      if (!transRes.ok || !tafsirRes.ok) {
        throw new Error(`HTTP ${transRes.status}/${tafsirRes.status}`)
      }
      const transData = await transRes.json()
      const tafsirData = await tafsirRes.json()
      const tajweedData = tajweedRes && tajweedRes.ok ? await tajweedRes.json() : null

      const merged = (transData.result || []).map((aya, idx) => {
        const tafsirAya = (tafsirData.result || [])[idx] || {}
        let tajweedText = null
        if (tajweedData?.verses) {
          const match = tajweedData.verses.find((v) => parseInt(v.verse_key.split(":")[1], 10) === parseInt(aya.aya, 10))
          if (match) tajweedText = match.text_uthmani_tajweed
        }
        return {
          id: aya.id,
          sura: aya.sura,
          aya: aya.aya,
          arabic_text: cleanTajweedTags(aya.arabic_text || ""),
          arabic_text_tajweed: cleanTajweedTags(tajweedText || aya.arabic_text || ""),
          translation: aya.translation,
          tafsir: tafsirAya.translation || "",
        }
      })

      if (merged.length > 0) {
        await setOfflineItem("quran_translations", cacheKey, merged)
        savedCount += 1
      }
    } catch {
      /* continue downloading remaining surahs */
    } finally {
      completed += 1
      onProgress?.({ completed, total, pct: Math.round((completed / Math.max(1, total)) * 100), currentLabel: surah.label })
    }
  }

  writeMeta({
    surahsDownloadedAt: new Date().toISOString(),
    surahsCount: savedCount,
  })
  return { savedCount, total }
}

export async function clearOfflinePack(scope = "all") {
  const meta = readMeta()
  if ((scope === "all" || scope === "adhkar") && typeof window !== "undefined" && "caches" in window) {
    try {
      await window.caches.delete(OFFLINE_CACHE_NAME)
    } catch {
      /* ignore */
    }
    delete meta.adhkarDownloadedAt
    delete meta.adhkarCount
  }
  if (scope === "all" || scope === "surahs") {
    await clearOfflineStore("quran_translations")
    delete meta.surahsDownloadedAt
    delete meta.surahsCount
  }
  try {
    localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(meta))
  } catch {
    /* ignore */
  }
}
