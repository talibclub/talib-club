import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ARTICLES, BOOKS, MEDIA, SCHOLARS } from "../data/index.js"
import { useContentCollection } from "../lib/contentStore.js"
import { logSearchEvent } from "../utils/visitAnalytics.js"

const QUICK_PAGES = [
  { id: "page-articles", type: "page", target: "articles", title: "บทความวิชาการ", subtitle: "อ่านบทความและซีรีส์ความรู้", icon: "ti-file-text", color: "var(--teal)" },
  { id: "page-library", type: "page", target: "library", title: "ห้องสมุดออนไลน์", subtitle: "ดาวน์โหลดหนังสือ PDF และวารสาร", icon: "ti-books", color: "var(--teal)" },
  { id: "page-media", type: "page", target: "media", title: "คลังมีเดียและบรรยาย", subtitle: "คลิปวิดีโอ YouTube และพอดแคสต์", icon: "ti-player-play", color: "#e05555" },
  { id: "page-scholars", type: "page", target: "scholars", title: "ทำเนียบนักวิชาการ", subtitle: "ประวัติและลำดับเวลานักวิชาการอิสลาม", icon: "ti-users", color: "var(--amber)" },
  { id: "page-quran", type: "page", target: "quran", title: "อัลกุรอานพร้อมคำแปลไทย", subtitle: "อ่าน ฟังเสียง ตัฟซีร และบันทึกอายะฮ์", icon: "ti-book-2", color: "var(--teal)" },
  { id: "page-duas", type: "page", target: "duas", title: "คลังดุอาอ์ & อัซการ์ศอเฮียะฮ์", subtitle: "บทดุอาอ์จากซุนนะฮ์ ตรวจสอบจาก Shamela พร้อมตัวนับ", icon: "ti-moon-stars", color: "var(--teal)" },
  { id: "page-reader", type: "page", target: "reader", title: "ห้องอ่าน & สมุดโน้ต", subtitle: "ชั้นหนังสือส่วนตัวและจดบันทึก Pro Notebook", icon: "ti-notebook", color: "var(--teal)" },
  { id: "page-books", type: "page", target: "books", title: "แคมเปญแจกหนังสือ", subtitle: "ลงทะเบียนรับหนังสือและตำรา", icon: "ti-gift", color: "var(--teal)" },
  { id: "page-openhouse", type: "page", target: "openhouse", title: "แหล่งเรียนรู้ (Open House)", subtitle: "แผนที่และข้อมูลสถาบันศึกษาอิสลาม", icon: "ti-map", color: "var(--teal)" },
  { id: "page-donate", type: "page", target: "donate", title: "ร่วมสนับสนุน Talib Club", subtitle: "สมทบทุนเผยแพร่ความรู้อิสลาม", icon: "ti-heart", color: "#e05555" },
]

export default function GlobalSearchModal({ open, onClose, go }) {
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <GlobalSearchContent onClose={onClose} go={go} />,
    document.body
  )
}

function GlobalSearchContent({ onClose, go }) {
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const [filterTab, setFilterTab] = useState("all")
  const inputRef = useRef(null)

  const queryOptions = useMemo(() => ({ live: false }), [])
  const { items: articles, loading: loadingArticles } = useContentCollection("articles", ARTICLES, null, queryOptions)
  const { items: books, loading: loadingBooks } = useContentCollection("books", BOOKS, null, queryOptions)
  const { items: media, loading: loadingMedia } = useContentCollection("media", MEDIA, null, queryOptions)
  const { items: scholars } = useContentCollection("scholars", SCHOLARS, null, queryOptions)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const q = query.trim().toLowerCase()

  const results = useMemo(() => {
    if (!q) {
      return QUICK_PAGES
    }

    const list = []

    if (filterTab === "all" || filterTab === "articles") {
      const matchedArticles = (articles || [])
        .filter(a => !a.deleted && (
          String(a.title || "").toLowerCase().includes(q) ||
          String(a.author || "").toLowerCase().includes(q) ||
          String(a.category || "").toLowerCase().includes(q) ||
          String(a.excerpt || a.summary || "").toLowerCase().includes(q) ||
          (Array.isArray(a.tags) && a.tags.some(t => String(t).toLowerCase().includes(q)))
        ))
        .slice(0, filterTab === "all" ? 5 : 15)
        .map(a => ({
          id: `art-${a.id}`,
          type: "article",
          badge: "บทความ",
          title: a.title,
          subtitle: [a.category, a.author].filter(Boolean).join(" · "),
          icon: "ti-file-text",
          color: "var(--teal)",
          data: a,
        }))
      list.push(...matchedArticles)
    }

    if (filterTab === "all" || filterTab === "books") {
      const matchedBooks = (books || [])
        .filter(b => !b.deleted && (
          String(b.title || "").toLowerCase().includes(q) ||
          String(b.author || "").toLowerCase().includes(q) ||
          String(b.category || "").toLowerCase().includes(q) ||
          String(b.source || "").toLowerCase().includes(q)
        ))
        .slice(0, filterTab === "all" ? 4 : 15)
        .map(b => ({
          id: `book-${b.id}`,
          type: "book",
          badge: b.type || "หนังสือ",
          title: b.title,
          subtitle: [b.author, b.category, b.year].filter(Boolean).join(" · "),
          icon: "ti-book",
          color: "var(--amber)",
          data: b,
        }))
      list.push(...matchedBooks)
    }

    if (filterTab === "all" || filterTab === "media") {
      const matchedMedia = (media || [])
        .filter(m => !m.deleted && (
          String(m.title || "").toLowerCase().includes(q) ||
          String(m.series || "").toLowerCase().includes(q) ||
          String(m.channel || "").toLowerCase().includes(q)
        ))
        .slice(0, filterTab === "all" ? 4 : 15)
        .map(m => ({
          id: `media-${m.id}`,
          type: "media",
          badge: m.type === "spotify" ? "Spotify" : m.type === "youtube" ? "YouTube" : "มีเดีย",
          title: m.title,
          subtitle: [m.series || m.channel, m.duration].filter(Boolean).join(" · "),
          icon: m.type === "spotify" ? "ti-brand-spotify" : "ti-brand-youtube",
          color: m.type === "spotify" ? "#1ed760" : "#e05555",
          data: m,
        }))
      list.push(...matchedMedia)
    }

    if (filterTab === "all" || filterTab === "scholars") {
      const matchedScholars = (scholars || [])
        .filter(s => !s.deleted && (
          String(s.name || s.nameTh || "").toLowerCase().includes(q) ||
          String(s.nameAr || "").toLowerCase().includes(q) ||
          String(s.nameEn || "").toLowerCase().includes(q) ||
          String(s.era || "").toLowerCase().includes(q)
        ))
        .slice(0, filterTab === "all" ? 4 : 15)
        .map(s => ({
          id: `scholar-${s.id}`,
          type: "scholar",
          badge: "นักวิชาการ",
          title: s.name || s.nameTh || s.nameEn,
          subtitle: [s.nameAr, s.era].filter(Boolean).join(" · "),
          icon: "ti-user-star",
          color: "var(--teal)",
          data: s,
        }))
      list.push(...matchedScholars)
    }

    if (filterTab === "all") {
      const matchedPages = QUICK_PAGES.filter(p =>
        p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
      )
      list.push(...matchedPages)
    }

    return list
  }, [q, filterTab, articles, books, media, scholars])

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, results.length - 1))

  const handleSelect = (item) => {
    if (!item) return
    if (query.trim().length >= 2) {
      logSearchEvent(query.trim())
    }
    onClose()
    if (item.type === "page") {
      go(item.target)
    } else if (item.type === "article") {
      go("article", item.data)
    } else if (item.type === "book") {
      go("library-detail", item.data)
    } else if (item.type === "media") {
      go("media-detail", item.data)
    } else if (item.type === "scholar") {
      go("scholars", { search: item.title })
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault()
      onClose()
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveIndex(prev => (results.length ? (prev + 1) % results.length : 0))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex(prev => (results.length ? (prev - 1 + results.length) % results.length : 0))
    } else if (e.key === "Enter" && results[safeActiveIndex]) {
      e.preventDefault()
      handleSelect(results[safeActiveIndex])
    }
  }

  const isLoading = (loadingArticles || loadingBooks || loadingMedia) && q.length > 0

  return (
    <div
      className="gsearch-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="ค้นหาทั้งเว็บไซต์"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="gsearch-modal" onKeyDown={handleKeyDown}>
        <div className="gsearch-handle" aria-hidden="true" />
        <div className="gsearch-input-wrap">
          <i className="ti ti-search" style={{ fontSize: 18, color: "var(--teal)", flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            className="gsearch-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="ค้นหาบทความ หนังสือ มีเดีย นักวิชาการ หรือเมนู..."
            aria-label="พิมพ์คำค้นหา"
          />
          {query && (
            <button
              type="button"
              className="gsearch-clear"
              onClick={() => { setQuery(""); setActiveIndex(0); inputRef.current?.focus() }}
              aria-label="ล้างคำค้นหา"
            >
              <i className="ti ti-x" style={{ fontSize: 14 }} />
            </button>
          )}
          <button
            type="button"
            className="gsearch-close"
            onClick={onClose}
            aria-label="ปิดหน้าต่างค้นหา"
          >
            <span className="gsearch-esc">ESC</span>
            <i className="ti ti-x gsearch-close-icon" />
          </button>
        </div>

        {q && (
          <div className="gsearch-tabs" role="tablist">
            {[
              { id: "all", label: "ทั้งหมด" },
              { id: "articles", label: "บทความ" },
              { id: "books", label: "ห้องสมุด" },
              { id: "media", label: "มีเดีย" },
              { id: "scholars", label: "นักวิชาการ" },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterTab === tab.id}
                className={`gsearch-tab ${filterTab === tab.id ? "active" : ""}`}
                onClick={() => { setFilterTab(tab.id); setActiveIndex(0) }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <div className="gsearch-results">
          <div className="gsearch-section-label">
            {q ? `ผลลัพธ์สำหรับ "${query.trim()}" (${results.length})` : "ทางลัดและหมวดหมู่หลัก"}
          </div>

          {isLoading && results.length === 0 ? (
            <div className="gsearch-empty">
              <i className="ti ti-loader-2 spin" style={{ fontSize: 22, color: "var(--teal)" }} />
              <span>กำลังค้นหาในคลังความรู้...</span>
            </div>
          ) : results.length === 0 ? (
            <div className="gsearch-empty">
              <i className="ti ti-search-off" style={{ fontSize: 28, opacity: 0.4 }} />
              <span>ไม่พบเนื้อหาที่ตรงกับ &ldquo;{query.trim()}&rdquo;</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => { onClose(); go("articles", { search: query.trim() }) }}
              >
                ค้นหาในหน้าบทความแทน →
              </button>
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`gsearch-item ${idx === safeActiveIndex ? "active" : ""}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelect(item)}
              >
                <div className="gsearch-item-icon" style={{ color: item.color }}>
                  <i className={`ti ${item.icon}`} style={{ fontSize: 17 }} />
                </div>
                <div className="gsearch-item-body">
                  <div className="gsearch-item-title">{item.title}</div>
                  {item.subtitle && <div className="gsearch-item-sub">{item.subtitle}</div>}
                </div>
                {item.badge && <span className="gsearch-item-badge">{item.badge}</span>}
                <i className="ti ti-chevron-right gsearch-item-arrow" />
              </button>
            ))
          )}
        </div>

        <div className="gsearch-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> เลื่อนดู</span>
          <span><kbd>Enter</kbd> เปิด</span>
          <span><kbd>Esc</kbd> ปิด</span>
        </div>
      </div>
    </div>
  )
}
