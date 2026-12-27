import { useEffect, useState } from "react"
import { doc, getDoc } from "firebase/firestore"
import { db } from "../lib/firebase.js"
import { TRANSLATION_SOURCE_MAP, detectSourceFromUrl } from "../data/translationSources.js"
import SEOHead, { BASE_URL } from "../components/SEOHead.jsx"
import toast from "react-hot-toast"

export default function TranslationDetail({ item, go }) {
  const [data, setData] = useState(item || null)
  const [loading, setLoading] = useState(!item?.paragraphs)
  const [mode, setMode] = useState("thai") // "thai" | "bilingual"
  const [fontSize, setFontSize] = useState(16)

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
  const paragraphs = Array.isArray(data.paragraphs) ? data.paragraphs : []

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

  return (
    <div style={{ maxWidth: mode === "bilingual" ? 1040 : 780, margin: "0 auto 56px", transition: "max-width 0.2s ease" }}>
      <SEOHead
        title={`${data.thaiTitle || data.englishTitle} | คลังบทความแปล Talib Club`}
        description={data.excerpt || data.englishTitle}
        canonical={`${BASE_URL}/translation?id=${encodeURIComponent(data.id)}`}
      />

      {/* Top Back & Controls Bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
        <button className="btn btn-outline" onClick={() => go("translations")} style={{ fontSize: 13 }}>
          <i className="ti ti-arrow-left" style={{ marginRight: 5 }} /> คลังบทความแปล
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {/* Reading Mode Toggle */}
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

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setFontSize((s) => Math.max(13, s - 1))}
            style={{ padding: "5px 10px", fontSize: 12 }}
            aria-label="ลดขนาดตัวอักษร"
          >
            A-
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setFontSize((s) => Math.min(22, s + 1))}
            style={{ padding: "5px 10px", fontSize: 12 }}
            aria-label="เพิ่มขนาดตัวอักษร"
          >
            A+
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleShare}
            style={{ padding: "5px 12px", fontSize: 12 }}
          >
            <i className="ti ti-share" style={{ marginRight: 4 }} /> แชร์
          </button>
        </div>
      </div>

      {/* Editorial Header Card (Typographic, No Cover Image Required) */}
      <header
        className="card"
        style={{
          padding: "clamp(20px, 4vw, 32px)",
          borderTop: `4px solid ${src.accent}`,
          marginBottom: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <span
            className="tag"
            style={{
              fontSize: 11,
              fontWeight: 600,
              background: `${src.accent}18`,
              color: src.accent,
              border: `1px solid ${src.accent}35`,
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
          <div style={{ fontSize: 15, color: "var(--t2)", lineHeight: 1.5, marginBottom: 14, fontStyle: "italic" }}>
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

      {/* AI Preliminary Notice when not fully reviewed */}
      {!isReviewed && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: 12,
            marginBottom: 20,
            background: "rgba(217,119,6,0.08)",
            border: "1px solid rgba(217,119,6,0.25)",
            fontSize: 12.5,
            color: "var(--t2)",
            lineHeight: 1.6,
          }}
        >
          <strong>หมายเหตุ:</strong> บทความนี้เป็นการแปลเบื้องต้นด้วยระบบ AI ตามคลังศัพท์วิชาการสะลัฟ หากต้องการตรวจสอบถ้อยคำอย่างละเอียด สามารถกดปุ่ม <strong>"เทียบ 2 ภาษา"</strong> ด้านบนหรือเปรียบเทียบกับเว็บไซต์ต้นฉบับได้ทันที
        </div>
      )}

      {/* Embedded Original Audio Player(s) if present */}
      {Array.isArray(data.audioUrls) && data.audioUrls.length > 0 && (
        <div
          className="card"
          style={{
            padding: "16px 20px",
            marginBottom: 20,
            display: "grid",
            gap: 10,
            borderLeft: `4px solid ${src.accent}`,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--teal)", display: "flex", alignItems: "center", gap: 6 }}>
            <i className="ti ti-headphones" /> บันทึกเสียงจากต้นฉบับ ({data.audioUrls.length} ไฟล์)
          </div>
          {data.audioUrls.map((au, i) => (
            <audio key={i} controls preload="none" src={au} style={{ width: "100%", maxWidth: 520, height: 40 }} />
          ))}
        </div>
      )}

      {/* Article Body */}
      <div className="card" style={{ padding: "clamp(20px, 4vw, 36px)" }}>
        {mode === "thai" ? (
          <div style={{ display: "grid", gap: 16, fontSize, lineHeight: 1.9, color: "var(--text)" }}>
            {paragraphs.map((p, idx) => {
              const tag = String(p.tag || "p").toLowerCase()
              const text = p.thai || p.english || ""
              if (tag === "h1" || tag === "h2") {
                return (
                  <h2 key={p.id ?? idx} style={{ fontSize: fontSize + 5, fontWeight: 700, color: "var(--teal)", margin: "14px 0 4px", lineHeight: 1.4 }}>
                    {text}
                  </h2>
                )
              }
              if (tag === "h3" || tag === "h4" || tag === "h5") {
                return (
                  <h3 key={p.id ?? idx} style={{ fontSize: fontSize + 2, fontWeight: 600, color: "var(--text)", margin: "10px 0 2px", lineHeight: 1.45 }}>
                    {text}
                  </h3>
                )
              }
              if (tag === "blockquote") {
                return (
                  <blockquote
                    key={p.id ?? idx}
                    style={{
                      margin: "6px 0",
                      padding: "12px 18px",
                      borderLeft: `3px solid ${src.accent}`,
                      background: "var(--bg2)",
                      borderRadius: "0 10px 10px 0",
                      color: "var(--t2)",
                    }}
                  >
                    {text}
                  </blockquote>
                )
              }
              if (tag === "li") {
                return (
                  <div key={p.id ?? idx} style={{ paddingLeft: 18, position: "relative" }}>
                    <span style={{ position: "absolute", left: 4, color: "var(--teal)", fontWeight: 700 }}>•</span>
                    {text}
                  </div>
                )
              }
              return (
                <p key={p.id ?? idx} style={{ margin: 0 }}>
                  {text}
                </p>
              )
            })}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 18 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, paddingBottom: 10, borderBottom: "1px solid var(--br2)", fontSize: 12.5, fontWeight: 600, color: "var(--t3)" }}>
              <div>ต้นฉบับภาษาอังกฤษ ({src.domain})</div>
              <div>คำแปลภาษาไทย (Talib Club)</div>
            </div>
            {paragraphs.map((p, idx) => {
              const isHeading = String(p.tag || "").toLowerCase().startsWith("h")
              return (
                <div
                  key={p.id ?? idx}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                    gap: 20,
                    paddingBottom: 16,
                    borderBottom: ".5px solid var(--br2)",
                  }}
                >
                  <div style={{ fontSize: Math.max(13, fontSize - 2), lineHeight: 1.75, color: "var(--t2)", fontWeight: isHeading ? 600 : 400 }}>
                    {p.english}
                  </div>
                  <div style={{ fontSize, lineHeight: 1.85, color: "var(--text)", fontWeight: isHeading ? 700 : 400 }}>
                    {p.thai || p.english}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
