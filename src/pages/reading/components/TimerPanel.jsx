import React, { useRef } from "react"

const REFLECTION_TOOLS = [
  { label: "รายการ", icon: "ti-list", prefix: "• " },
  { label: "ตัวเลข", icon: "ti-list-numbers", prefix: "1. " },
  { label: "อ้างอิง", icon: "ti-quote", prefix: "> " },
  { label: "สำคัญ", icon: "ti-star", prefix: "★ " },
  { label: "หัวข้อ", icon: "ti-heading", prefix: "## " },
]

export default function TimerPanel({
  seconds,
  displayTimer,
  startPage,
  setStartPage,
  endPage,
  setEndPage,
  reflection,
  setReflection,
  saving,
  saveReadingProgress,
  MIN_VERIFIED_SECONDS,
  MIN_REFLECTION_CHARS,
  onOpenBook,
  totalPages = 0
}) {
  // Nothing checked the page numbers against the book, so a 50-page book could
  // be logged as "read pages 1-9999" — which then fed pagesRead straight into
  // the session score. `max` stops the spinner going past the end and the
  // message below says why; saveReadingProgress() re-checks, because typing a
  // number by hand ignores `max`.
  const maxPage = Number(totalPages) > 0 ? Number(totalPages) : null
  const overEnd = maxPage && Number(endPage) > maxPage
  const overStart = maxPage && Number(startPage) > maxPage
  const textareaRef = useRef(null)

  const insertPrefix = (prefix) => {
    const el = textareaRef.current
    const val = reflection || ""
    if (!el) {
      setReflection(val ? `${val}\n${prefix}` : prefix)
      return
    }
    const start = el.selectionStart ?? val.length
    const end = el.selectionEnd ?? val.length
    const lineStart = val.lastIndexOf("\n", start - 1) + 1
    const before = val.slice(0, lineStart)
    const selectedLine = val.slice(lineStart, end)
    const after = val.slice(end)
    const lines = selectedLine.split("\n")
    const formatted = lines.map((line, idx) => {
      if (prefix === "1. ") return `${idx + 1}. ${line.replace(/^\d+\.\s+/, "")}`
      return line.startsWith(prefix) ? line : `${prefix}${line}`
    }).join("\n")
    const next = before + formatted + after
    setReflection(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = (before + formatted).length
      el.setSelectionRange(pos, pos)
    })
  }

  const applyTemplate = () => {
    const tpl = "📌 ประเด็นสำคัญ:\n• \n\n💡 สิ่งที่จะนำไปปฏิบัติ:\n• "
    const next = reflection.trim() ? `${reflection.trim()}\n\n${tpl}` : tpl
    setReflection(next)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (el) {
        el.focus()
        const idx = next.indexOf("• ") + 2
        el.setSelectionRange(idx, idx)
      }
    })
  }

  const handleReflectionKeyDown = (e) => {
    if (e.key !== "Enter" || e.shiftKey) return
    const el = e.currentTarget
    const val = reflection || ""
    const pos = el.selectionStart ?? val.length
    const lineStart = val.lastIndexOf("\n", pos - 1) + 1
    const currentLine = val.slice(lineStart, pos)

    const bulletMatch = currentLine.match(/^(\s*(?:•|-|★|>)\s+)(.*)$/)
    const numMatch = currentLine.match(/^(\s*)(\d+)\.\s+(.*)$/)

    if (bulletMatch) {
      e.preventDefault()
      const [, prefix, content] = bulletMatch
      if (!content.trim()) {
        // Empty bullet line -> exit list
        const next = val.slice(0, lineStart) + val.slice(pos)
        setReflection(next)
        requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart))
      } else {
        const insert = `\n${prefix}`
        const next = val.slice(0, pos) + insert + val.slice(pos)
        setReflection(next)
        requestAnimationFrame(() => el.setSelectionRange(pos + insert.length, pos + insert.length))
      }
    } else if (numMatch) {
      e.preventDefault()
      const [, indent, numStr, content] = numMatch
      if (!content.trim()) {
        const next = val.slice(0, lineStart) + val.slice(pos)
        setReflection(next)
        requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart))
      } else {
        const insert = `\n${indent}${Number(numStr) + 1}. `
        const next = val.slice(0, pos) + insert + val.slice(pos)
        setReflection(next)
        requestAnimationFrame(() => el.setSelectionRange(pos + insert.length, pos + insert.length))
      }
    }
  }
  return (
    <div className="card reader-form-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14, overflowY: "auto", height: "100%" }}>
      <h3 style={{ fontSize: 14, borderBottom: "1.5px solid var(--br2)", paddingBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
        <i className="ti ti-notebook" style={{ color: "var(--teal)" }}></i> บันทึกผลการอ่าน
      </h3>

      {/* Instruction/Warning Note */}
      <div style={{
        background: "rgba(224, 85, 85, 0.08)",
        border: "1px solid rgba(224, 85, 85, 0.25)",
        padding: "10px 12px",
        borderRadius: 10,
        fontSize: 11,
        color: "#e05555",
        lineHeight: 1.6
      }}>
        <i className="ti ti-alert-triangle" style={{ marginRight: 6 }}></i>
        <strong>โปรดทราบ:</strong> คุณต้องสะสมเวลาให้ครบ {Math.round(MIN_VERIFIED_SECONDS / 60)} นาทีขึ้นไป, ระบุเลขหน้าให้ถูกต้อง และบันทึกข้อคิดอย่างน้อย {MIN_REFLECTION_CHARS} ตัวอักษร จึงจะสามารถกดบันทึกความคืบหน้าได้ หากคุณกด &quot;ออก&quot; ก่อนกดบันทึก เวลาและสถิติทั้งหมดในรอบนี้จะสูญหายทันที
      </div>
      
      {onOpenBook && (
        <button 
          onClick={onOpenBook} 
          className="mobile-only-btn btn btn-outline"
          style={{ width: "100%", padding: "12px 0", fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: "2px solid var(--teal)", color: "var(--teal)", fontWeight: 600, background: "var(--teal-bg)", borderRadius: 10 }}
        >
          <i className="ti ti-book-open" style={{ fontSize: 16 }}></i> 📖 เปิดหน้าหนังสือเพื่อเริ่มอ่าน
        </button>
      )}

      {/* Dynamic Checklist HUD */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        background: "var(--bg2)",
        padding: 12,
        borderRadius: 12,
        border: "1px solid var(--br2)",
        fontSize: 12
      }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: "var(--t3)", textTransform: "uppercase", letterSpacing: 0.3, marginBottom: 2 }}>เกณฑ์การยืนยันเซสชัน</span>

        <div style={{ display: "flex", alignItems: "center", gap: 8, color: seconds >= MIN_VERIFIED_SECONDS ? "var(--teal)" : "var(--t3)", transition: "color 0.2s" }}>
          <i className={`ti ${seconds >= MIN_VERIFIED_SECONDS ? "ti-circle-check" : "ti-circle"}`} style={{ fontSize: 14, color: seconds >= MIN_VERIFIED_SECONDS ? "var(--teal)" : "var(--t3)" }}></i>
          <span>เวลาอ่านอย่างน้อย {Math.round(MIN_VERIFIED_SECONDS / 60)} นาที (ขณะนี้: {displayTimer})</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, color: (endPage && Number(endPage) >= Number(startPage)) ? "var(--teal)" : "var(--t3)", transition: "color 0.2s" }}>
          <i className={`ti ${(endPage && Number(endPage) >= Number(startPage)) ? "ti-circle-check" : "ti-circle"}`} style={{ fontSize: 14, color: (endPage && Number(endPage) >= Number(startPage)) ? "var(--teal)" : "var(--t3)" }}></i>
          <span>ระบุหน้าที่อ่านถึง (หน้า {startPage} ถึง {endPage || "?"})</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, color: reflection.trim().length >= MIN_REFLECTION_CHARS ? "var(--teal)" : "var(--t3)", transition: "color 0.2s" }}>
          <i className={`ti ${reflection.trim().length >= MIN_REFLECTION_CHARS ? "ti-circle-check" : "ti-circle"}`} style={{ fontSize: 14, color: reflection.trim().length >= MIN_REFLECTION_CHARS ? "var(--teal)" : "var(--t3)" }}></i>
          <span>บันทึกข้อคิด {MIN_REFLECTION_CHARS} ตัวอักษรขึ้นไป ({reflection.trim().length}/{MIN_REFLECTION_CHARS})</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontSize: 11, color: "var(--t2)" }}>หน้าเริ่มต้น *</span>
          <input
            type="number"
            min={1}
            max={maxPage || undefined}
            value={startPage}
            onChange={e => setStartPage(e.target.value)}
            style={{ fontSize: 13, padding: "8px 10px", borderColor: overStart ? "var(--red)" : undefined }}
          />
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontSize: 11, color: "var(--t2)" }}>อ่านถึงหน้า *</span>
          <input
            type="number"
            min={1}
            max={maxPage || undefined}
            placeholder={maxPage ? `1–${maxPage}` : "เช่น 12"}
            value={endPage}
            onChange={e => setEndPage(e.target.value)}
            style={{ fontSize: 13, padding: "8px 10px", borderColor: overEnd ? "var(--red)" : undefined }}
          />
        </label>
      </div>

      {maxPage && (overStart || overEnd) && (
        <div style={{ fontSize: 11.5, color: "var(--red)", display: "flex", alignItems: "center", gap: 6 }}>
          <i className="ti ti-alert-triangle" style={{ fontSize: 14 }}></i>
          หนังสือเล่มนี้มี {maxPage} หน้า — ระบุหน้าเกินจำนวนจริงไม่ได้
        </div>
      )}

      <label style={{ display: "grid", gap: 6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 11.5, fontWeight: 500, color: "var(--t2)" }}>บันทึกข้อคิดที่ได้รับ *</span>
          <span style={{ fontSize: 10.5, fontWeight: 600, color: reflection.length >= MIN_REFLECTION_CHARS ? "var(--teal)" : "#e05555" }}>
            {reflection.length}/{MIN_REFLECTION_CHARS} อักษร
          </span>
        </div>
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          flexWrap: "wrap",
          padding: "5px 6px",
          borderRadius: "10px 10px 0 0",
          border: "0.5px solid var(--br)",
          borderBottom: "none",
          background: "var(--bg2)",
        }}>
          {REFLECTION_TOOLS.map(tool => (
            <button
              key={tool.label}
              type="button"
              onClick={() => insertPrefix(tool.prefix)}
              title={tool.label}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                padding: "4px 7px",
                borderRadius: 6,
                border: "none",
                background: "var(--card)",
                color: "var(--t2)",
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              <i className={`ti ${tool.icon}`} style={{ fontSize: 13 }} />
            </button>
          ))}
          <button
            type="button"
            onClick={applyTemplate}
            title="แทรกเทมเพลตข้อคิด"
            style={{
              marginLeft: "auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "4px 8px",
              borderRadius: 6,
              border: "none",
              background: "var(--teal-bg)",
              color: "var(--teal)",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <i className="ti ti-sparkles" style={{ fontSize: 12 }} /> เทมเพลต
          </button>
        </div>
        <textarea
          ref={textareaRef}
          value={reflection}
          onChange={e => setReflection(e.target.value)}
          onKeyDown={handleReflectionKeyDown}
          rows={6}
          placeholder={"• พิมพ์ข้อคิดเป็นข้อๆ ได้เลย (กด Enter เพื่อขึ้นข้อถัดไปอัตโนมัติ)\n• อย่างน้อย 20 ตัวอักษรเพื่อรับสถิติยืนยัน"}
          style={{ fontSize: 12.5, padding: 10, lineHeight: 1.65, marginTop: -6, borderRadius: "0 0 10px 10px" }}
        />
      </label>

      <button
        onClick={saveReadingProgress}
        disabled={saving || seconds < MIN_VERIFIED_SECONDS || reflection.length < MIN_REFLECTION_CHARS || !endPage || Number(endPage) < Number(startPage) || overStart || overEnd}
        className="btn btn-teal"
        style={{ width: "100%", marginTop: "auto", padding: "10px 0", fontSize: 13 }}
      >
        {saving ? "กำลังบันทึก..." : "บันทึกความคืบหน้า"}
      </button>
    </div>
  )
}
