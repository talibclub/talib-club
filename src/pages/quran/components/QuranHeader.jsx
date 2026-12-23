import React, { useState } from 'react';
import { getSurahTheme } from "../../../data/quranThemes.js";
import { usePWA } from "../../../hooks/usePWA.js";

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
  onEnterFocus
}) {
  const { isInstallable, isInstalled, installApp } = usePWA();
  const [showInstallTip, setShowInstallTip] = useState(false);
  const isThisSurahAudio = Number(playingAudio?.sura) === Number(selectedSura);
  const isPlayingThisSurah = isThisSurahAudio && audioState === "playing";
  return (
    <>
          {/* SURAH SUMMARY CARD */}
          <div className="card" style={{ padding: isMobile ? "16px" : "18px 22px", marginBottom: 16, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: "1 1 180px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className="badge badge-teal" style={{ fontSize: 10 }}>ซูเราะห์ที่ {currentSuraInfo.number}</span>
                  <span className="badge badge-acc" style={{ fontSize: 10 }}>
                    {currentSuraInfo.revelationType === "Meccan" ? "มักกียะฮ์" : "มะดะนียะฮ์"}
                  </span>
                </div>
                <h2 style={{ marginTop: 6, marginBottom: 2, fontSize: 18, fontWeight: 600 }}>
                  {currentSuraInfo.englishName}{" "}
                  <span style={{ fontWeight: 300, fontSize: 13, color: "var(--t2)" }}>({currentSuraInfo.englishNameTranslation})</span>
                </h2>
                <div style={{ fontSize: 11.5, color: "var(--t2)" }}>
                  จำนวน {currentSuraInfo.numberOfAyahs} อายะฮ์
                </div>
              </div>

              {/* Arabic Big Calligraphy Name */}
              <div style={{ fontSize: isMobile ? 28 : 34, fontFamily: "'Amiri', serif", color: "var(--teal)", lineHeight: 1.35, whiteSpace: "nowrap" }}>
                {currentSuraInfo.name}
              </div>
            </div>

            {/* Symmetrical Action Row */}
            <div style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))",
              gap: 8,
              paddingTop: 12,
              borderTop: "0.5px solid var(--br2)",
            }}>
              {!selectedPage && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (isPlayingThisSurah && autoplayNext) {
                      pause()
                    } else if (isThisSurahAudio && audioState === "paused" && autoplayNext) {
                      resume()
                    } else {
                      const currentList = selectedPage ? pageVerses : verses
                      if (currentList.length > 0) {
                        play(currentList[0].sura, currentList[0].aya, currentSuraInfo.englishName || "", currentList, true)
                      }
                    }
                  }}
                  style={{
                    gridColumn: isMobile && !isInstalled ? "1 / -1" : undefined,
                    background: (isPlayingThisSurah && autoplayNext) ? "rgba(220, 38, 38, 0.08)" : "var(--teal)",
                    border: (isPlayingThisSurah && autoplayNext) ? "0.5px solid #dc2626" : "0.5px solid var(--teal)",
                    color: (isPlayingThisSurah && autoplayNext) ? "#dc2626" : "#fff",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: 12,
                    padding: "9px 12px",
                    borderRadius: 12,
                    cursor: "pointer",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    transition: "all 0.2s"
                  }}
                >
                  <i className={(isPlayingThisSurah && autoplayNext) ? "ti ti-player-pause" : "ti ti-player-play"} style={{ fontSize: 14 }}></i>
                  {(isPlayingThisSurah && autoplayNext) ? "หยุดเล่นเสียง" : "ฟังเสียงทั้งซูเราะฮ์"}
                </button>
              )}
              {onEnterFocus && (
                <button
                  type="button"
                  className="btn"
                  onClick={onEnterFocus}
                  style={{
                    background: "var(--bg2)",
                    border: "0.5px solid var(--br)",
                    color: "var(--text)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: 12,
                    padding: "9px 12px",
                    borderRadius: 12,
                    cursor: "pointer",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                  }}
                  title="ซ่อนแถบข้างและการ์ดส่วนเกินเพื่อโฟกัสการอ่าน"
                >
                  <i className="ti ti-arrows-maximize" style={{ fontSize: 14 }} />
                  โหมดโฟกัส
                </button>
              )}
              {!isInstalled && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (isInstallable) {
                      installApp();
                    } else {
                      setShowInstallTip(v => !v);
                    }
                  }}
                  style={{
                    background: "var(--bg2)",
                    border: "0.5px solid var(--br)",
                    color: "var(--t2)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: 12,
                    padding: "9px 12px",
                    borderRadius: 12,
                    cursor: "pointer",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                  }}
                  title="ติดตั้งอัลกุรอานลงหน้าจอมือถือ"
                >
                  <i className="ti ti-download" style={{ fontSize: 14 }} />
                  ลงมือถือ
                </button>
              )}
            </div>
          </div>

          {showInstallTip && (
            <div className="card" style={{ padding: "12px 16px", marginBottom: 14, background: "var(--teal-bg)", border: "0.5px solid rgba(15,110,86,0.28)", fontSize: 12, lineHeight: 1.7 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <strong style={{ color: "var(--teal)" }}>วิธีติดตั้งอัลกุรอานไว้บนหน้าจอมือถือ</strong>
                <button type="button" onClick={() => setShowInstallTip(false)} style={{ background: "none", border: "none", color: "var(--t3)", cursor: "pointer" }} aria-label="ปิด">
                  <i className="ti ti-x" />
                </button>
              </div>
              <div><strong>iPhone (Safari):</strong> กดปุ่มแชร์ด้านล่าง → เลือก <strong>เพิ่มไปยังหน้าจอโฮม</strong></div>
              <div><strong>Android (Chrome):</strong> กดเมนูจุด 3 จุดมุมขวาบน → เลือก <strong>ติดตั้งแอป / เพิ่มลงหน้าจอหลัก</strong> (กดค้างไอคอนเพื่อเข้าอัลกุรอาน/แผนภาพได้ทันที)</div>
            </div>
          )}

          {/* SURAH OBJECTIVE CARD */}
          {getSurahTheme(selectedSura) && (
            <div className="card" style={{ padding: "14px 18px", marginBottom: 16, borderTop: "3px solid var(--teal)", background: "var(--bg3)" }}>
              <div
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}
                onClick={() => setShowObjective(!showObjective)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500, fontSize: 13, color: "var(--teal)" }}>
                  <i className="ti ti-bulb" style={{ fontSize: 16 }}></i>
                  เป้าหมายและวัตถุประสงค์หลักของซูเราะฮ์
                </div>
                <i className={`ti ${showObjective ? "ti-chevron-up" : "ti-chevron-down"}`} style={{ fontSize: 14, color: "var(--t2)" }}></i>
              </div>

              {showObjective && (
                <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.6 }}>
                  <p style={{ fontWeight: 500, color: "var(--text)", margin: "0 0 8px 0" }}>
                    {getSurahTheme(selectedSura).objective}
                  </p>
                  {getSurahTheme(selectedSura).keyThemes && getSurahTheme(selectedSura).keyThemes.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <span style={{ fontSize: 11, color: "var(--t2)", fontWeight: 600, display: "block", marginBottom: 4 }}>ประเด็นสำคัญประจำบท:</span>
                      <ul style={{ margin: 0, paddingLeft: 16, display: "flex", flexDirection: "column", gap: 3, fontSize: 12, color: "var(--t3)" }}>
                        {getSurahTheme(selectedSura).keyThemes.map((topic, idx) => (
                          <li key={idx}>{topic}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* CONTROLS CARD */}
          {(!isMobile || showMobileSettings) && (
            <div className="card" style={{ padding: isMobile ? "14px" : "16px 20px", marginBottom: 20, display: "flex", flexDirection: "column", gap: 14 }}>
              {isMobile ? (
                // MOBILE LAYOUT
                <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
                  {/* Mode Segmented Control — Balanced 2x2 Grid on Mobile */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 4, background: "var(--quran-br2)", padding: 4, borderRadius: 12, width: "100%", border: "0.5px solid var(--quran-br2)" }}>
                    {[
                      { id: "translation", label: "แปลทีละอายะฮ์" },
                      { id: "tafsir", label: "คำแปล + ตัฟซีร" },
                      { id: "mushaf", label: "มุศฮัฟล้วน" },
                      { id: "mindmap", label: "แผนภาพซูเราะฮ์" },
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`mode-btn ${mode === opt.id ? "active" : ""}`}
                        onClick={() => setMode(opt.id)}
                        style={{
                          padding: "8px 6px",
                          borderRadius: 8,
                          border: "none",
                          background: mode === opt.id ? "var(--quran-teal)" : "transparent",
                          color: mode === opt.id ? "#fff" : "var(--quran-t2)",
                          fontSize: "11.5px",
                          fontWeight: mode === opt.id ? 600 : 400,
                          cursor: "pointer",
                          transition: "all 0.2s ease",
                          textAlign: "center",
                          whiteSpace: "nowrap",
                          lineHeight: 1.3
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Sizer Stepper Grid (hidden in Mindmap mode) */}
                  {mode !== "mindmap" && (
                  <div style={{ display: "grid", gridTemplateColumns: mode === "mushaf" ? "1fr" : "1fr 1fr", gap: 6, width: "100%" }}>
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "var(--quran-br2)",
                      padding: "6px 12px",
                      borderRadius: 10,
                      border: "0.5px solid var(--quran-br)",
                      flex: 1
                    }}>
                      <span style={{ fontSize: 11, fontWeight: 500, color: "var(--quran-t2)" }}>อาหรับ</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button
                          className="size-btn"
                          onClick={() => setArabicSize(prev => Math.max(prev - 2, 20))}
                          title="ย่อขนาดอักษรอาหรับ"
                          style={{
                            width: 24, height: 24, borderRadius: "50%", border: "none",
                            background: "var(--quran-card-bg)", color: "var(--quran-text)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer", boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
                          }}
                        >
                          <i className="ti ti-minus" style={{ fontSize: 10 }}></i>
                        </button>
                        <span style={{ fontSize: 12, width: 20, textAlign: "center", fontWeight: 600 }}>{arabicSize}</span>
                        <button
                          className="size-btn"
                          onClick={() => setArabicSize(prev => Math.min(prev + 2, 52))}
                          title="ขยายขนาดอักษรอาหรับ"
                          style={{
                            width: 24, height: 24, borderRadius: "50%", border: "none",
                            background: "var(--quran-card-bg)", color: "var(--quran-text)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer", boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
                          }}
                        >
                          <i className="ti ti-plus" style={{ fontSize: 10 }}></i>
                        </button>
                      </div>
                    </div>

                    {mode !== "mushaf" && (
                      <div style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: "var(--quran-br2)",
                        padding: "6px 12px",
                        borderRadius: 10,
                        border: "0.5px solid var(--quran-br)",
                        flex: 1
                      }}>
                        <span style={{ fontSize: 11, fontWeight: 500, color: "var(--quran-t2)" }}>ภาษาไทย</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <button
                            className="size-btn"
                            onClick={() => setThaiSize(prev => Math.max(prev - 1, 12))}
                            title="ย่อขนาดอักษรไทย"
                            style={{
                              width: 24, height: 24, borderRadius: "50%", border: "none",
                              background: "var(--quran-card-bg)", color: "var(--quran-text)",
                              display: "flex", alignItems: "center", justifyContent: "center",
                              cursor: "pointer", boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
                            }}
                          >
                            <i className="ti ti-minus" style={{ fontSize: 10 }}></i>
                          </button>
                          <span style={{ fontSize: 12, width: 20, textAlign: "center", fontWeight: 600 }}>{thaiSize}</span>
                          <button
                            className="size-btn"
                            onClick={() => setThaiSize(prev => Math.min(prev + 1, 26))}
                            title="ขยายขนาดอักษรไทย"
                            style={{
                              width: 24, height: 24, borderRadius: "50%", border: "none",
                              background: "var(--quran-card-bg)", color: "var(--quran-text)",
                              display: "flex", alignItems: "center", justifyContent: "center",
                              cursor: "pointer", boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
                            }}
                          >
                            <i className="ti ti-plus" style={{ fontSize: 10 }}></i>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                </div>
              ) : (
                // DESKTOP/TABLET LAYOUT
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  {/* Mode Select Buttons */}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={`mode-btn ${mode === "translation" ? "active" : ""}`}
                      onClick={() => setMode("translation")}
                    >
                      แปลทีละอายะฮ์
                    </button>
                    <button
                      type="button"
                      className={`mode-btn ${mode === "tafsir" ? "active" : ""}`}
                      onClick={() => setMode("tafsir")}
                    >
                      คำแปล + ตัฟซีรย่อ
                    </button>
                    <button
                      type="button"
                      className={`mode-btn ${mode === "mushaf" ? "active" : ""}`}
                      onClick={() => setMode("mushaf")}
                    >
                      มุศฮัฟล้วน
                    </button>
                    <button
                      type="button"
                      className={`mode-btn ${mode === "mindmap" ? "active" : ""}`}
                      onClick={() => setMode("mindmap")}
                    >
                      <i className="ti ti-sitemap" style={{ marginRight: 4, fontSize: 13 }} />
                      แผนภาพซูเราะฮ์
                    </button>
                  </div>

                  {/* Font Resizing Controls (hidden in Mindmap mode) */}
                  {mode !== "mindmap" && (
                  <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 11, color: "var(--quran-t2)" }}>อาหรับ:</span>
                      <button className="size-btn" onClick={() => setArabicSize(prev => Math.max(prev - 2, 20))} title="ย่อขนาดอักษรอาหรับ"><i className="ti ti-minus"></i></button>
                      <span style={{ fontSize: 11, width: 22, textAlign: "center", fontWeight: 500 }}>{arabicSize}</span>
                      <button className="size-btn" onClick={() => setArabicSize(prev => Math.min(prev + 2, 52))} title="ขยายขนาดอักษรอาหรับ"><i className="ti ti-plus"></i></button>
                    </div>
                    {mode !== "mushaf" && (
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 11, color: "var(--quran-t2)" }}>ภาษาไทย:</span>
                        <button className="size-btn" onClick={() => setThaiSize(prev => Math.max(prev - 1, 12))} title="ย่อขนาดอักษรไทย"><i className="ti ti-minus"></i></button>
                        <span style={{ fontSize: 11, width: 22, textAlign: "center", fontWeight: 500 }}>{thaiSize}</span>
                        <button className="size-btn" onClick={() => setThaiSize(prev => Math.min(prev + 1, 26))} title="ขยายขนาดอักษรไทย"><i className="ti ti-plus"></i></button>
                      </div>
                    )}
                  </div>
                  )}
                </div>
              )}

              {/* Mushaf Page-by-page Toggle */}
              {mode === "mushaf" && (
                <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", textAlign: "left" }}>
                  <span style={{ fontSize: 11, color: "var(--t2)", fontWeight: 500 }}>รูปแบบการจัดหน้ามุศฮัฟ:</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      className={`mode-btn ${!selectedPage ? "active" : ""}`}
                      onClick={() => setSelectedPage(null)}
                      style={{ fontSize: 10, padding: "4px 10px", borderRadius: 12 }}
                    >
                      อ่านทีละซูเราะฮ์
                    </button>
                    <button
                      className={`mode-btn ${selectedPage ? "active" : ""}`}
                      onClick={() => setSelectedPage(1)}
                      style={{ fontSize: 10, padding: "4px 10px", borderRadius: 12 }}
                    >
                      อ่านทีละหน้า (1 - 604)
                    </button>
                  </div>
                </div>
              )}

              {/* Translation Selection (Hidden in Mushaf mode) */}
              {mode !== "mushaf" && (
                <div style={{
                  borderTop: "0.5px solid var(--br2)",
                  paddingTop: 12,
                  display: "flex",
                  flexDirection: isMobile ? "column" : "row",
                  alignItems: isMobile ? "flex-start" : "center",
                  gap: isMobile ? 6 : 10
                }}>
                  <span style={{ fontSize: 11, color: "var(--t2)", fontWeight: 500, flexShrink: 0 }}>สำนวนแปลความหมายไทย:</span>
                  <div style={{ position: "relative", width: "100%", maxWidth: "100%" }}>
                    <select
                      value={translationKey}
                      onChange={e => setTranslationKey(e.target.value)}
                      style={{
                        width: "100%",
                        height: 38,
                        padding: "0 36px 0 12px",
                        borderRadius: 8,
                        border: "0.5px solid var(--br)",
                        fontSize: 12,
                        fontFamily: "'Prompt', sans-serif",
                        background: "var(--inp)",
                        color: "var(--text)",
                        appearance: "none",
                        WebkitAppearance: "none",
                        cursor: "pointer",
                        outline: "none",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        overflow: "hidden"
                      }}
                    >
                      <option value="thai_complex">สำนวนแปลความหมาย คิงฟะฮัด (King Fahd Complex)</option>
                      <option value="thai_rwwad">สำนวนแปลความหมาย ศูนย์ Rowwad Translation Center</option>
                    </select>
                    <i className="ti ti-chevron-down" style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--quran-teal)", fontSize: 13, pointerEvents: "none" }}></i>
                  </div>
                </div>
              )}

              {/* Font & Tajweed Customization Bar */}
              <div style={{
                borderTop: "0.5px solid var(--br2)",
                paddingTop: 12,
                display: "flex",
                flexDirection: isMobile ? "column" : "row",
                justifyContent: "space-between",
                alignItems: isMobile ? "stretch" : "center",
                gap: 12,
                textAlign: "left"
              }}>

                <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", userSelect: "none" }}>
                    <input
                      type="checkbox"
                      checked={tajweedEnabled}
                      onChange={e => setTajweedEnabled(e.target.checked)}
                      style={{ cursor: "pointer", width: 14, height: 14, accentColor: "var(--quran-teal)" }}
                    />
                    <span style={{ fontSize: 11, color: "var(--quran-text)", fontWeight: 500 }}>
                      แสดงสีตัจวีด (ช่วยออกเสียง)
                    </span>
                  </label>

                  {tajweedEnabled && (
                    <button
                      onClick={() => setShowTajweedLegend(!showTajweedLegend)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--quran-teal)",
                        cursor: "pointer",
                        fontSize: 11,
                        fontWeight: 500,
                        padding: 0,
                        textDecoration: "underline",
                        display: "flex",
                        alignItems: "center",
                        gap: 4
                      }}
                    >
                      <i className="ti ti-info-circle"></i> คำอธิบายสีตัจวีด
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tajweed Legend Panel */}
          {tajweedEnabled && showTajweedLegend && (
            <div className="card" style={{
              padding: "16px 20px",
              marginBottom: 20,
              background: "var(--quran-br2)",
              borderColor: "var(--quran-br)",
              textAlign: "left",
              animation: "slideDown 0.2s ease"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--quran-text)", display: "flex", alignItems: "center", gap: 6 }}>
                  <i className="ti ti-book" style={{ color: "var(--quran-teal)" }}></i> คำอธิบายสัญลักษณ์และสีตัจวีด (Tajweed Guide)
                </span>
                <button
                  onClick={() => setShowTajweedLegend(false)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "var(--quran-t3)", fontSize: 14 }}
                >
                  <i className="ti ti-x"></i>
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap: "10px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#cc0000" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>สะท้อนเสียง (Qalqalah):</strong> สีแดง
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#e69138" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>หน่วงเสียงขึ้นจมูก (Ghunnah):</strong> สีส้ม
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#8e7cc3" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>ซ่อนเสียง (Ikhfa):</strong> สีม่วง
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#38761d" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>ควบกล้ำหน่วงเสียง:</strong> สีเขียวเข้ม
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#6aa84f" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>ควบกล้ำไม่หน่วงเสียง:</strong> สีเขียวอ่อน
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#1155cc" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>แปลงเสียงเป็น ม.ม้า (Iqlab):</strong> สีน้ำเงินอมฟ้า
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#2b78e4" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>ยืดเสียงยาว (Madd):</strong> สีฟ้า/น้ำเงิน
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
                  <span style={{ display: "inline-block", width: 12, height: 12, borderRadius: "50%", background: "#a0a0a0" }}></span>
                  <strong style={{ color: "var(--quran-text)" }}>อักษรที่ไม่ต้องออกเสียง:</strong> สีเทา
                </div>
              </div>
            </div>
          )}

    </>
  );
}
