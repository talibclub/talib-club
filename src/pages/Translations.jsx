import { useEffect, useMemo, useState } from "react"
import { collection, getDocs, orderBy, query } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import PaginationBar from "../components/PaginationBar.jsx"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { clampPage } from "../utils/pagination.js"

const ITEMS_PER_PAGE = 12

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
  const ts = item.publishedAt?.seconds ? item.publishedAt.seconds * 1000 : 0
  if (!ts) return ""
  const d = new Date(ts)
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear() + 543}`
}

export default function Translations({ go, ctx }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showFilters, setShowFilters] = useState(false)

  const sourceFilter = ctx?.source || "all"
  const catFilter = ctx?.cat || "all"
  const sortOrder = ctx?.sort || "newest"
  const requestedPage = parseInt(ctx?.page, 10) || 1
  const [search, setSearch] = useState(() => ctx?.search || "")

  useEffect(() => {
    setSearch(ctx?.search || "")
  }, [ctx?.search])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const q = query(collection(db, "content_translations"), orderBy("publishedAt", "desc"))
        const snap = await getDocs(q)
        if (!active) return
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => !r.deleted)
        setItems(rows)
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
  }, [])

  const updateFilters = (patch) => {
    const next = {
      source: sourceFilter,
      cat: catFilter,
      sort: sortOrder,
      search: patch.search !== undefined ? patch.search : search,
      page: requestedPage,
      ...patch,
    }
    if (patch.source !== undefined || patch.cat !== undefined || patch.sort !== undefined || patch.search !== undefined) {
      next.page = 1
    }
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
  }, [items, sourceFilter, catFilter, search, sortOrder])

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
  const currentPage = clampPage(requestedPage, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)
  const activeFilterCount = (sourceFilter !== "all" ? 1 : 0) + (catFilter !== "all" ? 1 : 0) + (sortOrder !== "newest" ? 1 : 0)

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
            <select value={sourceFilter} onChange={(e) => updateFilters({ source: e.target.value })} style={{ background: "var(--card)", border: "1px solid var(--br)", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>
              <option value="all">-- ทุกเว็บไซต์ ({items.length}) --</option>
              {TRANSLATION_SOURCES.filter((s) => sourceCounts[s.id] > 0).map((s) => (
                <option key={s.id} value={s.id}>{s.label} ({sourceCounts[s.id]})</option>
              ))}
            </select>
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>หมวดหมู่</span>
            <select value={catFilter} onChange={(e) => updateFilters({ cat: e.target.value })} style={{ background: "var(--card)", border: "1px solid var(--br)", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>
              <option value="all">-- ทุกหมวดหมู่ --</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c] || c}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>เรียงลำดับ</span>
            <select value={sortOrder} onChange={(e) => updateFilters({ sort: e.target.value })} style={{ background: "var(--card)", border: "1px solid var(--br)", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>
              <option value="newest">เผยแพร่ล่าสุด</option>
              <option value="title">เรียงตามตัวอักษร ก–ฮ</option>
            </select>
          </label>

          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => updateFilters({ source: "all", cat: "all", sort: "newest" })}
              style={{ padding: "8px 14px", fontSize: 12, borderRadius: 8 }}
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
      ) : filtered.length === 0 ? (
        <div className="empty">
          {items.length === 0 ? "ยังไม่มีบทความที่เผยแพร่ในคลังนี้" : "ไม่พบบทความที่ตรงกับเงื่อนไขที่เลือก"}
        </div>
      ) : (
        <div className="tc-stagger-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
          {pageItems.map((item) => {
            const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.sourceUrl)
            const catLabel = CATEGORY_LABELS[String(item.category || "").toLowerCase()] || item.category || "วิชาการ"
            const dateStr = formatDateTh(item)
            const hasPdf = Array.isArray(item.pdfLinks) && item.pdfLinks.length > 0
            const hasAudio = Array.isArray(item.audioUrls) && item.audioUrls.length > 0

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
    </div>
  )
}
