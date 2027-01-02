import React, { useEffect, useRef, useState } from "react"
import DOMPurify from "dompurify"
import { useAudio } from "../../../context/AudioContext.jsx"
import { SURA_LIST } from "../../../data/surahs.js"
import { stripTajweedTags, cleanTajweedTags } from "../utils/quranUtils.js"

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"]
const toArabicNum = (n) =>
  String(n)
    .split("")
    .map((d) => ARABIC_DIGITS[Number(d)] || d)
    .join("")

// In-memory cache of loaded King Fahd Complex per-page QCF fonts (V2 monochrome & V4 COLRv1 Tajweed)
const loadedQcfPages = new Map() // `${variant}_${pageNum}` -> Promise<boolean>
const registeredDarkPalettes = new Set()

function ensureQcfDarkPaletteRule(pageNum) {
  if (typeof document === "undefined" || registeredDarkPalettes.has(pageNum)) return
  registeredDarkPalettes.add(pageNum)
  let styleEl = document.getElementById("qcf-v4-dark-palettes")
  if (!styleEl) {
    styleEl = document.createElement("style")
    styleEl.id = "qcf-v4-dark-palettes"
    document.head.appendChild(styleEl)
  }
  const family = `QCF_V4_P${pageNum}`
  styleEl.appendChild(
    document.createTextNode(
      `@font-palette-values --qcf-dark-p${pageNum} { font-family: '${family}'; base-palette: 1; }\n` +
      `.app.dark .mushaf-qcf-v4-p${pageNum}, body.dark .mushaf-qcf-v4-p${pageNum} { font-palette: --qcf-dark-p${pageNum}; }\n`
    )
  )
}

function loadQcfPageFont(pageNum, tajweed = false) {
  const num = Number(pageNum)
  if (!num || num < 1 || num > 604 || typeof window === "undefined" || typeof window.FontFace === "undefined") {
    return Promise.resolve(false)
  }
  const variant = tajweed ? "v4" : "v2"
  const cacheKey = `${variant}_${num}`
  if (tajweed) ensureQcfDarkPaletteRule(num)
  if (loadedQcfPages.has(cacheKey)) return loadedQcfPages.get(cacheKey)

  const family = tajweed ? `QCF_V4_P${num}` : `QCF_V2_P${num}`
  const url = tajweed
    ? `https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/woff2/p${num}.woff2`
    : `https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p${num}.woff2`
  const promise = (async () => {
    try {
      const face = new window.FontFace(family, `url(${url}) format('woff2')`, { display: "swap" })
      const loaded = await face.load()
      document.fonts.add(loaded)
      return true
    } catch {
      return false
    }
  })()
  loadedQcfPages.set(cacheKey, promise)
  return promise
}

/**
 * Authentic King Fahd Complex Medina Mushaf (15-Line Printed Edition, QCF V2).
 * Uses official per-page calligraphic fonts (`p1.woff2`..`p604.woff2`) so every
 * word, ligature, Kashida stretch, ayah rosette, and line break matches the
 * physical printed Mushaf book on both desktop and mobile.
 */
export default function MushafView({
  verses,
  arabicSize,
  quranFont,
  isMobile,
  lastRead,
  tajweedEnabled,
  setActiveAyahMenu,
  emptyMessage,
  pageNumber = null,
  onPrevPage = null,
  onNextPage = null,
  onJumpPage = null,
  onPlayPage = null,
  chromeVisible = false,
  onToggleChrome = null,
}) {
  const { playingAudio, audioState } = useAudio()
  const [hoveredKey, setHoveredKey] = useState(null)
  const [qcfReadyKey, setQcfReadyKey] = useState(null)
  const [pageDraft, setPageDraft] = useState("")
  const [flipLeaf, setFlipLeaf] = useState(null) // { html, dir: "next"|"prev", seq }
  const [dragOffset, setDragOffset] = useState(0)
  const bodyContentRef = useRef(null)
  const pendingSnapRef = useRef(null) // { html, dir, fromPage }
  const flipTimerRef = useRef(null)
  const lastRenderedKeyRef = useRef(null)
  const touchStartRef = useRef(null)

  useEffect(() => {
    setPageDraft("")
  }, [pageNumber])

  // Capture ONLY the Quran text canvas right before navigating so top header & footer stay completely still
  const captureBeforeTurn = (dir) => {
    if (!bodyContentRef.current || !pageNumber) return
    pendingSnapRef.current = {
      html: bodyContentRef.current.innerHTML,
      dir,
      fromPage: Number(pageNumber),
    }
  }

  const triggerNextPage = () => {
    if (!onNextPage) return
    captureBeforeTurn("next")
    onNextPage()
  }

  const triggerPrevPage = () => {
    if (!onPrevPage) return
    captureBeforeTurn("prev")
    onPrevPage()
  }

  const prevVersesRef = useRef(verses)

  // Launch the 180-degree front-and-back 3D paper flip the instant the new page's real verses render
  useEffect(() => {
    if (!pageNumber || !verses || verses.length === 0) return
    const versesChanged = prevVersesRef.current !== verses
    prevVersesRef.current = verses
    const firstVerseKey = `${pageNumber}:${verses[0]?.sura}:${verses[0]?.aya}`
    const prevKey = lastRenderedKeyRef.current
    if (prevKey && prevKey !== firstVerseKey && versesChanged) {
      const snap = pendingSnapRef.current
      pendingSnapRef.current = null
      if (snap && snap.html) {
        if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
        setFlipLeaf({ html: snap.html, dir: snap.dir, seq: Date.now() })
        flipTimerRef.current = setTimeout(() => setFlipLeaf(null), 700)
      }
      lastRenderedKeyRef.current = firstVerseKey
    } else if (!prevKey) {
      lastRenderedKeyRef.current = firstVerseKey
    }
  }, [pageNumber, verses])

  useEffect(() => () => {
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current)
  }, [])

  // Load current page's official King Fahd QCF font (V2 monochrome or V4 COLRv1 Tajweed) & preload neighbors
  useEffect(() => {
    if (!pageNumber) return
    let active = true
    const wantKey = `${tajweedEnabled ? "v4" : "v2"}_${Number(pageNumber)}`
    loadQcfPageFont(pageNumber, tajweedEnabled).then((ok) => {
      if (active && ok) setQcfReadyKey(wantKey)
    })
    if (pageNumber < 604) loadQcfPageFont(pageNumber + 1, tajweedEnabled)
    if (pageNumber > 1) loadQcfPageFont(pageNumber - 1, tajweedEnabled)
    return () => { active = false }
  }, [pageNumber, tajweedEnabled])

  // Keyboard page turning aligned with RTL Arabic Mushaf book (Left arrow = Next page, Right arrow = Previous page)
  useEffect(() => {
    if (!pageNumber) return
    const onKey = (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return
      if (e.key === "ArrowLeft" && onNextPage) {
        e.preventDefault()
        captureBeforeTurn("next")
        onNextPage()
      }
      if (e.key === "ArrowRight" && onPrevPage) {
        e.preventDefault()
        captureBeforeTurn("prev")
        onPrevPage()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [pageNumber, onPrevPage, onNextPage])

  const fallbackFontStack =
    quranFont === "UthmanicHafs"
      ? "'UthmanicHafs', 'Amiri', 'Noto Naskh Arabic', serif"
      : quranFont === "Amiri"
        ? "'Amiri', 'Noto Naskh Arabic', serif"
        : "'Noto Naskh Arabic', 'Amiri', serif"

  if (!verses || verses.length === 0) {
    return emptyMessage ? (
      <div
        style={{
          direction: "ltr",
          textAlign: "center",
          fontFamily: "'Prompt', sans-serif",
          fontSize: 13,
          color: "var(--t2)",
          padding: "40px 16px",
        }}
      >
        {emptyMessage}
      </div>
    ) : null
  }

  const firstSuraInfo = SURA_LIST.find((s) => Number(s.number) === Number(verses[0]?.sura))
  const juzNumber = verses[0]?.juz || null
  const hasLineLayout =
    Boolean(pageNumber) &&
    verses.some((v) => Array.isArray(v.words) && v.words.length > 0 && v.words[0].line)
  const expectedQcfKey = `${tajweedEnabled ? "v4" : "v2"}_${Number(pageNumber)}`
  const useQcfGlyphs =
    hasLineLayout &&
    qcfReadyKey === expectedQcfKey &&
    verses.some((v) => v.words?.[0]?.codeV2)

  const openVerseMenu = (v) => {
    setActiveAyahMenu({
      sura: v.sura,
      aya: v.aya,
      arabicText: v.text || v.arabic_text || "",
      verse: v,
    })
  }

  // Interactive mobile swipe gesture matching RTL Arabic Mushaf book (spine on the right):
  // Swipe right (dx > 0, pulling left edge toward right spine) -> Next page
  // Swipe left (dx < 0) -> Previous page
  const handleTouchStart = (e) => {
    if (!e.touches?.[0]) return
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, locked: null }
    setDragOffset(0)
  }
  const handleTouchMove = (e) => {
    const start = touchStartRef.current
    const touch = e.touches?.[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (start.locked === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      start.locked = Math.abs(dx) > Math.abs(dy) * 1.15 ? "h" : "v"
    }
    if (start.locked === "h") {
      const clamped = Math.max(-72, Math.min(72, dx * 0.42))
      setDragOffset(clamped)
    }
  }
  const handleTouchEnd = (e) => {
    const start = touchStartRef.current
    touchStartRef.current = null
    setDragOffset(0)
    if (!start || !e.changedTouches?.[0]) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.25) return
    if (dx > 0 && onNextPage) triggerNextPage()
    else if (dx < 0 && onPrevPage) triggerPrevPage()
  }

  // ━━━ MODE A: OFFICIAL KING FAHD 15-LINE MEDINA MUSHAF BOOK PAGE (QCF V2) ━━━
  if (hasLineLayout) {
    const isOpeningSpread = Number(pageNumber) === 1 || Number(pageNumber) === 2
    const rows = []
    const lineWords = new Map()
    const surahStarts = []

    for (const v of verses) {
      const words = v.words || []
      if (Number(v.aya) === 1 && words.length > 0) {
        surahStarts.push({ sura: Number(v.sura), firstLine: Number(words[0].line) })
      }
      for (const w of words) {
        const ln = Number(w.line)
        if (!lineWords.has(ln)) lineWords.set(ln, [])
        lineWords.get(ln).push({ word: w, verse: v })
      }
    }

    const bannerAtLine = new Map()
    const bismillahAtLine = new Map()
    for (const st of surahStarts) {
      const hasBis = st.sura !== 1 && st.sura !== 9
      if (hasBis) {
        bismillahAtLine.set(Math.max(1, st.firstLine - 1), st.sura)
        bannerAtLine.set(Math.max(0, st.firstLine - 2), st.sura)
      } else {
        bannerAtLine.set(Math.max(0, st.firstLine - 1), st.sura)
      }
    }

    const minLine = Math.min(1, ...Array.from(bannerAtLine.keys()), ...Array.from(lineWords.keys()))
    const maxLine = Math.max(isOpeningSpread ? 8 : 15, ...Array.from(lineWords.keys()))

    for (let ln = minLine; ln <= maxLine; ln++) {
      if (bannerAtLine.has(ln)) {
        const sNum = bannerAtLine.get(ln)
        const sInfo = SURA_LIST.find((s) => Number(s.number) === sNum)
        if (sInfo) rows.push({ kind: "banner", key: `banner-${sNum}-${ln}`, sInfo })
      }
      if (bismillahAtLine.has(ln)) {
        rows.push({ kind: "bismillah", key: `bis-${ln}` })
      }
      if (lineWords.has(ln)) {
        rows.push({ kind: "words", key: `line-${ln}`, line: ln, items: lineWords.get(ln) })
      }
    }

    const qcfFamily = tajweedEnabled ? `QCF_V4_P${pageNumber}` : `QCF_V2_P${pageNumber}`
    const activeFont = useQcfGlyphs ? `'${qcfFamily}', ${fallbackFontStack}` : fallbackFontStack
    const isPlayingThisPage =
      audioState === "playing" &&
      playingAudio &&
      verses.some(
        (v) =>
          Number(v.sura) === Number(playingAudio.sura) &&
          Number(v.aya) === Number(playingAudio.aya)
      )

    const submitPageJump = (e) => {
      e.preventDefault()
      const target = parseInt(pageDraft, 10)
      if (onJumpPage && target >= 1 && target <= 604) {
        captureBeforeTurn(target > Number(pageNumber) ? "next" : "prev")
        onJumpPage(target)
        setPageDraft("")
      }
    }

    const dragStyle =
      dragOffset !== 0
        ? {
            transform: `translateX(${dragOffset * 0.36}px) rotateY(${(dragOffset * 0.22).toFixed(2)}deg)`,
            transformOrigin: dragOffset > 0 ? "right center" : "left center",
            transition: "none",
          }
        : undefined

    return (
      <div className="mushaf-stage">
        <section
          className={`mushaf-sheet ${isOpeningSpread ? "is-opening" : ""} ${useQcfGlyphs ? "is-qcf" : ""}`}
          aria-label={`มุศฮัฟหน้า ${pageNumber}`}
        >
          {/* Quiet Editorial Header Bar — Stays 100% Still While Quran Pages Flip */}
          <header className="mushaf-sheet-top">
          <div className="mushaf-sheet-meta">
            {onToggleChrome && (
              <button
                type="button"
                className={`mushaf-chrome-toggle ${chromeVisible ? "is-open" : ""}`}
                onClick={onToggleChrome}
                title={chromeVisible ? "ซ่อนแถบเมนูบน-ล่างเพื่อโฟกัสมุศฮัฟ" : "แสดงแถบเมนูบน-ล่าง"}
                aria-label={chromeVisible ? "ซ่อนแถบเมนู" : "แสดงแถบเมนู"}
              >
                <i className={`ti ${chromeVisible ? "ti-arrows-minimize" : "ti-menu-2"}`} />
                <span>{chromeVisible ? "โฟกัส" : "เมนู"}</span>
              </button>
            )}
            {juzNumber && <span className="mushaf-meta-juz">ยุซอ์ {juzNumber}</span>}
            {juzNumber && <span className="mushaf-meta-dot" aria-hidden="true">·</span>}
            {onJumpPage ? (
              <form className="mushaf-page-jump" onSubmit={submitPageJump}>
                <span className="mushaf-page-label">หน้า</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={604}
                  value={pageDraft}
                  onChange={(e) => setPageDraft(e.target.value)}
                  onBlur={() => {
                    const target = parseInt(pageDraft, 10)
                    if (target >= 1 && target <= 604 && target !== Number(pageNumber)) {
                      onJumpPage(target)
                    }
                    setPageDraft("")
                  }}
                  placeholder={String(pageNumber)}
                  aria-label="ไปหน้ามุศฮัฟ 1 ถึง 604"
                  className="mushaf-page-input"
                />
                <span className="mushaf-page-total">/ 604</span>
              </form>
            ) : (
              <span className="mushaf-page-total">หน้า {pageNumber} / 604</span>
            )}
          </div>

          <div className="mushaf-sheet-right">
            {onPlayPage && (
              <button
                type="button"
                className={`mushaf-play-pill ${isPlayingThisPage ? "is-playing" : ""}`}
                onClick={onPlayPage}
                title={isPlayingThisPage ? "หยุดฟังหน้านี้" : "ฟังเสียงอ่านหน้านี้"}
              >
                <i
                  className={`ti ${
                    isPlayingThisPage ? "ti-player-pause-filled" : "ti-player-play-filled"
                  }`}
                />
                <span>{isPlayingThisPage ? "กำลังฟัง" : "ฟังหน้านี้"}</span>
              </button>
            )}
            <span className="mushaf-sheet-surah-ar" dir="rtl">
              {firstSuraInfo?.name || ""}
            </span>
          </div>
        </header>

        {/* Authentic 15-Line Medina Page Canvas — ONLY This Quran Content Area Flips in 3D */}
        <div
          className="mushaf-body-stage"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStartRef.current = null
            setDragOffset(0)
          }}
        >
          {/* Under-Page Dynamic Cast Shadow as the Old Page Lifts Off */}
          {flipLeaf && (
            <div
              key={`shadow-${flipLeaf.seq}`}
              className={`mushaf-under-shadow ${flipLeaf.dir === "next" ? "to-next" : "to-prev"}`}
              aria-hidden="true"
            />
          )}

          {/* REAL 180° Front-and-Back 3D Book Page Flip Carrying ONLY the Previous Page's Quran Lines */}
          {flipLeaf && (
            <div
              key={`flip-${flipLeaf.seq}`}
              className={`mushaf-flip-leaf ${flipLeaf.dir === "next" ? "to-next" : "to-prev"}`}
              aria-hidden="true"
            >
              <div
                className="mushaf-flip-front"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(flipLeaf.html, {
                    ADD_TAGS: ["tajweed"],
                    ADD_ATTR: ["dir", "style"],
                  }),
                }}
              />
              <div className="mushaf-flip-back" />
            </div>
          )}

          <div ref={bodyContentRef} className="mushaf-sheet-body" style={dragStyle}>
          <div
            className={`mushaf-book-lines ${useQcfGlyphs ? "is-qcf" : ""} ${useQcfGlyphs && tajweedEnabled ? `is-qcf-tajweed mushaf-qcf-v4-p${pageNumber}` : ""}`}
            style={{ fontFamily: activeFont }}
          >
            {rows.map((row) => {
              if (row.kind === "banner") {
                return (
                  <div key={row.key} className="mushaf-surah-ornate" dir="rtl">
                    <span className="mushaf-ornate-meta">
                      {row.sInfo.revelationType === "Meccan" ? "مكية" : "مدنية"}
                    </span>
                    <div className="mushaf-ornate-center">
                      <span className="mushaf-ornate-title">{row.sInfo.name}</span>
                      {row.sInfo.thaiName && (
                        <span className="mushaf-ornate-th" dir="ltr">
                          {row.sInfo.thaiName}
                        </span>
                      )}
                    </div>
                    <span className="mushaf-ornate-meta">
                      آياتها {toArabicNum(row.sInfo.numberOfAyahs)}
                    </span>
                  </div>
                )
              }

              if (row.kind === "bismillah") {
                return (
                  <div
                    key={row.key}
                    className="mushaf-bismillah-line"
                    dir="rtl"
                    style={{ fontFamily: "'Amiri', 'UthmanicHafs', serif" }}
                  >
                    بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                  </div>
                )
              }

              const isCenteredLine = useQcfGlyphs || isOpeningSpread || row.items.length <= 3
              return (
                <div
                  key={row.key}
                  dir="rtl"
                  className={`mushaf-15-line ${useQcfGlyphs ? "is-qcf-line" : ""} ${
                    isCenteredLine ? "is-centered" : ""
                  }`}
                >
                  {row.items.map(({ word, verse }, idx) => {
                    const vKey = `${verse.sura}:${verse.aya}`
                    const isActive =
                      Number(playingAudio?.sura) === Number(verse.sura) &&
                      Number(playingAudio?.aya) === Number(verse.aya)
                    const isHovered = hoveredKey === vKey
                    const isBookmarked =
                      Number(lastRead?.sura) === Number(verse.sura) &&
                      Number(lastRead?.aya) === Number(verse.aya)
                    const isEndMarker = word.type === "end"
                    const glyph = useQcfGlyphs && word.codeV2 ? word.codeV2 : word.text

                    return (
                      <span
                        key={`${word.id || idx}-${vKey}`}
                        id={idx === 0 ? `mushaf-ayah-${verse.sura}-${verse.aya}` : undefined}
                        className={`mushaf-word ${isEndMarker ? "is-end" : ""} ${isActive ? "is-active" : ""} ${
                          isHovered ? "is-hovered" : ""
                        } ${isBookmarked ? "is-bookmarked" : ""}`}
                        onMouseEnter={() => setHoveredKey(vKey)}
                        onMouseLeave={() => setHoveredKey(null)}
                        onClick={() => openVerseMenu(verse)}
                        title={`แตะอายะฮ์ [${vKey}] เพื่อฟังเสียง ดูคำแปล ตัฟซีร หรือแชร์`}
                      >
                        {glyph}
                      </span>
                    )
                  })}
                </div>
              )
            })}
          </div>
          </div>
        </div>

        {/* Single Clean Symmetrical RTL Book Page-Turn Footer (Left = Next Page, Right = Previous Page) */}
        <footer className="mushaf-sheet-foot">
          <button
            type="button"
            className="mushaf-nav-btn"
            disabled={!onNextPage}
            onClick={triggerNextPage}
          >
            <i className="ti ti-chevron-left" />
            <span>{isMobile ? "ถัดไป" : `หน้า ${Math.min(604, Number(pageNumber) + 1)}`}</span>
          </button>

          <div className="mushaf-folio-center">
            <span className="mushaf-book-folio" dir="rtl">
              {toArabicNum(pageNumber)}
            </span>
          </div>

          <button
            type="button"
            className="mushaf-nav-btn"
            disabled={!onPrevPage}
            onClick={triggerPrevPage}
          >
            <span>{isMobile ? "ก่อนหน้า" : `หน้า ${Math.max(1, Number(pageNumber) - 1)}`}</span>
            <i className="ti ti-chevron-right" />
          </button>
        </footer>

        <div className="mushaf-foot-hint">
          {isMobile
            ? "ปัดขวาไปหน้าถัดไป · ปัดซ้ายกลับหน้าก่อน · แตะอายะฮ์เพื่อฟังเสียงหรือดูคำแปล"
            : "แตะอายะฮ์เพื่อฟังเสียง ดูคำแปล หรือแชร์ · กดลูกศร ← หน้าถัดไป / → หน้าก่อน"}
        </div>
        </section>
      </div>
    )
  }

  // ━━━ MODE B: CONTINUOUS SURAH FLOW ━━━
  return (
    <section className="mushaf-sheet">
      <header className="mushaf-sheet-top">
        <div className="mushaf-sheet-meta">
          <span className="mushaf-meta-juz">
            {firstSuraInfo ? `${firstSuraInfo.thaiName || firstSuraInfo.englishName} · ${verses.length} อายะฮ์` : ""}
          </span>
        </div>
        <div className="mushaf-sheet-right">
          {onPlayPage && (
            <button type="button" className="mushaf-play-pill" onClick={onPlayPage}>
              <i className="ti ti-player-play-filled" />
              <span>ฟังทั้งซูเราะฮ์</span>
            </button>
          )}
          <span className="mushaf-sheet-surah-ar" dir="rtl">
            {firstSuraInfo?.name || ""}
          </span>
        </div>
      </header>

      <div className="mushaf-sheet-body">
        <div
          className="mushaf-flow"
          style={{
            fontSize: `${arabicSize}px`,
            fontFamily: fallbackFontStack,
            color: "var(--text)",
            direction: "rtl",
            textAlign: "justify",
            textAlignLast: "center",
            lineHeight: isMobile ? 2.25 : 2.4,
            wordSpacing: "0.06em",
            fontFeatureSettings: '"liga" 1, "calt" 1',
          }}
        >
          {verses.map((v) => {
            const isBookmarked =
              Number(lastRead?.sura) === Number(v.sura) &&
              Number(lastRead?.aya) === Number(v.aya)
            const rawText = v.arabic_text_tajweed || v.text || v.arabic_text || ""
            const displayHtml = tajweedEnabled ? cleanTajweedTags(rawText) : stripTajweedTags(rawText)
            const isActive =
              Number(playingAudio?.sura) === Number(v.sura) &&
              Number(playingAudio?.aya) === Number(v.aya)

            return (
              <span
                key={v.id}
                id={`mushaf-ayah-${v.sura}-${v.aya}`}
                className={`mushaf-ayah-span ${isActive ? "is-active" : ""} ${
                  isBookmarked ? "mushaf-ayah-bookmarked" : ""
                }`}
                onClick={() => openVerseMenu(v)}
                title={`แตะเพื่อดูคำแปล ตัฟซีร ฟังเสียง หรือแชร์ [${v.sura}:${v.aya}]`}
              >
                <span
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(displayHtml, { ADD_TAGS: ["tajweed"] }),
                  }}
                />{" "}
              </span>
            )
          })}
        </div>
      </div>

      <div className="mushaf-foot-hint" style={{ marginTop: 14 }}>
        แตะที่อายะฮ์ใดก็ได้เพื่อฟังเสียง ดูคำแปล ตัฟซีร หรือสร้างการ์ดแชร์
      </div>
    </section>
  )
}
