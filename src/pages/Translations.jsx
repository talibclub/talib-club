import { useEffect, useMemo, useState } from "react"
import { collection, doc, getDoc, getDocs, orderBy, query } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import PaginationBar from "../components/PaginationBar.jsx"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { clampPage } from "../utils/pagination.js"
import { groupTranslationEntries, getPartDisplayTitle } from "../utils/translationSeries.js"

const ITEMS_PER_PAGE = 12
const CACHE_TTL_MS = 10 * 60 * 1000
const listMemoryCache = new Map() // key: "staff" | "public" -> { ts, items }

const CATEGORY_LABELS = {
  aqeedah: "อะกีดะฮ์",
  manhaj: "มันฮัจญ์",
  fiqh: "ฟิกฮ์",
  hadith: "หะดีษ",
  tafsir: "ตัฟซีร",
  tarbiyah: "ตัรบียะฮ์",
  history: "ประวัติศาสตร์",
}

function formatDateTh(item) {
  if (item.publishedDateStr) return item.publishedDateStr
  const ts = item.publishedAt?.seconds
    ? item.publishedAt.seconds * 1000
    : item.updatedAt?.seconds
      ? item.updatedAt.seconds * 1000
      : typeof item.ts === "number" && item.ts > 0
        ? item.ts * 1000
        : 0
  if (!ts) return ""
  const d = new Date(ts)
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear() + 543}`
}

function normalizeStaffIndexItem(raw) {
  const src = TRANSLATION_SOURCE_MAP[raw.sourceId] || detectSourceFromUrl(raw.sourceUrl || raw.url)
  const ts = typeof raw.ts === "number" ? raw.ts : (raw.publishedAt?.seconds || raw.updatedAt?.seconds || 0)
  return {
    id: raw.id,
    thaiTitle: raw.thaiTitle || "",
    englishTitle: raw.englishTitle || raw.title || "",
    sourceUrl: raw.sourceUrl || raw.url || "",
    sourceId: raw.sourceId || src.id,
    sourceDomain: raw.sourceDomain || src.domain,
    category: raw.category || src.category || "aqeedah",
    excerpt: raw.excerpt || "",
    hasPdf: Boolean(raw.hasPdf),
    hasAudio: Boolean(raw.hasAudio),
    publishedAt: ts ? { seconds: ts } : null,
    _staffOnly: true,
  }
}

async function fetchStaffIndexItems() {
  const idxSnap = await getDoc(doc(db, "system", "translations_staff_index"))
  if (!idxSnap.exists()) return []
  const meta = idxSnap.data() || {}
  if (Array.isArray(meta.items) && meta.items.length > 0) {
    return meta.items
  }
  const chunkCount = Number(meta.chunkCount) || 0
  if (chunkCount <= 0) return []
  const snaps = await Promise.all(
    Array.from({ length: chunkCount }, (_, i) =>
      getDoc(doc(db, "system", `translations_staff_index_${i}`))
    )
  )
  return snaps.flatMap((s) => (s.exists() && Array.isArray(s.data()?.items) ? s.data().items : []))
}

export default function Translations({ go, ctx, authState }) {
  const isStaff = Boolean(authState?.isStaff)
  const cacheKey = isStaff ? "staff" : "public"
  const cachedEntry = listMemoryCache.get(cacheKey)
  const hasFreshCache = Boolean(cachedEntry && Date.now() - cachedEntry.ts < CACHE_TTL_MS)

  const [items, setItems] = useState(() => (hasFreshCache ? cachedEntry.items : []))
  const [loading, setLoading] = useState(!hasFreshCache)
  const [error, setError] = useState(null)
  const [showFilters, setShowFilters] = useState(false)

  const sourceFilter = ctx?.source || "all"
  const catFilter = ctx?.cat || "all"
  const sortOrder = ctx?.sort || "newest"
  const visibilityFilter = isStaff ? (ctx?.visibility || "all") : "public"
  const selectedSeriesId = ctx?.series || ""
  const requestedPage = parseInt(ctx?.page, 10) || 1
  const [search, setSearch] = useState(() => ctx?.search || "")

  useEffect(() => {
    setSearch(ctx?.search || "")
  }, [ctx?.search])

  useEffect(() => {
    let active = true
    const cached = listMemoryCache.get(cacheKey)
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      setItems(cached.items)
      setLoading(false)
      return () => { active = false }
    }

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const publicPromise = getDocs(query(collection(db, "content_translations"), orderBy("publishedAt", "desc")))
        const staffPromise = isStaff
          ? fetchStaffIndexItems().catch((err) => {
              console.warn("Cannot load staff-only AI index:", err)
              return []
            })
          : Promise.resolve([])

        const [pubSnap, staffRawItems] = await Promise.all([publicPromise, staffPromise])
        if (!active) return

        const publicRows = pubSnap.docs
          .map((d) => ({ id: d.id, ...d.data(), _staffOnly: false }))
          .filter((r) => !r.deleted)

        if (!isStaff || staffRawItems.length === 0) {
          listMemoryCache.set(cacheKey, { ts: Date.now(), items: publicRows })
          setItems(publicRows)
          return
        }

        const publishedIds = new Set(publicRows.map((r) => r.id))
        const staffDraftRows = staffRawItems
          .filter((r) => r && r.id && !publishedIds.has(r.id))
          .map(normalizeStaffIndexItem)

        const merged = [...publicRows, ...staffDraftRows].sort((a, b) => {
          const ta = a.publishedAt?.seconds || a.updatedAt?.seconds || 0
          const tb = b.publishedAt?.seconds || b.updatedAt?.seconds || 0
          return tb - ta
        })
        listMemoryCache.set(cacheKey, { ts: Date.now(), items: merged })
        setItems(merged)
      } catch (err) {
        if (!active) return
        console.error("Cannot load content_translations:", err)
        setError(err.message || "ไม่สามารถโหลดคลังบทความแปลได้")
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [isStaff, cacheKey])

  const updateFilters = (patch) => {
    const next = {
      source: sourceFilter,
      cat: catFilter,
      sort: sortOrder,
      visibility: visibilityFilter,
      series: selectedSeriesId,
      search: patch.search !== undefined ? patch.search : search,
      page: requestedPage,
      ...patch,
    }
    if (
      patch.source !== undefined ||
      patch.cat !== undefined ||
      patch.sort !== undefined ||
      patch.visibility !== undefined ||
      patch.search !== undefined
    ) {
      next.page = 1
      next.series = ""
    }
    if (!next.series) delete next.series
    go("translations", next, { replace: true, noScroll: true })
  }

  const sourceCounts = useMemo(() => {
    const map = {}
    for (const item of items) {
      const sid = item.sourceId || detectSourceFromUrl(item.sourceUrl).id
      map[sid] = (map[sid] || 0) + 1
    }
    return map
  }, [items])

  const availableCategories = useMemo(() => {
    const set = new Set(items.map((i) => String(i.category || "").toLowerCase()).filter(Boolean))
    return Array.from(set).sort()
  }, [items])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = items.filter((item) => {
      if (isStaff && visibilityFilter === "public" && item._staffOnly) return false
      if (isStaff && visibilityFilter === "staff" && !item._staffOnly) return false
      const sid = item.sourceId || detectSourceFromUrl(item.sourceUrl).id
      if (sourceFilter !== "all" && sid !== sourceFilter) return false
      if (catFilter !== "all" && String(item.category || "").toLowerCase() !== catFilter) return false
      if (!q) return true
      return (
        String(item.thaiTitle || "").toLowerCase().includes(q) ||
        String(item.englishTitle || "").toLowerCase().includes(q) ||
        String(item.excerpt || "").toLowerCase().includes(q) ||
        String(item.sourceDomain || "").toLowerCase().includes(q)
      )
    })
    if (sortOrder === "title") {
      return [...list].sort((a, b) => String(a.thaiTitle || a.englishTitle || "").localeCompare(String(b.thaiTitle || b.englishTitle || ""), "th"))
    }
    return list
  }, [items, sourceFilter, catFilter, search, sortOrder, isStaff, visibilityFilter])

  const { entries, seriesMap } = useMemo(
    () => groupTranslationEntries(filtered, sortOrder),
    [filtered, sortOrder]
  )
  const selectedSeries = selectedSeriesId ? seriesMap.get(selectedSeriesId) || null : null

  const staffOnlyCount = useMemo(() => items.filter((i) => i._staffOnly).length, [items])
  const totalPages = Math.max(1, Math.ceil(entries.length / ITEMS_PER_PAGE))
  const currentPage = clampPage(requestedPage, totalPages)
  const pageEntries = entries.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)
  const activeFilterCount =
    (sourceFilter !== "all" ? 1 : 0) +
    (catFilter !== "all" ? 1 : 0) +
    (sortOrder !== "newest" ? 1 : 0) +
    (isStaff && visibilityFilter !== "all" ? 1 : 0)

  return (
    <div style={{ marginBottom: 40 }}>
      <SEOHead
        title="คลังบทความแปล | Talib Club"
        description="รวมบทความวิชาการอิสลามแปลภาษาไทยจากแหล่งอ้างอิงสะลัฟ"
        canonical={`${BASE_URL}/translations`}
      />

      {/* Unified Editorial Page Header matching Articles.jsx */}
      <div style={{ marginBottom: 16 }}>
        <h1 style={{ marginBottom: 8 }}>บทความ</h1>
        <p style={{ margin: 0 }}>บทความวิชาการอิสลามแปลภาษาไทยจากแหล่งอ้างอิงสะลัฟ (Abu Iyaad, Abu Khadeejah และ SPUBS)</p>
      </div>

      {/* Editorial Underline Tabs */}
      <nav className="articles-editorial-tabs" aria-label="หมวดคลังบทความ">
        <div className="articles-editorial-tab-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected="false"
            className="articles-editorial-tab"
            onClick={() => go("articles")}
          >
            บทความ Talib Club
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="true"
            className="articles-editorial-tab active"
          >
            คลังบทความแปล
          </button>
        </div>
        {!loading && items.length > 0 && (
          <span className="articles-editorial-count">{items.length.toLocaleString()} เรื่อง</span>
        )}
      </nav>

      {/* Series Detail View (when a series is selected) */}
      {selectedSeries ? (
        <div>
          <button
            type="button"
            className="btn btn-outline"
            style={{ marginBottom: 16, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, padding: "6px 14px", borderRadius: 10 }}
            onClick={() => updateFilters({ series: "" })}
          >
            <i className="ti ti-arrow-left" /> กลับคลังบทความแปล
          </button>

          <div className="card" style={{ padding: 20, marginBottom: 20, background: "var(--teal-bg)", borderTop: "3px solid var(--teal)" }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
              <span className="tag tag-teal" style={{ fontSize: 11 }}>
                <i className="ti ti-stack-2" style={{ marginRight: 4 }} />ซีรีส์ · {selectedSeries.parts.length} ตอน
              </span>
              <span className="tag" style={{ fontSize: 11, background: "var(--card)", color: "var(--t2)" }}>{selectedSeries.sourceDomain}</span>
              {selectedSeries.hasStaffOnly && (
                <span className="tag" style={{ fontSize: 11, background: "rgba(189, 122, 19, 0.14)", color: "#a16207", display: "inline-flex", alignItems: "center", gap: 3 }}>
                  <i className="ti ti-lock" style={{ fontSize: 10 }} /> {selectedSeries.allStaffOnly ? "เฉพาะทีมงาน" : "มีตอนเฉพาะทีมงาน"}
                </span>
              )}
            </div>
            <h2 style={{ fontSize: "clamp(17px, 2.8vw, 21px)", fontWeight: 700, color: "var(--text)", margin: "0 0 6px 0", lineHeight: 1.4 }}>
              {selectedSeries.titleTh}
            </h2>
            {selectedSeries.titleEn && (
              <div style={{ fontSize: 13, color: "var(--t2)", fontStyle: "italic" }}>{selectedSeries.titleEn}</div>
            )}
          </div>

          <div className="tc-stagger-grid" style={{ display: "grid", gap: 10 }}>
            {selectedSeries.parts.map((part) => {
              const dateStr = formatDateTh(part)
              const hasPdf = Boolean(part.hasPdf) || (Array.isArray(part.pdfLinks) && part.pdfLinks.length > 0)
              const hasAudio = Boolean(part.hasAudio) || (Array.isArray(part.audioUrls) && part.audioUrls.length > 0)
              return (
                <div
                  key={part.id}
                  className="card tc-motion-card"
                  onClick={() => go("translation", { ...part, _series: selectedSeries })}
                  style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, cursor: "pointer" }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 10,
                      background: "var(--teal-bg)",
                      color: "var(--teal)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      fontWeight: 700,
                      lineHeight: 1.1,
                    }}
                  >
                    <span style={{ fontSize: 9.5, fontWeight: 500, opacity: 0.85 }}>ตอนที่</span>
                    <span style={{ fontSize: 16 }}>{part._partNumber}</span>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--text)", lineHeight: 1.42, marginBottom: 3 }}>
                      {part.thaiTitle || part.englishTitle}
                    </div>
                    {part.englishTitle && part.thaiTitle && (
                      <div style={{ fontSize: 11.5, color: "var(--t3)", marginBottom: 5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {part.englishTitle}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11, color: "var(--t3)" }}>
                      {part._staffOnly && (
                        <span className="tag" style={{ fontSize: 10, background: "rgba(189, 122, 19, 0.13)", color: "#a16207", display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <i className="ti ti-lock" style={{ fontSize: 10 }} /> เฉพาะทีมงาน
                        </span>
                      )}
                      {hasPdf && <span className="tag tag-acc" style={{ fontSize: 10 }}>PDF</span>}
                      {hasAudio && <span className="tag tag-acc" style={{ fontSize: 10 }}>เสียง</span>}
                      {dateStr && <span>{dateStr}</span>}
                    </div>
                  </div>

                  <i className="ti ti-chevron-right" style={{ fontSize: 18, color: "var(--t3)", flexShrink: 0 }} />
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <>
      {/* Native Talib Club Search + Filter Toggle Bar (exact match with Library.jsx) */}
      <div style={{ display: "flex", gap: 8, marginBottom: showFilters ? 12 : 24 }}>
        <div style={{ flex: 1, position: "relative" }}>
          <i className="ti ti-search" style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", color: "var(--t3)", fontSize: 16 }} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              updateFilters({ search: e.target.value })
            }}
            placeholder="ค้นหาชื่อบทความภาษาไทย, ภาษาอังกฤษ, หรือแหล่งที่มา..."
            style={{ width: "100%", borderRadius: 24, padding: "12px 38px 12px 42px", background: "var(--bg2)", border: "1px solid transparent", fontSize: 14, outline: "none" }}
          />
          {search && (
            <button
              type="button"
              aria-label="ล้างคำค้นหา"
              onClick={() => { setSearch(""); updateFilters({ search: "" }) }}
              style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "var(--bg3)", border: "none", borderRadius: "50%", width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--t2)" }}
            >
              <i className="ti ti-x" style={{ fontSize: 13 }} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          style={{
            padding: "0 18px",
            borderRadius: 24,
            background: showFilters || activeFilterCount > 0 ? "var(--teal)" : "var(--bg2)",
            color: showFilters || activeFilterCount > 0 ? "#fff" : "var(--text)",
            border: "none",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
          title="ตัวกรองเพิ่มเติม"
        >
          <i className="ti ti-filter" style={{ fontSize: 18 }} />
          {activeFilterCount > 0 && <span style={{ fontSize: 11, fontWeight: 700 }}>{activeFilterCount}</span>}
        </button>
      </div>

      {/* Expandable Filter Panel (exact match with Library.jsx — zero horizontal scrollbars!) */}
      {showFilters && (
        <div style={{ background: "var(--bg2)", padding: 16, borderRadius: 16, marginBottom: 24, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, alignItems: "end" }}>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>แหล่งที่มา</span>
            <select className="filter-select" value={sourceFilter} onChange={(e) => updateFilters({ source: e.target.value })} style={{ width: "100%" }}>
              <option value="all">-- ทุกเว็บไซต์ ({items.length}) --</option>
              {TRANSLATION_SOURCES.filter((s) => sourceCounts[s.id] > 0).map((s) => (
                <option key={s.id} value={s.id}>{s.label} ({sourceCounts[s.id]})</option>
              ))}
            </select>
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>หมวดหมู่</span>
            <select className="filter-select" value={catFilter} onChange={(e) => updateFilters({ cat: e.target.value })} style={{ width: "100%" }}>
              <option value="all">-- ทุกหมวดหมู่ --</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c] || c}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>เรียงลำดับ</span>
            <select className="filter-select" value={sortOrder} onChange={(e) => updateFilters({ sort: e.target.value })} style={{ width: "100%" }}>
              <option value="newest">เผยแพร่ล่าสุด</option>
              <option value="title">เรียงตามตัวอักษร ก–ฮ</option>
            </select>
          </label>

          {isStaff && (
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>สิทธิ์การเข้าถึง (ทีมงาน)</span>
              <select className="filter-select" value={visibilityFilter} onChange={(e) => updateFilters({ visibility: e.target.value })} style={{ width: "100%" }}>
                <option value="all">ทั้งหมด ({items.length.toLocaleString()})</option>
                <option value="public">เผยแพร่สาธารณะ ({(items.length - staffOnlyCount).toLocaleString()})</option>
                <option value="staff">เฉพาะทีมงาน / แปล AI ({staffOnlyCount.toLocaleString()})</option>
              </select>
            </label>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => updateFilters({ source: "all", cat: "all", sort: "newest", visibility: "all" })}
              style={{ padding: "8px 14px", fontSize: 12, borderRadius: 10, height: 38 }}
            >
              <i className="ti ti-refresh" style={{ fontSize: 14 }} /> ล้างตัวกรอง
            </button>
          )}
        </div>
      )}

      <style>{`
        .tr-editorial-list {
          background: var(--card);
          border: 1px solid var(--br);
          border-radius: 16px;
          overflow: hidden;
        }
        .tr-item {
          padding: 20px 22px;
          border-top: 1px solid var(--br2);
          cursor: pointer;
          transition: background-color 0.18s ease;
        }
        .tr-item:first-child {
          border-top: 0;
        }
        .tr-item:hover {
          background: var(--bg2);
        }
        .tr-item.is-series {
          border-left: 3px solid var(--teal);
          padding-left: 19px;
        }
        .tr-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
          font-size: 12px;
          color: var(--t3);
          margin-bottom: 6px;
        }
        .tr-meta-cat {
          color: var(--teal);
          font-weight: 600;
        }
        .tr-meta-lock {
          color: #a16207;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          gap: 3px;
        }
        .tr-title {
          font-size: clamp(16px, 2.2vw, 18px);
          font-weight: 700;
          color: var(--text);
          line-height: 1.45;
          margin: 0 0 4px 0;
        }
        .tr-item:hover .tr-title {
          color: var(--teal);
        }
        .tr-en-sub {
          font-size: 12.5px;
          color: var(--t3);
          font-style: italic;
          line-height: 1.45;
          margin-bottom: 8px;
        }
        .tr-excerpt {
          font-size: 13.5px;
          line-height: 1.68;
          color: var(--t2);
          margin: 0;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .tr-series-eps {
          display: flex;
          flex-direction: column;
          gap: 4px;
          margin-top: 10px;
          padding-left: 12px;
          border-left: 2px solid var(--br);
        }
        .tr-series-ep {
          display: flex;
          align-items: baseline;
          gap: 8px;
          padding: 4px 8px;
          border-radius: 6px;
          font-size: 13px;
          color: var(--t2);
          transition: background-color 0.15s ease, color 0.15s ease;
        }
        .tr-series-ep:hover {
          background: var(--teal-bg);
          color: var(--teal);
        }
        .tr-series-ep-num {
          font-size: 11.5px;
          font-weight: 700;
          color: var(--teal);
          flex-shrink: 0;
        }
        .tr-series-ep-title {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .tr-series-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 12px;
          font-size: 12.5px;
          font-weight: 600;
          color: var(--teal);
        }
        @media (max-width: 600px) {
          .tr-item {
            padding: 16px 15px;
          }
          .tr-item.is-series {
            padding-left: 13px;
          }
        }
      `}</style>

      {/* Clean Editorial List (Single-Column Scholarly Archive — Zero Cramped Boxes) */}
      {loading ? (
        <div className="tr-editorial-list">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="tr-item" style={{ cursor: "default" }}>
              <div className="skeleton-shimmer" style={{ height: 11, width: "28%", borderRadius: 4, marginBottom: 10 }} />
              <div className="skeleton-shimmer" style={{ height: 18, width: "86%", borderRadius: 4, marginBottom: 8 }} />
              <div className="skeleton-shimmer" style={{ height: 13, width: "64%", borderRadius: 4 }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="empty">{error}</div>
      ) : entries.length === 0 ? (
        <div className="empty">
          {items.length === 0 ? "ยังไม่มีบทความที่เผยแพร่ในคลังนี้" : "ไม่พบบทความที่ตรงกับเงื่อนไขที่เลือก"}
        </div>
      ) : (
        <div className="tr-editorial-list">
          {pageEntries.map((entry) => {
            if (entry.kind === "series") {
              const s = entry.series
              const src = TRANSLATION_SOURCE_MAP[s.sourceId] || detectSourceFromUrl(s.parts[0]?.sourceUrl)
              const catLabel = CATEGORY_LABELS[String(s.category || "").toLowerCase()] || s.category || "วิชาการ"
              return (
                <article
                  key={entry.id}
                  className="tr-item is-series"
                  onClick={() => updateFilters({ series: s.id })}
                >
                  <div className="tr-meta">
                    <span className="tr-meta-cat">
                      <i className="ti ti-stack-2" style={{ marginRight: 4 }} />
                      ซีรีส์ · {s.parts.length} ตอน
                    </span>
                    <span>·</span>
                    <span>{catLabel}</span>
                    <span>·</span>
                    <span>{src.domain}</span>
                    {s.hasStaffOnly && (
                      <>
                        <span>·</span>
                        <span className="tr-meta-lock">
                          <i className="ti ti-lock" style={{ fontSize: 11 }} /> เฉพาะทีมงาน
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="tr-title">{s.titleTh}</h2>
                  {s.titleEn && <div className="tr-en-sub">{s.titleEn}</div>}

                  <div className="tr-series-eps">
                    {s.parts.slice(0, 3).map((part) => (
                      <div
                        key={part.id}
                        className="tr-series-ep"
                        onClick={(e) => {
                          e.stopPropagation()
                          go("translation", { ...part, _series: s })
                        }}
                      >
                        <span className="tr-series-ep-num">ตอนที่ {part._partNumber}</span>
                        <span className="tr-series-ep-title">{getPartDisplayTitle(part, s.titleTh)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="tr-series-foot">
                    <span>ดูครบทั้ง {s.parts.length} ตอน →</span>
                  </div>
                </article>
              )
            }

            const item = entry.item
            const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.sourceUrl)
            const catLabel = CATEGORY_LABELS[String(item.category || "").toLowerCase()] || item.category || "วิชาการ"
            const dateStr = formatDateTh(item)
            const hasPdf = Boolean(item.hasPdf) || (Array.isArray(item.pdfLinks) && item.pdfLinks.length > 0)
            const hasAudio = Boolean(item.hasAudio) || (Array.isArray(item.audioUrls) && item.audioUrls.length > 0)

            return (
              <article
                key={item.id}
                className="tr-item"
                onClick={() => go("translation", { ...item })}
              >
                <div className="tr-meta">
                  <span className="tr-meta-cat">{catLabel}</span>
                  <span>·</span>
                  <span>{src.domain}</span>
                  {dateStr && (
                    <>
                      <span>·</span>
                      <span>{dateStr}</span>
                    </>
                  )}
                  {hasPdf && (
                    <>
                      <span>·</span>
                      <span style={{ color: "var(--acc)", fontWeight: 600 }}>PDF</span>
                    </>
                  )}
                  {hasAudio && (
                    <>
                      <span>·</span>
                      <span style={{ color: "var(--acc)", fontWeight: 600 }}>เสียง</span>
                    </>
                  )}
                  {item._staffOnly && (
                    <>
                      <span>·</span>
                      <span className="tr-meta-lock">
                        <i className="ti ti-lock" style={{ fontSize: 11 }} /> เฉพาะทีมงาน
                      </span>
                    </>
                  )}
                </div>

                <h2 className="tr-title">{item.thaiTitle || item.englishTitle}</h2>

                {item.englishTitle && item.thaiTitle && (
                  <div className="tr-en-sub">{item.englishTitle}</div>
                )}

                {item.excerpt && <p className="tr-excerpt">{item.excerpt}</p>}
              </article>
            )
          })}
        </div>
      )}

      <PaginationBar currentPage={currentPage} totalPages={totalPages} onPageChange={(p) => updateFilters({ page: p })} />
        </>
      )}
    </div>
  )
}
