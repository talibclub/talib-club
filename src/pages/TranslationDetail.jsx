import { useEffect, useMemo, useState } from "react"
import { doc, getDoc } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import { renderThaiDistributed } from "../utils/thaiJustify.jsx"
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

function isQuoteIntro(text = "") {
  const t = String(text || "").trim()
  return /(ได้กล่าวไว้ว่า|กล่าวว่า|เขียนไว้ว่า|ตอบว่า|ตรัสว่า|รายงานว่า|อธิบายไว้ว่า|ระบุไว้ว่า)\s*[:：]\s*(\[\d+\])?$/.test(t)
}

function isMostlyArabic(text = "") {
  const ar = (String(text).match(/[\u0600-\u06FF]/g) || []).length
  return ar > 18 && ar / Math.max(1, text.replace(/\s/g, "").length) > 0.45
}

const THAI_BODY_FONT = "var(--font-body, 'Sarabun', 'TH Sarabun New', 'Prompt', sans-serif)"
const THAI_QUOTE_FONT = "var(--font-quote, 'Prompt', sans-serif)"
const HEADING_FONT = "var(--font-ui, 'Prompt', sans-serif)"

function sanitizeArticleText(text = "") {
  return String(text || "")
    .replace(/<!---[\s\S]*?--->/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!---?|---?>/g, "")
    // Remove leaked Bootstrap/AbuIyaad popover attribute fragments (e.g. `" title="Footnote">`)
    .replace(/["']?\s*(?:title|data-content|data-original-title|data-toggle|class)\s*=\s*["'][^"']*["']\s*>?/gi, "")
    .replace(/<\/?(?:a|span|div|p|br|font|strong|em|b|i)\b[^>]*>/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim()
}

function formatThaiProseText(text = "") {
  const s = sanitizeArticleText(text)
  // Bind footnote markers [1] and short trailing words to the previous word so they never orphan alone on the last line
  return s
    .replace(/\s+(\[\d+\])/g, "\u2060$1")
    .replace(/\s+([^\s]{1,12})$/, "\u00A0$1")
}

export default function TranslationDetail({ item, go, authState }) {
  const isStaff = Boolean(authState?.isStaff)
  const [data, setData] = useState(item || null)
  const [loading, setLoading] = useState(!item?.paragraphs)
  const [mode, setMode] = useState("thai") // "thai" | "bilingual"
  const [fontSize, setFontSize] = useState(17.5)
  const [activeFootnote, setActiveFootnote] = useState(null)

  const targetId = item?.id || (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null)

  useEffect(() => {
    if (item?.paragraphs && item.paragraphs.length > 0) {
      if (item._staffOnly && !isStaff) {
        setData(null)
      } else {
        setData(item)
      }
      setLoading(false)
      return
    }
    if (!targetId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    async function loadDoc() {
      try {
        const pubSnap = await getDoc(doc(db, "content_translations", targetId))
        if (!active) return
        if (pubSnap.exists() && !pubSnap.data()?.deleted) {
          setData({ id: pubSnap.id, ...pubSnap.data(), _staffOnly: false, _series: item?._series || null })
          setLoading(false)
          return
        }
        if (isStaff) {
          const staffSnap = await getDoc(doc(db, "translation_abuiyaad", targetId))
          if (!active) return
          if (staffSnap.exists() && !staffSnap.data()?.deleted) {
            const raw = staffSnap.data()
            if (Array.isArray(raw.paragraphs) && raw.paragraphs.length > 0) {
              const src = TRANSLATION_SOURCE_MAP[raw.sourceId] || detectSourceFromUrl(raw.sourceUrl || raw.url)
              setData({
                ...raw,
                id: staffSnap.id,
                englishTitle: raw.englishTitle || raw.title || "",
                sourceUrl: raw.sourceUrl || raw.url || "",
                sourceId: raw.sourceId || src.id,
                sourceDomain: raw.sourceDomain || src.domain,
                _staffOnly: true,
                _series: item?._series || null,
              })
              setLoading(false)
              return
            }
          }
        }
        setData(null)
      } catch (err) {
        if (!active) return
        console.error("Failed to load translation detail:", err)
        setData(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    loadDoc()
    return () => { active = false }
  }, [targetId, item, isStaff])

  const { body, footnotes } = useMemo(
    () => splitBodyAndFootnotes(Array.isArray(data?.paragraphs) ? data.paragraphs : []),
    [data]
  )

  const footnoteMap = useMemo(() => {
    const map = new Map()
    for (const fn of footnotes) map.set(fn.num, fn)
    return map
  }, [footnotes])

  const readingMinutes = useMemo(() => {
    const chars = body.reduce((sum, p) => sum + String(p.thai || p.english || "").length, 0)
    return Math.max(1, Math.round(chars / 900))
  }, [body])

  if (loading) {
    return (
      <div style={{ maxWidth: 720, margin: "48px auto", textAlign: "center", color: "var(--t3)" }}>
        <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)" }} />
        <p style={{ marginTop: 10, fontSize: 14 }}>กำลังโหลดบทความ...</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div style={{ maxWidth: 720, margin: "48px auto", textAlign: "center", color: "var(--t3)" }}>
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

  // Highlights inline Arabic segments, [1] footnote pills, and Abu Iyaad's numbered circles ("01 ", "ประการแรก:")
  const renderRichInline = (text, blockKey, distributeThai = false) => {
    const str = String(text || "")
    const numCircleMatch = str.match(/^(\d{2})\s+([\s\S]+)$/)
    const leadCircle = numCircleMatch ? numCircleMatch[1] : null
    const restText = numCircleMatch ? numCircleMatch[2] : str

    const labelMatch = !leadCircle ? restText.match(/^(ประการ(?:แรก|ที่\s*\d+|ที่สอง|ที่สาม|ที่สี่|ที่ห้า)|ข้อที่\s*\d+|หมายเหตุ|คำถาม|คำตอบ)\s*[:：]\s*([\s\S]+)$/) : null
    const leadLabel = labelMatch ? labelMatch[1] : null
    const contentStr = labelMatch ? labelMatch[2] : restText

    // Split by URLs (https://... / http://...), footnotes [1], and Arabic runs
    const tokens = contentStr.split(/(https?:\/\/[^\s<>"{}|\\^`[\]]+|\[\d+\]|[\u0600-\u06FF][\u0600-\u06FF\s\u064B-\u065F\u0670ﷺ]*[\u0600-\u06FFﷺ])/g)
    const nodes = tokens.map((part, idx) => {
      if (!part) return null
      if (/^https?:\/\//i.test(part)) {
        const cleanUrl = part.replace(/[.,;:!?)}\]]+$/, "")
        const trailing = part.slice(cleanUrl.length)
        return (
          <span key={idx}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: "var(--teal)",
                textDecoration: "underline",
                textUnderlineOffset: "3px",
                wordBreak: "break-all",
              }}
            >
              {cleanUrl}
            </a>
            {trailing}
          </span>
        )
      }
      const fm = part.match(/^\[(\d+)\]$/)
      if (fm) {
        const num = Number(fm[1])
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
              style={{
                border: "none",
                background: isOpen ? "var(--teal)" : "rgba(15, 110, 86, 0.14)",
                color: isOpen ? "#fff" : "var(--teal)",
                borderRadius: 5,
                padding: "1px 6px",
                fontSize: "0.72em",
                fontWeight: 700,
                cursor: hasFn ? "pointer" : "default",
              }}
            >
              {num}
            </button>
          </sup>
        )
      }
      if (/[\u0600-\u06FF]/.test(part)) {
        return (
          <span
            key={idx}
            dir="rtl"
            style={{
              fontFamily: "'Amiri', 'Scheherazade New', 'Traditional Arabic', serif",
              fontSize: "1.18em",
              color: "var(--teal)",
              padding: "0 3px",
            }}
          >
            {part}
          </span>
        )
      }
      return (
        <span key={idx}>
          {distributeThai ? renderThaiDistributed(part, `${blockKey}-${idx}`) : part}
        </span>
      )
    })

    return (
      <>
        {leadCircle && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 26,
              height: 26,
              borderRadius: "50%",
              background: "var(--teal)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 700,
              marginRight: 10,
              verticalAlign: "middle",
            }}
          >
            {leadCircle}
          </span>
        )}
        {leadLabel && (
          <strong style={{ color: "var(--teal)", marginRight: 6 }}>{leadLabel}:</strong>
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
          padding: "12px 16px",
          borderRadius: 10,
          border: "1px solid var(--teal)",
          borderLeft: "4px solid var(--teal)",
          background: "var(--teal-bg)",
          fontSize: 13.5,
          lineHeight: 1.7,
          color: "var(--text)",
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          alignItems: "flex-start",
        }}
      >
        <div>
          <strong style={{ color: "var(--teal)", marginRight: 6 }}>เชิงอรรถ [{fn.num}]:</strong>
          {renderRichInline(sanitizeArticleText(fn.thai.replace(/^\d+\.\s*/, "")), `pop-${fn.num}`, true)}
        </div>
        <button
          type="button"
          onClick={() => setActiveFootnote(null)}
          aria-label="ปิดเชิงอรรถ"
          style={{ border: "none", background: "none", color: "var(--t2)", cursor: "pointer", fontSize: 14, flexShrink: 0 }}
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
        maxWidth: mode === "bilingual" ? 1020 : 720,
        margin: "0 auto",
        padding: "4px 2px 104px",
        transition: "max-width 0.2s ease",
      }}
    >
      <SEOHead
        title={`${data.thaiTitle || data.englishTitle} | คลังบทความแปล Talib Club`}
        description={data.excerpt || data.englishTitle}
        canonical={`${BASE_URL}/translation?id=${encodeURIComponent(data.id)}`}
      />

      <style>{`
        .td-thai-body p,
        .td-thai-body .td-li-item,
        .td-thai-body .td-bi-thai,
        .td-thai-body .td-fn-item {
          font-family: ${THAI_BODY_FONT};
          font-size: inherit;
          line-height: 1.85;
          color: var(--text);
          font-weight: 400;
          text-align: justify;
          text-justify: inter-cluster;
          text-wrap: pretty;
          word-break: keep-all;
          overflow-wrap: break-word;
          line-break: strict;
          hyphens: none;
        }
        .td-thai-body blockquote,
        .td-thai-body .td-quote-box,
        .td-thai-body p.td-quote-box {
          font-family: ${THAI_QUOTE_FONT};
          font-size: 0.94em;
          line-height: 1.88;
          color: var(--text);
          font-weight: 400;
          text-align: left;
          text-wrap: pretty;
          word-break: normal;
          overflow-wrap: break-word;
          hyphens: none;
        }
        .td-thai-body h2,
        .td-thai-body h3,
        .td-thai-body h4 {
          font-family: ${HEADING_FONT};
          text-align: left;
          text-wrap: balance;
        }
        @media (max-width: 640px) {
          .td-thai-body p,
          .td-thai-body .td-li-item,
          .td-thai-body .td-bi-thai,
          .td-thai-body .td-fn-item {
            text-align: left;
            word-break: normal;
          }
          .td-thai-body .th-ws {
            display: none;
          }
        }
        @media print {
          nav, footer, .no-print, .mobile-bottom-nav, .scroll-top-fab { display: none !important; }
          body, #root, main { background: #fff !important; color: #111 !important; margin: 0 !important; padding: 0 !important; }
          .translation-editorial-reader { max-width: 100% !important; padding: 0 !important; }
        }
      `}</style>

      {/* Top Navigation & Reading Controls */}
      <div
        className="no-print"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: data._staffOnly ? 12 : 18,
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

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setMode(mode === "thai" ? "bilingual" : "thai")}
            style={{
              border: "1px solid var(--teal)",
              background: mode === "bilingual" ? "var(--teal)" : "var(--teal-bg)",
              color: mode === "bilingual" ? "#fff" : "var(--teal)",
              borderRadius: 99,
              padding: "4px 12px",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {mode === "thai" ? "เทียบ 2 ภาษา" : "ไทยล้วน"}
          </button>
          <button type="button" onClick={() => setFontSize((s) => Math.max(14.5, s - 1))} style={{ border: "1px solid var(--br)", background: "var(--card)", color: "var(--t2)", borderRadius: 8, padding: "4px 8px", fontSize: 12, cursor: "pointer" }}>A-</button>
          <button type="button" onClick={() => setFontSize((s) => Math.min(24, s + 1))} style={{ border: "1px solid var(--br)", background: "var(--card)", color: "var(--t2)", borderRadius: 8, padding: "4px 8px", fontSize: 12, cursor: "pointer" }}>A+</button>
          <button type="button" onClick={() => window.print()} style={{ border: "1px solid var(--br)", background: "var(--card)", color: "var(--t2)", borderRadius: 8, padding: "4px 10px", fontSize: 12, cursor: "pointer" }}>
            <i className="ti ti-printer" style={{ marginRight: 4 }} />PDF
          </button>
          <button type="button" onClick={handleShare} style={{ border: "1px solid var(--br)", background: "var(--card)", color: "var(--t2)", borderRadius: 8, padding: "4px 10px", fontSize: 12, cursor: "pointer" }}>
            <i className="ti ti-share" />
          </button>
        </div>
      </div>

      {/* Staff-Only AI Draft Lock Banner */}
      {isStaff && data._staffOnly && (
        <div
          className="no-print"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            padding: "10px 14px",
            marginBottom: 16,
            borderRadius: 12,
            background: "rgba(189, 122, 19, 0.1)",
            border: "1px solid rgba(189, 122, 19, 0.3)",
            color: "#92400e",
            fontSize: 12.5,
          }}
        >
          <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontWeight: 500 }}>
            <i className="ti ti-lock" style={{ fontSize: 15 }} />
            <span>ฉบับแปล AI — ปิดกันไว้ให้เฉพาะทีมงานอ่านได้เท่านั้น (ยังไม่เผยแพร่สู่สาธารณะ)</span>
          </div>
          <button
            type="button"
            onClick={() => go("staff-translation")}
            style={{
              height: 30,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid rgba(189, 122, 19, 0.4)",
              background: "var(--card)",
              color: "#92400e",
              fontFamily: "inherit",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <i className="ti ti-edit" style={{ fontSize: 13 }} />
            <span>ไปหน้าตรวจทาน / เผยแพร่</span>
          </button>
        </div>
      )}

      {/* Warm Academic Header Banner (Emerald & Gold Accent — Talib Club × Abu Iyaad Style) */}
      <header
        style={{
          padding: "clamp(20px, 4vw, 30px)",
          borderRadius: 16,
          marginBottom: 28,
          background: "linear-gradient(135deg, var(--teal-bg) 0%, var(--card) 65%)",
          border: "1px solid var(--br)",
          borderTop: "4px solid var(--teal)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600 }}>
            <span style={{ color: "var(--teal)" }}>{src.domain}</span>
            <span style={{ color: "var(--t3)" }}>·</span>
            <span style={{ color: "var(--acc)" }}>ใช้เวลาอ่าน ~{readingMinutes} นาที</span>
          </div>
          {data.sourceUrl && (
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: 12, color: "var(--teal)", textDecoration: "none", fontWeight: 500 }}
            >
              เปิดต้นฉบับ ↗
            </a>
          )}
        </div>

        <h1 style={{ fontSize: "clamp(22px, 4.5vw, 30px)", fontWeight: 700, lineHeight: 1.38, color: "var(--text)", margin: "0 0 10px 0" }}>
          {data.thaiTitle || data.englishTitle}
        </h1>

        {data.englishTitle && (
          <div style={{ fontSize: 14.5, lineHeight: 1.5, color: "var(--t2)", fontStyle: "italic", marginBottom: 14 }}>
            {data.englishTitle}
          </div>
        )}

        <div style={{ fontSize: 12.5, color: "var(--t3)", paddingTop: 12, borderTop: "1px solid var(--br2)", display: "flex", gap: 10, flexWrap: "wrap" }}>
          <span>ผู้เขียน: <strong style={{ color: "var(--text)" }}>{src.author}</strong></span>
          {isStaff && data.translator && (
            <span className="no-print">· ตรวจทาน (เห็นเฉพาะทีมงาน): <strong style={{ color: "var(--teal)" }}>{data.translator}</strong></span>
          )}
        </div>
      </header>

      {/* Optional Original Audio Player */}
      {audioUrls.length > 0 && (
        <div
          className="no-print"
          style={{
            marginBottom: 24,
            padding: "14px 18px",
            borderRadius: 12,
            background: "var(--bg2)",
            border: "1px solid var(--br)",
            borderLeft: "4px solid var(--acc)",
            display: "grid",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--acc)", display: "flex", alignItems: "center", gap: 6 }}>
            <i className="ti ti-headphones" /> บันทึกเสียงจากต้นฉบับ ({audioUrls.length} ไฟล์)
          </div>
          {audioUrls.map((au, i) => (
            <audio key={i} controls preload="none" src={au} style={{ width: "100%", height: 38 }} />
          ))}
        </div>
      )}

      {/* Rich Editorial Body */}
      <article className="td-thai-body" lang="th" style={{ fontSize, lineHeight: 1.72, color: "var(--text)" }}>
        {mode === "thai" ? (
          <div style={{ display: "grid", gap: 18 }}>
            {body.map((p, idx) => {
              const blockKey = `b-${p.id ?? idx}`
              const tag = String(p.tag || "p").toLowerCase()
              const rawText = p.thai || p.english || ""
              const cleanedRaw = tag === "img" ? rawText : sanitizeArticleText(rawText)
              if (tag !== "img" && !cleanedRaw) return null
              const text = tag.startsWith("h") || isMostlyArabic(cleanedRaw) ? cleanedRaw : formatThaiProseText(cleanedRaw)
              const prevText = idx > 0 ? String(body[idx - 1]?.thai || "") : ""
              const isInferredQuote = tag === "blockquote" || (tag === "p" && isQuoteIntro(prevText))

              if (tag === "img" && p.src) {
                return (
                  <figure key={blockKey} style={{ margin: "10px 0", textAlign: "center" }}>
                    <a href={p.src} target="_blank" rel="noopener noreferrer" title="คลิกเพื่อดูภาพขนาดเต็ม">
                      <img
                        src={p.src}
                        alt={p.alt || data.thaiTitle || ""}
                        loading="lazy"
                        style={{
                          maxWidth: "100%",
                          maxHeight: 520,
                          borderRadius: 10,
                          border: "1px solid var(--br)",
                          objectFit: "contain",
                          background: "var(--card)",
                        }}
                      />
                    </a>
                    {p.alt && <figcaption style={{ fontSize: 12.5, color: "var(--t3)", marginTop: 6 }}>{p.alt}</figcaption>}
                  </figure>
                )
              }
              if (tag === "h1" || tag === "h2") {
                return (
                  <div key={blockKey} style={{ marginTop: 18 }}>
                    <h2 style={{ fontSize: Math.max(19, fontSize + 1), fontWeight: 700, color: "var(--teal)", margin: 0, paddingBottom: 6, borderBottom: "2px solid var(--teal-bg)", lineHeight: 1.45 }}>
                      {renderRichInline(text, blockKey)}
                    </h2>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "h3" || tag === "h4" || tag === "h5") {
                return (
                  <div key={blockKey} style={{ marginTop: 14 }}>
                    <h3 style={{ fontSize: Math.max(17, fontSize - 1.5), fontWeight: 700, color: "var(--acc)", margin: 0, paddingLeft: 12, borderLeft: "3px solid var(--acc)", lineHeight: 1.48 }}>
                      {renderRichInline(text, blockKey)}
                    </h3>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (isMostlyArabic(text)) {
                return (
                  <div key={blockKey}>
                    <div
                      dir="rtl"
                      style={{
                        padding: "16px 20px",
                        borderRadius: 12,
                        background: "var(--teal-bg)",
                        borderRight: "4px solid var(--teal)",
                        fontFamily: "'Amiri', 'Scheherazade New', serif",
                        fontSize: fontSize + 6,
                        lineHeight: 2.0,
                        color: "var(--text)",
                        textAlign: "right",
                      }}
                    >
                      {text}
                    </div>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (isInferredQuote) {
                return (
                  <div key={blockKey}>
                    <blockquote
                      className="td-quote-box"
                      style={{
                        margin: "4px 0",
                        padding: "16px 20px",
                        borderRadius: "14px",
                        border: "0.5px solid var(--br)",
                        borderLeft: "3.5px solid var(--teal)",
                        background: "var(--bg2)",
                        color: "var(--text)",
                        fontSize: Math.max(15, fontSize - 1),
                        lineHeight: 1.88,
                      }}
                    >
                      {renderRichInline(text, blockKey, false)}
                    </blockquote>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (idx === 0 && text.length > 80) {
                const hasSpeechQuote = /[“"«]|กล่าวว่า|ตรัสว่า|รายงานว่า/.test(text)
                return (
                  <div key={blockKey}>
                    <p
                      className={hasSpeechQuote ? "td-quote-box" : undefined}
                      style={{
                        margin: 0,
                        padding: "16px 18px",
                        borderRadius: 14,
                        background: "var(--bg2)",
                        border: "0.5px solid var(--br)",
                        borderLeft: "3.5px solid var(--teal)",
                        fontSize: hasSpeechQuote ? Math.max(15, fontSize - 1) : fontSize,
                        lineHeight: hasSpeechQuote ? 1.88 : 1.85,
                      }}
                    >
                      {renderRichInline(text, blockKey, !hasSpeechQuote)}
                    </p>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              if (tag === "li") {
                return (
                  <div key={blockKey}>
                    <div className="td-li-item" style={{ paddingLeft: 22, position: "relative" }}>
                      <span style={{ position: "absolute", left: 4, color: "var(--teal)", fontWeight: 700 }}>▸</span>
                      {renderRichInline(text, blockKey, true)}
                    </div>
                    {renderInlinePopover(blockKey)}
                  </div>
                )
              }
              return (
                <div key={blockKey}>
                  <p style={{ margin: 0 }}>{renderRichInline(text, blockKey, true)}</p>
                  {renderInlinePopover(blockKey)}
                </div>
              )
            })}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 20 }}>
            {body.map((p, idx) => {
              const blockKey = `bi-${p.id ?? idx}`
              const tag = String(p.tag || "p").toLowerCase()
              if (tag === "img" && p.src) {
                return (
                  <figure key={blockKey} style={{ margin: "8px 0", textAlign: "center", paddingBottom: 16, borderBottom: "1px solid var(--br2)" }}>
                    <img src={p.src} alt={p.alt || ""} loading="lazy" style={{ maxWidth: "100%", maxHeight: 420, borderRadius: 10, border: "1px solid var(--br)" }} />
                  </figure>
                )
              }
              const isHeading = tag.startsWith("h")
              return (
                <div key={blockKey} style={{ paddingBottom: 18, borderBottom: "1px solid var(--br2)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 22 }}>
                    <div style={{ fontSize: Math.max(13.5, fontSize - 2), lineHeight: 1.8, color: "var(--t2)", fontWeight: isHeading ? 600 : 400 }}>
                      {p.english}
                    </div>
                    <div
                      className={isHeading ? undefined : "td-bi-thai"}
                      style={{
                        fontSize: isHeading ? Math.max(17, fontSize - 2) : fontSize,
                        fontFamily: isHeading ? HEADING_FONT : undefined,
                        lineHeight: isHeading ? 1.5 : 1.72,
                        color: "var(--text)",
                        fontWeight: isHeading ? 700 : 400,
                      }}
                    >
                      {renderRichInline(isHeading ? (p.thai || p.english) : formatThaiProseText(p.thai || p.english), blockKey, !isHeading)}
                    </div>
                  </div>
                  {renderInlinePopover(blockKey)}
                </div>
              )
            })}
          </div>
        )}

        {/* Abu Iyaad-style PDF Attachment Cards */}
        {pdfLinks.length > 0 && (
          <section style={{ marginTop: 36, paddingTop: 22, borderTop: "1.5px solid var(--br2)" }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 700, color: "var(--text)", margin: "0 0 12px 0", display: "flex", alignItems: "center", gap: 8 }}>
              <i className="ti ti-file-type-pdf" style={{ color: "#dc2626", fontSize: 20 }} />
              เอกสาร PDF อ้างอิงจากต้นฉบับ ({pdfLinks.length} ไฟล์)
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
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
                    background: "var(--card)",
                    textDecoration: "none",
                    color: "var(--text)",
                  }}
                >
                  <span style={{ width: 36, height: 36, borderRadius: 8, background: "rgba(220,38,38,0.12)", color: "#dc2626", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <i className="ti ti-file-text" style={{ fontSize: 18 }} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {pdf.title} #{i + 1}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--teal)", marginTop: 2 }}>เปิดไฟล์ PDF ↗</div>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Styled Footnotes Box */}
        {footnotes.length > 0 && (
          <section
            style={{
              marginTop: 36,
              padding: "20px 22px",
              borderRadius: 14,
              background: "var(--bg2)",
              border: "1px solid var(--br)",
              borderTop: "3px solid var(--teal)",
            }}
          >
            <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--teal)", margin: "0 0 12px 0" }}>
              เชิงอรรถ (Footnotes)
            </h3>
            <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
              {footnotes.map((fn) => (
                <li
                  key={fn.num}
                  id={`footnote-${fn.num}`}
                  className="td-fn-item"
                  style={{
                    fontSize: Math.max(16, fontSize - 3),
                    lineHeight: 1.65,
                    color: "var(--t2)",
                    paddingLeft: 30,
                    position: "relative",
                  }}
                >
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 2,
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "1px 6px",
                      borderRadius: 5,
                      background: "var(--teal-bg)",
                      color: "var(--teal)",
                    }}
                  >
                    {fn.num}
                  </span>
                  {renderRichInline(sanitizeArticleText(fn.thai.replace(/^\d+\.\s*/, "")), `fn-${fn.num}`, true)}
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Series Prev / Next Navigator (when opened from a grouped series) */}
        {data._series && Array.isArray(data._series.parts) && data._series.parts.length > 1 && (() => {
          const parts = data._series.parts
          const idx = parts.findIndex((p) => p.id === data.id)
          const prevPart = idx > 0 ? parts[idx - 1] : null
          const nextPart = idx >= 0 && idx < parts.length - 1 ? parts[idx + 1] : null
          return (
            <section
              className="no-print"
              style={{
                marginTop: 32,
                padding: "18px 20px",
                borderRadius: 14,
                background: "var(--card)",
                border: "1px solid var(--br)",
                borderTop: "3px solid var(--teal)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--teal)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <i className="ti ti-stack-2" style={{ fontSize: 16 }} />
                  <span>ซีรีส์เดียวกัน ({idx >= 0 ? `ตอนที่ ${idx + 1}/${parts.length}` : `${parts.length} ตอน`})</span>
                </div>
                <button
                  type="button"
                  onClick={() => go("translations", { series: data._series.id })}
                  style={{ background: "none", border: "none", color: "var(--teal)", fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 }}
                >
                  ดูทุกตอน →
                </button>
              </div>
              <div style={{ fontSize: 13, color: "var(--t2)", marginBottom: 14, lineHeight: 1.45 }}>
                {data._series.titleTh}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: prevPart && nextPart ? "1fr 1fr" : "1fr", gap: 8 }}>
                {prevPart && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => go("translation", { ...prevPart, _series: data._series })}
                    style={{ height: 38, borderRadius: 10, justifyContent: "flex-start", padding: "0 12px", fontSize: 12.5, overflow: "hidden" }}
                  >
                    <i className="ti ti-arrow-left" style={{ flexShrink: 0 }} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      ตอนที่ {prevPart._partNumber}: {prevPart.thaiTitle || prevPart.englishTitle}
                    </span>
                  </button>
                )}
                {nextPart && (
                  <button
                    type="button"
                    className="btn btn-teal"
                    onClick={() => go("translation", { ...nextPart, _series: data._series })}
                    style={{ height: 38, borderRadius: 10, justifyContent: "flex-end", padding: "0 12px", fontSize: 12.5, overflow: "hidden" }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      ตอนที่ {nextPart._partNumber}: {nextPart.thaiTitle || nextPart.englishTitle}
                    </span>
                    <i className="ti ti-arrow-right" style={{ flexShrink: 0 }} />
                  </button>
                )}
              </div>
            </section>
          )
        })()}
      </article>
    </div>
  )
}
