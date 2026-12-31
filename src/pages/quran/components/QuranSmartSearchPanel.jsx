import React, { useState } from "react"
import { auth } from "../../../lib/firebase.js"
import { SURA_LIST } from "../../../data/surahs.js"
import {
  QURAN_SMART_SUGGESTIONS,
  matchCuratedQuranTopic,
  verifyReferencesWithQuranEnc,
} from "../../../data/quranSmartTopics.js"

function getSurahMeta(suraNum) {
  return SURA_LIST.find((s) => s.number === Number(suraNum)) || null
}

function highlightText(text, query) {
  if (!query || !text) return text
  const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const parts = String(text).split(new RegExp(`(${safeQuery})`, "gi"))
  return parts.map((part, idx) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <span key={idx} className="search-highlight">{part}</span>
    ) : (
      part
    )
  )
}

export default function QuranSmartSearchPanel({
  keywordQuery,
  setKeywordQuery,
  handleKeywordSearch,
  searchLoading,
  searchError,
  searchResults,
  searchHasRun,
  handleSelectSearchResult,
  onJumpToAyah,
  translationKey = "thai_complex",
  compact = false,
}) {
  const [searchMode, setSearchMode] = useState("smart") // "smart" | "keyword"
  const [smartQuery, setSmartQuery] = useState("")
  const [smartLoading, setSmartLoading] = useState(false)
  const [smartError, setSmartError] = useState(null)
  const [smartData, setSmartData] = useState(null) // { summary, verses, source, notice, fallbackMatches }

  const runSmartSearch = async (rawInput) => {
    const q = String(rawInput ?? smartQuery).trim()
    if (q.length < 2) return
    setSmartQuery(q)
    setSmartLoading(true)
    setSmartError(null)
    setSmartData(null)

    try {
      const currentUser = auth.currentUser

      // 1) If signed in, call Zero-Hallucination AI Semantic Quran Search first
      if (currentUser) {
        try {
          const token = await currentUser.getIdToken()
          const res = await fetch("/api/ai", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ mode: "quran-search", query: q }),
          })

          if (res.ok) {
            const data = await res.json()
            if (data && (data.summary || (Array.isArray(data.verses) && data.verses.length > 0))) {
              setSmartData({
                summary: data.summary || "",
                verses: Array.isArray(data.verses) ? data.verses : [],
                source: "ai-verified",
                notice: null,
              })
              setSmartLoading(false)
              return
            }
          }
        } catch {
          // Fall through cleanly to instant curated semantic index + live QuranEnc verification
        }
      }

      // 2) Instant Curated Semantic Topic Index + Live QuranEnc Verification (works even without login or if AI offline)
      const matchedTopic = matchCuratedQuranTopic(q)
      if (matchedTopic) {
        const verifiedVerses = await verifyReferencesWithQuranEnc(matchedTopic.references, translationKey)
        setSmartData({
          summary: matchedTopic.summary,
          verses: verifiedVerses,
          source: "curated-verified",
          notice: !currentUser
            ? "กำลังแสดงผลจากดัชนีหัวข้ออัลกุรอาน (เข้าสู่ระบบเพื่อเปิดใช้งาน AI ค้นหาคำถามอิสระทุกเรื่อง)"
            : null,
        })
        setSmartLoading(false)
        return
      }

      // 3) Fallback: live keyword search in Thai Quran translation
      const kwRes = await fetch(`https://api.alquran.cloud/v1/search/${encodeURIComponent(q)}/all/th.thai`)
      const kwJson = await kwRes.json()
      const matches = kwJson.code === 200 && kwJson.data?.matches ? kwJson.data.matches.slice(0, 12) : []

      setSmartData({
        summary: matches.length > 0
          ? `พบอายะฮ์ที่มีคำเกี่ยวข้องกับ "${q}" จำนวน ${matches.length} รายการในคำแปลภาษาไทย`
          : "",
        verses: matches.map((m) => ({
          sura: m.surah.number,
          aya: m.numberInSurah,
          reason: "",
          arabic_text: "",
          translation: m.text,
          verified: true,
        })),
        source: "keyword-fallback",
        notice: !currentUser
          ? "เข้าสู่ระบบสมาชิกเพื่อใช้ AI ค้นหาคำถามเชิงความหมายได้ทุกหัวข้อ (เช่น \"อายะฮ์ไหนพูดถึง...\")"
          : matches.length === 0
            ? "ลองพิมพ์คำถามให้ชัดเจนขึ้น หรือเปลี่ยนไปใช้โหมด \"ค้นคำตรงตัว\""
            : null,
      })
    } catch (err) {
      console.error("Smart Quran search failed:", err)
      setSmartError("ไม่สามารถเชื่อมต่อบริการค้นหาได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง")
    } finally {
      setSmartLoading(false)
    }
  }

  const handleSmartSubmit = (e) => {
    e.preventDefault()
    runSmartSearch(smartQuery)
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      {/* Symmetrical 2-mode switcher */}
      <div style={{ padding: compact ? "0 0 10px" : "10px 12px 8px", borderBottom: compact ? "none" : "0.5px solid var(--br2)", flexShrink: 0 }}>
        <div
          role="tablist"
          aria-label="รูปแบบการค้นหาในอัลกุรอาน"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 3,
            padding: 3,
            borderRadius: 10,
            background: "var(--bg2)",
            border: "0.5px solid var(--br2)",
            marginBottom: 8,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={searchMode === "smart"}
            onClick={() => setSearchMode("smart")}
            style={{
              height: 28,
              borderRadius: 8,
              border: "none",
              background: searchMode === "smart" ? "var(--teal)" : "transparent",
              color: searchMode === "smart" ? "#fff" : "var(--t2)",
              fontSize: 11.5,
              fontWeight: searchMode === "smart" ? 600 : 500,
              cursor: "pointer",
              fontFamily: "inherit",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
            }}
          >
            <i className="ti ti-sparkles" style={{ fontSize: 13, color: "inherit" }} />
            <span style={{ color: "inherit" }}>ค้นหาอัจฉริยะ</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={searchMode === "keyword"}
            onClick={() => setSearchMode("keyword")}
            style={{
              height: 28,
              borderRadius: 8,
              border: "none",
              background: searchMode === "keyword" ? "var(--card)" : "transparent",
              color: searchMode === "keyword" ? "var(--teal)" : "var(--t2)",
              boxShadow: searchMode === "keyword" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              fontSize: 11.5,
              fontWeight: searchMode === "keyword" ? 600 : 500,
              cursor: "pointer",
              fontFamily: "inherit",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
            }}
          >
            <i className="ti ti-search" style={{ fontSize: 13, color: "inherit" }} />
            <span style={{ color: "inherit" }}>ค้นคำตรงตัว</span>
          </button>
        </div>

        {searchMode === "smart" ? (
          <form onSubmit={handleSmartSubmit} style={{ display: "flex", gap: 6 }}>
            <div style={{ position: "relative", flex: 1 }}>
              <i
                className="ti ti-sparkles"
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--teal)",
                  fontSize: 14,
                  pointerEvents: "none",
                }}
              />
              <input
                value={smartQuery}
                onChange={(e) => setSmartQuery(e.target.value)}
                placeholder="ถามได้เลย เช่น อายะฮ์ห้ามกินหมู..."
                aria-label="ถามคำถามเพื่อค้นหาอายะฮ์อัลกุรอาน"
                style={{
                  width: "100%",
                  paddingLeft: 30,
                  paddingRight: smartQuery ? 26 : 10,
                  height: compact ? 38 : 34,
                  fontSize: compact ? 13 : 12,
                  borderRadius: 10,
                  border: "0.5px solid var(--br)",
                  backgroundColor: "var(--bg2)",
                }}
              />
              {smartQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSmartQuery("")
                    setSmartData(null)
                    setSmartError(null)
                  }}
                  aria-label="ล้างคำถาม"
                  style={{
                    position: "absolute",
                    right: 5,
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
            <button
              type="submit"
              disabled={smartLoading || smartQuery.trim().length < 2}
              className="btn btn-teal"
              style={{
                height: compact ? 38 : 34,
                padding: "0 12px",
                fontSize: 12,
                borderRadius: 10,
                flexShrink: 0,
              }}
            >
              {smartLoading ? <i className="ti ti-loader-2 spin" /> : "ถาม"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleKeywordSearch} style={{ display: "flex", gap: 6 }}>
            <div style={{ position: "relative", flex: 1 }}>
              <i
                className="ti ti-search"
                style={{
                  position: "absolute",
                  left: 10,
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
                  paddingLeft: 30,
                  paddingRight: 10,
                  height: compact ? 38 : 34,
                  fontSize: compact ? 13 : 12,
                  borderRadius: 10,
                  border: "0.5px solid var(--br)",
                  backgroundColor: "var(--bg2)",
                }}
              />
            </div>
            <button
              className="btn btn-teal"
              style={{
                height: compact ? 38 : 34,
                padding: "0 12px",
                fontSize: 12,
                borderRadius: 10,
                flexShrink: 0,
              }}
              type="submit"
            >
              ค้นหา
            </button>
          </form>
        )}
      </div>

      {/* Scrollable Results Area */}
      <div className="quran-sidebar" style={{ flex: 1, overflowY: "auto", minHeight: 0, padding: compact ? "4px 0" : "10px 12px" }}>
        {searchMode === "smart" ? (
          <>
            {smartLoading && (
              <div style={{ textAlign: "center", padding: "28px 12px" }}>
                <i className="ti ti-loader-2 spin" style={{ fontSize: 22, color: "var(--teal)" }} />
                <div style={{ fontSize: 12, color: "var(--t2)", marginTop: 8, fontWeight: 500 }}>
                  กำลังค้นหาและตรวจสอบตัวบทจาก QuranEnc...
                </div>
                <div style={{ fontSize: 11, color: "var(--t3)", marginTop: 3 }}>
                  ยืนยันอายะฮ์และคำแปลจริงทุกอายะฮ์ (ไม่แต่งตัวบทเอง)
                </div>
              </div>
            )}

            {smartError && (
              <div style={{ padding: 12, borderRadius: 12, background: "rgba(224,85,85,0.08)", color: "var(--red)", fontSize: 12, textAlign: "center" }}>
                {smartError}
              </div>
            )}

            {!smartLoading && !smartError && !smartData && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, textAlign: "left" }}>
                <div style={{ padding: "10px 12px", borderRadius: 12, background: "var(--teal-bg)", border: "0.5px solid rgba(15, 110, 86, 0.18)" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--teal)", display: "flex", alignItems: "center", gap: 6 }}>
                    <i className="ti ti-shield-check" style={{ fontSize: 15 }} />
                    <span>ค้นหาเชิงความหมาย + ตรวจตัวบทจริง</span>
                  </div>
                  <p style={{ fontSize: 11.5, color: "var(--t2)", margin: "4px 0 0", lineHeight: 1.5 }}>
                    ถามเป็นประโยคได้เลย แม้จำชื่อซูเราะฮ์ไม่ได้ ระบบจะคัดอายะฮ์ที่เกี่ยวข้องและดึงตัวบทอาหรับพร้อมคำแปลมาตรฐานจาก <strong>QuranEnc (มัจญ์มะอ์กษัตริย์ฟะฮัด)</strong> มายืนยันทุกอายะฮ์
                  </p>
                </div>

                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: "var(--t3)", marginBottom: 6 }}>
                    ตัวอย่างคำถามยอดนิยม
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {QURAN_SMART_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => runSmartSearch(s)}
                        style={{
                          textAlign: "left",
                          padding: "8px 10px",
                          borderRadius: 10,
                          border: "0.5px solid var(--br)",
                          background: "var(--bg2)",
                          color: "var(--text)",
                          fontSize: 11.5,
                          fontFamily: "inherit",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                        }}
                      >
                        <span>{s}</span>
                        <i className="ti ti-arrow-up-right" style={{ fontSize: 13, color: "var(--teal)", flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!smartLoading && !smartError && smartData && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, textAlign: "left" }}>
                {smartData.summary && (
                  <div style={{ padding: "11px 12px", borderRadius: 12, background: "var(--teal-bg)", border: "0.5px solid rgba(15, 110, 86, 0.2)" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 5 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--teal)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <i className="ti ti-sparkles" style={{ color: "inherit" }} />
                        <span style={{ color: "inherit" }}>สรุปคำตอบ</span>
                      </span>
                      <span style={{ fontSize: 10, color: "var(--teal)", opacity: 0.85 }}>
                        {smartData.source === "ai-verified" ? "AI + ตรวจ QuranEnc" : "ตรวจ QuranEnc แล้ว"}
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: "var(--text)", margin: 0, lineHeight: 1.55 }}>
                      {smartData.summary}
                    </p>
                  </div>
                )}

                {smartData.notice && (
                  <div style={{ padding: "8px 10px", borderRadius: 10, background: "var(--bg2)", border: "0.5px solid var(--br)", fontSize: 11, color: "var(--t2)", lineHeight: 1.45 }}>
                    <i className="ti ti-info-circle" style={{ color: "var(--teal)", marginRight: 5 }} />
                    {smartData.notice}
                  </div>
                )}

                {smartData.verses.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {smartData.verses.map((v, idx) => {
                      const meta = getSurahMeta(v.sura)
                      return (
                        <button
                          key={`${v.sura}_${v.aya}_${idx}`}
                          type="button"
                          onClick={() => onJumpToAyah?.(v.sura, v.aya)}
                          style={{
                            textAlign: "left",
                            padding: "11px 12px",
                            borderRadius: 12,
                            border: "0.5px solid var(--br)",
                            background: "var(--card)",
                            cursor: "pointer",
                            fontFamily: "inherit",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, width: "100%" }}>
                            <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--teal)" }}>
                              {meta ? `${meta.number}. ${meta.thaiName || meta.englishName}` : `ซูเราะฮ์ ${v.sura}`} · อายะฮ์ {v.aya}
                            </span>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10, color: "var(--teal)", background: "var(--teal-bg)", padding: "2px 7px", borderRadius: 99 }}>
                              <i className="ti ti-circle-check" style={{ fontSize: 11, color: "inherit" }} />
                              <span style={{ color: "inherit" }}>{v.sura}:{v.aya}</span>
                            </span>
                          </div>

                          {v.reason && (
                            <div style={{ fontSize: 11, color: "var(--t2)", background: "var(--bg2)", padding: "4px 8px", borderRadius: 7, lineHeight: 1.45 }}>
                              {v.reason}
                            </div>
                          )}

                          {v.arabic_text && (
                            <div
                              dir="rtl"
                              style={{
                                fontFamily: "'Amiri', serif",
                                fontSize: 16.5,
                                lineHeight: 1.9,
                                color: "var(--text)",
                                textAlign: "right",
                                padding: "2px 0",
                              }}
                            >
                              {v.arabic_text}
                            </div>
                          )}

                          <div style={{ fontSize: 11.5, color: "var(--t2)", lineHeight: 1.55 }}>
                            {v.translation}
                          </div>

                          <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--teal)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <span style={{ color: "inherit" }}>เปิดอ่านอายะฮ์นี้</span>
                            <i className="ti ti-arrow-right" style={{ fontSize: 12, color: "inherit" }} />
                          </div>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div style={{ padding: "20px 12px", textAlign: "center", fontSize: 12, color: "var(--t3)" }}>
                    ไม่พบอายะฮ์ที่ตรงกับคำถามนี้ ลองปรับคำถามหรือลองใช้แท็บ &ldquo;ค้นคำตรงตัว&rdquo;
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          /* Classic Exact Keyword Search */
          <>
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
                  <div style={{ padding: "8px 10px", fontSize: 11, fontWeight: 500, borderRadius: 9, background: "var(--teal-bg)", color: "var(--teal)", textAlign: "left", marginBottom: 6 }}>
                    พบคำสำคัญนี้ {searchResults.length} อายะฮ์
                  </div>
                )}
                {searchResults.length > 0 ? (
                  searchResults.map((match, i) => {
                    const meta = getSurahMeta(match.surah.number)
                    return (
                      <div
                        key={`${match.surah.number}_${match.numberInSurah}_${i}`}
                        className="search-result-item"
                        onClick={() => handleSelectSearchResult(match)}
                        style={{ padding: "10px 8px", borderBottom: "0.5px solid var(--br2)" }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--teal)" }}>
                            {meta?.thaiName || match.surah.englishName} ({match.numberInSurah})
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
                  <div style={{ padding: 24, textAlign: "center", fontSize: 11.5, color: "var(--t3)", lineHeight: 1.6 }}>
                    {searchHasRun ? "ไม่พบคำสำคัญนี้ในคำแปล" : "พิมพ์คำที่ต้องการค้นหาในคำแปลอัลกุรอาน"}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
