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

  const sourceFilter = ctx?.source || "all"
  const reviewFilter = ctx?.review || "all"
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
      review: reviewFilter,
      search: patch.search !== undefined ? patch.search : search,
      page: requestedPage,
      ...patch,
    }
    if (patch.source !== undefined || patch.review !== undefined || patch.search !== undefined) {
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
      if (reviewFilter === "reviewed" && item.reviewStatus !== "reviewed") return false
      if (reviewFilter === "ai_draft" && item.reviewStatus === "reviewed") return false
      if (!q) return true
      return (
        String(item.thaiTitle || "").toLowerCase().includes(q) ||
        String(item.englishTitle || "").toLowerCase().includes(q) ||
        String(item.excerpt || "").toLowerCase().includes(q) ||
        String(item.sourceDomain || "").toLowerCase().includes(q)
      )
    })
  }, [items, sourceFilter, reviewFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
  const currentPage = clampPage(requestedPage, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

  const openDetail = (item) => {
    go("translation", { ...item })
  }

  return (
    <div style={{ marginBottom: 40 }}>
      <SEOHead
        title="คลังบทความแปลสะลัฟ (Abu Iyaad · Abu Khadeejah · SPUBS) | Talib Club"
        description="คลังบทความวิชาการอิสลามแปลภาษาไทยจากเครือข่าย Abu Iyaad, Abu Khadeejah และ Salafi Publications พร้อมโหมดอ่านเทียบ 2 ภาษา ไทย–อังกฤษ"
        canonical={`${BASE_URL}/translations`}
      />

      {/* Section Switcher: Talib Club Articles vs Translated Archive */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => go("articles")}
          style={{ borderRadius: 99, padding: "7px 16px", fontSize: 13 }}
        >
          <i className="ti ti-file-text" style={{ marginRight: 6 }} />
          บทความ Talib Club
        </button>
        <button
          type="button"
          className="btn btn-teal"
          style={{ borderRadius: 99, padding: "7px 16px", fontSize: 13 }}
        >
          <i className="ti ti-language" style={{ marginRight: 6 }} />
          คลังบทความแปล (Salafi Archive)
        </button>
      </div>

      {/* Header */}
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ marginBottom: 6 }}>คลังบทความแปลวิชาการ</h1>
        <p style={{ color: "var(--t2)", fontSize: 14, lineHeight: 1.6, margin: 0 }}>
          รวบรวมบทความแปลภาษาไทยจากเครือข่าย <strong>Abu Iyaad</strong>, <strong>Abu Khadeejah</strong> และ <strong>Salafi Publications (SPUBS)</strong> แยกออกจากบทความของเพจอย่างเป็นระบบ พร้อมโหมดอ่านเทียบต้นฉบับ 2 ภาษา
        </p>
      </div>

      {/* Search & Review Filter */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ flex: "1 1 260px", position: "relative" }}>
          <i className="ti ti-search" style={{ position: "absolute", left: 15, top: "50%", transform: "translateY(-50%)", color: "var(--t3)", fontSize: 16 }} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              updateFilters({ search: e.target.value })
            }}
            placeholder="ค้นหาชื่อเรื่องไทย, ชื่อภาษาอังกฤษ, หรือแหล่งที่มา..."
            style={{ width: "100%", borderRadius: 24, padding: "11px 36px 11px 42px", background: "var(--bg2)", border: "1px solid transparent", fontSize: 14, outline: "none" }}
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

        <select
          value={reviewFilter}
          onChange={(e) => updateFilters({ review: e.target.value })}
          style={{ borderRadius: 24, padding: "10px 16px", background: "var(--bg2)", border: "1px solid var(--br)", fontSize: 13, color: "var(--text)" }}
        >
          <option value="all">ทุกสถานะการตรวจทาน ({items.length})</option>
          <option value="reviewed">ผ่านการตรวจทานแล้ว</option>
          <option value="ai_draft">แปลเบื้องต้นโดย AI</option>
        </select>
      </div>

      {/* Source Filter Pills */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 22 }}>
        <button
          type="button"
          className={`pill ${sourceFilter === "all" ? "on-acc" : ""}`}
          onClick={() => updateFilters({ source: "all" })}
        >
          ทุกเว็บไซต์ ({items.length})
        </button>
        {TRANSLATION_SOURCES.filter((s) => sourceCounts[s.id] > 0 || ["abuiyaad", "abukhadeejah", "spubs"].includes(s.id)).map((s) => (
          <button
            key={s.id}
            type="button"
            className={`pill ${sourceFilter === s.id ? "on-acc" : ""}`}
            onClick={() => updateFilters({ source: s.id })}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.accent, display: "inline-block" }} />
            {s.shortLabel}
            {sourceCounts[s.id] ? ` (${sourceCounts[s.id]})` : ""}
          </button>
        ))}
      </div>

      {/* Content Grid — Academic Typographic Cards (No cover image needed!) */}
      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))", gap: 16 }}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="card" style={{ padding: 20, display: "grid", gap: 10 }}>
              <div className="skeleton-shimmer" style={{ height: 14, width: "40%", borderRadius: 6 }} />
              <div className="skeleton-shimmer" style={{ height: 20, width: "92%", borderRadius: 6 }} />
              <div className="skeleton-shimmer" style={{ height: 14, width: "75%", borderRadius: 6 }} />
              <div className="skeleton-shimmer" style={{ height: 34, width: "100%", borderRadius: 6 }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="empty" style={{ padding: 40 }}>{error}</div>
      ) : filtered.length === 0 ? (
        <div className="empty" style={{ padding: "48px 20px" }}>
          <i className="ti ti-language" style={{ fontSize: 36, color: "var(--t3)", opacity: 0.6 }} />
          <p style={{ marginTop: 12, fontSize: 14 }}>
            {items.length === 0
              ? "กำลังทยอยแปลและเผยแพร่บทความชุดแรกเข้าสู่คลังเร็วๆ นี้"
              : "ไม่พบบทความแปลที่ตรงกับคำค้นหาหรือแหล่งที่มาที่เลือก"}
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))", gap: 16 }}>
          {pageItems.map((item) => {
            const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.sourceUrl)
            const catLabel = CATEGORY_LABELS[String(item.category || "").toLowerCase()] || item.category || "วิชาการ"
            const isReviewed = item.reviewStatus === "reviewed"
            const dateStr = formatDateTh(item)
            const blockCount = Array.isArray(item.paragraphs) ? item.paragraphs.length : Number(item.paragraphCount || 0)

            return (
              <article
                key={item.id}
                className="card"
                onClick={() => openDetail(item)}
                style={{
                  cursor: "pointer",
                  padding: "18px 20px",
                  borderLeft: `4px solid ${src.accent}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 10,
                  transition: "transform 0.18s ease, box-shadow 0.18s ease",
                }}
              >
                <div>
                  {/* Top metadata pills */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span
                        className="tag"
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          background: `${src.accent}18`,
                          color: src.accent,
                          border: `1px solid ${src.accent}35`,
                        }}
                      >
                        {src.domain}
                      </span>
                      <span className="tag" style={{ fontSize: 10.5, background: "var(--bg2)", color: "var(--t2)" }}>
                        {catLabel}
                      </span>
                    </div>

                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 99,
                        background: isReviewed ? "rgba(15,110,86,0.12)" : "rgba(217,119,6,0.12)",
                        color: isReviewed ? "var(--teal)" : "#b45309",
                      }}
                    >
                      {isReviewed ? "ตรวจทานแล้ว" : "แปลเบื้องต้น AI"}
                    </span>
                  </div>

                  {/* Thai Title */}
                  <h2 style={{ fontSize: 15.5, fontWeight: 600, lineHeight: 1.45, color: "var(--text)", margin: "0 0 6px 0", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {item.thaiTitle || item.englishTitle}
                  </h2>

                  {/* Original English Title */}
                  {item.englishTitle && item.thaiTitle && (
                    <div style={{ fontSize: 12, color: "var(--t3)", lineHeight: 1.4, marginBottom: 8, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontStyle: "italic" }}>
                      {item.englishTitle}
                    </div>
                  )}

                  {/* Excerpt */}
                  {item.excerpt && (
                    <p style={{ fontSize: 12.5, lineHeight: 1.65, color: "var(--t2)", margin: 0, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {item.excerpt}
                    </p>
                  )}
                </div>

                {/* Footer */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 10, borderTop: ".5px solid var(--br2)", fontSize: 11.5, color: "var(--t3)" }}>
                  <span>
                    {src.shortLabel}
                    {dateStr ? ` · ${dateStr}` : ""}
                  </span>
                  <span style={{ color: "var(--teal)", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 4 }}>
                    {blockCount > 0 ? `${blockCount} ย่อหน้า · ` : ""}อ่าน 2 ภาษา →
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <PaginationBar currentPage={currentPage} totalPages={totalPages} onPageChange={(p) => updateFilters({ page: p })} />
    </div>
  )
}
