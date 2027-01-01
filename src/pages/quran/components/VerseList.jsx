import React, { useState } from 'react';
import DOMPurify from 'dompurify';
import { useAudio } from '../../../context/AudioContext.jsx';
import { SURA_LIST } from '../../../data/surahs.js';
import { stripTajweedTags, cleanTajweedTags } from '../utils/quranUtils.js';
import IslamicShareCardModal from '../../../components/IslamicShareCardModal.jsx';

export default function VerseList({
  verses,
  selectedPage,
  pageVerses,
  updateLastRead,
  lastRead,
  handleOpenBookmarkModal,
  getBookmarkForVerse,
  arabicSize,
  quranFont,
  tajweedEnabled,
  thaiSize,
  mode,
  isMobile,
  hifzMode = false,
  hifzMaskMode = "first_word",
  revealedAyahs = {},
  revealedWordCounts = {},
  masteredAyahs = {},
  onToggleRevealAyah,
  onPeekNextWord,
  onToggleMastered,
  loopRange = null,
}) {
  const { playingAudio, audioState, play, pause, resume } = useAudio();
  const [shareVerse, setShareVerse] = useState(null);
  const [peekedWordKeys, setPeekedWordKeys] = useState({});

  const toggleWordPeek = (wordKey) => {
    setPeekedWordKeys((prev) => ({ ...prev, [wordKey]: !prev[wordKey] }));
  };

  return (
    <>

                  <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 16 : 24, maxWidth: 780, margin: "0 auto", width: "100%" }}>
                    {verses.map(v => {
                      const bookmark = getBookmarkForVerse(v.aya, v.sura)
                      const isReciting = Number(playingAudio?.sura) === Number(v.sura) && Number(playingAudio?.aya) === Number(v.aya)
                      const isInLoop = Boolean(
                        loopRange &&
                        Number(loopRange.sura) === Number(v.sura) &&
                        Number(v.aya) >= Number(loopRange.startAya) &&
                        Number(v.aya) <= Number(loopRange.endAya)
                      )
                      const isMasked = Boolean(hifzMode && hifzMaskMode !== "show" && !revealedAyahs[v.aya])
                      const isMastered = Boolean(masteredAyahs[`${v.sura}:${v.aya}`])
                      const plainArabic = stripTajweedTags(v.arabic_text || v.arabic_text_tajweed || "").trim()
                      const arabicWords = plainArabic ? plainArabic.split(/\s+/) : []
                      const extraRevealed = Number(revealedWordCounts[v.aya] || 0)
                      const isWordVisible = (wIdx) => {
                        if (!isMasked) return true
                        if (peekedWordKeys[`${v.aya}:${wIdx}`]) return true
                        if (hifzMaskMode === "first_word") {
                          const baseCue = arabicWords.length > 7 ? 2 : 1
                          return wIdx < baseCue + extraRevealed
                        }
                        if (hifzMaskMode === "cloze") {
                          return wIdx % 2 === 0 || wIdx < extraRevealed * 2
                        }
                        // full mode: reveal progressively with "เปิดคำถัดไป"
                        return wIdx < extraRevealed
                      }
                      const hiddenRemaining = isMasked
                        ? arabicWords.reduce((acc, _, idx) => acc + (isWordVisible(idx) ? 0 : 1), 0)
                        : 0
                      return (
                        <div
                          key={v.id}
                          id={`ayah-${v.aya}`}
                          style={{
                            borderBottom: "0.5px solid var(--br2)",
                            display: "flex",
                            flexDirection: "column",
                            gap: isMobile ? 14 : 18,
                            padding: isMobile ? "18px 2px 22px" : "22px 12px 26px",
                            transition: "all 0.3s ease",
                            backgroundColor: isReciting
                              ? "rgba(45, 190, 160, 0.06)"
                              : isInLoop
                                ? "rgba(15, 118, 110, 0.035)"
                                : "transparent",
                            borderLeft: isReciting
                              ? "3px solid var(--quran-teal)"
                              : isInLoop
                                ? "3px solid rgba(15, 118, 110, 0.35)"
                                : "3px solid transparent",
                            borderRadius: isReciting || isInLoop ? "10px" : "0"
                          }}
                        >
                          {/* Verse marker and quiet action buttons */}
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--teal)", background: "var(--teal-bg)", padding: "2px 9px", borderRadius: 99, fontFamily: "'IBM Plex Mono', monospace" }}>
                                {v.sura}:{v.aya}
                              </span>
                              {isInLoop && (
                                <span style={{ fontSize: 10.5, fontWeight: 600, color: "var(--teal)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                                  <i className="ti ti-repeat" style={{ fontSize: 12 }} />
                                  วนซ้ำ
                                </span>
                              )}
                              {hifzMode && (
                                <button
                                  type="button"
                                  onClick={() => onToggleMastered?.(v.sura, v.aya)}
                                  className={`hifz-master-btn ${isMastered ? "is-done" : ""}`}
                                  title={isMastered ? "ยกเลิกสถานะจำได้แล้ว" : "ทำเครื่องหมายว่าจำอายะฮ์นี้ได้แล้ว"}
                                >
                                  <i className={`ti ${isMastered ? "ti-circle-check-filled" : "ti-circle-check"}`} />
                                  <span>{isMastered ? "จำได้แล้ว" : "เช็กจำได้"}</span>
                                </button>
                              )}
                            </div>

                            <div style={{ display: "flex", gap: isMobile ? 4 : 8, alignItems: "center" }}>
                              {/* Listen to this Ayah button */}
                              <button
                                type="button"
                                onClick={() => {
                                  const isCurrent = Number(playingAudio?.sura) === Number(v.sura) && Number(playingAudio?.aya) === Number(v.aya)
                                  if (isCurrent && audioState === "playing") {
                                    pause()
                                  } else if (isCurrent && audioState === "paused") {
                                    resume()
                                  } else {
                                    const currentList = selectedPage ? pageVerses : verses
                                    play(v.sura, v.aya, SURA_LIST.find(s => Number(s.number) === Number(v.sura))?.englishName || "", currentList, true)
                                  }
                                }}
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                  color: (Number(playingAudio?.sura) === Number(v.sura) && Number(playingAudio?.aya) === Number(v.aya) && audioState === "playing") ? "var(--teal)" : "var(--t3)",
                                  padding: isMobile ? "6px 8px" : "5px 9px",
                                  borderRadius: 8,
                                  fontSize: 15,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4
                                }}
                                title="ฟังเสียงอายะฮ์นี้"
                                aria-label="ฟังเสียงอายะฮ์นี้"
                              >
                                <i className={(Number(playingAudio?.sura) === Number(v.sura) && Number(playingAudio?.aya) === Number(v.aya) && audioState === "playing") ? "ti ti-player-pause" : "ti ti-player-play"}></i>
                                {!isMobile && (
                                  <span style={{ fontSize: 11, fontFamily: "'Prompt', sans-serif" }}>
                                    {(Number(playingAudio?.sura) === Number(v.sura) && Number(playingAudio?.aya) === Number(v.aya) && audioState === "playing") ? "หยุด" : "ฟัง"}
                                  </span>
                                )}
                              </button>

                              {/* Bookmark reading position */}
                              <button
                                type="button"
                                onClick={() => {
                                  updateLastRead(v.sura, v.aya)
                                }}
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                  color: (lastRead?.sura === v.sura && lastRead?.aya === v.aya) ? "var(--teal)" : "var(--t3)",
                                  padding: isMobile ? "6px 8px" : "5px 9px",
                                  borderRadius: 8,
                                  fontSize: 15,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4
                                }}
                                title="คั่นจุดนี้เป็นจุดอ่านล่าสุด"
                                aria-label="คั่นจุดนี้เป็นจุดอ่านล่าสุด"
                              >
                                <i className={(lastRead?.sura === v.sura && lastRead?.aya === v.aya) ? "ti ti-flag-2-filled" : "ti ti-flag-2"}></i>
                                {!isMobile && (
                                  <span style={{ fontSize: 11, fontFamily: "'Prompt', sans-serif" }}>
                                    {(lastRead?.sura === v.sura && lastRead?.aya === v.aya) ? "คั่นแล้ว" : "คั่นหน้า"}
                                  </span>
                                )}
                              </button>

                              {/* Bookmark reflection note */}
                              <button
                                type="button"
                                onClick={() => handleOpenBookmarkModal(v, bookmark)}
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                  color: bookmark ? "var(--teal)" : "var(--t3)",
                                  padding: isMobile ? "6px 8px" : "5px 9px",
                                  borderRadius: 8,
                                  fontSize: 15,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4
                                }}
                                title={bookmark ? "แก้ไขข้อคิด/ยกเลิกการบันทึก" : "บันทึกอายะฮ์นี้และจดข้อคิด"}
                                aria-label="บันทึกอายะฮ์นี้"
                              >
                                <i className={bookmark ? "ti ti-bookmark-filled" : "ti ti-bookmark"}></i>
                                {!isMobile && (
                                  <span style={{ fontSize: 11, fontFamily: "'Prompt', sans-serif" }}>
                                    {bookmark ? "บันทึกแล้ว" : "บันทึก"}
                                  </span>
                                )}
                              </button>

                              {/* Share card for this ayah */}
                              <button
                                type="button"
                                onClick={() => {
                                  const suraInfo = SURA_LIST.find(s => Number(s.number) === Number(v.sura))
                                  setShareVerse({
                                    arabic: stripTajweedTags(v.arabic_text || v.arabic_text_tajweed || ""),
                                    translation: v.translation || "",
                                    reference: `ซูเราะฮ์ ${suraInfo?.englishName || v.sura} [${v.sura}:${v.aya}]`,
                                  })
                                }}
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                  color: "var(--t3)",
                                  padding: isMobile ? "6px 8px" : "5px 9px",
                                  borderRadius: 8,
                                  fontSize: 15,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4
                                }}
                                title="สร้างการ์ดแชร์อายะฮ์นี้"
                                aria-label="สร้างการ์ดแชร์อายะฮ์นี้"
                              >
                                <i className="ti ti-share-3"></i>
                                {!isMobile && (
                                  <span style={{ fontSize: 11, fontFamily: "'Prompt', sans-serif" }}>แชร์</span>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Arabic text (Word-by-word Tarteel-style masking in Hifz mode) */}
                          <div
                            className="arabic-font"
                            style={{
                              fontSize: `${arabicSize}px`,
                              lineHeight: 2.35,
                              fontFamily: quranFont === "UthmanicHafs" ? "'UthmanicHafs', 'Amiri', 'Noto Naskh Arabic', serif" : quranFont === "Amiri" ? "'Amiri', 'Noto Naskh Arabic', serif" : "'Noto Naskh Arabic', 'Amiri', serif",
                              color: "var(--text)",
                              paddingRight: 2,
                              position: "relative",
                            }}
                          >
                            {isMasked ? (
                              <div className="hifz-word-flow" dir="rtl">
                                {arabicWords.map((word, wIdx) => {
                                  const visible = isWordVisible(wIdx)
                                  return (
                                    <button
                                      key={wIdx}
                                      type="button"
                                      onClick={() => toggleWordPeek(`${v.aya}:${wIdx}`)}
                                      className={`hifz-word-chip ${visible ? "is-shown" : "is-hidden"}`}
                                      title={visible ? "แตะเพื่อซ่อนคำนี้" : "แตะเพื่อเปิดดูคำนี้"}
                                    >
                                      <span>{word}</span>
                                    </button>
                                  )
                                })}
                              </div>
                            ) : tajweedEnabled ? (
                              <span dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(cleanTajweedTags(v.arabic_text_tajweed || v.arabic_text), { ADD_TAGS: ['tajweed'] }) }} />
                            ) : (
                              <span dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(stripTajweedTags(v.arabic_text_tajweed || v.arabic_text), { ADD_TAGS: ['tajweed'] }) }} />
                            )}

                            {hifzMode && hifzMaskMode !== "show" && (
                              <div className="hifz-ayah-tools" dir="ltr">
                                {isMasked && hiddenRemaining > 0 && (
                                  <button
                                    type="button"
                                    className="hifz-mini-btn"
                                    onClick={() => onPeekNextWord?.(v.aya)}
                                  >
                                    <i className="ti ti-sparkles" />
                                    เปิดคำถัดไป ({hiddenRemaining} คำที่ซ่อน)
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="hifz-mini-btn accent"
                                  onClick={() => onToggleRevealAyah?.(v.aya)}
                                >
                                  <i className={`ti ${isMasked ? "ti-eye" : "ti-eye-off"}`} />
                                  {isMasked ? "เปิดทั้งอายะฮ์" : "ซ่อนเพื่อฝึกอีกครั้ง"}
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Thai Translation */}
                          <div
                            style={{
                              fontFamily: "var(--font-body)",
                              fontSize: `${thaiSize}px`,
                              lineHeight: 1.88,
                              letterSpacing: "0.01em",
                              color: mode === "tafsir" ? "var(--t2)" : "var(--text)",
                              fontWeight: 400
                            }}
                          >
                            {v.translation}
                          </div>

                          {/* Thai Exegesis / Tafsir Block */}
                          {mode === "tafsir" && v.tafsir && (
                            <div className="tafsir-box">
                              <div style={{ fontSize: 11, fontWeight: 500, color: "var(--teal)", marginBottom: 4 }}>
                                คำอธิบายความหมายย่อ (ตัฟซีร):
                              </div>
                              <div style={{ fontFamily: "var(--font-body)", fontSize: `${thaiSize - 0.5}px`, lineHeight: 1.78, color: "var(--text)", fontWeight: 400 }}>
                                {v.tafsir}
                              </div>
                            </div>
                          )}

                          {/* User saved notes / reflections (ประโยชน์ที่ได้รับ) */}
                          {bookmark && (
                            <div style={{
                              background: "rgba(45, 190, 160, 0.04)",
                              borderTop: "2px solid var(--teal)",
                              padding: "10px 12px",
                              borderRadius: "8px",
                              marginTop: 8,
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "flex-start",
                              gap: 10
                            }}>
                              <div style={{ flex: 1 }}>
                                <span style={{ fontSize: 10, color: "var(--teal)", fontWeight: 600, display: "block", marginBottom: 2 }}>
                                  ข้อคิดและประโยชน์ที่คุณจดบันทึกไว้:
                                </span>
                                <p style={{ fontSize: 12, margin: 0, color: "var(--text)", fontStyle: bookmark.notes ? "normal" : "italic" }}>
                                  {bookmark.notes || "ไม่มีข้อความบันทึก (กดที่ปุ่มบันทึกเพื่อเพิ่มข้อคิด)"}
                                </p>
                              </div>
                              <button
                                onClick={() => handleOpenBookmarkModal(v, bookmark)}
                                style={{ background: "none", border: "none", color: "var(--teal)", cursor: "pointer", fontSize: 12, padding: 4 }}
                                title="แก้ไขบันทึก"
                              >
                                <i className="ti ti-edit"></i>
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
      <IslamicShareCardModal
        open={Boolean(shareVerse)}
        onClose={() => setShareVerse(null)}
        kind="quran"
        badgeText="อัลกุรอานอัลกะรีม"
        arabicText={shareVerse?.arabic}
        translationText={shareVerse?.translation}
        referenceText={shareVerse?.reference}
      />
    </>
  );
}
