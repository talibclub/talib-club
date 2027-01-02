import { useState, useMemo } from "react"
import { ARTICLES, BOOKS, MEDIA, SITE } from "../data/index.js"
import { AUTHENTIC_DUAS, getDailyAuthenticDua } from "../data/duas.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { useContentCollection, useSiteSettings, useCollectionCount } from "../lib/contentStore.js"
import ImageWithFallback from "../components/ImageWithFallback.jsx"
import DuaIcon from "../components/DuaIcon.jsx"
import ArticleCard from "../components/ArticleCard.jsx"
import HomeReadingShortcuts from "../components/HomeReadingShortcuts.jsx"
import { detailPath } from "../utils/slug.js"
import { isPlainLeftClick } from "../utils/linkNavigation.js"

const SEARCH_SHORTCUT_LABEL =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent || "")
    ? "⌘K"
    : "Ctrl+K"

const FEATURE_TILES = [
  {
    id: "quran",
    title: "อัลกุรอาน",
    desc: "อ่านพร้อมคำแปลไทย ฟังเสียง ตัฟซีร และคั่นอายะฮ์",
    icon: "ti-book-2",
    badge: "อ่าน & ฟัง",
  },
  {
    id: "reader",
    title: "ห้องอ่าน & สมุดโน้ต",
    desc: "ชั้นหนังสือ PDF ส่วนตัว พร้อม Pro Notebook และระบบ Streak",
    icon: "ti-notebook",
    badge: "Study Room",
  },
  {
    id: "books",
    title: "แจกหนังสือฟรี",
    desc: "ลงทะเบียนรับหนังสือและตำราวิชาการจากโครงการของคลับ",
    icon: "ti-gift",
    badge: "แคมเปญ",
  },
  {
    id: "openhouse",
    title: "แหล่งเรียนรู้",
    desc: "แผนที่และข้อมูลสถาบันการศึกษาอิสลามทั่วประเทศ",
    icon: "ti-map",
    badge: "Open House",
  },
]

function getCreatedMs(item) {
  if (!item) return 0
  const val = item.createdAt || item.date
  if (!val) return 0
  if (typeof val === "number") return val
  if (typeof val?.toMillis === "function") return val.toMillis()
  if (typeof val?.seconds === "number") return val.seconds * 1000
  const parsed = Date.parse(String(val))
  return Number.isNaN(parsed) ? 0 : parsed
}

const EXTERNAL_LIBRARY_SOURCES = new Set(["อัลมักตะบะฮ์ อัษรียะฮ์"])

export default function Home({ go, authState, readingSessions = [], onOpenSearch }) {
  const articleQueryOptions = useMemo(() => ({ live: false, limit: 8, orderByField: "date", orderDirection: "desc" }), [])
  const bookQueryOptions = useMemo(() => ({ live: false }), [])
  const mediaQueryOptions = useMemo(() => ({ live: false, limit: 8, orderByField: "date", orderDirection: "desc" }), [])

  const { items: articles, loading: loadingArticles } = useContentCollection("articles", ARTICLES, null, articleQueryOptions)
  const { items: books, loading: loadingBooks } = useContentCollection("books", BOOKS, null, bookQueryOptions)
  const { items: media, loading: loadingMedia } = useContentCollection("media", MEDIA, null, mediaQueryOptions)
  const { count: scholarCount } = useCollectionCount("scholars")
  const { count: articleCount } = useCollectionCount("articles")
  const { count: mediaCount } = useCollectionCount("media")
  const { site } = useSiteSettings(SITE)

  // Count only Talib Club's own published books/journals (exclude bulk-imported external catalog)
  const talibBookCount = useMemo(() => {
    return (books || []).filter(b => {
      if (b.deleted) return false
      const src = String(b.source || "").trim()
      return !EXTERNAL_LIBRARY_SOURCES.has(src)
    }).length
  }, [books])

  const recentArticles = useMemo(() => (articles || []).filter(a => !a.deleted).slice(0, 5), [articles])
  const featuredArticle = recentArticles[0] || null
  const secondaryArticles = recentArticles.slice(1, 5)

  const newBooks = useMemo(() => {
    const normalizeYr = (yr) => {
      let y = Number(yr) || 0
      if (y > 2400) y -= 543
      return y
    }
    return [...(books || [])]
      .filter(b => !b.deleted && !EXTERNAL_LIBRARY_SOURCES.has(String(b.source || "").trim()))
      .sort((a, b) => {
        const tDiff = getCreatedMs(b) - getCreatedMs(a)
        if (tDiff !== 0) return tDiff
        const yDiff = normalizeYr(b.year) - normalizeYr(a.year)
        if (yDiff !== 0) return yDiff
        return (Number(b.issueNumber) || 0) - (Number(a.issueNumber) || 0)
      })
      .slice(0, 4)
  }, [books])

  const recentMedia = useMemo(() => {
    return [...(media || [])]
      .filter(m => !m.deleted)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || getCreatedMs(b) - getCreatedMs(a))
      .slice(0, 4)
  }, [media])

  const [duaIndex, setDuaIndex] = useState(() => {
    const daily = getDailyAuthenticDua()
    const idx = AUTHENTIC_DUAS.findIndex(d => d.id === daily.id)
    return idx >= 0 ? idx : 0
  })

  const displayDua = AUTHENTIC_DUAS[duaIndex] || AUTHENTIC_DUAS[0]

  const nextDua = () => {
    setDuaIndex(prev => (prev + 1) % AUTHENTIC_DUAS.length)
  }

  if (!site) return null

  const uid = authState?.user?.uid

  return (
    <div className="home-page">
      <SEOHead
        title="Talib Club | แหล่งศึกษาอิสลามแนวทางสะลัฟ"
        description="คลังความรู้อิสลามวิชาการ สำหรับมุสลิมและผู้สนใจทุกท่าน รวมบทความ หนังสือ สื่อการเรียนรู้ และทำเนียบนักวิชาการ"
        canonical={`${BASE_URL}/`}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "Talib Club",
            "alternateName": "طالب كلوب",
            "url": BASE_URL,
            "inLanguage": "th",
            "potentialAction": {
              "@type": "SearchAction",
              "target": { "@type": "EntryPoint", "urlTemplate": `${BASE_URL}/articles?search={search_term_string}` },
              "query-input": "required name=search_term_string"
            }
          },
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            "name": "Talib Club",
            "url": BASE_URL,
            "logo": `${BASE_URL}/logo.png`,
            "description": "คลังความรู้อิสลามวิชาการ สำหรับมุสลิมและผู้สนใจทุกท่าน",
            "sameAs": [
              site?.social?.facebook,
              site?.social?.youtube,
              site?.social?.instagram,
              site?.social?.tiktok,
            ].filter(Boolean)
          }
        ]}
      />

      {/* HERO */}
      <header className="home-hero">
        <div className="home-hero-main">
          <div className="badge badge-acc" style={{ marginBottom: 16 }}>
            <span style={{ width: 6, height: 6, background: "var(--teal)", borderRadius: "50%", display: "inline-block" }} />
            {site.location} · {site.tagline}
          </div>
          <h1 className="home-hero-title">
            ศึกษาอิสลาม<br />
            <span className="tc-gradient-text">อย่างจริงจัง</span>
          </h1>
          <p className="home-hero-desc">{site.desc}</p>

          {onOpenSearch && (
            <button
              type="button"
              className="home-search-trigger"
              onClick={onOpenSearch}
              aria-label="ค้นหาบทความ หนังสือ มีเดีย หรือนักวิชาการ"
            >
              <i className="ti ti-search" style={{ color: "var(--teal)", fontSize: 17 }} />
              <span className="home-search-placeholder">ค้นหาบทความ หนังสือ มีเดีย หรือนักวิชาการ...</span>
              <kbd className="home-search-kbd">{SEARCH_SHORTCUT_LABEL}</kbd>
            </button>
          )}

          <div className="hero-actions">
            <button className="btn btn-teal" onClick={() => go("articles")}>
              <i className="ti ti-book" style={{ fontSize: 15 }} />เริ่มอ่านบทความ
            </button>
            <button className="btn btn-outline" onClick={() => go("library")}>
              <i className="ti ti-books" style={{ fontSize: 15 }} />ห้องสมุด
            </button>
            <button className="btn btn-outline" onClick={() => go("quran")}>
              <i className="ti ti-book-2" style={{ fontSize: 15 }} />อัลกุรอาน
            </button>
          </div>
        </div>

        {/* DAILY AUTHENTIC PROPHETIC DUA CARD */}
        <aside className="home-dua-card" aria-label="บทดุอาอ์ศอเฮียะฮ์ประจำวัน">
          <div className="home-dua-header">
            <span className="home-dua-label">
              <DuaIcon size={18} style={{ color: "var(--teal)" }} />
              ดุอาอ์ศอเฮียะฮ์ประจำวัน
            </span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                onClick={nextDua}
                title="เปลี่ยนบทดุอาอ์"
                style={{ background: "var(--bg2)", border: "none", borderRadius: 99, padding: "4px 10px", fontSize: 11, color: "var(--t2)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
              >
                <i className="ti ti-refresh" style={{ fontSize: 12 }} /> เปลี่ยนบท
              </button>
              <button
                type="button"
                className="sec-link"
                onClick={() => go("duas")}
              >
                คลังดุอาอ์ →
              </button>
            </div>
          </div>
          <div key={displayDua.id} className="tc-dua-swap">
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--teal)", marginBottom: 8 }}>{displayDua.title}</div>
            <div className="ayah-ar home-dua-ar">{displayDua.ar}</div>
            <p className="home-dua-th">{displayDua.th}</p>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
              <div className="home-dua-ref">{displayDua.source} · {displayDua.grade}</div>
              {displayDua.shamelaUrl && (
                <a
                  href={displayDua.shamelaUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: 11, color: "var(--teal)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 3 }}
                >
                  Shamela <i className="ti ti-external-link" style={{ fontSize: 12 }} />
                </a>
              )}
            </div>
          </div>
        </aside>
      </header>

      {/* MEMBER READING SHORTCUTS */}
      {uid && (
        <HomeReadingShortcuts uid={uid} go={go} readingSessions={readingSessions} />
      )}

      {/* STATS STRIP */}
      <section className="home-stats-grid" aria-label="สถิติคลังความรู้">
        {[
          { n: articleCount, l: "บทความวิชาการ", icon: "ti-file-text", target: "articles" },
          { n: loadingBooks && talibBookCount === 0 ? "…" : talibBookCount, l: "หนังสือ & วารสาร", icon: "ti-books", target: "library" },
          { n: mediaCount, l: "คลังมีเดีย", icon: "ti-player-play", target: "media" },
          { n: scholarCount, l: "ทำเนียบบุคคล", icon: "ti-users", target: "scholars" },
        ].map((s, i) => (
          <button
            key={i}
            type="button"
            className="card home-stat-card"
            onClick={() => go(s.target)}
          >
            <span className="home-stat-icon">
              <i className={`ti ${s.icon}`} />
            </span>
            <div className="home-stat-body">
              <div className="home-stat-num">{s.n}</div>
              <div className="home-stat-label">{s.l}</div>
            </div>
          </button>
        ))}
      </section>

      {/* FEATURED + RECENT ARTICLES */}
      <section className="home-section">
        <div className="sec-hd">
          <div>
            <span className="sec-title">บทความล่าสุด</span>
          </div>
          <button className="sec-link" onClick={() => go("articles")}>ดูบทความทั้งหมด →</button>
        </div>

        {loadingArticles ? (
          <div className="grid-art">
            {[1, 2, 3].map(i => (
              <div key={i} className="card" style={{ padding: 16, height: 280, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div className="skeleton-shimmer" style={{ width: "100%", height: 140, borderRadius: 8 }} />
                <div style={{ flex: 1, marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div className="skeleton-shimmer" style={{ height: 14, width: "40%", borderRadius: 4 }} />
                  <div className="skeleton-shimmer" style={{ height: 18, width: "90%", borderRadius: 4 }} />
                  <div className="skeleton-shimmer" style={{ height: 14, width: "70%", borderRadius: 4 }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {featuredArticle && (
              <a
                href={detailPath("article", featuredArticle.id, featuredArticle.title)}
                className="card home-featured-card"
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return
                  e.preventDefault()
                  go("article", featuredArticle)
                }}
              >
                <div className="home-featured-media">
                  {featuredArticle.coverUrl ? (
                    <ImageWithFallback
                      src={featuredArticle.coverUrl}
                      alt={featuredArticle.title}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <div className="home-featured-placeholder">
                      <span>{featuredArticle.coverEmoji || "📖"}</span>
                    </div>
                  )}
                </div>
                <div className="home-featured-body">
                  <div className="home-featured-tags">
                    <span className="badge badge-teal">บทความเด่นล่าสุด</span>
                    {featuredArticle.category && <span className="tag tag-teal">{featuredArticle.category}</span>}
                    {featuredArticle.type === "series" && featuredArticle.part && (
                      <span className="tag tag-acc">ตอนที่ {featuredArticle.part}</span>
                    )}
                  </div>
                  <h2 className="home-featured-title">{featuredArticle.title}</h2>
                  {featuredArticle.excerpt && (
                    <p className="home-featured-excerpt">{featuredArticle.excerpt}</p>
                  )}
                  <div className="home-featured-meta">
                    <span>{featuredArticle.author || "Talib Club"}{featuredArticle.date ? ` · ${featuredArticle.date}` : ""}</span>
                    <span className="home-featured-cta">อ่านบทความ →</span>
                  </div>
                </div>
              </a>
            )}

            {secondaryArticles.length > 0 && (
              <div className="grid-art home-secondary-grid" style={{ marginTop: 16 }}>
                {secondaryArticles.map(a => (
                  <ArticleCard
                    key={a.id}
                    article={a}
                    onClick={(art) => go("article", art)}
                    coverHeight={150}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* PLATFORM FEATURES SHOWCASE */}
      <section className="home-section">
        <div className="sec-hd">
          <span className="sec-title">เครื่องมือและพื้นที่การเรียนรู้</span>
        </div>
        <div className="home-features-grid">
          {FEATURE_TILES.map(tile => (
            <button
              key={tile.id}
              type="button"
              className="card home-feature-tile"
              onClick={() => go(tile.id)}
            >
              <div className="home-feature-top">
                <span className="home-feature-icon">
                  <i className={`ti ${tile.icon}`} />
                </span>
                <span className="home-feature-badge">{tile.badge}</span>
              </div>
              <div className="home-feature-title">{tile.title}</div>
              <div className="home-feature-desc">{tile.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {/* MEDIA + LIBRARY */}
      <section className="grid2 home-section">
        {/* Media */}
        <div>
          <div className="sec-hd">
            <span className="sec-title">มีเดียล่าสุด</span>
            <button className="sec-link" onClick={() => go("media")}>ดูทั้งหมด →</button>
          </div>
          {loadingMedia ? (
            <div className="flex-col">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="card" style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="skeleton-shimmer" style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0 }} />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="skeleton-shimmer" style={{ height: 12, width: "70%", borderRadius: 4 }} />
                    <div className="skeleton-shimmer" style={{ height: 10, width: "40%", borderRadius: 4 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : recentMedia.length === 0 ? (
            <div className="card" style={{ padding: "24px 16px", textAlign: "center", color: "var(--t3)", fontSize: 12 }}>
              <i className="ti ti-player-play" style={{ fontSize: 24, display: "block", marginBottom: 8, opacity: 0.4 }} />
              <div>ยังไม่มีมีเดีย</div>
              <button className="sec-link" style={{ marginTop: 6, fontSize: 11 }} onClick={() => go("media")}>ดูหน้ามีเดีย →</button>
            </div>
          ) : (
            <div className="flex-col">
              {recentMedia.map(m => (
                <div
                  key={m.id}
                  className="card home-list-card"
                  onClick={() => go("media-detail", m)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go("media-detail", m) } }}
                >
                  <div className="home-list-icon-circle">
                    <i
                      className={`ti ${
                        m.type === "youtube" ? "ti-brand-youtube" :
                        m.type === "spotify" ? "ti-brand-spotify" : "ti-video"
                      }`}
                      style={{
                        fontSize: 16,
                        color: m.type === "youtube" ? "#ff4444" : m.type === "spotify" ? "#1ed760" : "var(--teal)"
                      }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="home-list-title">{m.title}</div>
                    <div className="home-list-sub">
                      {m.series || m.channel}{m.duration ? ` · ${m.duration}` : ""}
                    </div>
                  </div>
                  <i className="ti ti-chevron-right home-list-chevron" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Library */}
        <div>
          <div className="sec-hd">
            <span className="sec-title">ห้องสมุดล่าสุด</span>
            <button className="sec-link" onClick={() => go("library")}>ดูทั้งหมด →</button>
          </div>
          {loadingBooks ? (
            <div className="flex-col">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="card" style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="skeleton-shimmer" style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0 }} />
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="skeleton-shimmer" style={{ height: 12, width: "60%", borderRadius: 4 }} />
                    <div className="skeleton-shimmer" style={{ height: 10, width: "30%", borderRadius: 4 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-col">
              {newBooks.map(b => (
                <div
                  key={b.id}
                  className="card home-list-card"
                  onClick={() => go("library-detail", b)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go("library-detail", b) } }}
                >
                  <div className="home-list-icon-square">
                    <i
                      className={`ti ${b.type === "วารสาร" ? "ti-news" : b.type === "PDF" ? "ti-file-text" : "ti-book"}`}
                      style={{ fontSize: 17, color: "var(--teal)" }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="home-list-title">{b.title}</div>
                    <div className="home-list-sub">
                      {[b.type, b.year, b.category].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {b.isNew && <span className="tag tag-new" style={{ flexShrink: 0 }}>ใหม่</span>}
                  <i className="ti ti-chevron-right home-list-chevron" />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* DONATE */}
      <section className="home-donate-card">
        <div>
          <div className="home-donate-title">
            <i className="ti ti-heart" style={{ color: "var(--teal)", fontSize: 18 }} />
            ร่วมสนับสนุน Talib Club
          </div>
          <p className="home-donate-desc">
            เงินบริจาคของท่านช่วยผลิตบทความวิชาการ แปลตำรา และเผยแพร่ความรู้อิสลามในภาษาไทยอย่างต่อเนื่อง
          </p>
        </div>
        <button onClick={() => go("donate")} className="btn btn-teal">
          <i className="ti ti-heart-handshake" style={{ fontSize: 16 }} />
          ร่วมสมทบทุน
        </button>
      </section>
    </div>
  )
}
