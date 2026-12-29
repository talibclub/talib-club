import { useEffect, useMemo, useState } from "react"
import { collection, doc, getDoc, getDocs, orderBy, query } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import PaginationBar from "../components/PaginationBar.jsx"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { clampPage } from "../utils/pagination.js"
import { groupTranslationEntries } from "../utils/translationSeries.js"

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

      {/* Articles Grid — Native Talib Club Bookplate Cards (exact match with Library.jsx!) */}
      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="card" style={{ padding: 16, display: "flex", gap: 14 }}>
              <div className="skeleton-shimmer" style={{ width: 72, height: 96, borderRadius: 8, flexShrink: 0 }} />
              <div style={{ flex: 1, display: "grid", gap: 8 }}>
                <div className="skeleton-shimmer" style={{ height: 12, width: "35%", borderRadius: 4 }} />
                <div className="skeleton-shimmer" style={{ height: 16, width: "92%", borderRadius: 4 }} />
                <div className="skeleton-shimmer" style={{ height: 12, width: "70%", borderRadius: 4 }} />
              </div>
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
        <div className="tc-stagger-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
          {pageEntries.map((entry) => {
            if (entry.kind === "series") {
              const s = entry.series
              const src = TRANSLATION_SOURCE_MAP[s.sourceId] || detectSourceFromUrl(s.parts[0]?.sourceUrl)
              const catLabel = CATEGORY_LABELS[String(s.category || "").toLowerCase()] || s.category || "วิชาการ"
              return (
                <div
                  key={entry.id}
                  className="card tc-motion-card"
                  style={{
                    padding: 16,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    borderTop: "3px solid var(--teal)",
                  }}
                >
                  <div>
                    <div
                      style={{ cursor: "pointer", marginBottom: 12 }}
                      onClick={() => updateFilters({ series: s.id })}
                    >
                      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 8 }}>
                        <span className="tag tag-teal" style={{ fontSize: 10, display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <i className="ti ti-stack-2" style={{ fontSize: 11 }} /> ซีรีส์ · {s.parts.length} ตอน
                        </span>
                        <span className="tag" style={{ fontSize: 10, background: "var(--bg2)", color: "var(--t2)" }}>{catLabel}</span>
                        <span className="tag" style={{ fontSize: 10, background: "var(--bg2)", color: "var(--t2)" }}>{src.domain}</span>
                        {s.hasStaffOnly && (
                          <span className="tag" style={{ fontSize: 10, background: "rgba(189, 122, 19, 0.13)", color: "#a16207", display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <i className="ti ti-lock" style={{ fontSize: 10 }} /> เฉพาะทีมงาน
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)", lineHeight: 1.4, marginBottom: 4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {s.titleTh}
                      </div>
                      {s.titleEn && (
                        <div style={{ fontSize: 11.5, color: "var(--t3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {s.titleEn}
                        </div>
                      )}
                    </div>

                    {/* Preview of first 3 parts */}
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {s.parts.slice(0, 3).map((part) => (
                        <div
                          key={part.id}
                          onClick={() => go("translation", { ...part, _series: s })}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "7px 10px",
                            borderRadius: 8,
                            background: "var(--bg2)",
                            cursor: "pointer",
                          }}
                        >
                          <span style={{ fontSize: 10.5, color: "var(--teal)", fontWeight: 600, background: "var(--teal-bg)", padding: "1px 7px", borderRadius: 5, flexShrink: 0 }}>
                            ตอน {part._partNumber}
                          </span>
                          <span style={{ fontSize: 12, color: "var(--text)", lineHeight: 1.35, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {part.thaiTitle || part.englishTitle}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateFilters({ series: s.id })}
                    className="btn btn-outline"
                    style={{
                      width: "100%",
                      marginTop: 12,
                      height: 34,
                      borderRadius: 10,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      fontSize: 12,
                      borderColor: "rgba(15,110,86,0.28)",
                      color: "var(--teal)",
                    }}
                  >
                    ดูทุกตอน ({s.parts.length} ตอน) <i className="ti ti-arrow-right" style={{ fontSize: 13 }} />
                  </button>
                </div>
              )
            }

            const item = entry.item
            const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.sourceUrl)
            const catLabel = CATEGORY_LABELS[String(item.category || "").toLowerCase()] || item.category || "วิชาการ"
            const dateStr = formatDateTh(item)
            const hasPdf = Boolean(item.hasPdf) || (Array.isArray(item.pdfLinks) && item.pdfLinks.length > 0)
            const hasAudio = Boolean(item.hasAudio) || (Array.isArray(item.audioUrls) && item.audioUrls.length > 0)

            return (
              <div
                key={item.id}
                className="card tc-motion-card"
                onClick={() => go("translation", { ...item })}
                style={{
                  padding: 16,
                  display: "flex",
                  gap: 14,
                  cursor: "pointer",
                  alignItems: "stretch",
                }}
              >
                {/* Clean Editorial Bookplate Monogram (replaces cover image tastefully) */}
                <div
                  style={{
                    width: 68,
                    minHeight: 92,
                    borderRadius: 8,
                    background: "var(--teal-bg)",
                    border: ".5px solid var(--br2)",
                    flexShrink: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 6,
                    textAlign: "center",
                  }}
                >
                  <i className="ti ti-book-2" style={{ fontSize: 22, color: "var(--teal)", marginBottom: 4 }} />
                  <span style={{ fontSize: 9.5, fontWeight: 600, color: "var(--teal)", lineHeight: 1.2, wordBreak: "break-word" }}>
                    {src.shortLabel}
                  </span>
                </div>

                {/* Content */}
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 6 }}>
                    <span className="tag tag-teal" style={{ fontSize: 10 }}>{catLabel}</span>
                    <span className="tag" style={{ fontSize: 10, background: "var(--bg2)", color: "var(--t2)" }}>{src.domain}</span>
                    {item._staffOnly && (
                      <span className="tag" style={{ fontSize: 10, background: "rgba(189, 122, 19, 0.13)", color: "#a16207", display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <i className="ti ti-lock" style={{ fontSize: 10 }} /> เฉพาะทีมงาน
                      </span>
                    )}
                    {hasPdf && <span className="tag tag-acc" style={{ fontSize: 10 }}>PDF</span>}
                    {hasAudio && <span className="tag tag-acc" style={{ fontSize: 10 }}>เสียง</span>}
                  </div>

                  <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--text)", lineHeight: 1.42, marginBottom: 4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {item.thaiTitle || item.englishTitle}
                  </div>

                  {item.englishTitle && item.thaiTitle && (
                    <div style={{ fontSize: 11.5, color: "var(--t3)", marginBottom: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.englishTitle}
                    </div>
                  )}

                  {item.excerpt && (
                    <p style={{ fontSize: 12, lineHeight: 1.6, color: "var(--t2)", margin: "0 0 8px 0", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {item.excerpt}
                    </p>
                  )}

                  <div style={{ marginTop: "auto", fontSize: 11, color: "var(--t3)" }}>
                    {src.author}{dateStr ? ` · ${dateStr}` : ""}
                  </div>
                </div>
              </div>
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
