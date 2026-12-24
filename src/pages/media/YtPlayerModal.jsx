import { useEffect } from "react"
import { createPortal } from "react-dom"
import { formatSeconds, getYouTubeEmbedUrl, getYouTubeWatchUrl } from "./ytSearchApi.js"

export default function YtPlayerModal({
  video,
  onClose,
  onSelectMatch,
  onOpenTranscript,
  isBookmarked,
  onToggleBookmark,
}) {
  useEffect(() => {
    if (!video) return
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
  }, [video, onClose])

  if (!video) return null

  const activeStart = Math.max(0, Math.floor(Number(video.start) || 0))
  const activeTimestamp = video.timestamp || formatSeconds(activeStart)
  const embedUrl = getYouTubeEmbedUrl(video.videoId, activeStart)
  const watchUrl = getYouTubeWatchUrl(video.videoId, activeStart)
  const saved = isBookmarked?.(video.videoId, activeStart)
  const matches = Array.isArray(video.matches) ? video.matches : []

  return createPortal(
    <div className="yts-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={video.title || "เล่นวิดีโอ"}>
      <div className="yts-modal yts-player-modal" onClick={(e) => e.stopPropagation()}>
        <div className="yts-modal-head">
          <div className="yts-modal-title-wrap">
            <span className="yts-time-pill active">
              <i className="ti ti-player-play" /> {activeTimestamp}
            </span>
            <h3 className="yts-modal-title">{video.title || "วิดีโอการบรรยาย"}</h3>
          </div>
          <button type="button" className="yts-icon-btn" onClick={onClose} aria-label="ปิดหน้าต่างวิดีโอ">
            <i className="ti ti-x" />
          </button>
        </div>

        <div className="yts-iframe-wrap">
          <iframe
            key={`${video.videoId}-${activeStart}`}
            src={embedUrl}
            title={video.title || "YouTube Video Player"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>

        {video.text && (
          <div className="yts-player-quote">
            <i className="ti ti-quote" />
            <span>{video.text}</span>
          </div>
        )}

        <div className="yts-player-actions">
          <button
            type="button"
            className={`btn ${saved ? "btn-primary" : "btn-outline"} yts-action-btn`}
            onClick={() =>
              onToggleBookmark?.({
                videoId: video.videoId,
                videoTitle: video.title,
                text: video.text || "",
                start: activeStart,
                timestamp: activeTimestamp,
              })
            }
          >
            <i className={`ti ${saved ? "ti-bookmark-filled" : "ti-bookmark"}`} />
            {saved ? "บันทึกแล้ว" : "บันทึกช่วงเวลานี้"}
          </button>

          {onOpenTranscript && (
            <button
              type="button"
              className="btn btn-outline yts-action-btn"
              onClick={() => onOpenTranscript({ videoId: video.videoId, title: video.title, start: activeStart })}
            >
              <i className="ti ti-file-text" />
              อ่านสคริปต์เต็ม
            </button>
          )}

          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline yts-action-btn"
          >
            <i className="ti ti-brand-youtube" />
            เปิดใน YouTube
          </a>
        </div>

        {matches.length > 1 && (
          <div className="yts-player-jumpbar">
            <div className="yts-jumpbar-label">
              <i className="ti ti-clock-play" /> ช่วงเวลาอื่นที่ค้นเจอในคลิปนี้ ({matches.length})
            </div>
            <div className="yts-jumpbar-list">
              {matches.map((m, idx) => {
                const mStart = Math.max(0, Math.floor(Number(m.start) || 0))
                const isCurrent = Math.abs(mStart - activeStart) <= 1
                return (
                  <button
                    key={`${mStart}-${idx}`}
                    type="button"
                    className={`yts-jump-chip ${isCurrent ? "active" : ""}`}
                    onClick={() => onSelectMatch?.(m)}
                    title={m.text}
                  >
                    <span>{m.timestamp || formatSeconds(mStart)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
