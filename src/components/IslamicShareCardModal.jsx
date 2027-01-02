import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import toast from "react-hot-toast"

// European Editorial Minimalist Palettes (Kinfolk / Cereal / Swiss Grid inspired)
// Zero dated double frames, zero wedding-card diamonds — pure tactile typography & negative space.
const EDITORIAL_THEMES = [
  {
    id: "oatmeal",
    label: "ลินิน",
    fullLabel: "ลินินครีม",
    sub: "Kinfolk",
    bgType: "solid",
    bg: ["#F5F2EB", "#ECE7DC"],
    rule: "rgba(28, 27, 24, 0.14)",
    kicker: "#6F6A60",
    arabic: "#1A1916",
    translation: "#3D3A34",
    meta: "#6F6A60",
    accent: "#1C5E4E",
    grainAlpha: 0.032,
  },
  {
    id: "obsidian",
    label: "ดำด้าน",
    fullLabel: "ดำด้านสวิส",
    sub: "Cereal",
    bgType: "glow",
    bg: ["#101211", "#161A18"],
    glow: "rgba(45, 190, 160, 0.12)",
    rule: "rgba(243, 241, 236, 0.14)",
    kicker: "#9BA39F",
    arabic: "#F5F2EB",
    translation: "rgba(240, 237, 230, 0.84)",
    meta: "#9BA39F",
    accent: "#5EEAD4",
    grainAlpha: 0.038,
  },
  {
    id: "sage",
    label: "เขียวเซจ",
    fullLabel: "เขียวเซจนอร์ดิก",
    sub: "Nordic",
    bgType: "solid",
    bg: ["#E9EFEA", "#DDE6DF"],
    rule: "rgba(25, 36, 31, 0.14)",
    kicker: "#4E6359",
    arabic: "#17231E",
    translation: "#33473E",
    meta: "#4E6359",
    accent: "#1D5B4B",
    grainAlpha: 0.03,
  },
  {
    id: "clay",
    label: "ดินเผา",
    fullLabel: "ดินเผาเมดิฯ",
    sub: "Atelier",
    bgType: "solid",
    bg: ["#F1E8DF", "#E7DACD"],
    rule: "rgba(43, 33, 26, 0.14)",
    kicker: "#7C5B46",
    arabic: "#291F18",
    translation: "#4A3A2E",
    meta: "#7C5B46",
    accent: "#965A38",
    grainAlpha: 0.032,
  },
  {
    id: "glass",
    label: "ราตรี",
    fullLabel: "หมอกราตรี",
    sub: "Glass",
    bgType: "glass",
    bg: ["#0B1316", "#162A29", "#0D171C"],
    glow: "rgba(94, 234, 212, 0.16)",
    cardFill: "rgba(255, 255, 255, 0.055)",
    cardStroke: "rgba(255, 255, 255, 0.14)",
    rule: "rgba(255, 255, 255, 0.14)",
    kicker: "rgba(226, 232, 240, 0.68)",
    arabic: "#F8FAFC",
    translation: "rgba(241, 245, 249, 0.86)",
    meta: "rgba(203, 213, 225, 0.72)",
    accent: "#5EEAD4",
    grainAlpha: 0.04,
  },
]

const FORMATS = [
  { id: "portrait", ratio: "4:5", label: "พอร์ตเทรต", width: 1080, height: 1350 },
  { id: "square", ratio: "1:1", label: "สี่เหลี่ยม", width: 1080, height: 1080 },
  { id: "story", ratio: "9:16", label: "สตอรี่", width: 1080, height: 1920 },
]

function wrapText(ctx, text, maxWidth) {
  const clean = String(text || "").replace(/\s+/g, " ").trim()
  if (!clean) return []
  const words = clean.split(" ")
  const lines = []
  let line = ""
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      line = test
    } else {
      if (line) lines.push(line)
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = ""
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch
          } else {
            if (chunk) lines.push(chunk)
            chunk = ch
          }
        }
        line = chunk
      } else {
        line = word
      }
    }
  }
  if (line) lines.push(line)
  return lines
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawSubtleGrain(ctx, w, h, alpha) {
  if (!alpha) return
  ctx.save()
  // Lightweight deterministic editorial paper/film micro-grain
  const step = 6
  let seed = 42
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      const v = (seed & 255) > 128 ? 255 : 0
      ctx.fillStyle = `rgba(${v},${v},${v},${(alpha * ((seed >> 8) & 15) / 15).toFixed(4)})`
      ctx.fillRect(x, y, step, step)
    }
  }
  ctx.restore()
}

export default function IslamicShareCardModal({
  open,
  onClose,
  kind = "quran",
  badgeText,
  titleText,
  arabicText,
  transliteration,
  translationText,
  referenceText,
}) {
  const [themeId, setThemeId] = useState("oatmeal")
  const [formatId, setFormatId] = useState("portrait")
  const [showTranslit, setShowTranslit] = useState(Boolean(transliteration))
  const [exporting, setExporting] = useState(false)
  const canvasRef = useRef(null)

  const theme = EDITORIAL_THEMES.find((t) => t.id === themeId) || EDITORIAL_THEMES[0]
  const format = FORMATS.find((f) => f.id === formatId) || FORMATS[0]

  const drawCard = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { width: w, height: h } = format
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // 1. Matte Architectural Canvas Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, w * 0.65, h)
    bgGrad.addColorStop(0, theme.bg[0])
    bgGrad.addColorStop(theme.bg.length > 2 ? 0.55 : 1, theme.bg[1])
    if (theme.bg[2]) bgGrad.addColorStop(1, theme.bg[2])
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, w, h)

    // Optional soft atmospheric radial light
    if (theme.glow) {
      const glow = ctx.createRadialGradient(w * 0.72, h * 0.24, 20, w * 0.55, h * 0.4, w * 0.85)
      glow.addColorStop(0, theme.glow)
      glow.addColorStop(1, "rgba(0,0,0,0)")
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, w, h)
    }

    // Subtle matte print paper / film grain
    drawSubtleGrain(ctx, w, h, theme.grainAlpha)

    // Swiss Editorial Margin Grid
    const marginX = Math.round(w * 0.095)
    const marginTop = format.id === "story" ? Math.round(h * 0.11) : Math.round(h * 0.085)
    const marginBot = format.id === "story" ? Math.round(h * 0.105) : Math.round(h * 0.085)
    const innerW = w - marginX * 2

    // Optional frosted architectural card for "Midnight Glass" theme
    if (theme.bgType === "glass") {
      ctx.save()
      drawRoundedRect(ctx, marginX - 28, marginTop - 28, innerW + 56, h - marginTop - marginBot + 56, 36)
      ctx.fillStyle = theme.cardFill
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = theme.cardStroke
      ctx.stroke()
      ctx.restore()
    }

    // 2. Swiss Asymmetric Header Bar (Left: Category · Right: Minimal Issue/Source Tag)
    const headerY = marginTop + 14
    ctx.textBaseline = "middle"
    ctx.direction = "ltr"

    ctx.textAlign = "left"
    ctx.font = "600 22px 'Prompt', sans-serif"
    ctx.fillStyle = theme.accent
    const leftKicker = (badgeText || (kind === "quran" ? "AL-QUR'AN" : "DUA & ADHKAR")).toUpperCase()
    ctx.fillText(leftKicker, marginX, headerY)

    ctx.textAlign = "right"
    ctx.font = "400 21px 'Prompt', sans-serif"
    ctx.fillStyle = theme.kicker
    ctx.fillText("TALIB CLUB", w - marginX, headerY)

    // Ultra-fine 1px Swiss architectural hairline under header
    const topRuleY = headerY + 34
    ctx.strokeStyle = theme.rule
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(marginX, topRuleY)
    ctx.lineTo(w - marginX, topRuleY)
    ctx.stroke()

    // 3. Footer Hairline & Asymmetric Metadata
    const footerTextY = h - marginBot - 12
    const botRuleY = footerTextY - 40
    ctx.strokeStyle = theme.rule
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(marginX, botRuleY)
    ctx.lineTo(w - marginX, botRuleY)
    ctx.stroke()

    // Left footer: Reference (wrapped safely up to 68% width)
    const refStr = String(referenceText || "").trim()
    if (refStr) {
      ctx.textAlign = "left"
      ctx.font = "500 22px 'Prompt', sans-serif"
      ctx.fillStyle = theme.meta
      const refLines = wrapText(ctx, refStr, innerW * 0.68).slice(0, 2)
      const refLH = 30
      const startY = footerTextY - ((refLines.length - 1) * refLH) / 2
      refLines.forEach((rl, i) => ctx.fillText(rl, marginX, startY + i * refLH))
    }

    // Right footer: Domain watermark
    ctx.textAlign = "right"
    ctx.font = "400 21px 'Prompt', sans-serif"
    ctx.fillStyle = theme.kicker
    ctx.fillText("talibclub.org", w - marginX, footerTextY)

    // 4. Center Editorial Typography Block (Auto-scaled + 8% horizontal safety margin for RTL Arabic shaping)
    const contentTop = topRuleY + 46
    const contentBot = botRuleY - 46
    const availableH = Math.max(240, contentBot - contentTop)
    const safeWrapW = innerW * 0.92

    const titleStr = String(titleText || "").trim()
    const arStr = String(arabicText || "").trim()
    const translitStr = showTranslit && transliteration ? String(transliteration).trim() : ""
    const trStr = String(translationText || "").trim()

    let scale = 1.0
    const baseAr = format.id === "story" ? 62 : format.id === "portrait" ? 54 : 48
    const baseTr = format.id === "story" ? 32 : format.id === "portrait" ? 29 : 26

    let titleSize = 27
    let arSize = baseAr
    let tlSize = 23
    let trSize = baseTr
    let titleLines = []
    let arLines = []
    let tlLines = []
    let trLines = []
    let titleLH = 0
    let arLH = 0
    let tlLH = 0
    let trLH = 0
    let blockH = 0

    for (let attempt = 0; attempt < 11; attempt++) {
      titleSize = Math.max(20, Math.round(28 * Math.min(1, scale + 0.1)))
      arSize = Math.max(22, Math.round(baseAr * scale))
      tlSize = Math.max(16, Math.round(22 * scale))
      trSize = Math.max(18, Math.round(baseTr * scale))

      ctx.direction = "ltr"
      ctx.font = `600 ${titleSize}px 'Prompt', sans-serif`
      titleLines = titleStr ? wrapText(ctx, titleStr, safeWrapW).slice(0, 2) : []
      titleLH = titleSize * 1.45

      ctx.direction = "rtl"
      ctx.font = `400 ${arSize}px 'UthmanicHafs', 'Amiri', 'Noto Naskh Arabic', serif`
      arLines = wrapText(ctx, arStr, safeWrapW)
      arLH = arSize * 1.85

      ctx.direction = "ltr"
      ctx.font = `italic 300 ${tlSize}px 'Prompt', sans-serif`
      tlLines = translitStr ? wrapText(ctx, translitStr, safeWrapW) : []
      tlLH = tlSize * 1.5

      ctx.font = `300 ${trSize}px 'Prompt', sans-serif`
      trLines = wrapText(ctx, trStr, safeWrapW)
      trLH = trSize * 1.66

      blockH =
        (titleLines.length ? titleLines.length * titleLH + 26 : 0) +
        arLines.length * arLH +
        (tlLines.length ? 24 + tlLines.length * tlLH : 0) +
        (trLines.length ? 42 + trLines.length * trLH : 0)

      if (blockH <= availableH) break
      scale *= 0.88
    }

    // Safety ellipsis if extraordinarily long
    const usedBeforeTr =
      (titleLines.length ? titleLines.length * titleLH + 26 : 0) +
      arLines.length * arLH +
      (tlLines.length ? 24 + tlLines.length * tlLH : 0)
    if (trLines.length > 0 && usedBeforeTr + 42 + trLines.length * trLH > availableH) {
      const allowed = Math.max(2, Math.floor((availableH - usedBeforeTr - 42) / trLH))
      if (trLines.length > allowed) {
        trLines = trLines.slice(0, allowed)
        trLines[trLines.length - 1] = `${trLines[trLines.length - 1].replace(/\s+\S*$/, "")}…`
      }
      blockH =
        (titleLines.length ? titleLines.length * titleLH + 26 : 0) +
        arLines.length * arLH +
        (tlLines.length ? 24 + tlLines.length * tlLH : 0) +
        (trLines.length ? 42 + trLines.length * trLH : 0)
    }

    let cursorY = Math.max(contentTop, contentTop + (availableH - blockH) / 2)

    // Draw Dua / Surah Title cleanly at top of editorial block
    if (titleLines.length > 0) {
      ctx.direction = "ltr"
      ctx.textAlign = "left"
      ctx.fillStyle = theme.accent
      ctx.font = `600 ${titleSize}px 'Prompt', sans-serif`
      for (const line of titleLines) {
        ctx.fillText(line, marginX, cursorY + titleLH * 0.5)
        cursorY += titleLH
      }
      cursorY += 26
    }

    // Draw Arabic (Right-aligned editorial poise for crisp Arabic flow!)
    ctx.direction = "rtl"
    ctx.textAlign = "right"
    ctx.fillStyle = theme.arabic
    ctx.font = `400 ${arSize}px 'UthmanicHafs', 'Amiri', 'Noto Naskh Arabic', serif`
    for (const line of arLines) {
      ctx.fillText(line, w - marginX, cursorY + arLH * 0.5)
      cursorY += arLH
    }

    // Short refined editorial accent bar separating Arabic from translation
    cursorY += 20
    ctx.save()
    ctx.fillStyle = theme.accent
    ctx.globalAlpha = 0.75
    ctx.fillRect(marginX, cursorY, 44, 3)
    ctx.restore()
    cursorY += 22

    // Transliteration (Left-aligned editorial Swiss grid)
    ctx.direction = "ltr"
    ctx.textAlign = "left"
    if (tlLines.length > 0) {
      ctx.fillStyle = theme.kicker
      ctx.font = `italic 300 ${tlSize}px 'Prompt', sans-serif`
      for (const line of tlLines) {
        ctx.fillText(line, marginX, cursorY + tlLH * 0.5)
        cursorY += tlLH
      }
      cursorY += 16
    }

    // Thai Translation (Left-aligned ragged-right — pure Kinfolk/Cereal editorial!)
    if (trLines.length > 0) {
      ctx.fillStyle = theme.translation
      ctx.font = `300 ${trSize}px 'Prompt', sans-serif`
      for (const line of trLines) {
        ctx.fillText(line, marginX, cursorY + trLH * 0.5)
        cursorY += trLH
      }
    }
  }, [arabicText, badgeText, format, kind, referenceText, showTranslit, theme, titleText, translationText, transliteration])

  useEffect(() => {
    if (!open) return
    drawCard()
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => drawCard()).catch(() => {})
    }
  }, [open, drawCard])

  if (!open) return null

  const getPngBlob = () =>
    new Promise((resolve) => {
      canvasRef.current?.toBlob((blob) => resolve(blob), "image/png", 1)
    })

  const getFileName = () => `talib-${kind}-${formatId}-${Date.now()}.png`

  const handleDownload = async () => {
    setExporting(true)
    try {
      const blob = await getPngBlob()
      if (!blob) throw new Error("no blob")
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = getFileName()
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success("บันทึกรูปการ์ดเรียบร้อยแล้ว")
    } catch {
      toast.error("ไม่สามารถสร้างไฟล์รูปภาพได้")
    } finally {
      setExporting(false)
    }
  }

  const handleNativeShare = async () => {
    setExporting(true)
    try {
      const blob = await getPngBlob()
      const file = blob ? new File([blob], getFileName(), { type: "image/png" }) : null
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: badgeText || "Talib Club",
          text: [translationText, referenceText].filter(Boolean).join("\n"),
        })
      } else {
        await handleDownload()
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        await handleDownload()
      }
    } finally {
      setExporting(false)
    }
  }

  const handleCopyText = async () => {
    const text = [
      arabicText,
      showTranslit ? transliteration : "",
      translationText,
      referenceText ? `— ${referenceText}` : "",
      "Talib Club · https://talibclub.org",
    ]
      .filter(Boolean)
      .join("\n\n")
    try {
      await navigator.clipboard.writeText(text)
      toast.success("คัดลอกข้อความเรียบร้อยแล้ว")
    } catch {
      toast.error("ไม่สามารถคัดลอกข้อความได้")
    }
  }

  return createPortal(
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100020,
        background: "rgba(0, 0, 0, 0.68)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 540,
          maxHeight: "92vh",
          overflowY: "auto",
          padding: 20,
          borderRadius: 22,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          background: "var(--card)",
          border: "1px solid var(--br)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>การ์ดแชร์สไตล์มินิมอลยุโรป</h3>
            <div style={{ fontSize: 11.5, color: "var(--t3)" }}>
              ดีไซน์แบบ Swiss Editorial · พร้อมแชร์ลง Instagram, Facebook, X และ Story
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            style={{
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "1px solid var(--br)",
              background: "var(--bg2)",
              color: "var(--t2)",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <i className="ti ti-x" style={{ fontSize: 17 }} />
          </button>
        </div>

        {/* Live High-DPI Preview */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            background: "var(--bg2)",
            borderRadius: 16,
            padding: 14,
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              width: "100%",
              maxWidth: formatId === "story" ? 195 : formatId === "portrait" ? 280 : 320,
              height: "auto",
              borderRadius: 10,
              boxShadow: "0 18px 42px rgba(0, 0, 0, 0.22)",
              display: "block",
            }}
          />
        </div>

        {/* 5 Symmetrical Editorial Swatches (Always 1 Equal Row across Desktop / Tablet / Mobile) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: 6,
          }}
          role="radiogroup"
          aria-label="เลือกโทนสีการ์ด"
        >
          {EDITORIAL_THEMES.map((t) => {
            const active = t.id === themeId
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                title={t.fullLabel}
                onClick={() => setThemeId(t.id)}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  padding: "8px 4px",
                  borderRadius: 12,
                  border: active ? "1.5px solid var(--teal)" : "0.5px solid var(--br)",
                  background: active ? "var(--teal-bg)" : "var(--bg2)",
                  color: active ? "var(--teal)" : "var(--t2)",
                  fontSize: 11,
                  fontWeight: active ? 600 : 400,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  minWidth: 0,
                  transition: "border-color 0.15s ease, background-color 0.15s ease",
                }}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: "50%",
                    background: `linear-gradient(135deg, ${t.bg[0]}, ${t.bg[1]})`,
                    border: active ? "2px solid var(--teal)" : "1px solid rgba(128,128,128,0.35)",
                    boxShadow: "inset 0 1px 2px rgba(0,0,0,0.08)",
                    flexShrink: 0,
                  }}
                />
                <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
                  {t.label}
                </span>
              </button>
            )
          })}
        </div>

        {/* Symmetrical 3-Column Format Segmented Bar + Optional Transliteration Toggle */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 4,
              padding: 3,
              borderRadius: 12,
              background: "var(--bg2)",
              border: "0.5px solid var(--br)",
            }}
            role="radiogroup"
            aria-label="เลือกสัดส่วนภาพ"
          >
            {FORMATS.map((f) => {
              const active = f.id === formatId
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFormatId(f.id)}
                  style={{
                    height: 34,
                    borderRadius: 9,
                    border: "none",
                    background: active ? "var(--teal)" : "transparent",
                    color: active ? "#fff" : "var(--t2)",
                    fontSize: 11.5,
                    fontWeight: active ? 600 : 400,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    whiteSpace: "nowrap",
                    transition: "background-color 0.15s ease, color 0.15s ease",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{f.ratio}</span>
                  <span style={{ opacity: active ? 0.95 : 0.8 }}>{f.label}</span>
                </button>
              )
            })}
          </div>

          {transliteration && (
            <label
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "7px 12px",
                borderRadius: 10,
                background: "var(--bg2)",
                border: "0.5px solid var(--br2)",
                fontSize: 12,
                color: "var(--t2)",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <span>แสดงคำอ่านภาษาไทยในการ์ด</span>
              <input
                type="checkbox"
                checked={showTranslit}
                onChange={(e) => setShowTranslit(e.target.checked)}
                style={{ accentColor: "var(--teal)", width: 15, height: 15, cursor: "pointer" }}
              />
            </label>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <button
            type="button"
            className="btn btn-teal"
            disabled={exporting}
            onClick={handleNativeShare}
            style={{ borderRadius: 12, padding: "10px 14px", fontSize: 13, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
          >
            <i className="ti ti-share-3" /> แชร์รูปการ์ด
          </button>
          <button
            type="button"
            className="btn btn-outline"
            disabled={exporting}
            onClick={handleDownload}
            style={{ borderRadius: 12, padding: "10px 14px", fontSize: 13, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
          >
            <i className="ti ti-download" /> บันทึก PNG
          </button>
        </div>

        <button
          type="button"
          className="btn btn-outline"
          onClick={handleCopyText}
          style={{ borderRadius: 12, padding: "8px 14px", fontSize: 12, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          <i className="ti ti-copy" /> คัดลอกข้อความพร้อมอ้างอิง
        </button>
      </div>
    </div>,
    document.body
  )
}
