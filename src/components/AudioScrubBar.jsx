import { useRef, useState } from "react"

export function formatAudioTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00"
  const total = Math.floor(sec)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${String(secs).padStart(2, "0")}`
}

/**
 * International YouTube / Spotify style interactive timeline scrub bar.
 * Supports click-to-seek, drag-to-seek, keyboard arrow scrubbing, and tabular timestamps.
 */
export default function AudioScrubBar({
  currentTime = 0,
  duration = 0,
  onSeek,
  variant = "surface", // "surface" | "glass"
  showTimes = true,
  compact = false,
}) {
  const trackRef = useRef(null)
  const [draggingPct, setDraggingPct] = useState(null)
  const [hovered, setHovered] = useState(false)

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
  const livePct = safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0
  const pct = draggingPct !== null ? draggingPct : livePct

  const calcPct = (clientX) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    return Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100))
  }

  const commitPct = (p) => {
    if (safeDuration > 0 && typeof onSeek === "function") {
      onSeek((p / 100) * safeDuration)
    }
  }

  const handlePointerDown = (e) => {
    if (!safeDuration) return
    e.preventDefault()
    const startPct = calcPct(e.clientX)
    setDraggingPct(startPct)
    const onMove = (ev) => setDraggingPct(calcPct(ev.clientX))
    const onUp = (ev) => {
      const endPct = calcPct(ev.clientX)
      setDraggingPct(null)
      commitPct(endPct)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
  }

  const isGlass = variant === "glass"
  const trackBg = isGlass ? "rgba(255, 255, 255, 0.22)" : "var(--br)"
  const fillBg = isGlass ? "#5eead4" : "var(--teal)"
  const timeColor = isGlass ? "rgba(255, 255, 255, 0.78)" : "var(--t3)"
  const displayedTime = draggingPct !== null && safeDuration > 0 ? (draggingPct / 100) * safeDuration : currentTime

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: compact ? 8 : 10,
        width: "100%",
        userSelect: "none",
      }}
    >
      {showTimes && (
        <span
          style={{
            fontSize: compact ? 10.5 : 11,
            color: timeColor,
            fontVariantNumeric: "tabular-nums",
            minWidth: 32,
            textAlign: "right",
            flexShrink: 0,
          }}
        >
          {formatAudioTime(displayedTime)}
        </span>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="ตำแหน่งเวลาเสียง"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(displayedTime)}
        onPointerDown={handlePointerDown}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onKeyDown={(e) => {
          if (!safeDuration || !onSeek) return
          if (e.key === "ArrowRight") onSeek(Math.min(safeDuration, currentTime + 2))
          if (e.key === "ArrowLeft") onSeek(Math.max(0, currentTime - 2))
        }}
        style={{
          flex: 1,
          height: compact ? 16 : 18,
          display: "flex",
          alignItems: "center",
          cursor: safeDuration > 0 ? "pointer" : "default",
          touchAction: "none",
          position: "relative",
        }}
      >
        <div
          style={{
            width: "100%",
            height: hovered || draggingPct !== null ? 5 : 3.5,
            borderRadius: 999,
            background: trackBg,
            position: "relative",
            transition: "height 0.14s ease",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              borderRadius: 999,
              background: fillBg,
              transition: draggingPct !== null ? "none" : "width 0.12s linear",
            }}
          />
          {safeDuration > 0 && (
            <div
              style={{
                position: "absolute",
                top: "50%",
                left: `${pct}%`,
                width: hovered || draggingPct !== null ? 12 : 9,
                height: hovered || draggingPct !== null ? 12 : 9,
                borderRadius: "50%",
                background: fillBg,
                transform: "translate(-50%, -50%)",
                boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                opacity: hovered || draggingPct !== null || pct > 0 ? 1 : 0,
                transition: "width 0.14s ease, height 0.14s ease, opacity 0.14s ease",
              }}
            />
          )}
        </div>
      </div>

      {showTimes && (
        <span
          style={{
            fontSize: compact ? 10.5 : 11,
            color: timeColor,
            fontVariantNumeric: "tabular-nums",
            minWidth: 32,
            textAlign: "left",
            flexShrink: 0,
          }}
        >
          {formatAudioTime(safeDuration)}
        </span>
      )}
    </div>
  )
}
