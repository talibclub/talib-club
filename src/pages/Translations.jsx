import { useEffect, useMemo, useState } from "react"
import { collection, getDocs, orderBy, query } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import PaginationBar from "../components/PaginationBar.jsx"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { clampPage } from "../utils/pagination.js"

const ITEMS_PER_PAGE = 15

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

  const sourceFilter = ctx?.source || "all"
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
      search: patch.search !== undefined ? patch.search : search,
      page: requestedPage,
      ...patch,
    }
    if (patch.source !== undefined || patch.search !== undefined) {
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      const sid = item.sourceId || detectSourceFromUrl(item.sourceUrl).id
      if (sourceFilter !== "all" && sid !== sourceFilter) return false
      if (!q) return true
      return (
        String(item.thaiTitle || "").toLowerCase().includes(q) ||
        String(item.englishTitle || "").toLowerCase().includes(q) ||
        String(item.excerpt || "").toLowerCase().includes(q) ||
        String(item.sourceDomain || "").toLowerCase().includes(q)
      )
    })
  }, [items, sourceFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
  const currentPage = clampPage(requestedPage, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

  const activeSources = TRANSLATION_SOURCES.filter((s) => sourceCounts[s.id] > 0)

  return (
    <div style={{ maxWidth: 740, margin: "0 auto", paddingBottom: 80 }}>
      <SEOHead
        title="คลังบทความแปล | Talib Club"
        description="คลังบทความวิชาการอิสลามแปลภาษาไทยจาก Abu Iyaad, Abu Khadeejah และ Salafi Publications"
        canonical={`${BASE_URL}/translations`}
      />

      {/* Quiet Editorial Header */}
      <header style={{ paddingBottom: 20, marginBottom: 20, borderBottom: "1px solid var(--br2)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => go("articles")}
            style={{ background: "none", border: "none", padding: 0, color: "var(--t3)", fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 }}
          >
            <i className="ti ti-arrow-left" /> บทความ Talib Club
          </button>
          <span style={{ fontSize: 12, color: "var(--t3)" }}>{items.length} บทความ</span>
        </div>

        <h1 style={{ fontSize: "clamp(24px, 4.5vw, 30px)", fontWeight: 700, letterSpacing: "-0.01em", margin: "0 0 8px 0", color: "var(--text)" }}>
          คลังบทความแปล
        </h1>
        <p style={{ fontSize: 14.5, lineHeight: 1.7, color: "var(--t2)", margin: 0 }}>
          บทความวิชาการอิสลามแปลภาษาไทยจากแหล่งอ้างอิงสะลัฟ (Abu Iyaad, Abu Khadeejah, SPUBS และเครือข่าย)
        </p>
      </header>

      {/* Minimal Search & Source Selector */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 24 }}>
        <div style={{ flex: "1 1 220px", position: "relative" }}>
          <i className="ti ti-search" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--t3)", fontSize: 15 }} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              updateFilters({ search: e.target.value })
            }}
            placeholder="ค้นหาชื่อบทความ..."
            style={{
              width: "100%",
              padding: "9px 32px 9px 36px",
              borderRadius: 8,
              border: "1px solid var(--br)",
              background: "transparent",
              color: "var(--text)",
              fontSize: 14,
              outline: "none",
            }}
          />
          {search && (
            <button
              type="button"
              aria-label="ล้างคำค้นหา"
              onClick={() => { setSearch(""); updateFilters({ search: "" }) }}
              style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--t3)", fontSize: 14 }}
            >
              ✕
            </button>
          )}
        </div>

        {activeSources.length > 1 && (
          <select
            value={sourceFilter}
            onChange={(e) => updateFilters({ source: e.target.value })}
            style={{
              padding: "9px 12px",
              borderRadius: 8,
              border: "1px solid var(--br)",
              background: "var(--bg)",
              color: "var(--text)",
              fontSize: 13.5,
            }}
          >
            <option value="all">ทุกแหล่งที่มา ({items.length})</option>
            {activeSources.map((s) => (
              <option key={s.id} value={s.id}>{s.shortLabel} ({sourceCounts[s.id]})</option>
            ))}
          </select>
        )}
      </div>

      {/* Editorial Index List — Calm, High-Readability, Zero Card Clutter */}
      {loading ? (
        <div style={{ display: "grid", gap: 22 }}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} style={{ paddingBottom: 22, borderBottom: "1px solid var(--br2)", display: "grid", gap: 8 }}>
              <div className="skeleton-shimmer" style={{ height: 12, width: "28%", borderRadius: 4 }} />
              <div className="skeleton-shimmer" style={{ height: 20, width: "88%", borderRadius: 4 }} />
              <div className="skeleton-shimmer" style={{ height: 14, width: "65%", borderRadius: 4 }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="empty" style={{ padding: 40 }}>{error}</div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: "48px 0", textAlign: "center", color: "var(--t3)", fontSize: 14 }}>
          {items.length === 0
            ? "ยังไม่มีบทความที่เผยแพร่ในคลังนี้"
            : "ไม่พบบทความที่ตรงกับคำค้นหา"}
        </div>
      ) : (
        <div>
          {pageItems.map((item) => {
            const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.sourceUrl)
            const catLabel = CATEGORY_LABELS[String(item.category || "").toLowerCase()] || item.category || ""
            const dateStr = formatDateTh(item)

            return (
              <article
                key={item.id}
                onClick={() => go("translation", { ...item })}
                style={{
                  cursor: "pointer",
                  padding: "20px 0",
                  borderBottom: "1px solid var(--br2)",
                }}
              >
                <div style={{ fontSize: 12, color: "var(--t3)", marginBottom: 6, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ color: "var(--teal)", fontWeight: 500 }}>{src.domain}</span>
                  {catLabel && <span>· {catLabel}</span>}
                  {dateStr && <span>· {dateStr}</span>}
                </div>

                <h2 style={{ fontSize: "clamp(17px, 2.8vw, 19px)", fontWeight: 600, lineHeight: 1.48, color: "var(--text)", margin: "0 0 4px 0" }}>
                  {item.thaiTitle || item.englishTitle}
                </h2>

                {item.englishTitle && item.thaiTitle && (
                  <div style={{ fontSize: 13, color: "var(--t3)", lineHeight: 1.5, marginBottom: 8 }}>
                    {item.englishTitle}
                  </div>
                )}

                {item.excerpt && (
                  <p style={{ fontSize: 14, lineHeight: 1.75, color: "var(--t2)", margin: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {item.excerpt}
                  </p>
                )}
              </article>
            )
          })}
        </div>
      )}

      <div style={{ marginTop: 24 }}>
        <PaginationBar currentPage={currentPage} totalPages={totalPages} onPageChange={(p) => updateFilters({ page: p })} />
      </div>
    </div>
  )
}
