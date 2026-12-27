import { useEffect, useMemo, useState } from "react"
import { doc, getDoc } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import toast from "react-hot-toast"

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

    if ((tag.startsWith("h") && /^(footnotes|เชิงอรรถ)$/i.test(en)) || /^(footnotes|เชิงอรรถ)$/i.test(th)) {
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
  const [fontSize, setFontSize] = useState(17)
  const [activeFootnote, setActiveFootnote] = useState(null)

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
      <div style={{ maxWidth: 680, margin: "48px auto", textAlign: "center", color: "var(--t3)" }}>
        <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)" }} />
        <p style={{ marginTop: 10, fontSize: 14 }}>กำลังโหลดบทความ...</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div style={{ maxWidth: 680, margin: "48px auto", textAlign: "center", color: "var(--t3)" }}>
        <p>ไม่พบบทความที่ต้องการ</p>
        <button className="btn btn-outline" style={{ marginTop: 12 }} onClick={() => go("translations")}>
          กลับไปยังคลังบทความแปล
        </button>
      </div>
    )
  }

  const src = TRANSLATION_SOURCE_MAP[data.sourceId] || detectSourceFromUrl(data.sourceUrl)
  const pdfLinks = Array.isArray(data.pdfLinks) ? data.pdfLinks : []
  const audioUrls = Array.isArray(data.audioUrls) ? data.audioUrls : []

  const handleShare = async () => {
    const shareUrl = `${BASE_URL}/translation?id=${encodeURIComponent(data.id)}`
    try {
      if (navigator.share) {
        await navigator.share({ title: data.thaiTitle || data.englishTitle, url: shareUrl })
      } else {
        await navigator.clipboard.writeText(shareUrl)
        toast.success("คัดลอกลิงก์แล้ว")
      }
    } catch {
      // cancelled
    }
  }

  const renderInlineText = (text, blockKey) => {
    const str = String(text || "")
    const numMatch = str.match(/^(\d{2})\s+([\s\S]+)$/)
    const leadNum = numMatch ? numMatch[1] : null
    const restText = numMatch ? numMatch[2] : str

    const parts = restText.split(/(\[\d+\])/g)
    const nodes = parts.map((part, idx) => {
      const m = part.match(/^\[(\d+)\]$/)
      if (!m) return <span key={idx}>{part}</span>
      const num = Number(m[1])
      const hasFn = footnoteMap.has(num)
      const isOpen = activeFootnote?.blockKey === blockKey && activeFootnote?.num === num
      return (
        <sup key={idx} style={{ marginLeft: 2, marginRight: 2 }}>
          <button
            type="button"
            onClick={() => {
              if (!hasFn) return
              setActiveFootnote(isOpen ? null : { blockKey, num })
            }}
            style={{
              border: "none",
              background: isOpen ? "var(--teal)" : "transparent",
              color: isOpen ? "#fff" : "var(--teal)",
              borderRadius: 3,
              padding: "0 4px",
              fontSize: "0.75em",
              fontWeight: 600,
              cursor: hasFn ? "pointer" : "default",
              textDecoration: hasFn && !isOpen ? "underline" : "none",
              textUnderlineOffset: 2,
            }}
          >
            [{num}]
          </button>
        </sup>
      )
    })

    return (
      <>
        {leadNum && (
          <span style={{ color: "var(--teal)", fontWeight: 700, marginRight: 8, fontVariantNumeric: "tabular-nums" }}>
            {leadNum}.
          </span>
        )}
        {nodes}
      </>
    )
  }

  const renderInlinePopover = (blockKey) => {
    if (!activeFootnote || activeFootnote.blockKey !== blockKey) return null
    const fn = footnoteMap.get(activeFootnote.num)
    if (!fn) return null
    return (
      <div
        className="no-print"
        style={{
          marginTop: 10,
          marginBottom: 4,
          padding: "12px 16px",
          borderLeft: "2px solid var(--teal)",
          background: "var(--bg2)",
          fontSize: 13.5,
          lineHeight: 1.7,
          color: "var(--t2)",
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div>
          <strong style={{ color: "var(--teal)", marginRight: 6 }}>[{fn.num}]</strong>
          {fn.thai.replace(/^\d+\.\s*/, "")}
        </div>
        <button
          type="button"
          onClick={() => setActiveFootnote(null)}
          aria-label="ปิดเชิงอรรถ"
          style={{ border: "none", background: "none", color: "var(--t3)", cursor: "pointer", fontSize: 14, flexShrink: 0 }}
        >
          ✕
        </button>
      </div>
    )
  }

  return (
    <div
      className="translation-editorial-reader"
      style={{
        maxWidth: mode === "bilingual" ? 980 : 680,
        margin: "0 auto",
        padding: "4px 4px 104px",
        transition: "max-width 0.2s ease",
      }}
    >
      <SEOHead
        title={`${data.thaiTitle || data.englishTitle} | คลังบทความแปล Talib Club`}
        description={data.excerpt || data.englishTitle}
        canonical={`${BASE_URL}/translation?id=${encodeURIComponent(data.id)}`}
      />

      <style>{`
        @media print {
          nav, footer, .no-print, .mobile-bottom-nav, .scroll-top-fab { display: none !important; }
          body, #root, main { background: #fff !important; color: #111 !important; margin: 0 !important; padding: 0 !important; }
          .translation-editorial-reader { max-width: 100% !important; padding: 0 !important; }
        }
      `}</style>

      {/* Quiet 1-Line Top Controls */}
      <div
        className="no-print"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
          paddingBottom: 16,
          marginBottom: 24,
          borderBottom: "1px solid var(--br2)",
          fontSize: 13,
        }}
      >
        <button
          type="button"
          onClick={() => go("translations")}
          style={{ background: "none", border: "none", padding: 0, color: "var(--t2)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13 }}
        >
          <i className="ti ti-arrow-left" /> คลังบทความแปล
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", color: "var(--t2)" }}>
          <button
            type="button"
            onClick={() => setMode(mode === "thai" ? "bilingual" : "thai")}
            style={{ background: "none", border: "none", padding: 0, color: "var(--teal)", fontWeight: 600, cursor: "pointer", fontSize: 13 }}
          >
            {mode === "thai" ? "เทียบ 2 ภาษา" : "อ่านภาษาไทยล้วน"}
          </button>
          <span style={{ color: "var(--br)" }}>|</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <button type="button" onClick={() => setFontSize((s) => Math.max(14, s - 1))} style={{ background: "none", border: "none", padding: "2px 4px", color: "var(--t2)", cursor: "pointer", fontSize: 12.5 }}>A-</button>
            <button type="button" onClick={() => setFontSize((s) => Math.min(23, s + 1))} style={{ background: "none", border: "none", padding: "2px 4px", color: "var(--t2)", cursor: "pointer", fontSize: 13.5 }}>A+</button>
          </span>
          <span style={{ color: "var(--br)" }}>|</span>
          <button type="button" onClick={() => window.print()} style={{ background: "none", border: "none", padding: 0, color: "var(--t2)", cursor: "pointer", fontSize: 13 }}>
            พิมพ์ / PDF
          </button>
          <button type="button" onClick={handleShare} style={{ background: "none", border: "none", padding: 0, color: "var(--t2)", cursor: "pointer", fontSize: 13 }}>
            แชร์
          </button>
        </div>
      </div>

      {/* Clean Editorial Title Block (No Card Borders, No Pill Soup) */}
      <header style={{ marginBottom: 32 }}>
        <div style={{ fontSize: 12.5, color: "var(--teal)", fontWeight: 500, marginBottom: 10, letterSpacing: "0.01em" }}>
          {src.domain}
          {data.sourceUrl && (
            <>
              <span style={{ color: "var(--t3)", margin: "0 8px" }}>·</span>
              <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--t3)", textDecoration: "underline", textUnderlineOffset: 3 }}>
                ต้นฉบับภาษาอังกฤษ ↗
              </a>
            </>
          )}
        </div>

        <h1 style={{ fontSize: "clamp(23px, 4.8vw, 32px)", fontWeight: 700, lineHeight: 1.38, letterSpacing: "-0.01em", color: "var(--text)", margin: "0 0 12px 0" }}>
          {data.thaiTitle || data.englishTitle}
        </h1>

        {data.englishTitle && (
          <div style={{ fontSize: 15, lineHeight: 1.55, color: "var(--t3)", marginBottom: 16 }}>
            {data.englishTitle}
          </div>
        )}

        <div style={{ fontSize: 13, color: "var(--t3)", paddingTop: 14, borderTop: "1px solid var(--br2)" }}>
          {src.author}
          {data.translator ? ` · ตรวจทานโดย ${data.translator}` : ""}
        </div>
      </header>

      {/* Optional Original Audio (Slim inline bar only when present) */}
      {audioUrls.length > 0 && (
        <div className="no-print" style={{ marginBottom: 28, padding: "12px 0", borderTop: "1px solid var(--br2)", borderBottom: "1px solid var(--br2)", display: "grid", gap: 8 }}>
          <div style={{ fontSize: 12.5, color: "var(--t3)" }}>บันทึกเสียงจากต้นฉบับ</div>
          {audioUrls.map((au, i) => (
            <audio key={i} controls preload="none" src={au} style={{ width: "100%", height: 38 }} />
          ))}
        </div>
      )}

      {/* Long-Form Reading Body (Directly on page — breathable, comfortable on mobile) */}
      <article style={{ fontSize, lineHeight: 1.98, color: "var(--text)" }}>
        {mode === "thai" ? (
          <div style={{ display: "grid", gap: 22 }}>
            {body.map((p, idx) => {
              const blockKey = `b-${p.id ?? idx}`
              const tag = String(p.tag || "p").toLowerCase()
              const text = p.thai || p.english || ""
              if (tag === "h1" || tag === "h2") {
                return (
                  <div key={blockKey} style={{ marginTop: 14 }}>
                    <h2 style={{ fontSize: fontSize + 5, fontWeight: 700, color: "var(--text)", margin: 0, lineHeight: 1.42 }}>
                      {renderInlineText(text, blockKey)}
                    </h2>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "h3" || tag === "h4" || tag === "h5") {
                return (
                  <div key={blockKey} style={{ marginTop: 10 }}>
                    <h3 style={{ fontSize: fontSize + 2, fontWeight: 600, color: "var(--teal)", margin: 0, lineHeight: 1.48 }}>
                      {renderInlineText(text, blockKey)}
                    </h3>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "blockquote") {
                return (
                  <div key={blockKey}>
                    <blockquote
                      style={{
                        margin: "4px 0",
                        padding: "4px 0 4px 18px",
                        borderLeft: "2.5px solid var(--teal)",
                        color: "var(--t2)",
                        fontSize: Math.max(15, fontSize - 0.5),
                        lineHeight: 1.9,
                      }}
                    >
                      {renderInlineText(text, blockKey)}
                    </blockquote>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "li") {
                return (
                  <div key={blockKey}>
                    <div style={{ paddingLeft: 20, position: "relative" }}>
                      <span style={{ position: "absolute", left: 4, color: "var(--t3)" }}>•</span>
                      {renderInlineText(text, blockKey)}
                    </div>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              return (
                <div key={blockKey}>
                  <p style={{ margin: 0 }}>{renderInlineText(text, blockKey)}</p>
                  {renderInlinePopover(blockKey)}
                </div>
              )
            })}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 22 }}>
            {body.map((p, idx) => {
              const blockKey = `bi-${p.id ?? idx}`
              const isHeading = String(p.tag || "").toLowerCase().startsWith("h")
              return (
                <div key={blockKey} style={{ paddingBottom: 20, borderBottom: "1px solid var(--br2)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24 }}>
                    <div style={{ fontSize: Math.max(13.5, fontSize - 2), lineHeight: 1.8, color: "var(--t2)", fontWeight: isHeading ? 600 : 400 }}>
                      {p.english}
                    </div>
                    <div style={{ fontSize, lineHeight: 1.92, color: "var(--text)", fontWeight: isHeading ? 700 : 400 }}>
                      {renderInlineText(p.thai || p.english, blockKey)}
                    </div>
                  </div>
                  {renderInlinePopover(blockKey)}
                </div>
              )
            })}
          </div>
        )}

        {/* Quiet PDF Reference Links (Only when present) */}
        {pdfLinks.length > 0 && (
          <section style={{ marginTop: 40, paddingTop: 22, borderTop: "1px solid var(--br2)" }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: "var(--text)", margin: "0 0 12px 0" }}>
              เอกสาร PDF อ้างอิง ({pdfLinks.length} ไฟล์)
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
              {pdfLinks.map((pdf, i) => (
                <li key={i}>
                  <a
                    href={pdf.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: 14, color: "var(--teal)", textDecoration: "underline", textUnderlineOffset: 3, display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <i className="ti ti-file-type-pdf" style={{ fontSize: 16 }} />
                    {pdf.title} #{i + 1} ↗
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Clean Academic Footnotes Section */}
        {footnotes.length > 0 && (
          <section style={{ marginTop: 40, paddingTop: 22, borderTop: "1px solid var(--br)" }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: "var(--text)", margin: "0 0 14px 0" }}>
              เชิงอรรถ
            </h3>
            <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
              {footnotes.map((fn) => (
                <li
                  key={fn.num}
                  id={`footnote-${fn.num}`}
                  style={{
                    fontSize: 13.5,
                    lineHeight: 1.75,
                    color: "var(--t2)",
                    paddingLeft: 28,
                    position: "relative",
                  }}
                >
                  <span style={{ position: "absolute", left: 0, color: "var(--teal)", fontWeight: 600 }}>[{fn.num}]</span>
                  {fn.thai.replace(/^\d+\.\s*/, "")}
                </li>
              ))}
            </ol>
          </section>
        )}
      </article>
    </div>
  )
}
