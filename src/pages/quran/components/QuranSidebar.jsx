import React from 'react';
import AppSelect from "../../../components/AppSelect.jsx";

export default function QuranSidebar({
  isMobile,
  sidebarCollapsed,
  setSidebarCollapsed,
  sidebarTab,
  setSidebarTab,
  navMode,
  setNavMode,
  search,
  setSearch,
  filteredSurahs,
  selectedSura,
  setSelectedSura,
  selectedPage,
  setSelectedPage,
  setTargetScrollAyah,
  targetScrollAyah,
  JUZ_STARTS,
  handleSelectPage,
  pageInput,
  setPageInput,
  handleKeywordSearch,
  keywordQuery,
  setKeywordQuery,
  searchLoading,
  searchError,
  searchResults,
  searchHasRun,
  handleSelectSearchResult,
  setIsMobileNavOpen,
  mode,
  currentSuraInfo,
  showMobileSettings,
  setShowMobileSettings
}) {
  // Unified 4-segment view state: "surah" | "juz" | "page" | "search"
  const activePanel = sidebarTab === "search" ? "search" : navMode
  const selectPanel = (panel) => {
    if (panel === "search") {
      setSidebarTab("search")
    } else {
      setSidebarTab("surah")
      setNavMode(panel)
    }
  }

  const sidebarSegments = [
    { id: "surah", label: "ซูเราะฮ์" },
    { id: "juz", label: "ยุซอ์" },
    { id: "page", label: "หน้า" },
    { id: "search", label: "ค้นหา", icon: "ti-search" },
  ]

  return (
    <>
        {!isMobile ? (
          sidebarCollapsed ? null : (
          <aside
            aria-label="สารบัญอัลกุรอาน"
            style={{
              width: 284,
              transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              flexShrink: 0,
              height: "calc(100vh - 108px)",
              position: "sticky",
              top: 20,
              zIndex: 10,
            }}
          >
              {/* ONE Unified Editorial Card — Zero Double-Stacked Tabs */}
              <div
                style={{
                  width: 284,
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  background: "var(--card)",
                  border: "0.5px solid var(--br)",
                  borderRadius: 20,
                  overflow: "hidden",
                }}
              >
                {/* Unified Header: Single 4-Column Symmetrical Segmented Bar + Collapse */}
                <div
                  style={{
                    padding: "12px 12px 10px",
                    borderBottom: "0.5px solid var(--br2)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div
                      role="tablist"
                      aria-label="โหมดสารบัญอัลกุรอาน"
                      style={{
                        flex: 1,
                        display: "grid",
                        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                        gap: 2,
                        padding: 3,
                        borderRadius: 11,
                        background: "var(--bg2)",
                        border: "0.5px solid var(--br2)",
                      }}
                    >
                      {sidebarSegments.map((seg) => {
                        const isActive = activePanel === seg.id
                        return (
                          <button
                            key={seg.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => selectPanel(seg.id)}
                            style={{
                              height: 28,
                              padding: "0 4px",
                              borderRadius: 8,
                              border: "none",
                              background: isActive ? "var(--card)" : "transparent",
                              color: isActive ? "var(--teal)" : "var(--t2)",
                              boxShadow: isActive ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                              fontSize: 11.5,
                              fontWeight: isActive ? 600 : 400,
                              cursor: "pointer",
                              fontFamily: "inherit",
                              whiteSpace: "nowrap",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 3,
                              transition: "all 0.15s ease",
                            }}
                          >
                            {seg.label}
                          </button>
                        )
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSidebarCollapsed(true)}
                      title="ซ่อนแถบสารบัญ"
                      aria-label="ซ่อนแถบสารบัญ"
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 9,
                        border: "0.5px solid var(--br2)",
                        background: "transparent",
                        color: "var(--t3)",
                        display: "grid",
                        placeItems: "center",
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      <i className="ti ti-layout-sidebar-left-collapse" style={{ fontSize: 16 }}></i>
                    </button>
                  </div>

                  {/* Contextual Inline Search Input inside the same card header */}
                  {activePanel === "surah" && (
                    <div style={{ position: "relative" }}>
                      <i
                        className="ti ti-search"
                        style={{
                          position: "absolute",
                          left: 11,
                          top: "50%",
                          transform: "translateY(-50%)",
                          color: "var(--t3)",
                          fontSize: 14,
                          pointerEvents: "none",
                        }}
                      />
                      <input
                        placeholder="ค้นหาชื่อซูเราะฮ์ (ไทย / อังกฤษ / เลข)..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        style={{
                          width: "100%",
                          paddingLeft: 32,
                          paddingRight: search ? 28 : 10,
                          height: 34,
                          fontSize: 12,
                          borderRadius: 10,
                          border: "0.5px solid var(--br)",
                          backgroundColor: "var(--bg2)",
                        }}
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => setSearch("")}
                          aria-label="ล้างคำค้นหา"
                          style={{
                            position: "absolute",
                            right: 6,
                            top: "50%",
                            transform: "translateY(-50%)",
                            width: 22,
                            height: 22,
                            border: "none",
                            background: "transparent",
                            color: "var(--t3)",
                            cursor: "pointer",
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          <i className="ti ti-x" style={{ fontSize: 13 }} />
                        </button>
                      )}
                    </div>
                  )}

                  {activePanel === "search" && (
                    <form onSubmit={handleKeywordSearch} style={{ display: "flex", gap: 6 }}>
                      <div style={{ position: "relative", flex: 1 }}>
                        <i
                          className="ti ti-search"
                          style={{
                            position: "absolute",
                            left: 11,
                            top: "50%",
                            transform: "translateY(-50%)",
                            color: "var(--t3)",
                            fontSize: 14,
                            pointerEvents: "none",
                          }}
                        />
                        <input
                          placeholder="ค้นหาคำในคำแปล เช่น สวรรค์, สุกร..."
                          value={keywordQuery}
                          onChange={(e) => setKeywordQuery(e.target.value)}
                          style={{
                            width: "100%",
                            paddingLeft: 32,
                            paddingRight: 10,
                            height: 34,
                            fontSize: 12,
                            borderRadius: 10,
                            border: "0.5px solid var(--br)",
                            backgroundColor: "var(--bg2)",
                          }}
                        />
                      </div>
                      <button
                        className="btn btn-teal"
                        style={{ height: 34, padding: "0 12px", fontSize: 11.5, borderRadius: 10 }}
                        type="submit"
                      >
                        ค้นหา
                      </button>
                    </form>
                  )}
                </div>

                {/* Scrollable Body inside Unified Card */}
                {activePanel === "surah" && (
                  <div className="quran-sidebar" style={{ padding: "6px 8px 10px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto", minHeight: 0 }}>
                    {filteredSurahs.map((s) => {
                      const isSelected = selectedSura === s.number
                      return (
                        <div key={s.number} style={{ display: "flex", flexDirection: "column" }}>
                          <div
                            className={`surah-item ${isSelected ? "active" : ""}`}
                            onClick={() => {
                              setSelectedPage(null)
                              setSelectedSura(s.number)
                              setTargetScrollAyah(null)
                            }}
                            style={{
                              padding: "9px 10px",
                              borderRadius: 12,
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 600,
                                  width: 24,
                                  height: 24,
                                  borderRadius: 8,
                                  background: isSelected ? "var(--teal)" : "var(--bg2)",
                                  color: isSelected ? "#fff" : "var(--t3)",
                                  display: "grid",
                                  placeItems: "center",
                                  flexShrink: 0,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {s.number}
                              </span>
                              <div style={{ textAlign: "left", minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: isSelected ? 600 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {s.thaiName || s.englishName}
                                </div>
                                <div style={{ fontSize: 10, color: "var(--t3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {s.thaiMeaning || s.englishNameTranslation}
                                </div>
                              </div>
                            </div>
                            <div style={{ textAlign: "right", flexShrink: 0 }}>
                              <div style={{ fontSize: 14.5, fontFamily: "'Amiri', serif", lineHeight: 1.2 }}>{s.name}</div>
                              <div style={{ fontSize: 9.5, color: "var(--t3)" }}>{s.numberOfAyahs} อายะฮ์</div>
                            </div>
                          </div>

                          {isSelected && (
                            <div
                              style={{
                                margin: "4px 4px 6px",
                                padding: "10px",
                                borderRadius: 12,
                                background: "var(--bg2)",
                                border: "0.5px solid var(--br2)",
                              }}
                            >
                              <div style={{ fontSize: 10.5, color: "var(--t3)", marginBottom: 7, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <span>กระโดดไปอายะฮ์</span>
                                <span style={{ fontVariantNumeric: "tabular-nums" }}>1–{s.numberOfAyahs}</span>
                              </div>
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                                  gap: 4,
                                  maxHeight: 156,
                                  overflowY: "auto",
                                }}
                              >
                                {Array.from({ length: s.numberOfAyahs }, (_, i) => i + 1).map((a) => (
                                  <button
                                    key={a}
                                    type="button"
                                    onClick={() => setTargetScrollAyah(a)}
                                    style={{
                                      width: "100%",
                                      aspectRatio: "1/1",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      borderRadius: 7,
                                      fontSize: 11,
                                      fontWeight: targetScrollAyah === a ? 600 : 500,
                                      background: targetScrollAyah === a ? "var(--teal)" : "var(--card)",
                                      color: targetScrollAyah === a ? "#fff" : "var(--text)",
                                      border: targetScrollAyah === a ? "none" : "0.5px solid var(--br)",
                                      cursor: "pointer",
                                      transition: "all 0.14s ease",
                                    }}
                                  >
                                    {a}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {filteredSurahs.length === 0 && (
                      <div style={{ padding: 28, textAlign: "center", fontSize: 12, color: "var(--t3)" }}>
                        ไม่พบซูเราะฮ์ที่ตรงกับคำค้นหา
                      </div>
                    )}
                  </div>
                )}

                {activePanel === "juz" && (
                  <div className="quran-sidebar" style={{ padding: "6px 8px 10px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto", minHeight: 0 }}>
                    {JUZ_STARTS.map((j) => (
                      <div
                        key={j.juz}
                        className="surah-item"
                        onClick={() => {
                          setSelectedPage(null)
                          setSelectedSura(j.sura)
                          setTargetScrollAyah(j.ayah)
                        }}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 12,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div style={{ textAlign: "left" }}>
                          <div style={{ fontSize: 12.5, fontWeight: 500 }}>ยุซอ์ที่ {j.juz}</div>
                          <div style={{ fontSize: 10.5, color: "var(--teal)" }}>
                            เริ่มซูเราะฮ์ที่ {j.sura} · อายะฮ์ {j.ayah}
                          </div>
                        </div>
                        <i className="ti ti-chevron-right" style={{ fontSize: 13, color: "var(--t3)" }} />
                      </div>
                    ))}
                  </div>
                )}

                {activePanel === "page" && (
                  <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 14 }}>
                    <div style={{ textAlign: "left" }}>
                      <span style={{ fontSize: 11.5, color: "var(--t2)", fontWeight: 500, display: "block", marginBottom: 6 }}>
                        พิมพ์เลขหน้ามุศฮัฟ (1 – 604)
                      </span>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (pageInput) handleSelectPage(pageInput)
                        }}
                        style={{ display: "flex", gap: 6 }}
                      >
                        <input
                          placeholder="เช่น 50"
                          type="number"
                          min="1"
                          max="604"
                          value={pageInput}
                          onChange={(e) => setPageInput(e.target.value)}
                          style={{
                            flex: 1,
                            height: 36,
                            fontSize: 12.5,
                            borderRadius: 10,
                            border: "0.5px solid var(--br)",
                            backgroundColor: "var(--bg2)",
                            padding: "0 12px",
                          }}
                        />
                        <button className="btn btn-teal" style={{ height: 36, fontSize: 12, padding: "0 16px", borderRadius: 10 }} type="submit">
                          ไป
                        </button>
                      </form>
                    </div>

                    <div style={{ borderTop: "0.5px solid var(--br2)", paddingTop: 12, textAlign: "left" }}>
                      <span style={{ fontSize: 11.5, color: "var(--t2)", fontWeight: 500, display: "block", marginBottom: 8 }}>
                        ทางลัดหน้ายอดนิยม
                      </span>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
                        {[
                          { label: "อัล-ฟาติหะฮ์", page: 1 },
                          { label: "อายะตุลกุรซีย์", page: 42 },
                          { label: "อัล-กะฮ์ฟิ", page: 293 },
                          { label: "ยาซีน", page: 440 },
                          { label: "อัล-มุลก์", page: 562 },
                          { label: "ยุซอ์อัมมะ", page: 582 },
                        ].map((item) => (
                          <button
                            key={item.page}
                            type="button"
                            onClick={() => handleSelectPage(item.page)}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 10,
                              border: "0.5px solid var(--br)",
                              background: "var(--bg2)",
                              color: "var(--text)",
                              fontSize: 11.5,
                              textAlign: "left",
                              cursor: "pointer",
                              fontFamily: "inherit",
                              display: "flex",
                              flexDirection: "column",
                              gap: 1,
                            }}
                          >
                            <span style={{ fontWeight: 500 }}>{item.label}</span>
                            <span style={{ fontSize: 10, color: "var(--t3)" }}>หน้า {item.page}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activePanel === "search" && (
                  <div className="quran-sidebar" style={{ padding: 0, display: "flex", flexDirection: "column", overflowY: "auto", minHeight: 0 }}>
                    {searchLoading && (
                      <div style={{ textAlign: "center", padding: 28 }}>
                        <i className="ti ti-loader-2 spin" style={{ fontSize: 20, color: "var(--teal)" }} />
                        <div style={{ fontSize: 11.5, color: "var(--t3)", marginTop: 6 }}>กำลังค้นหา...</div>
                      </div>
                    )}

                    {searchError && (
                      <div style={{ color: "var(--red)", fontSize: 11.5, padding: 14, textAlign: "center" }}>
                        {searchError}
                      </div>
                    )}

                    {!searchLoading && !searchError && (
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        {searchResults.length > 0 && (
                          <div style={{ padding: "9px 14px", fontSize: 11, fontWeight: 500, borderBottom: "0.5px solid var(--br2)", background: "var(--teal-bg)", color: "var(--teal)", textAlign: "left" }}>
                            พบคำสำคัญนี้ {searchResults.length} อายะฮ์
                          </div>
                        )}
                        {searchResults.length > 0 ? (
                          searchResults.map((match, i) => {
                            const highlightText = (text, query) => {
                              if (!query) return text
                              const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
                              const parts = text.split(new RegExp(`(${safeQuery})`, "gi"))
                              return parts.map((part, idx) =>
                                part.toLowerCase() === query.toLowerCase()
                                  ? <span key={idx} className="search-highlight">{part}</span>
                                  : part
                              )
                            }

                            return (
                              <div
                                key={`${match.surah.number}_${match.numberInSurah}_${i}`}
                                className="search-result-item"
                                onClick={() => {
                                  handleSelectSearchResult(match)
                                  setIsMobileNavOpen(false)
                                }}
                                style={{ padding: "11px 14px", borderBottom: "0.5px solid var(--br2)" }}
                              >
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--teal)" }}>
                                    ซูเราะฮ์ {match.surah.englishName} ({match.numberInSurah})
                                  </span>
                                  <span style={{ fontSize: 9.5, color: "var(--t3)" }}>
                                    [{match.surah.number}:{match.numberInSurah}]
                                  </span>
                                </div>
                                <div style={{ fontSize: 11.5, color: "var(--text)", lineHeight: 1.5, textAlign: "left" }}>
                                  {highlightText(match.text, keywordQuery)}
                                </div>
                              </div>
                            )
                          })
                        ) : (
                          <div style={{ padding: 28, textAlign: "center", fontSize: 11.5, color: "var(--t3)", lineHeight: 1.6 }}>
                            {searchHasRun ? "ไม่พบคำสำคัญนี้ในคำแปล" : "พิมพ์คำที่ต้องการค้นหาในอัลกุรอาน"}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
          </aside>
          )
        ) : (
          /* SLEEK SINGLE-ROW MOBILE QURAN BAR (Compact & Symmetrical, Zero Stacked Clutter) */
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 8px",
              background: "var(--card)",
              border: "0.5px solid var(--br)",
              borderRadius: 14,
              marginBottom: 10,
              boxShadow: "0 2px 10px rgba(0,0,0,0.025)",
            }}
          >
            {/* Primary Surah / Page Drawer Trigger */}
            <button
              type="button"
              onClick={() => {
                setSidebarTab("surah")
                setNavMode(mode === "mushaf" && selectedPage ? "page" : "surah")
                setIsMobileNavOpen(true)
              }}
              style={{
                flex: 1,
                minWidth: 0,
                height: 34,
                padding: "0 11px",
                borderRadius: 10,
                border: "0.5px solid var(--br)",
                background: "var(--bg2)",
                color: "var(--text)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "inherit",
                cursor: "pointer",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <i className="ti ti-book-2" style={{ fontSize: 15, color: "var(--teal)", flexShrink: 0 }} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {mode === "mushaf" && selectedPage
                    ? `หน้า ${selectedPage} / 604`
                    : `${currentSuraInfo.number}. ${currentSuraInfo.thaiName || currentSuraInfo.englishName}`}
                </span>
              </span>
              <i className="ti ti-chevron-down" style={{ fontSize: 13, color: "var(--t3)", flexShrink: 0 }} />
            </button>

            {/* Compact Ayah Jump (when not in Mushaf page mode) */}
            {!(mode === "mushaf" && selectedPage) && (
              <AppSelect
                value={targetScrollAyah ? String(targetScrollAyah) : ""}
                onChange={(val) => {
                  if (val) setTargetScrollAyah(parseInt(val, 10))
                }}
                ariaLabel="เลือกอายะฮ์"
                placeholder="อายะฮ์"
                size="sm"
                maxWidth={92}
                minMenuWidth={145}
                align="right"
                options={[
                  { value: "", label: "อายะฮ์" },
                  ...Array.from({ length: currentSuraInfo.numberOfAyahs }, (_, i) => ({
                    value: String(i + 1),
                    label: `อายะฮ์ ${i + 1}`,
                  })),
                ]}
              />
            )}

            {/* Quick Search Icon */}
            <button
              type="button"
              onClick={() => {
                setSidebarTab("search")
                setIsMobileNavOpen(true)
              }}
              aria-label="ค้นหาในอัลกุรอาน"
              title="ค้นหาในอัลกุรอาน"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                border: "0.5px solid var(--br)",
                background: "var(--bg2)",
                color: "var(--t2)",
                display: "grid",
                placeItems: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <i className="ti ti-search" style={{ fontSize: 16 }} />
            </button>

            {/* Settings Toggle Icon */}
            <button
              type="button"
              onClick={() => setShowMobileSettings(!showMobileSettings)}
              aria-label="ตั้งค่าการอ่าน"
              title="ตั้งค่าการอ่าน"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                border: showMobileSettings ? "1px solid var(--teal)" : "0.5px solid var(--br)",
                background: showMobileSettings ? "var(--teal-bg)" : "var(--bg2)",
                color: showMobileSettings ? "var(--teal)" : "var(--t2)",
                display: "grid",
                placeItems: "center",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <i className="ti ti-adjustments-horizontal" style={{ fontSize: 16 }} />
            </button>
          </div>
        )}

    </>
  );
}
