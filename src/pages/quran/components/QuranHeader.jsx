import React, { useState } from "react"
import toast from "react-hot-toast"
import { getSurahTheme } from "../../../data/quranThemes.js"
import { useAudio } from "../../../context/AudioContext.jsx"
import AppSelect from "../../../components/AppSelect.jsx"
import {
  OFFLINE_POPULAR_SURAHS,
  downloadPopularSurahsOfflinePack,
  getOfflinePackStatus,
  clearOfflinePack,
} from "../../../utils/offlinePack.js"

export default function QuranHeader({
  currentSuraInfo,
  selectedPage,
  playingAudio,
  audioState,
  autoplayNext,
  pause,
  resume,
  pageVerses,
  verses,
  play,
  selectedSura,
  showObjective,
  setShowObjective,
  isMobile,
  showMobileSettings,
  mode,
  setMode,
  arabicSize,
  setArabicSize,
  thaiSize,
  setThaiSize,
  tajweedEnabled,
  setTajweedEnabled,
  translationKey,
  setTranslationKey,
  setSelectedPage,
  showTajweedLegend,
  setShowTajweedLegend,
  onEnterFocus,
  sidebarCollapsed,
  onExpandSidebar,
  onOpenKhatam,
  khatamProgressPct = 0,
  hifzMode = false,
  onToggleHifz,
}) {
  const { reciterId, setReciter, reciters, setAmbientOpen } = useAudio()
  const [showDesktopSettings, setShowDesktopSettings] = useState(false)
  const [offlineStatus, setOfflineStatus] = useState(() => getOfflinePackStatus())
  const [offlineProgress, setOfflineProgress] = useState(null)

  const handleDownloadOfflineSurahs = async () => {
    if (offlineProgress) return
    setOfflineProgress({ completed: 0, total: OFFLINE_POPULAR_SURAHS.length, pct: 0 })
    try {
      const { savedCount, total } = await downloadPopularSurahsOfflinePack(translationKey, (p) => {
        setOfflineProgress(p)
      })
      setOfflineStatus(getOfflinePackStatus())
      if (savedCount > 0) {
        toast.success(`บันทึกซูเราะฮ์ยอดนิยมแบบออฟไลน์แล้ว (${savedCount}/${total} ซูเราะฮ์)`)
      } else {
        toast.error("ไม่สามารถโหลดข้อมูลออฟไลน์ได้ กรุณาตรวจสอบอินเทอร์เน็ต")
      }
    } finally {
      setOfflineProgress(null)
    }
  }

  const handleClearOfflineSurahs = async () => {
    await clearOfflinePack("surahs")
    setOfflineStatus(getOfflinePackStatus())
    toast.success("ล้างแคชซูเราะฮ์ออฟไลน์แล้ว")
  }
  const isThisSurahAudio = Number(playingAudio?.sura) === Number(selectedSura)
  const isPlayingThisSurah = isThisSurahAudio && audioState === "playing"
  const surahTheme = getSurahTheme(selectedSura)
  const settingsExpanded = isMobile ? showMobileSettings : showDesktopSettings

  const reciterOptions = reciters.map((r) => ({
    value: r.id,
    label: r.nameTh,
    sublabel: r.name,
  }))

  const translationOptions = [
    { value: "thai_complex", label: "สำนวนแปล คิงฟะฮัด (King Fahd Complex)" },
    { value: "thai_rwwad", label: "สำนวนแปล ศูนย์ Rowwad Translation Center" },
  ]

  const modeTabs = [
    { id: "translation", label: "แปลทีละอายะฮ์" },
    { id: "tafsir", label: "คำแปล + ตัฟซีร" },
    { id: "mushaf", label: "มุศฮัฟล้วน" },
    { id: "mindmap", label: "แผนภาพ", icon: "ti-sitemap" },
  ]

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", width: "100%" }}>
      {/* SERENE EDITORIAL SURAH HERO (hidden in Pure Mushaf mode so only the Mushaf book takes focus) */}
      {mode !== "mushaf" && (
      <section
        style={{
          padding: isMobile ? "18px 16px 16px" : "22px 26px 18px",
          marginBottom: 14,
          borderRadius: 20,
          background: "var(--card)",
          border: "0.5px solid var(--br)",
          textAlign: "center",
          position: "relative",
        }}
      >
        {/* Symmetrical Top-Left Sidebar Toggle (Desktop when collapsed — balances เป้าหมาย/โฟกัส on the right) */}
        {!isMobile && sidebarCollapsed && onExpandSidebar && (
          <button
            type="button"
            onClick={onExpandSidebar}
            style={{
              position: "absolute",
              top: 14,
              left: 16,
              height: 30,
              padding: "0 11px",
              borderRadius: 999,
              border: "0.5px solid var(--br)",
              background: "transparent",
              color: "var(--t2)",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontSize: 11.5,
              fontWeight: 500,
              cursor: "pointer",
              fontFamily: "inherit",
              whiteSpace: "nowrap",
            }}
            title="เปิดแถบสารบัญซูเราะฮ์"
          >
            <i className="ti ti-layout-sidebar-left-expand" style={{ fontSize: 14 }} />
            สารบัญ
          </button>
        )}

        {/* Quiet Top-Right Utility Controls (Desktop) */}
        {!isMobile && (surahTheme || onEnterFocus) && (
          <div
            style={{
              position: "absolute",
              top: 14,
              right: 16,
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            {surahTheme && (
              <button
                type="button"
                onClick={() => setShowObjective(!showObjective)}
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 999,
                  border: showObjective ? "1px solid var(--teal)" : "0.5px solid var(--br)",
                  background: showObjective ? "var(--teal-bg)" : "transparent",
                  color: showObjective ? "var(--teal)" : "var(--t3)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
                title="เป้าหมายและวัตถุประสงค์หลักของซูเราะฮ์"
              >
                <i className="ti ti-bulb" style={{ fontSize: 14 }} />
                เป้าหมาย
              </button>
            )}
            {onEnterFocus && (
              <button
                type="button"
                onClick={onEnterFocus}
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 999,
                  border: "0.5px solid var(--br)",
                  background: "transparent",
                  color: "var(--t3)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
                title="โหมดโฟกัสการอ่าน"
              >
                <i className="ti ti-arrows-maximize" style={{ fontSize: 13 }} />
                โฟกัส
              </button>
            )}
          </div>
        )}

        {/* Minimal Metadata Strip */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            fontSize: 11,
            letterSpacing: "0.06em",
            color: "var(--t3)",
            fontWeight: 500,
            marginBottom: 8,
          }}
        >
          <span style={{ color: "var(--teal)", fontWeight: 600 }}>
            ซูเราะฮ์ที่ {currentSuraInfo.number}
          </span>
          <span style={{ opacity: 0.4 }}>·</span>
          <span>{currentSuraInfo.revelationType === "Meccan" ? "มักกียะฮ์" : "มะดะนียะฮ์"}</span>
          <span style={{ opacity: 0.4 }}>·</span>
          <span>{currentSuraInfo.numberOfAyahs} อายะฮ์</span>
        </div>

        {/* Centered Arabic Calligraphy */}
        <div
          dir="rtl"
          style={{
            fontSize: isMobile ? 34 : 44,
            fontFamily: "'Amiri', serif",
            color: "var(--text)",
            lineHeight: 1.32,
            marginBottom: 4,
            fontWeight: 400,
          }}
        >
          {currentSuraInfo.name}
        </div>

        {/* Thai + Latin Surah Title & Meaning (semantic H1 for the page) */}
        <h1
          style={{
            margin: "0 0 2px",
            fontSize: isMobile ? 17 : 20,
            fontWeight: 600,
            color: "var(--text)",
            letterSpacing: "-0.01em",
          }}
        >
          {currentSuraInfo.thaiName || currentSuraInfo.englishName}
          {currentSuraInfo.thaiMeaning && (
            <span style={{ fontWeight: 400, fontSize: isMobile ? 13.5 : 15, color: "var(--t2)", marginLeft: 7 }}>
              ({currentSuraInfo.thaiMeaning})
            </span>
          )}
        </h1>
        <div style={{ marginBottom: 15, fontSize: 12.5, color: "var(--t3)", fontWeight: 400 }}>
          {currentSuraInfo.englishName} — {currentSuraInfo.englishNameTranslation}
        </div>

        {/* Clean Symmetrical Audio Bar (Desktop: 1 balanced row | Mobile: 2 clean full-width symmetrical rows) */}
        {isMobile ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              paddingTop: 14,
              borderTop: "0.5px solid var(--br2)",
            }}
          >
            {!selectedPage && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (isPlayingThisSurah && autoplayNext) {
                      pause()
                    } else if (isThisSurahAudio && audioState === "paused" && autoplayNext) {
                      resume()
                    } else {
                      const currentList = selectedPage ? pageVerses : verses
                      if (currentList.length > 0) {
                        play(
                          currentList[0].sura,
                          currentList[0].aya,
                          currentSuraInfo.englishName || "",
                          currentList,
                          true
                        )
                      }
                    }
                  }}
                  style={{
                    height: 36,
                    padding: "0 12px",
                    borderRadius: 12,
                    border:
                      isPlayingThisSurah && autoplayNext
                        ? "1px solid rgba(220, 38, 38, 0.55)"
                        : "none",
                    background:
                      isPlayingThisSurah && autoplayNext
                        ? "rgba(220, 38, 38, 0.1)"
                        : "var(--teal)",
                    color: isPlayingThisSurah && autoplayNext ? "#ef4444" : "#fff",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                  }}
                >
                  <i
                    className={
                      isPlayingThisSurah && autoplayNext
                        ? "ti ti-player-pause-filled"
                        : "ti ti-player-play-filled"
                    }
                    style={{ fontSize: 13 }}
                  />
                  {isPlayingThisSurah && autoplayNext ? "หยุดฟัง" : "ฟังทั้งซูเราะฮ์"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const currentList = selectedPage ? pageVerses : verses
                    if (!playingAudio && currentList.length > 0) {
                      play(
                        currentList[0].sura,
                        currentList[0].aya,
                        currentSuraInfo.englishName || "",
                        currentList,
                        true
                      )
                    }
                    setAmbientOpen(true)
                  }}
                  style={{
                    height: 36,
                    padding: "0 12px",
                    borderRadius: 12,
                    border: "0.5px solid var(--br)",
                    background: "var(--bg2)",
                    color: "var(--teal)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                  }}
                >
                  <i className="ti ti-movie" style={{ fontSize: 14 }} />
                  บรรยากาศ
                </button>
              </div>
            )}

            {!selectedPage && (onOpenKhatam || onToggleHifz) && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {onOpenKhatam && (
                  <button
                    type="button"
                    onClick={onOpenKhatam}
                    style={{
                      height: 34,
                      padding: "0 10px",
                      borderRadius: 12,
                      border: khatamProgressPct > 0 ? "1px solid var(--teal)" : "0.5px solid var(--br)",
                      background: khatamProgressPct > 0 ? "var(--teal-bg)" : "var(--bg2)",
                      color: khatamProgressPct > 0 ? "var(--teal)" : "var(--t2)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                      fontSize: 12,
                      fontWeight: 500,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <i className="ti ti-calendar-check" style={{ fontSize: 14 }} />
                    {khatamProgressPct > 0 ? `จบเล่ม ${khatamProgressPct}%` : "แผนจบเล่ม"}
                  </button>
                )}
                {onToggleHifz && (
                  <button
                    type="button"
                    onClick={onToggleHifz}
                    style={{
                      height: 34,
                      padding: "0 10px",
                      borderRadius: 12,
                      border: hifzMode ? "1px solid var(--teal)" : "0.5px solid var(--br)",
                      background: hifzMode ? "var(--teal-bg)" : "var(--bg2)",
                      color: hifzMode ? "var(--teal)" : "var(--t2)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                      fontSize: 12,
                      fontWeight: hifzMode ? 600 : 500,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <i className="ti ti-brain" style={{ fontSize: 14 }} />
                    {hifzMode ? "กำลังท่องจำ" : "โหมดท่องจำ"}
                  </button>
                )}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <AppSelect
                  value={reciterId}
                  onChange={setReciter}
                  options={reciterOptions}
                  ariaLabel="เลือกนักอ่านกุรอาน"
                  icon="ti-microphone"
                  size="sm"
                  fullWidth
                  minMenuWidth={240}
                />
              </div>
              {surahTheme && (
                <button
                  type="button"
                  onClick={() => setShowObjective(!showObjective)}
                  style={{
                    height: 32,
                    padding: "0 12px",
                    borderRadius: 999,
                    border: showObjective ? "1px solid var(--teal)" : "0.5px solid var(--br)",
                    background: showObjective ? "var(--teal-bg)" : "var(--bg2)",
                    color: showObjective ? "var(--teal)" : "var(--t2)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                  title="เป้าหมายซูเราะฮ์"
                >
                  <i className="ti ti-bulb" style={{ fontSize: 14 }} />
                  เป้าหมาย
                </button>
              )}
            </div>
          </div>
        ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            flexWrap: "wrap",
            paddingTop: 14,
            borderTop: "0.5px solid var(--br2)",
          }}
        >
          {!selectedPage && (
            <button
              type="button"
              onClick={() => {
                if (isPlayingThisSurah && autoplayNext) {
                  pause()
                } else if (isThisSurahAudio && audioState === "paused" && autoplayNext) {
                  resume()
                } else {
                  const currentList = selectedPage ? pageVerses : verses
                  if (currentList.length > 0) {
                    play(
                      currentList[0].sura,
                      currentList[0].aya,
                      currentSuraInfo.englishName || "",
                      currentList,
                      true
                    )
                  }
                }
              }}
              style={{
                height: 34,
                padding: "0 16px",
                borderRadius: 999,
                border:
                  isPlayingThisSurah && autoplayNext
                    ? "1px solid rgba(220, 38, 38, 0.55)"
                    : "none",
                background:
                  isPlayingThisSurah && autoplayNext
                    ? "rgba(220, 38, 38, 0.1)"
                    : "var(--teal)",
                color: isPlayingThisSurah && autoplayNext ? "#ef4444" : "#fff",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                fontWeight: 500,
                cursor: "pointer",
                fontFamily: "inherit",
                whiteSpace: "nowrap",
              }}
            >
              <i
                className={
                  isPlayingThisSurah && autoplayNext
                    ? "ti ti-player-pause-filled"
                    : "ti ti-player-play-filled"
                }
                style={{ fontSize: 13 }}
              />
              {isPlayingThisSurah && autoplayNext ? "หยุดฟัง" : "ฟังทั้งซูเราะฮ์"}
            </button>
          )}

          <AppSelect
            value={reciterId}
            onChange={setReciter}
            options={reciterOptions}
            ariaLabel="เลือกนักอ่านกุรอาน"
            icon="ti-microphone"
            size="sm"
            maxWidth={210}
            minMenuWidth={230}
          />

          {!selectedPage && (
            <button
              type="button"
              onClick={() => {
                const currentList = selectedPage ? pageVerses : verses
                if (!playingAudio && currentList.length > 0) {
                  play(
                    currentList[0].sura,
                    currentList[0].aya,
                    currentSuraInfo.englishName || "",
                    currentList,
                    true
                  )
                }
                setAmbientOpen(true)
              }}
              style={{
                height: 32,
                padding: "0 13px",
                borderRadius: 999,
                border: "1px solid var(--br)",
                background: "var(--bg2)",
                color: "var(--teal)",
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                fontWeight: 500,
                cursor: "pointer",
                fontFamily: "inherit",
                whiteSpace: "nowrap",
              }}
              title="โหมดบรรยากาศพร้อมวิดีโอธรรมชาติจริงขณะฟัง"
            >
              <i className="ti ti-movie" style={{ fontSize: 14 }} />
              บรรยากาศ
            </button>
          )}
        </div>
        )}

        {/* Inline Expandable Surah Objective */}
        {surahTheme && showObjective && (
          <div
            style={{
              marginTop: 14,
              padding: "14px 16px",
              borderRadius: 14,
              background: "var(--bg2)",
              textAlign: "left",
              fontSize: 13,
              lineHeight: 1.7,
              borderLeft: "2.5px solid var(--teal)",
            }}
          >
            <p style={{ fontWeight: 500, color: "var(--text)", margin: "0 0 8px" }}>
              {surahTheme.objective}
            </p>
            {surahTheme.keyThemes?.length > 0 && (
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  fontSize: 12,
                  color: "var(--t2)",
                }}
              >
                {surahTheme.keyThemes.map((topic, idx) => (
                  <li key={idx}>{topic}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      )}

      {/* EDITORIAL UNDERLINE MODE TABS + READING SETTINGS TOGGLE */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          borderBottom: "1px solid var(--br2)",
          marginBottom: settingsExpanded ? 12 : 16,
          paddingBottom: 0,
          overflowX: "auto",
          overflowY: "hidden",
          scrollbarWidth: "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 2 : 6 }}>
          {modeTabs.map((opt) => {
            const active = mode === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                style={{
                  border: "none",
                  borderBottom: active ? "2px solid var(--teal)" : "2px solid transparent",
                  background: "transparent",
                  color: active ? "var(--teal)" : "var(--t2)",
                  fontFamily: "inherit",
                  fontSize: isMobile ? 12 : 13,
                  fontWeight: active ? 600 : 400,
                  padding: isMobile ? "9px 9px" : "10px 12px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  marginBottom: -1,
                  transition: "color 0.16s ease, border-color 0.16s ease",
                }}
              >
                {opt.icon && <i className={`ti ${opt.icon}`} style={{ fontSize: 13 }} />}
                {opt.label}
              </button>
            )
          })}
        </div>

        {!isMobile && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 6, flexShrink: 0 }}>
            {mode === "mushaf" && sidebarCollapsed && onExpandSidebar && (
              <button
                type="button"
                onClick={onExpandSidebar}
                style={{
                  height: 30,
                  padding: "0 11px",
                  borderRadius: 999,
                  border: "1px solid var(--br)",
                  background: "transparent",
                  color: "var(--t2)",
                  fontSize: 12,
                  fontWeight: 500,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
                title="เปิดแถบสารบัญซูเราะฮ์"
              >
                <i className="ti ti-layout-sidebar-left-expand" style={{ fontSize: 14 }} />
                สารบัญ
              </button>
            )}
            {onOpenKhatam && (
              <button
                type="button"
                onClick={onOpenKhatam}
                style={{
                  height: 30,
                  padding: "0 11px",
                  borderRadius: 999,
                  border: khatamProgressPct > 0 ? "1px solid var(--teal)" : "1px solid var(--br)",
                  background: khatamProgressPct > 0 ? "var(--teal-bg)" : "transparent",
                  color: khatamProgressPct > 0 ? "var(--teal)" : "var(--t2)",
                  fontSize: 12,
                  fontWeight: 500,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
                title="วางแผนอ่านจบอัลกุรอาน (Khatam Planner)"
              >
                <i className="ti ti-calendar-check" style={{ fontSize: 14 }} />
                {khatamProgressPct > 0 ? `จบเล่ม ${khatamProgressPct}%` : "แผนจบเล่ม"}
              </button>
            )}
            {onToggleHifz && (
              <button
                type="button"
                onClick={onToggleHifz}
                style={{
                  height: 30,
                  padding: "0 11px",
                  borderRadius: 999,
                  border: hifzMode ? "1px solid var(--teal)" : "1px solid var(--br)",
                  background: hifzMode ? "var(--teal-bg)" : "transparent",
                  color: hifzMode ? "var(--teal)" : "var(--t2)",
                  fontSize: 12,
                  fontWeight: hifzMode ? 600 : 500,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
                title="โหมดท่องจำอัลกุรอาน (วนซ้ำอายะฮ์ + ซ่อน/เปิดตรวจคำ)"
              >
                <i className="ti ti-brain" style={{ fontSize: 14 }} />
                ท่องจำ
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDesktopSettings((v) => !v)}
              style={{
                height: 30,
                padding: "0 11px",
                borderRadius: 999,
                border: showDesktopSettings ? "1px solid var(--teal)" : "1px solid var(--br)",
                background: showDesktopSettings ? "var(--teal-bg)" : "transparent",
                color: showDesktopSettings ? "var(--teal)" : "var(--t2)",
                fontSize: 12,
                fontWeight: 500,
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                cursor: "pointer",
                fontFamily: "inherit",
                whiteSpace: "nowrap",
              }}
            >
              <i className="ti ti-adjustments-horizontal" style={{ fontSize: 14 }} />
              ตั้งค่าการอ่าน
            </button>
          </div>
        )}
      </div>

      {/* COLLAPSIBLE READING SETTINGS PANEL */}
      {settingsExpanded && (
        <div
          style={{
            padding: isMobile ? 14 : "16px 18px",
            marginBottom: 16,
            borderRadius: 16,
            background: "var(--card)",
            border: "0.5px solid var(--br)",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/* Font Sizes */}
          {mode !== "mindmap" && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>ขนาดตัวอักษร</span>
              <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={{ fontSize: 11.5, color: "var(--t3)" }}>อาหรับ</span>
                  <button className="size-btn" onClick={() => setArabicSize((p) => Math.max(p - 2, 20))} aria-label="ลดขนาดอักษรอาหรับ">
                    <i className="ti ti-minus" />
                  </button>
                  <span style={{ fontSize: 12, width: 22, textAlign: "center", fontWeight: 600 }}>{arabicSize}</span>
                  <button className="size-btn" onClick={() => setArabicSize((p) => Math.min(p + 2, 52))} aria-label="เพิ่มขนาดอักษรอาหรับ">
                    <i className="ti ti-plus" />
                  </button>
                </div>
                {mode !== "mushaf" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ fontSize: 11.5, color: "var(--t3)" }}>ภาษาไทย</span>
                    <button className="size-btn" onClick={() => setThaiSize((p) => Math.max(p - 1, 12))} aria-label="ลดขนาดอักษรไทย">
                      <i className="ti ti-minus" />
                    </button>
                    <span style={{ fontSize: 12, width: 22, textAlign: "center", fontWeight: 600 }}>{thaiSize}</span>
                    <button className="size-btn" onClick={() => setThaiSize((p) => Math.min(p + 1, 26))} aria-label="เพิ่มขนาดอักษรไทย">
                      <i className="ti ti-plus" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Mushaf Layout Toggle */}
          {mode === "mushaf" && (
            <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500 }}>รูปแบบการจัดหน้ามุศฮัฟ</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className={`mode-btn ${!selectedPage ? "active" : ""}`}
                  onClick={() => setSelectedPage(null)}
                  style={{ fontSize: 11.5, padding: "5px 12px", borderRadius: 99 }}
                >
                  ทีละซูเราะฮ์
                </button>
                <button
                  type="button"
                  className={`mode-btn ${selectedPage ? "active" : ""}`}
                  onClick={() => setSelectedPage(1)}
                  style={{ fontSize: 11.5, padding: "5px 12px", borderRadius: 99 }}
                >
                  ทีละหน้า (1–604)
                </button>
              </div>
            </div>
          )}

          {/* Thai Translation Selection via modern AppSelect */}
          {mode !== "mushaf" && (
            <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12, display: "flex", alignItems: isMobile ? "stretch" : "center", justifyContent: "space-between", flexDirection: isMobile ? "column" : "row", gap: 8 }}>
              <span style={{ fontSize: 12, color: "var(--t2)", fontWeight: 500, flexShrink: 0 }}>สำนวนแปลภาษาไทย</span>
              <AppSelect
                value={translationKey}
                onChange={setTranslationKey}
                options={translationOptions}
                ariaLabel="เลือกสำนวนแปลภาษาไทย"
                icon="ti-language"
                size="sm"
                fullWidth={isMobile}
                minMenuWidth={280}
                align="right"
              />
            </div>
          )}

          {/* Tajweed Toggle */}
          <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", userSelect: "none" }}>
              <input
                type="checkbox"
                checked={tajweedEnabled}
                onChange={(e) => setTajweedEnabled(e.target.checked)}
                style={{ cursor: "pointer", width: 15, height: 15, accentColor: "var(--teal)" }}
              />
              <span style={{ fontSize: 12, color: "var(--text)", fontWeight: 500 }}>
                แสดงสีตัจวีด (ช่วยออกเสียง)
              </span>
            </label>

            {tajweedEnabled && (
              <button
                type="button"
                onClick={() => setShowTajweedLegend(!showTajweedLegend)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--teal)",
                  cursor: "pointer",
                  fontSize: 11.5,
                  fontWeight: 500,
                  padding: 0,
                  textDecoration: "underline",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontFamily: "inherit",
                }}
              >
                <i className="ti ti-info-circle" /> คำอธิบายสีตัจวีด
              </button>
            )}
          </div>

          {/* One-Tap Offline Pack (Popular Surahs) */}
          <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ textAlign: "left" }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: "var(--text)", display: "flex", alignItems: "center", gap: 5 }}>
                <i className="ti ti-cloud-download" style={{ color: "var(--teal)", fontSize: 15 }} />
                แพ็กเกจอ่านออฟไลน์ (7 ซูเราะฮ์ยอดนิยม)
              </div>
              <div style={{ fontSize: 11, color: "var(--t3)", marginTop: 2 }}>
                {offlineProgress
                  ? `กำลังบันทึก ${offlineProgress.currentLabel || "..."} (${offlineProgress.completed}/${offlineProgress.total})`
                  : offlineStatus.surahsReady
                    ? `พร้อมใช้งานออฟไลน์แล้ว (${offlineStatus.surahsCount} ซูเราะฮ์ · ฟาติหะฮ์, กะฮ์ฟิ, ยาซีน, มุลก์, 3 กุล)`
                    : "ฟาติหะฮ์, กะฮ์ฟิ, ยาซีน, มุลก์, อิคลาศ, ฟะลัก, นาส"}
              </div>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {offlineStatus.surahsReady && !offlineProgress && (
                <button
                  type="button"
                  onClick={handleClearOfflineSurahs}
                  className="btn btn-outline btn-sm"
                  style={{ height: 30, padding: "0 10px", fontSize: 11.5, borderRadius: 999 }}
                >
                  ล้าง
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(offlineProgress)}
                onClick={handleDownloadOfflineSurahs}
                className="btn btn-teal btn-sm"
                style={{ height: 30, padding: "0 12px", fontSize: 11.5, borderRadius: 999 }}
              >
                <i className={`ti ${offlineProgress ? "ti-loader-2 spin" : offlineStatus.surahsReady ? "ti-refresh" : "ti-download"}`} style={{ fontSize: 13 }} />
                {offlineProgress ? `${offlineProgress.pct}%` : offlineStatus.surahsReady ? "อัปเดต" : "โหลดเก็บไว้"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tajweed Legend */}
      {tajweedEnabled && showTajweedLegend && (
        <div
          style={{
            padding: "14px 18px",
            marginBottom: 16,
            borderRadius: 14,
            background: "var(--bg2)",
            border: "0.5px solid var(--br)",
            textAlign: "left",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text)" }}>คำอธิบายสีตัจวีด</span>
            <button
              type="button"
              onClick={() => setShowTajweedLegend(false)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--t3)", fontSize: 14 }}
            >
              <i className="ti ti-x" />
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: "8px 16px", fontSize: 11.5 }}>
            {[
              ["#cc0000", "สะท้อนเสียง (Qalqalah)"],
              ["#e69138", "หน่วงเสียงจมูก (Ghunnah)"],
              ["#8e7cc3", "ซ่อนเสียง (Ikhfa)"],
              ["#38761d", "ควบกล้ำหน่วงเสียง"],
              ["#6aa84f", "ควบกล้ำไม่หน่วงเสียง"],
              ["#1155cc", "แปลงเสียง (Iqlab)"],
              ["#2b78e4", "ยืดเสียงยาว (Madd)"],
              ["#a0a0a0", "อักษรไม่ออกเสียง"],
            ].map(([color, label]) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: color, flexShrink: 0 }} />
                <span style={{ color: "var(--t2)" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
