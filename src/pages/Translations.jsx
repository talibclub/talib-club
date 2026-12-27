import { useEffect, useMemo, useState } from "react"
import { collection, getDocs, orderBy, query } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCES, TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import PaginationBar from "../components/PaginationBar.jsx"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { clampPage } from "../utils/pagination.js"

const ITEMS_PER_PAGE = 12

const TOPIC_TABS = [
  { id: "all", label: "ทั้งหมด" },
  { id: "aqeedah", label: "อะกีดะฮ์ & เตาฮีด" },
  { id: "manhaj", label: "มันฮัจญ์ & คำชี้แจง" },
  { id: "hadith", label: "หะดีษ & อัลอัลบานี" },
  { id: "fiqh", label: "ฟิกฮ์ & ชะรีอะฮ์" },
]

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
  const catFilter = ctx?.cat || "all"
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
      search: patch.search !== undefined ? patch.search : search,
      page: requestedPage,
      ...patch,
    }
    if (patch.source !== undefined || patch.cat !== undefined || patch.search !== undefined) {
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
      if (catFilter !== "all" && String(item.category || "").toLowerCase() !== catFilter) return false
      if (!q) return true
      return (
        String(item.thaiTitle || "").toLowerCase().includes(q) ||
        String(item.englishTitle || "").toLowerCase().includes(q) ||
        String(item.excerpt || "").toLowerCase().includes(q) ||
        String(item.sourceDomain || "").toLowerCase().includes(q)
      )
    })
  }, [items, sourceFilter, catFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
  const currentPage = clampPage(requestedPage, totalPages)
  const pageItems = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

  const featuredSources = useMemo(() => {
    const withItems = TRANSLATION_SOURCES.filter((s) => sourceCounts[s.id] > 0)
    const defaults = TRANSLATION_SOURCES.filter((s) =>
      ["abuiyaad", "abukhadeejah", "spubs", "aqidah", "manhaj", "thealbaani", "madeenah"].includes(s.id)
    )
    const merged = [...withItems]
    for (const d of defaults) {
      if (!merged.some((x) => x.id === d.id)) merged.push(d)
    }
    return merged
  }, [sourceCounts])

  return (
    <div style={{ maxWidth: 1040, margin: "0 auto", paddingBottom: 90 }}>
      <SEOHead
        title="คลังบทความแปลสะลัฟ | Talib Club"
        description="คลังบทความวิชาการอิสลามแปลภาษาไทยแยกตามหมวดหมู่และแหล่งอ้างอิงสะลัฟ (Abu Iyaad, Abu Khadeejah, SPUBS และเครือข่าย)"
        canonical={`${BASE_URL}/translations`}
      />

      {/* Editorial Hero Banner */}
      <header
        style={{
          padding: "clamp(20px, 4vw, 28px)",
          borderRadius: 16,
          marginBottom: 22,
          background: "linear-gradient(135deg, var(--teal-bg) 0%, var(--card) 70%)",
          border: "1px solid var(--br)",
          borderTop: "4px solid var(--teal)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
          <button
            type="button"
            onClick={() => go("articles")}
            style={{ background: "none", border: "none", padding: 0, color: "var(--t2)", fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 }}
          >
            <i className="ti ti-arrow-left" /> บทความ Talib Club
          </button>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--teal)" }}>
            {items.length.toLocaleString()} บทความในคลัง
          </span>
        </div>

        <h1 style={{ fontSize: "clamp(22px, 4vw, 28px)", fontWeight: 700, margin: "0 0 6px 0", color: "var(--text)" }}>
          คลังบทความแปลสะลัฟ
        </h1>
        <p style={{ fontSize: 14, lineHeight: 1.65, color: "var(--t2)", margin: 0, maxWidth: 680 }}>
          จัดหมวดหมู่ตามหัวข้อวิชาการและแหล่งที่มา — รองรับการอ่านภาษาไทยล้วน เทียบ 2 ภาษา พร้อมเชิงอรรถและเอกสาร PDF อ้างอิง
        </p>
      </header>

      {/* Topic Category Tabs */}
      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6, marginBottom: 16 }}>
        {TOPIC_TABS.map((t) => {
          const active = catFilter === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => updateFilters({ cat: t.id })}
              style={{
                whiteSpace: "nowrap",
                border: active ? "1.5px solid var(--teal)" : "1px solid var(--br)",
                background: active ? "var(--teal)" : "var(--card)",
                color: active ? "#fff" : "var(--t2)",
                borderRadius: 99,
                padding: "7px 16px",
                fontSize: 13,
                fontWeight: active ? 600 : 500,
                cursor: "pointer",
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Source Directory Shelf (Horizontal scroll on mobile, clean grid on desktop) */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--t3)", marginBottom: 8 }}>
          เลือกตามเว็บไซต์ต้นฉบับ
        </div>
        <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
          <button
            type="button"
            onClick={() => updateFilters({ source: "all" })}
            style={{
              whiteSpace: "nowrap",
              padding: "8px 14px",
              borderRadius: 10,
              border: sourceFilter === "all" ? "1.5px solid var(--teal)" : "1px solid var(--br)",
              background: sourceFilter === "all" ? "var(--teal-bg)" : "var(--card)",
              color: sourceFilter === "all" ? "var(--teal)" : "var(--t2)",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ทุกแหล่ง ({items.length})
          </button>
          {featuredSources.map((s) => {
            const active = sourceFilter === s.id
            const cnt = sourceCounts[s.id] || 0
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => updateFilters({ source: s.id })}
                style={{
                  whiteSpace: "nowrap",
                  padding: "8px 14px",
                  borderRadius: 10,
                  border: active ? `1.5px solid ${s.accent}` : "1px solid var(--br)",
                  borderTop: `3px solid ${s.accent}`,
                  background: active ? "var(--bg2)" : "var(--card)",
                  color: "var(--text)",
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 500,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  opacity: cnt > 0 || active ? 1 : 0.65,
                }}
              >
                <span>{s.shortLabel}</span>
                <span style={{ fontSize: 11, color: "var(--t3)" }}>({cnt})</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Search Bar */}
      <div style={{ position: "relative", marginBottom: 22 }}>
        <i className="ti ti-search" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--t3)", fontSize: 16 }} />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            updateFilters({ search: e.target.value })
          }}
          placeholder="ค้นหาชื่อเรื่องไทย, ชื่อภาษาอังกฤษ, หรือหัวข้อที่สนใจ..."
          style={{
            width: "100%",
            padding: "11px 36px 11px 40px",
            borderRadius: 12,
            border: "1px solid var(--br)",
            background: "var(--card)",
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
            style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--t3)", fontSize: 14 }}
          >
            ✕
          </button>
        )}
      </div>

      {/* 2-Column Responsive Magazine Grid */}
      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="card" style={{ padding: 20, display: "grid", gap: 10 }}>
              <div className="skeleton-shimmer" style={{ height: 12, width: "35%", borderRadius: 4 }} />
              <div className="skeleton-shimmer" style={{ height: 20, width: "90%", borderRadius: 4 }} />
              <div className="skeleton-shimmer" style={{ height: 34, width: "100%", borderRadius: 4 }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="empty" style={{ padding: 40 }}>{error}</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: "48px 20px", textAlign: "center", color: "var(--t3)", fontSize: 14 }}>
          {items.length === 0
            ? "ยังไม่มีบทความที่เผยแพร่ในคลังนี้"
            : "ไม่พบบทความในหมวดหมู่หรือแหล่งที่มาที่เลือก"}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
          {pageItems.map((item) => {
            const src = TRANSLATION_SOURCE_MAP[item.sourceId] || detectSourceFromUrl(item.sourceUrl)
            const catLabel = CATEGORY_LABELS[String(item.category || "").toLowerCase()] || item.category || "วิชาการ"
            const dateStr = formatDateTh(item)
            const hasPdf = Array.isArray(item.pdfLinks) && item.pdfLinks.length > 0
            const hasAudio = Array.isArray(item.audioUrls) && item.audioUrls.length > 0

            return (
              <article
                key={item.id}
                className="card"
                onClick={() => go("translation", { ...item })}
                style={{
                  cursor: "pointer",
                  padding: "18px 20px",
                  borderTop: `3px solid ${src.accent}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 8, fontSize: 11.5 }}>
                    <span style={{ color: "var(--teal)", fontWeight: 600 }}>{src.domain}</span>
                    <span style={{ color: "var(--acc)", fontWeight: 500 }}>{catLabel}</span>
                  </div>

                  <h2 style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.45, color: "var(--text)", margin: "0 0 6px 0", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {item.thaiTitle || item.englishTitle}
                  </h2>

                  {item.englishTitle && item.thaiTitle && (
                    <div style={{ fontSize: 12.5, color: "var(--t3)", lineHeight: 1.45, marginBottom: 8, fontStyle: "italic", display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {item.englishTitle}
                    </div>
                  )}

                  {item.excerpt && (
                    <p style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--t2)", margin: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {item.excerpt}
                    </p>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 10, borderTop: "1px solid var(--br2)", fontSize: 11.5, color: "var(--t3)" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span>{dateStr || src.shortLabel}</span>
                    {hasPdf && <span style={{ color: "#dc2626", fontWeight: 600 }}>PDF</span>}
                    {hasAudio && <span style={{ color: "var(--acc)", fontWeight: 600 }}>เสียง</span>}
                  </span>
                  <span style={{ color: "var(--teal)", fontWeight: 600 }}>อ่านต่อ →</span>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <PaginationBar currentPage={currentPage} totalPages={totalPages} onPageChange={(p) => updateFilters({ page: p })} />
      </div>
    </div>
  )
}
