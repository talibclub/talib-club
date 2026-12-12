import { ARTICLE_CATEGORIES, ARTICLE_TYPES, SERIES } from "./articles.js"
import { BOOK_TYPES } from "./books.js"

// Book types can come from Firestore in several shapes (plain strings, objects
// using `label`, `name` or `title`, or partially-filled rows saved from the
// taxonomy editor). Normalise them so dropdowns never render blank options,
// and fall back to the defaults when nothing usable is left.
export function normalizeBookTypes(list) {
  const seen = new Set()
  const normalized = (Array.isArray(list) ? list : [])
    .map(t => {
      if (typeof t === "string") {
        const v = t.trim()
        return v ? { id: v, label: v } : null
      }
      if (!t || typeof t !== "object") return null
      const id = String(t.id ?? t.value ?? t.key ?? "").trim()
      const label = String(t.label ?? t.name ?? t.title ?? "").trim()
      if (!id && !label) return null
      return { ...t, id: id || label, label: label || id }
    })
    .filter(t => t && !seen.has(t.id) && seen.add(t.id))
  return normalized.length ? normalized : BOOK_TYPES
}

export const DEFAULT_TAXONOMY = {
  articleCategories: ARTICLE_CATEGORIES.filter(item => item.id !== "all"),
  articleTypes: ARTICLE_TYPES.filter(item => item.id !== "all"),
  articleSeries: SERIES,
  bookTypes: BOOK_TYPES,
  bookSources: ["Talib Club", "สำนักพิมพ์อื่น"],
  mediaTypes: [
    { id: "youtube", label: "YouTube" },
    { id: "spotify", label: "Spotify" },
    { id: "podcast", label: "Podcast" },
    { id: "video", label: "Video" },
  ],
  mediaPlaylists: [],
  scholarEras: [
    { id: "salaf", label: "ยุคแรก (Salaf)" },
    { id: "classical", label: "ยุคกลาง" },
    { id: "revival", label: "ยุคฟื้นฟู" },
    { id: "modern", label: "ยุคปัจจุบัน" },
  ],
  scholarFields: [
    { id: "aqeedah", label: "อากีดะฮ์" },
    { id: "fiqh", label: "ฟิกฮ์" },
    { id: "hadith", label: "หะดีษ" },
    { id: "tafsir", label: "ตัฟซีร" },
    { id: "history", label: "ประวัติศาสตร์" },
    { id: "arabic", label: "ภาษาอาหรับ" },
  ],
}
