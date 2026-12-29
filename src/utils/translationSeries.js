import { TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"

const ROMAN_MAP = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
  xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16, xvii: 17, xviii: 18, xix: 19, xx: 20,
}

function parsePartNumber(token) {
  if (!token) return null
  const str = String(token).trim().toLowerCase()
  if (/^\d+$/.test(str)) {
    const n = parseInt(str, 10)
    return n > 0 && n < 200 ? n : null
  }
  return ROMAN_MAP[str] || null
}

function normalizeSeriesKeyText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/['’"`.,!?()[\]{}:;–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function cleanThaiSeriesBase(thaiTitle = "") {
  const s = String(thaiTitle || "").trim()
  if (!s) return ""
  // Strip patterns like "(ตอนที่ 1)", "ตอนที่ 2:", "- ตอนที่ 3 - ...", "ภาคที่ 1", "ส่วนที่ 1", "Part 1"
  const m = s.match(/^(.+?)(?:\s*[:\-–—(]\s*|\s+)(?:ตอนที่|ภาคที่|ส่วนที่|บทที่|part|pt\.?)\s*(?:\d+|[ivxlc]+)\b/i)
  if (m && m[1].trim().length >= 8) {
    return m[1].replace(/[\s:\-–—(]+$/, "").trim()
  }
  // Also handle "(2)" or "(3)"
  const m2 = s.match(/^(.+?)\s*\(\s*\d+\s*\)(?:\s*[:\-–—]|$)/)
  if (m2 && m2[1].trim().length >= 8) {
    return m2[1].replace(/[\s:\-–—]+$/, "").trim()
  }
  return s
}

/**
 * Detect whether a translated article belongs to a multi-part series
 * based on its English or Thai title.
 */
export function extractSeriesInfo(item) {
  const en = String(item?.englishTitle || item?.title || "").trim()
  const th = String(item?.thaiTitle || "").trim()
  const src = TRANSLATION_SOURCE_MAP[item?.sourceId] || detectSourceFromUrl(item?.sourceUrl || item?.url)
  const sourceId = item?.sourceId || src.id

  // Pattern 1: "... : Part 3 - Subtitle" / "... - Part 1 of 2" / "... (Part 1): Subtitle" / "...? Part 7: Subtitle"
  const enPartMatch = en.match(
    /^(.{10,}?)(?:\s*[:\-–—]\s*|\s*\(\s*|\s+)(?:part|pt\.?)\s*(\d+|[ivxlc]+)(?:\s+of\s+\d+)?(?:\s*\))?(?:\s*[:\-–—]\s*(.*))?$/i
  )
  if (enPartMatch) {
    const baseEn = enPartMatch[1].replace(/[\s:\-–—(]+$/, "").trim()
    const partNumber = parsePartNumber(enPartMatch[2])
    if (baseEn.length >= 10 && partNumber !== null) {
      const norm = normalizeSeriesKeyText(baseEn)
      return {
        seriesId: `${sourceId}__${norm}`,
        baseEn,
        baseTh: cleanThaiSeriesBase(th),
        partNumber,
        partSubtitleEn: (enPartMatch[3] || "").trim(),
      }
    }
  }

  // Pattern 2: "... (3) - Subtitle" or "... (2)"
  const enParenMatch = en.match(/^(.{12,}?)\s*\(\s*(\d+)\s*\)(?:\s*[:\-–—]\s*(.*))?$/)
  if (enParenMatch) {
    const baseEn = enParenMatch[1].replace(/[\s:\-–—]+$/, "").trim()
    const partNumber = parsePartNumber(enParenMatch[2])
    if (baseEn.length >= 12 && partNumber !== null && partNumber <= 50) {
      const norm = normalizeSeriesKeyText(baseEn)
      return {
        seriesId: `${sourceId}__${norm}`,
        baseEn,
        baseTh: cleanThaiSeriesBase(th),
        partNumber,
        partSubtitleEn: (enParenMatch[3] || "").trim(),
      }
    }
  }

  // Pattern 3: Thai-only fallback ("ตอนที่ N" / "ภาคที่ N" / "ส่วนที่ N")
  const thMatch = th.match(/^(.{10,}?)(?:\s*[:\-–—(]\s*|\s+)(?:ตอนที่|ภาคที่|ส่วนที่)\s*(\d+)(?:\s*\))?(?:\s*[:\-–—]\s*(.*))?$/)
  if (thMatch) {
    const baseTh = thMatch[1].replace(/[\s:\-–—(]+$/, "").trim()
    const partNumber = parsePartNumber(thMatch[2])
    if (baseTh.length >= 10 && partNumber !== null) {
      const norm = normalizeSeriesKeyText(baseTh)
      return {
        seriesId: `${sourceId}__th__${norm}`,
        baseEn: en,
        baseTh,
        partNumber,
        partSubtitleEn: "",
      }
    }
  }

  return null
}

export function getPartDisplayTitle(part, seriesTitleTh = "") {
  const full = String(part?.thaiTitle || part?.englishTitle || "").trim()
  if (!full) return `ตอนที่ ${part?._partNumber || ""}`
  // Try to extract the meaningful subtitle after "ตอนที่ N :" / "Part N -" / "(N) -"
  const subMatch = full.match(/(?:ตอนที่|ภาคที่|ส่วนที่|part|pt\.?)\s*(?:\d+|[ivxlc]+)(?:\s+of\s+\d+)?(?:\s*\))?\s*[:\-–—]\s*(.+)$/i)
  if (subMatch && subMatch[1].trim().length >= 4) {
    return subMatch[1].trim()
  }
  const parenSub = full.match(/\(\s*\d+\s*\)\s*[:\-–—]\s*(.+)$/)
  if (parenSub && parenSub[1].trim().length >= 4) {
    return parenSub[1].trim()
  }
  // If title starts with the series title, strip that redundant prefix
  if (seriesTitleTh && full.startsWith(seriesTitleTh) && full.length > seriesTitleTh.length + 4) {
    const rest = full.slice(seriesTitleTh.length).replace(/^[\s:\-–—()]+/, "").trim()
    if (rest.length >= 4) return rest
  }
  return full
}

function getItemTimestamp(item) {
  return item?.publishedAt?.seconds || item?.updatedAt?.seconds || item?.createdAt?.seconds || 0
}

/**
 * Group translated articles that share the same series (2+ parts).
 * Returns:
 * - entries: unified list of { kind: "series", series } | { kind: "article", item }
 * - seriesMap: Map<seriesId, seriesObject> for instant lookup when viewing a series
 */
export function groupTranslationEntries(items = [], sortOrder = "newest") {
  const buckets = new Map()
  const detected = new Map()

  for (const item of items) {
    const info = extractSeriesInfo(item)
    if (info) {
      detected.set(item.id, info)
      if (!buckets.has(info.seriesId)) buckets.set(info.seriesId, [])
      buckets.get(info.seriesId).push({ item, info })
    }
  }

  const seriesMap = new Map()
  const groupedItemIds = new Set()

  for (const [seriesId, list] of buckets.entries()) {
    if (list.length < 2) continue
    // Sort parts ascending by partNumber
    const sortedParts = [...list].sort((a, b) => a.info.partNumber - b.info.partNumber)
    const first = sortedParts[0]
    const firstItem = first.item
    const src = TRANSLATION_SOURCE_MAP[firstItem.sourceId] || detectSourceFromUrl(firstItem.sourceUrl || firstItem.url)

    // Pick cleanest Thai series title (prefer Part 1's baseTh, or shortest non-empty baseTh)
    const thaiCandidates = sortedParts.map((x) => x.info.baseTh).filter(Boolean)
    const titleTh = thaiCandidates[0] || firstItem.thaiTitle || first.info.baseEn

    const latestTs = Math.max(...sortedParts.map((x) => getItemTimestamp(x.item)))
    const staffCount = sortedParts.filter((x) => x.item._staffOnly).length

    const seriesObj = {
      id: seriesId,
      titleTh,
      titleEn: first.info.baseEn,
      sourceId: firstItem.sourceId || src.id,
      sourceDomain: firstItem.sourceDomain || src.domain,
      category: firstItem.category || src.category || "aqeedah",
      latestTs,
      hasStaffOnly: staffCount > 0,
      allStaffOnly: staffCount === sortedParts.length,
      hasPdf: sortedParts.some((x) => Array.isArray(x.item.pdfLinks) && x.item.pdfLinks.length > 0),
      hasAudio: sortedParts.some((x) => Array.isArray(x.item.audioUrls) && x.item.audioUrls.length > 0),
      parts: sortedParts.map((x) => ({
        ...x.item,
        _partNumber: x.info.partNumber,
      })),
    }

    seriesMap.set(seriesId, seriesObj)
    for (const x of sortedParts) groupedItemIds.add(x.item.id)
  }

  const entries = []
  for (const series of seriesMap.values()) {
    entries.push({ kind: "series", id: `series_${series.id}`, series, ts: series.latestTs, sortTitle: series.titleTh || series.titleEn })
  }
  for (const item of items) {
    if (groupedItemIds.has(item.id)) continue
    entries.push({ kind: "article", id: item.id, item, ts: getItemTimestamp(item), sortTitle: item.thaiTitle || item.englishTitle || "" })
  }

  if (sortOrder === "title") {
    entries.sort((a, b) => String(a.sortTitle).localeCompare(String(b.sortTitle), "th"))
  } else {
    entries.sort((a, b) => b.ts - a.ts)
  }

  return { entries, seriesMap }
}
