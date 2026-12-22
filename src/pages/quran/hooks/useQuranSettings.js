import { useState, useEffect } from "react"

const VALID_MODES = new Set(["mushaf", "translation", "tafsir", "mindmap"])

export function useQuranSettings() {
  const [mode, setMode] = useState(() => {
    try {
      const m = new URL(window.location.href).searchParams.get("mode")
      if (m && VALID_MODES.has(m)) return m
    } catch { /* ignore */ }
    return "translation"
  }) // "mushaf" | "translation" | "tafsir" | "mindmap"
  const [translationKey, setTranslationKey] = useState("thai_complex") // "thai_complex" | "thai_rwwad"

  const [arabicSize, setArabicSize] = useState(() => {
    return window.innerWidth < 768 ? 26 : 32
  }) // px
  const [thaiSize, setThaiSize] = useState(15) // px
  const quranFont = "UthmanicHafs"
  
  const [tajweedEnabled, setTajweedEnabled] = useState(() => {
    return localStorage.getItem("quran-tajweed-enabled") !== "false"
  })

  useEffect(() => {
    localStorage.setItem("quran-tajweed-enabled", tajweedEnabled)
  }, [tajweedEnabled])
  
  const [showTajweedLegend, setShowTajweedLegend] = useState(false)

  return {
    mode,
    setMode,
    translationKey,
    setTranslationKey,
    arabicSize,
    setArabicSize,
    thaiSize,
    setThaiSize,
    quranFont,
    tajweedEnabled,
    setTajweedEnabled,
    showTajweedLegend,
    setShowTajweedLegend
  }
}
