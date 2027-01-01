import { useState, useEffect, useMemo } from "react"
import { BOOKS, DEFAULT_TAXONOMY, normalizeBookTypes } from "../data/index.js"
import { useContentCollection, useTaxonomySettings } from "../lib/contentStore.js"
import toast from "react-hot-toast"
import { bumpContentMetric, logFileDownload, logExternalLinkClick } from "../utils/contentMetrics.js"
import { clampPage } from "../utils/pagination.js"
import PaginationBar from "../components/PaginationBar.jsx"
import ContentStatusBanner from "../components/ContentStatusBanner.jsx"
import ImageWithFallback from "../components/ImageWithFallback.jsx"
import SEOHead, { BASE_URL } from '../components/SEOHead.jsx'
import AppSelect from '../components/AppSelect.jsx'

// ฟังก์ชันเช็คประเภทหนังสือ/วารสารให้รองรับทั้งภาษาไทยและรหัสอังกฤษ
function isJournalType(type) {
  const t = String(type || "").toLowerCase().trim()
  return t.includes("journal") || t.includes("วารสาร") || t.includes("นิตยสาร") || t.includes("magazine")
}

function matchesBookType(itemType, filterType) {
  if (!filterType || filterType === "all") return true
  const it = String(itemType || "").toLowerCase().trim()
  const ft = String(filterType || "").toLowerCase().trim()
  if (it === ft) return true
  if (isJournalType(it) && isJournalType(ft)) return true
  if ((ft === "book" || ft === "หนังสือ") && (it === "book" || it === "หนังสือ")) return true
  if (ft === "pdf" && it === "pdf") return true
  if ((ft === "report" || ft === "รายงาน") && (it === "report" || it === "รายงาน")) return true
  return false
}

// ฟังก์ชันดึงรูปปก
function getDirectUrl(url) {
  if (!url) return ""
  const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)\//)
  if (match && match[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w800`
  }
  return url
}

// ฟังก์ชันแปลงลิงก์ดาวน์โหลด
function getDownloadUrl(url) {
  if (!url) return ""
  const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)\//)
  if (match && match[1]) {
    return `https://drive.google.com/uc?export=download&id=${match[1]}`
  }
  return url
}

const EXTERNAL_LIBRARY_SOURCES = new Set(["อัลมักตะบะฮ์ อัษรียะฮ์"])
const ALMAKTABAH_URL = "https://www.al-maktabah.site"

export default function Library({ go, authState, ctx }) {
  // Do not cap with `limit(200)`: soft-deleted tombstones sort ahead of active
  // books in Firestore __name__ order and would fill the entire 200-doc window.
  const booksQueryOptions = useMemo(() => ({ live: false }), [])
  const { items: rawBooks, loading, error, isUsingFallback } = useContentCollection("books", BOOKS, null, booksQueryOptions)
  const books = useMemo(
    () => rawBooks.filter(b => !EXTERNAL_LIBRARY_SOURCES.has(b.source)),
    [rawBooks]
  )
  const { taxonomy } = useTaxonomySettings(DEFAULT_TAXONOMY)

  const filter = ctx?.filter || "all"
  const categoryFilter = ctx?.cat || "all"
  const sourceFilter = ctx?.source || "all"
  const sortBy = ctx?.sortBy || (isJournalType(filter) ? "issue-desc" : "newest")
  const showAdvancedFilters = ctx?.showAdv === "true"
  const requestedPage = parseInt(ctx?.page, 10) || 1
  const ITEMS_PER_PAGE = 12

  const [search, setSearch] = useState(() => ctx?.search || "")

  useEffect(() => {
    setSearch(ctx?.search || "")
  }, [ctx?.search])

  const types = [{ id: "all", label: "ทั้งหมด" }, ...normalizeBookTypes(taxonomy.bookTypes)]

  const availableCategories = useMemo(() => {
    const cats = new Set(books.map(b => b.category).filter(Boolean))
    return ["all", ...Array.from(cats).sort()]
  }, [books])

  const availableSources = useMemo(() => {
    const sources = new Set(books.map(b => b.source).filter(Boolean))
    return ["all", ...Array.from(sources).sort()]
  }, [books])

  const updateFilters = (newParams) => {
    const updated = {
      filter,
      cat: categoryFilter,
      source: sourceFilter,
      sortBy,
      search: newParams.search !== undefined ? newParams.search : search,
      showAdv: showAdvancedFilters ? "true" : "false",
      page: requestedPage,
      ...newParams
    }
    if (newParams.filter !== undefined || newParams.cat !== undefined || newParams.source !== undefined || newParams.search !== undefined || newParams.showAdv !== undefined || newParams.sortBy !== undefined) {
      updated.page = 1
    }
    if (isJournalType(newParams.filter) && newParams.sortBy === undefined) {
      updated.sortBy = "issue-desc"
    } else if (newParams.filter !== undefined && !isJournalType(newParams.filter) && newParams.sortBy === undefined) {
      updated.sortBy = "newest"
    }
    go("library", updated, { replace: true, noScroll: true })
  }

  const handleDownloadClick = async (b) => {
    if (!b?.id) return
    try {
      await Promise.all([
        bumpContentMetric("books", b.id, "downloads"),
        logFileDownload({ id: b.id, title: b.title, type: "book", user: authState?.user }),
      ])
    } catch (err) {
      console.error("ไม่สามารถอัปเดตยอดดาวน์โหลดได้:", err)
    }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const result = books.filter(b => {
      const matchType = matchesBookType(b.type, filter)
      const matchCategory = categoryFilter === "all" || b.category === categoryFilter
      const matchSource = sourceFilter === "all" || b.source === sourceFilter
      const matchSearch =
        !q ||
        String(b.title || "").toLowerCase().includes(q) ||
        (b.desc && String(b.desc).toLowerCase().includes(q)) ||
        (b.author && String(b.author).toLowerCase().includes(q))
      return matchType && matchCategory && matchSource && matchSearch
    })

    return [...result].sort((a, b) => {
      if (isJournalType(filter)) {
        const issueA = Number(a.issueNumber) || 0
        const issueB = Number(b.issueNumber) || 0
        if (sortBy === "issue-asc") {
          return issueA - issueB
        } else {
          return issueB - issueA
        }
      }
      const normalizeYear = (yr) => {
        let y = Number(yr) || 0
        if (y > 2400) y -= 543
        return y
      }
      const yearA = normalizeYear(a.year)
      const yearB = normalizeYear(b.year)
      if (sortBy === "oldest") {
        if (yearA !== yearB) return yearA - yearB
        
        // If years are equal, try to sort by issueNumber if available
        const issueA = Number(a.issueNumber) || 0
        const issueB = Number(b.issueNumber) || 0
        if (issueA !== issueB && (issueA > 0 || issueB > 0)) {
          return issueA - issueB
        }
        
        // Fallback to creation time
        const timeA = a.createdAt?.seconds || 0
        const timeB = b.createdAt?.seconds || 0
        if (timeA !== timeB) return timeA - timeB
        
        return String(a.id || "").localeCompare(String(b.id || ""))
      } else {
        if (yearA !== yearB) return yearB - yearA
        
        // If years are equal, try to sort by issueNumber (descending) if available
        const issueA = Number(a.issueNumber) || 0
        const issueB = Number(b.issueNumber) || 0
        if (issueA !== issueB && (issueA > 0 || issueB > 0)) {
          return issueB - issueA
        }
        
        // Fallback to creation time (newest first)
        const timeA = a.createdAt?.seconds || 0
        const timeB = b.createdAt?.seconds || 0
        if (timeA !== timeB) return timeB - timeA
        
        return String(b.id || "").localeCompare(String(a.id || ""))
      }
    })
  }, [books, filter, categoryFilter, sourceFilter, search, sortBy])

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE) || 1)
  const currentPage = (loading && filtered.length === 0) ? requestedPage : clampPage(requestedPage, totalPages)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const currentItems = filtered.slice(startIndex, startIndex + ITEMS_PER_PAGE)

  useEffect(() => {
    if (!loading && totalPages > 0 && requestedPage !== currentPage) {
      updateFilters({ page: currentPage })
    }
  }, [currentPage, requestedPage, loading, totalPages])

  return (
    <div style={{ marginBottom: 28 }}>
      <SEOHead
        title="ห้องสมุดและตำราอิสลาม | Talib Club"
        description="ดาวน์โหลด PDF หนังสือ ตำรา และวารสารอิสลามวิชาการ ฟรี จาก Talib Club"
        canonical={`${BASE_URL}/library`}
      />
      <div className="library-header-row" style={{ marginBottom: loading ? 4 : 20 }}>
        <div>
          <h1 style={{ marginBottom: 6 }}>ห้องสมุด</h1>
          <p style={{ margin: 0 }}>หนังสือ วารสาร และสื่อดาวน์โหลดของ Talib Club</p>
        </div>
        <a
          href={ALMAKTABAH_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="library-partner-card"
          onClick={() => {
            logExternalLinkClick({
              id: "almaktabah",
              label: "อัลมักตะบะฮ์ อัษรียะฮ์",
              source: "library",
              user: authState?.user || null,
              displayNameOverride: authState?.profile?.displayName || "",
            })
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
            <span style={{ width: 30, height: 30, borderRadius: 9, background: "var(--teal-bg)", color: "var(--teal)", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <i className="ti ti-books" style={{ fontSize: 16 }} />
            </span>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              คลังเพิ่มเติม: <strong>อัลมักตะบะฮ์ อัษรียะฮ์</strong>
            </span>
          </span>
          <i className="ti ti-external-link" style={{ fontSize: 15, color: "var(--t3)", flexShrink: 0 }} />
        </a>
      </div>
      <ContentStatusBanner loading={loading} error={error} isUsingFallback={isUsingFallback} />

      {/* SEARCH + MAIN FILTER */}
      {/* ━━━ SEARCH & FILTER BAR ━━━ */}
      {(() => {
        const defaultSort = isJournalType(filter) ? "issue-desc" : "newest";
        const activeFilterCount = (filter !== "all" ? 1 : 0) + (categoryFilter !== "all" ? 1 : 0) + (sourceFilter !== "all" ? 1 : 0) + (sortBy !== defaultSort ? 1 : 0);
        return (
          <>
            <div style={{ display: "flex", gap: 8, marginBottom: showAdvancedFilters ? 12 : 24 }}>
              <div style={{ flex: 1, position: "relative" }}>
                <i className="ti ti-search" style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", color: "var(--t3)", fontSize: 16 }}></i>
                <input
                  value={search}
                  onChange={e => { setSearch(e.target.value); updateFilters({ search: e.target.value }) }}
                  placeholder="ค้นหาชื่อหนังสือ, ผู้เขียน, หรือเนื้อหา..."
                  style={{ width: "100%", borderRadius: 24, padding: "12px 38px 12px 42px", background: "var(--bg2)", border: "1px solid transparent", fontSize: 14, outline: "none", transition: "border 0.2s" }}
                  onFocus={(e) => e.target.style.border = "1px solid var(--teal)"}
                  onBlur={(e) => e.target.style.border = "1px solid transparent"}
                />
                {search && (
                  <button
                    type="button"
                    aria-label="ล้างคำค้นหา"
                    onClick={() => { setSearch(""); updateFilters({ search: "" }) }}
                    style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "var(--bg3)", border: "none", borderRadius: "50%", width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "var(--t2)" }}
                  >
                    <i className="ti ti-x" style={{ fontSize: 13 }}></i>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => updateFilters({ showAdv: !showAdvancedFilters ? "true" : "false" })}
                style={{ 
                  padding: "0 18px", 
                  borderRadius: 24, 
                  background: showAdvancedFilters || activeFilterCount > 0 ? "var(--teal)" : "var(--bg2)", 
                  color: showAdvancedFilters || activeFilterCount > 0 ? "#fff" : "var(--text)", 
                  border: "none",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  transition: "all 0.2s"
                }}
                title="ตัวกรองเพิ่มเติม"
              >
                <i className="ti ti-filter" style={{ fontSize: 18 }}></i>
                {activeFilterCount > 0 && <span style={{ fontSize: 11, fontWeight: 700 }}>{activeFilterCount}</span>}
              </button>
            </div>

            {/* ━━━ EXPANDABLE FILTERS ━━━ */}
            {showAdvancedFilters && (
              <div style={{ background: "var(--bg2)", padding: "16px", borderRadius: 16, marginBottom: 24, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, alignItems: "end" }}>
                <div style={{ display: "grid", gap: 6 }}>
                  <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>ประเภทสื่อ</span>
                  <AppSelect
                    value={filter}
                    onChange={val => updateFilters({ filter: val })}
                    ariaLabel="กรองประเภทสื่อ"
                    size="md"
                    radius={10}
                    fullWidth
                    options={types.map(t => ({ value: t.id, label: t.label }))}
                  />
                </div>

                <div style={{ display: "grid", gap: 6 }}>
                  <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>หมวดหมู่เนื้อหา</span>
                  <AppSelect
                    value={categoryFilter}
                    onChange={val => updateFilters({ cat: val })}
                    ariaLabel="กรองหมวดหมู่เนื้อหา"
                    size="md"
                    radius={10}
                    fullWidth
                    options={[
                      { value: "all", label: "ทุกหมวดหมู่" },
                      ...availableCategories.filter(c => c !== "all").map(c => ({ value: c, label: c })),
                    ]}
                  />
                </div>

                <div style={{ display: "grid", gap: 6 }}>
                  <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>แหล่งที่มา / สำนักพิมพ์</span>
                  <AppSelect
                    value={sourceFilter}
                    onChange={val => updateFilters({ source: val })}
                    ariaLabel="กรองสำนักพิมพ์"
                    size="md"
                    radius={10}
                    fullWidth
                    options={[
                      { value: "all", label: "ทุกสำนักพิมพ์" },
                      ...availableSources.filter(s => s !== "all").map(s => ({ value: s, label: s })),
                    ]}
                  />
                </div>

                <div style={{ display: "grid", gap: 6 }}>
                  <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>เรียงลำดับ</span>
                  <AppSelect
                    value={sortBy}
                    onChange={val => updateFilters({ sortBy: val })}
                    ariaLabel="เรียงลำดับหนังสือ"
                    icon="ti-arrows-sort"
                    size="md"
                    radius={10}
                    fullWidth
                    options={
                      isJournalType(filter)
                        ? [
                            { value: "issue-desc", label: "เล่มใหม่ล่าสุด → เก่า" },
                            { value: "issue-asc", label: "เล่มเก่าสุด → ใหม่" },
                          ]
                        : [
                            { value: "newest", label: "ปีที่พิมพ์ ใหม่ → เก่า" },
                            { value: "oldest", label: "ปีที่พิมพ์ เก่า → ใหม่" },
                          ]
                    }
                  />
                </div>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => updateFilters({ filter: "all", cat: "all", source: "all", sortBy: "newest" })}
                    style={{ height: 38, padding: "0 14px", fontSize: 12, borderRadius: 10 }}
                  >
                    <i className="ti ti-refresh" style={{ fontSize: 14 }}></i> ล้างตัวกรอง
                  </button>
                )}
              </div>
            )}
          </>
        );
      })()}

      {/* BOOKS GRID */}
      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: 16 }}>
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="card" style={{ padding: 16, display: "flex", gap: 16 }}>
              <div className="skeleton-shimmer" style={{ width: 90, height: 120, borderRadius: 6, flexShrink: 0 }}></div>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="skeleton-shimmer" style={{ height: 12, width: "30%", borderRadius: 4 }}></div>
                <div className="skeleton-shimmer" style={{ height: 16, width: "90%", borderRadius: 4 }}></div>
                <div className="skeleton-shimmer" style={{ height: 12, width: "60%", borderRadius: 4 }}></div>
                <div className="skeleton-shimmer" style={{ height: 12, width: "80%", borderRadius: 4, marginTop: 4 }}></div>
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty">ไม่พบรายการที่ตรงกับการค้นหา หรือตัวกรองที่เลือก</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: 16 }}>
          {currentItems.map(b => {
            const descText = b.desc || ""
            const urlRegex = /(https?:\/\/[^\s]+)/gi
            const match = descText.match(urlRegex)
            let cleanDesc = descText
            let onlineUrl = null

            if (match) {
              onlineUrl = match[0]
              cleanDesc = descText.replace(urlRegex, "")
              cleanDesc = cleanDesc.replace(/อ่านได้ที่\s*:\s*/gi, "")
              cleanDesc = cleanDesc.trim()
            }
            if (!cleanDesc) {
              cleanDesc = "คลิกเพื่อเปิดอ่านหนังสือออนไลน์หรือดาวน์โหลดเพื่อศึกษาเพิ่มเติม"
            }

            return (
              <div
                key={b.id}
                className="card"
                style={{ padding: 16, display: "flex", gap: 16, cursor: "pointer" }}
                onClick={() => {
                  if (!authState?.user) {
                    toast.error("กรุณาเข้าสู่ระบบก่อนดาวน์โหลดหรือดูหนังสือ")
                    go("auth", null, { from: `/library-detail?id=${b.id}` })
                    return
                  }
                  go("library-detail", b)
                }}
              >
                <div style={{ width: 90, flexShrink: 0 }}>
                  {b.coverUrl ? (
                    <ImageWithFallback src={getDirectUrl(b.coverUrl)} alt={b.title} fallbackEmoji="📚" style={{ width: "100%", borderRadius: 6, objectFit: "cover", aspectRatio: "3/4", border: ".5px solid var(--br2)", boxShadow: "0 4px 6px rgba(0,0,0,0.05)" }} />
                  ) : (
                    <div style={{ width: "100%", aspectRatio: "3/4", borderRadius: 6, background: "var(--acc2)", display: "flex", alignItems: "center", justifyContent: "center", border: ".5px solid var(--br2)" }}>
                      <i className={`ti ${isJournalType(b.type) ? "ti-news" : String(b.type).toLowerCase() === "pdf" ? "ti-file-text" : "ti-book"}`} style={{ fontSize: 24, color: "var(--acc)" }}></i>
                    </div>
                  )}
                </div>

                <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, flexWrap: "wrap", gap: 4 }}>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      <span className="tag tag-acc" style={{ fontSize: 10 }}>{b.type}</span>
                      {isJournalType(b.type) && b.issueNumber !== undefined && b.issueNumber !== "" && (
                        <span className="tag" style={{ fontSize: 10, background: "rgba(45, 190, 160, 0.15)", color: "var(--teal)" }}>เล่มที่ {b.issueNumber}</span>
                      )}
                      {b.category && <span className="tag" style={{ fontSize: 10, background: "var(--bg2)", color: "var(--t2)" }}>{b.category}</span>}
                    </div>
                    {b.isNew && <span className="tag tag-new" style={{ fontSize: 10 }}>ใหม่</span>}
                  </div>

                  <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text)", lineHeight: 1.4, marginBottom: 4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {b.title}
                  </div>

                  {b.author && (
                    <div style={{ fontSize: 11, color: "var(--teal)", marginBottom: 6, fontWeight: 400 }}>
                      <i className="ti ti-pencil" style={{ marginRight: 4 }}></i>{b.author}
                    </div>
                  )}

                  <p style={{ fontSize: 11, lineHeight: 1.6, marginBottom: 8, color: "var(--t2)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {cleanDesc}
                  </p>

                  <div style={{ marginTop: "auto", display: "flex", gap: 8 }}>
                    {!authState?.user ? (
                      <button
                        className="btn btn-outline"
                        onClick={(e) => {
                          e.stopPropagation()
                          toast.error("กรุณาเข้าสู่ระบบก่อนดาวน์โหลดหรือดูหนังสือ")
                          go("auth", null, { from: `/library-detail?id=${b.id}` })
                        }}
                        style={{
                          width: "100%",
                          fontSize: 11,
                          padding: "6px 0",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                          borderColor: "var(--br)",
                          color: "var(--t2)",
                          cursor: "pointer"
                        }}
                      >
                        <i className="ti ti-lock" style={{ fontSize: 12 }}></i>
                        เข้าสู่ระบบเพื่อดาวน์โหลด
                      </button>
                    ) : (
                      <>
                        <a
                          className="btn btn-teal"
                          href={getDownloadUrl(b.fileUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDownloadClick(b)
                          }}
                          style={{ flex: 1, fontSize: 11, padding: "6px 0", textDecoration: "none", textAlign: "center", pointerEvents: b.fileUrl ? "auto" : "none", opacity: b.fileUrl ? 1 : 0.55 }}
                        >
                          <i className="ti ti-download" style={{ marginRight: 4, fontSize: 12 }}></i>โหลด
                        </a>
                        <a
                          className="btn btn-outline"
                          href={onlineUrl || b.fileUrl || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.stopPropagation()
                          }}
                          style={{ fontSize: 11, padding: "6px 10px", textDecoration: "none", pointerEvents: (onlineUrl || b.fileUrl) ? "auto" : "none", opacity: (onlineUrl || b.fileUrl) ? 1 : 0.55, display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          <i className={`ti ${onlineUrl ? "ti-book-open" : "ti-eye"}`} style={{ fontSize: 12 }}></i>
                          {onlineUrl && <span style={{ fontSize: 11 }}>อ่านออนไลน์</span>}
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* PAGINATION CONTROLS */}
      <PaginationBar currentPage={currentPage} totalPages={totalPages} onPageChange={p => updateFilters({ page: p })} />

      {/* DONATE */}
      <div className="card" style={{ marginTop: 36, padding: "24px 20px", borderRadius: 20, textAlign: "center", border: "0.5px solid var(--br)" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text)", marginBottom: 6 }}>ต้องการบริจาคหนังสือหรือวารสาร?</div>
        <p style={{ fontSize: 12.5, color: "var(--t2)", marginBottom: 16 }}>ติดต่อทีม Talib Club เพื่อนำเนื้อหาของท่านมาเผยแพร่</p>
        <a
          href="https://www.facebook.com/TalibPublisher"
          target="_blank"
          rel="noreferrer"
          className="btn btn-teal"
          style={{
            fontSize: 13,
            borderRadius: 999,
            height: 38,
            padding: "0 24px",
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <i className="ti ti-message-circle" style={{ fontSize: 15 }} />
          ติดต่อเรา
        </a>
      </div>
    </div>
  )
}
