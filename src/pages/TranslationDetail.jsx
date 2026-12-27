import { useEffect, useMemo, useState } from "react"
import { doc, getDoc } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import toast from "react-hot-toast"

/**
 * Splits paragraphs into main body blocks and structured Footnotes (matching Abu Iyaad style).
 */
function splitBodyAndFootnotes(paragraphs = []) {
  const body = []
  const footnotes = []
  let inFootnotesSection = false

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i]
    const tag = String(p.tag || "p").toLowerCase()
    const en = String(p.english || "").trim()
    const th = String(p.thai || "").trim()

    if (tag === "footnote") {
      const m = (th || en).match(/^(\d+)\.\s*([\s\S]*)$/)
      const num = m ? Number(m[1]) : footnotes.length + 1
      footnotes.push({ num, id: p.id ?? i, english: en, thai: th || en })
      continue
    }

    if (tag.startsWith("h") && /^(footnotes|เชิงอรรถ)$/i.test(en) || /^(footnotes|เชิงอรรถ)$/i.test(th)) {
      inFootnotesSection = true
      continue
    }

    if (inFootnotesSection) {
      const m = (th || en).match(/^(\d+)\.\s*([\s\S]*)$/)
      if (m) {
        footnotes.push({ num: Number(m[1]), id: p.id ?? i, english: en, thai: th || en })
        continue
      }
    }

    body.push(p)
  }

  return { body, footnotes }
}

export default function TranslationDetail({ item, go }) {
  const [data, setData] = useState(item || null)
  const [loading, setLoading] = useState(!item?.paragraphs)
  const [mode, setMode] = useState("thai") // "thai" | "bilingual"
  const [fontSize, setFontSize] = useState(16)
  const [activeFootnote, setActiveFootnote] = useState(null) // { blockKey, num }

  const targetId = item?.id || (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null)

  useEffect(() => {
    if (item?.paragraphs && item.paragraphs.length > 0) {
      setData(item)
      setLoading(false)
      return
    }
    if (!targetId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    getDoc(doc(db, "content_translations", targetId))
      .then((snap) => {
        if (!active) return
        if (snap.exists() && !snap.data()?.deleted) {
          setData({ id: snap.id, ...snap.data() })
        } else {
          setData(null)
        }
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        console.error("Failed to load translation detail:", err)
        setLoading(false)
      })
    return () => { active = false }
  }, [targetId, item])

  const { body, footnotes } = useMemo(
    () => splitBodyAndFootnotes(Array.isArray(data?.paragraphs) ? data.paragraphs : []),
    [data]
  )

  const footnoteMap = useMemo(() => {
    const map = new Map()
    for (const fn of footnotes) map.set(fn.num, fn)
    return map
  }, [footnotes])

  if (loading) {
    return (
      <div className="empty" style={{ padding: 60 }}>
        <i className="ti ti-loader-2 spin" style={{ fontSize: 28, color: "var(--teal)" }} />
        <p style={{ marginTop: 12 }}>กำลังโหลดบทความแปล...</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="empty" style={{ padding: 60 }}>
        <p>ไม่พบบทความแปลที่ต้องการ</p>
        <button className="btn btn-teal" style={{ marginTop: 12 }} onClick={() => go("translations")}>
          กลับไปยังคลังบทความแปล
        </button>
      </div>
    )
  }

  const src = TRANSLATION_SOURCE_MAP[data.sourceId] || detectSourceFromUrl(data.sourceUrl)
  const isReviewed = data.reviewStatus === "reviewed"
  const pdfLinks = Array.isArray(data.pdfLinks) ? data.pdfLinks : []
  const audioUrls = Array.isArray(data.audioUrls) ? data.audioUrls : []

  const handleShare = async () => {
    const shareUrl = `${BASE_URL}/translation?id=${encodeURIComponent(data.id)}`
    try {
      if (navigator.share) {
        await navigator.share({ title: data.thaiTitle || data.englishTitle, url: shareUrl })
      } else {
        await navigator.clipboard.writeText(shareUrl)
        toast.success("คัดลอกลิงก์บทความแปลแล้ว")
      }
    } catch {
      // user cancelled
    }
  }

  // Renders inline [1], [2] footnote pills + Abu Iyaad's signature "01", "02" numbered circles
  const renderRichThaiText = (text, blockKey) => {
    const str = String(text || "")
    const numMatch = str.match(/^(\d{2})\s+([\s\S]+)$/)
    const leadBadge = numMatch ? numMatch[1] : null
    const restText = numMatch ? numMatch[2] : str

    const parts = restText.split(/(\[\d+\])/g)
    const nodes = parts.map((part, idx) => {
      const m = part.match(/^\[(\d+)\]$/)
      if (!m) return <span key={idx}>{part}</span>
      const num = Number(m[1])
      const hasFn = footnoteMap.has(num)
      const isOpen = activeFootnote?.blockKey === blockKey && activeFootnote?.num === num
      return (
        <sup key={idx} style={{ margin: "0 2px" }}>
          <button
            type="button"
            onClick={() => {
              if (!hasFn) return
              setActiveFootnote(isOpen ? null : { blockKey, num })
            }}
            title={hasFn ? `ดูเชิงอรรถ [${num}]` : undefined}
            style={{
              border: "1px solid var(--teal)",
              borderRadius: 4,
              padding: "1px 6px",
              fontSize: "0.74em",
              fontWeight: 700,
              cursor: hasFn ? "pointer" : "default",
              background: isOpen ? "var(--teal)" : "var(--teal-bg)",
              color: isOpen ? "#fff" : "var(--teal)",
              verticalAlign: "super",
            }}
          >
            [{num}]
          </button>
        </sup>
      )
    })

    return (
      <>
        {leadBadge && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 26,
              height: 26,
              borderRadius: "50%",
              background: src.accent,
              color: "#fff",
              fontSize: 12,
              fontWeight: 700,
              marginRight: 10,
              verticalAlign: "middle",
            }}
          >
            {leadBadge}
          </span>
        )}
        {nodes}
      </>
    )
  }

  const renderInlineFootnotePopover = (blockKey) => {
    if (!activeFootnote || activeFootnote.blockKey !== blockKey) return null
    const fn = footnoteMap.get(activeFootnote.num)
    if (!fn) return null
    return (
      <div
        className="no-print"
        style={{
          marginTop: 8,
          padding: "10px 14px",
          borderRadius: 10,
          background: "var(--bg2)",
          border: "1px solid var(--teal)",
          borderLeft: "3px solid var(--teal)",
          fontSize: 13,
          lineHeight: 1.65,
          color: "var(--text)",
          display: "flex",
          justifyContent: "space-between",
          gap: 10,
          alignItems: "flex-start",
        }}
      >
        <div>
          <strong style={{ color: "var(--teal)", marginRight: 6 }}>เชิงอรรถ [{fn.num}]:</strong>
          {fn.thai.replace(/^\d+\.\s*/, "")}
        </div>
        <button
          type="button"
          onClick={() => setActiveFootnote(null)}
          aria-label="ปิดเชิงอรรถ"
          style={{ border: "none", background: "transparent", color: "var(--t3)", cursor: "pointer", fontSize: 15, padding: 2 }}
        >
          ✕
        </button>
      </div>
    )
  }

  return (
    <div className="translation-detail-page" style={{ maxWidth: mode === "bilingual" ? 1040 : 800, margin: "0 auto", paddingBottom: 96, transition: "max-width 0.2s ease" }}>
      <SEOHead
        title={`${data.thaiTitle || data.englishTitle} | คลังบทความแปล Talib Club`}
        description={data.excerpt || data.englishTitle}
        canonical={`${BASE_URL}/translation?id=${encodeURIComponent(data.id)}`}
      />

      {/* Abu Iyaad Clean Academic Print / Save-as-PDF Stylesheet */}
      <style>{`
        @media print {
          nav, footer, .no-print, .mobile-bottom-nav, .scroll-top-fab { display: none !important; }
          body, #root, main { background: #fff !important; color: #111 !important; margin: 0 !important; padding: 0 !important; }
          .translation-detail-page { max-width: 100% !important; margin: 0 !important; }
          .card { border: none !important; box-shadow: none !important; background: #fff !important; padding: 0 !important; }
          a { color: #111 !important; text-decoration: none !important; }
        }
      `}</style>

      {/* Top Back & Abu Iyaad-style Action Toolbar */}
      <div className="no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
        <button className="btn btn-outline" onClick={() => go("translations")} style={{ fontSize: 13 }}>
          <i className="ti ti-arrow-left" style={{ marginRight: 5 }} /> คลังบทความแปล
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <div style={{ display: "inline-flex", background: "var(--bg2)", padding: 3, borderRadius: 99, border: ".5px solid var(--br)" }}>
            <button
              type="button"
              onClick={() => setMode("thai")}
              style={{
                border: "none",
                borderRadius: 99,
                padding: "5px 12px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                background: mode === "thai" ? "var(--teal)" : "transparent",
                color: mode === "thai" ? "#fff" : "var(--t2)",
              }}
            >
              ภาษาไทยล้วน
            </button>
            <button
              type="button"
              onClick={() => setMode("bilingual")}
              style={{
                border: "none",
                borderRadius: 99,
                padding: "5px 12px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                background: mode === "bilingual" ? "var(--teal)" : "transparent",
                color: mode === "bilingual" ? "#fff" : "var(--t2)",
              }}
            >
              เทียบ 2 ภาษา
            </button>
          </div>

          <button type="button" className="btn btn-outline" onClick={() => setFontSize((s) => Math.max(13, s - 1))} style={{ padding: "5px 9px", fontSize: 12 }}>A-</button>
          <button type="button" className="btn btn-outline" onClick={() => setFontSize((s) => Math.min(22, s + 1))} style={{ padding: "5px 9px", fontSize: 12 }}>A+</button>
          <button type="button" className="btn btn-outline" onClick={() => window.print()} style={{ padding: "5px 11px", fontSize: 12 }}>
            <i className="ti ti-printer" style={{ marginRight: 4 }} /> พิมพ์ / PDF
          </button>
          <button type="button" className="btn btn-outline" onClick={handleShare} style={{ padding: "5px 11px", fontSize: 12 }}>
            <i className="ti ti-share" style={{ marginRight: 4 }} /> แชร์
          </button>
        </div>
      </div>

      {/* Editorial Header (Abu Iyaad Academic Style) */}
      <header
        className="card"
        style={{
          padding: "clamp(20px, 4vw, 32px)",
          borderTop: `4px solid ${src.accent}`,
          marginBottom: 18,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <span
            className="tag"
            style={{
              fontSize: 11,
              fontWeight: 600,
              background: "var(--teal-bg)",
              color: "var(--teal)",
              border: "1px solid var(--teal)",
            }}
          >
            {src.label}
          </span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: 99,
              background: isReviewed ? "rgba(15,110,86,0.12)" : "rgba(217,119,6,0.12)",
              color: isReviewed ? "var(--teal)" : "#b45309",
            }}
          >
            {isReviewed ? "✓ ตรวจทานโดยทีมวิชาการแล้ว" : "แปลเบื้องต้นโดย AI"}
          </span>
        </div>

        <h1 style={{ fontSize: "clamp(22px, 3.2vw, 30px)", lineHeight: 1.38, margin: "0 0 10px 0", color: "var(--text)" }}>
          {data.thaiTitle || data.englishTitle}
        </h1>

        {data.englishTitle && (
          <div style={{ fontSize: 14.5, color: "var(--t2)", lineHeight: 1.5, marginBottom: 14, fontStyle: "italic" }}>
            {data.englishTitle}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, paddingTop: 14, borderTop: ".5px solid var(--br2)", fontSize: 12.5, color: "var(--t3)" }}>
          <div>
            ผู้เขียน/แหล่งที่มา: <strong style={{ color: "var(--t2)" }}>{src.author}</strong>
            {data.translator ? ` · ผู้ตรวจทาน: ${data.translator}` : ""}
          </div>
          {data.sourceUrl && (
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--teal)", textDecoration: "none", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              อ่านต้นฉบับภาษาอังกฤษ ({src.domain}) <i className="ti ti-external-link" />
            </a>
          )}
        </div>
      </header>

      {/* Embedded Original Audio Player(s) if present */}
      {audioUrls.length > 0 && (
        <div
          className="card no-print"
          style={{
            padding: "14px 18px",
            marginBottom: 18,
            display: "grid",
            gap: 8,
            borderLeft: `4px solid ${src.accent}`,
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--teal)", display: "flex", alignItems: "center", gap: 6 }}>
            <i className="ti ti-headphones" /> บันทึกเสียงจากต้นฉบับ ({audioUrls.length} ไฟล์)
          </div>
          {audioUrls.map((au, i) => (
            <audio key={i} controls preload="none" src={au} style={{ width: "100%", maxWidth: 520, height: 38 }} />
          ))}
        </div>
      )}

      {/* Article Body */}
      <article className="card" style={{ padding: "clamp(20px, 4vw, 36px)" }}>
        {mode === "thai" ? (
          <div style={{ display: "grid", gap: 16, fontSize, lineHeight: 1.9, color: "var(--text)" }}>
            {body.map((p, idx) => {
              const blockKey = `b-${p.id ?? idx}`
              const tag = String(p.tag || "p").toLowerCase()
              const text = p.thai || p.english || ""
              if (tag === "h1" || tag === "h2") {
                return (
                  <div key={blockKey}>
                    <h2 style={{ fontSize: fontSize + 5, fontWeight: 700, color: "var(--teal)", margin: "14px 0 4px", lineHeight: 1.4 }}>
                      {renderRichThaiText(text, blockKey)}
                    </h2>
                    {renderInlineFootnotePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "h3" || tag === "h4" || tag === "h5") {
                return (
                  <div key={blockKey}>
                    <h3 style={{ fontSize: fontSize + 2, fontWeight: 600, color: "var(--text)", margin: "10px 0 2px", lineHeight: 1.45 }}>
                      {renderRichThaiText(text, blockKey)}
                    </h3>
                    {renderInlineFootnotePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "blockquote") {
                return (
                  <div key={blockKey}>
                    <blockquote
                      style={{
                        margin: "6px 0",
                        padding: "14px 18px",
                        borderLeft: "4px solid var(--teal)",
                        background: "var(--bg2)",
                        borderRadius: "0 12px 12px 0",
                        color: "var(--t2)",
                      }}
                    >
                      {renderRichThaiText(text, blockKey)}
                    </blockquote>
                    {renderInlineFootnotePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "li") {
                return (
                  <div key={blockKey}>
                    <div style={{ paddingLeft: 18, position: "relative" }}>
                      <span style={{ position: "absolute", left: 4, color: "var(--teal)", fontWeight: 700 }}>•</span>
                      {renderRichThaiText(text, blockKey)}
                    </div>
                    {renderInlineFootnotePopover(blockKey)}
                  </div>
                )
              }
              return (
                <div key={blockKey}>
                  <p style={{ margin: 0 }}>{renderRichThaiText(text, blockKey)}</p>
                  {renderInlineFootnotePopover(blockKey)}
                </div>
              )
            })}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 18 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, paddingBottom: 10, borderBottom: "1px solid var(--br2)", fontSize: 12.5, fontWeight: 600, color: "var(--t3)" }}>
              <div>ต้นฉบับภาษาอังกฤษ ({src.domain})</div>
              <div>คำแปลภาษาไทย (Talib Club)</div>
            </div>
            {body.map((p, idx) => {
              const blockKey = `bi-${p.id ?? idx}`
              const isHeading = String(p.tag || "").toLowerCase().startsWith("h")
              return (
                <div key={blockKey} style={{ paddingBottom: 16, borderBottom: ".5px solid var(--br2)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
                    <div style={{ fontSize: Math.max(13, fontSize - 2), lineHeight: 1.75, color: "var(--t2)", fontWeight: isHeading ? 600 : 400 }}>
                      {p.english}
                    </div>
                    <div style={{ fontSize, lineHeight: 1.85, color: "var(--text)", fontWeight: isHeading ? 700 : 400 }}>
                      {renderRichThaiText(p.thai || p.english, blockKey)}
                    </div>
                  </div>
                  {renderInlineFootnotePopover(blockKey)}
                </div>
              )
            })}
          </div>
        )}

        {/* Abu Iyaad-style Attached PDF Cards */}
        {pdfLinks.length > 0 && (
          <section style={{ marginTop: 28, paddingTop: 20, borderTop: "1px solid var(--br2)" }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", margin: "0 0 12px 0", display: "flex", alignItems: "center", gap: 6 }}>
              <i className="ti ti-file-type-pdf" style={{ color: "#dc2626", fontSize: 18 }} />
              เอกสาร PDF อ้างอิงจากต้นฉบับ ({pdfLinks.length} ไฟล์)
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 10 }}>
              {pdfLinks.map((pdf, i) => (
                <a
                  key={i}
                  href={pdf.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: 12,
                    border: "1px solid var(--br)",
                    background: "var(--bg2)",
                    textDecoration: "none",
                    color: "var(--text)",
                  }}
                >
                  <span style={{ width: 36, height: 36, borderRadius: 8, background: "rgba(220,38,38,0.12)", color: "#dc2626", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <i className="ti ti-file-text" style={{ fontSize: 18 }} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {pdf.title}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--teal)", marginTop: 2 }}>เปิดไฟล์ PDF ↗</div>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Abu Iyaad-style Footnotes Section */}
        {footnotes.length > 0 && (
          <section style={{ marginTop: 32, paddingTop: 20, borderTop: "1.5px solid var(--br)" }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--teal)", margin: "0 0 12px 0" }}>
              เชิงอรรถ (Footnotes)
            </h3>
            <div style={{ display: "grid", gap: 10 }}>
              {footnotes.map((fn) => (
                <div
                  key={fn.num}
                  id={`footnote-${fn.num}`}
                  style={{
                    fontSize: 13,
                    lineHeight: 1.7,
                    color: "var(--t2)",
                    padding: "8px 12px",
                    borderRadius: 8,
                    background: activeFootnote?.num === fn.num ? "var(--teal-bg)" : "transparent",
                  }}
                >
                  <strong style={{ color: "var(--teal)", marginRight: 6 }}>[{fn.num}]</strong>
                  {fn.thai.replace(/^\d+\.\s*/, "")}
                </div>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  )
}
