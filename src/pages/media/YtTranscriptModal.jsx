import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import toast from "react-hot-toast"
import { formatSeconds, getYouTubeWatchUrl, splitHighlightParts } from "./ytSearchApi.js"

export default function YtTranscriptModal({
  open,
  videoId,
  title,
  highlightStart,
  queryTerms,
  lines,
  loading,
  error,
  onClose,
  onPlayAt,
  isBookmarked,
  onToggleBookmark,
}) {
  const [filterText, setFilterText] = useState("")
  const highlightedRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setFilterText("")
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [open, videoId, onClose])

  useEffect(() => {
    if (!open || loading || !highlightedRef.current) return
    const timer = setTimeout(() => {
      highlightedRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 120)
    return () => clearTimeout(timer)
  }, [open, loading, highlightStart, lines])

  const filteredLines = useMemo(() => {
    const list = Array.isArray(lines) ? lines : []
    const q = filterText.trim().toLowerCase()
    if (!q) return list
    return list.filter((line) => String(line.text || "").toLowerCase().includes(q))
  }, [lines, filterText])

  const activeTerms = useMemo(() => {
    const list = [...(queryTerms || [])]
    if (filterText.trim().length >= 2) list.unshift(filterText.trim())
    return list
  }, [queryTerms, filterText])

  if (!open) return null

  const copyLine = (line) => {
    const ts = line.timestamp || formatSeconds(line.start)
    const link = getYouTubeWatchUrl(videoId, line.start)
    const text = `“${line.text}”\n— ${title || "วิดีโอการบรรยาย"} (${ts})\n${link}`
    navigator.clipboard?.writeText(text).then(
      () => toast.success("คัดลอกข้อความและลิงก์แล้ว"),
      () => toast.error("ไม่สามารถคัดลอกได้")
    )
  }

  return createPortal(
    <div className="yts-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="สคริปต์ฉบับเต็ม">
      <div className="yts-modal yts-transcript-modal" onClick={(e) => e.stopPropagation()}>
        <div className="yts-modal-head">
          <div className="yts-modal-title-wrap">
            <span className="yts-time-pill">
              <i className="ti ti-file-text" /> สคริปต์ฉบับเต็ม
            </span>
            <h3 className="yts-modal-title">{title || "วิดีโอการบรรยาย"}</h3>
          </div>
          <button type="button" className="yts-icon-btn" onClick={onClose} aria-label="ปิดหน้าต่างสคริปต์">
            <i className="ti ti-x" />
          </button>
        </div>

        <div className="yts-transcript-toolbar">
          <div className="yts-inline-search">
            <i className="ti ti-search" />
            <input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="ค้นหาคำภายในสคริปต์คลิปนี้..."
            />
            {filterText && (
              <button type="button" className="yts-clear-mini" onClick={() => setFilterText("")} aria-label="ล้างคำค้นหา">
                <i className="ti ti-x" />
              </button>
            )}
          </div>
          <a
            href={getYouTubeWatchUrl(videoId, highlightStart || 0)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline yts-action-btn"
          >
            <i className="ti ti-brand-youtube" /> เปิด YouTube
          </a>
        </div>

        <div className="yts-transcript-body">
          {loading ? (
            <div className="yts-center-state">
              <i className="ti ti-loader-2 spin" style={{ fontSize: 24, color: "var(--teal)" }} />
              <span>กำลังโหลดสคริปต์ฉบับเต็ม...</span>
            </div>
          ) : error ? (
            <div className="yts-center-state error">
              <i className="ti ti-alert-circle" style={{ fontSize: 24 }} />
              <span>{error}</span>
            </div>
          ) : filteredLines.length === 0 ? (
            <div className="yts-center-state">
              <span>ไม่พบข้อความที่ตรงกับการค้นหาในสคริปต์นี้</span>
            </div>
          ) : (
            <div className="yts-transcript-list">
              {filteredLines.map((line, idx) => {
                const startSec = Math.floor(Number(line.start) || 0)
                const isTarget =
                  highlightStart !== null &&
                  highlightStart !== undefined &&
                  Math.abs(startSec - Math.floor(Number(highlightStart))) <= 3
                const ts = line.timestamp || formatSeconds(startSec)
                const saved = isBookmarked?.(videoId, startSec)
                const parts = splitHighlightParts(line.text, activeTerms)

                return (
                  <div
                    key={`${startSec}-${idx}`}
                    ref={isTarget ? highlightedRef : null}
                    className={`yts-transcript-line ${isTarget ? "highlighted" : ""}`}
                  >
                    <button
                      type="button"
                      className="yts-time-pill clickable"
                      onClick={() => onPlayAt?.({ videoId, title, start: startSec, timestamp: ts, text: line.text })}
                      title="กดเพื่อเล่นวิดีโอตรงช่วงเวลานี้"
                    >
                      <i className="ti ti-player-play" /> {ts}
                    </button>

                    <div className="yts-transcript-text">
                      {parts.map((p, i) =>
                        p.match ? (
                          <mark key={i} className="yts-mark">
                            {p.text}
                          </mark>
                        ) : (
                          <span key={i}>{p.text}</span>
                        )
                      )}
                    </div>

                    <div className="yts-line-actions">
                      <button
                        type="button"
                        className={`yts-mini-icon-btn ${saved ? "saved" : ""}`}
                        onClick={() =>
                          onToggleBookmark?.({
                            videoId,
                            videoTitle: title,
                            text: line.text,
                            start: startSec,
                            timestamp: ts,
                          })
                        }
                        title={saved ? "ลบออกจากบุ๊กมาร์ก" : "บันทึกช่วงเวลานี้"}
                        aria-label="บันทึกช่วงเวลา"
                      >
                        <i className={`ti ${saved ? "ti-bookmark-filled" : "ti-bookmark"}`} />
                      </button>
                      <button
                        type="button"
                        className="yts-mini-icon-btn"
                        onClick={() => copyLine(line)}
                        title="คัดลอกข้อความและลิงก์"
                        aria-label="คัดลอก"
                      >
                        <i className="ti ti-copy" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
