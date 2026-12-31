import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import toast from "react-hot-toast"
import {
  KHATAM_PRESETS,
  TOTAL_MUSHAF_PAGES,
  computeKhatamPlan,
  formatIsoDate,
  loadKhatamPlan,
  saveKhatamPlan,
  resetKhatamPlan,
} from "../../../utils/khatamPlanner.js"

const STATUS_META = {
  completed: { label: "อ่านจบทั้งเล่มแล้ว!", bg: "rgba(15, 118, 110, 0.14)", color: "var(--teal)", icon: "ti-trophy" },
  ahead: { label: "นำหน้าแผนอยู่", bg: "rgba(15, 118, 110, 0.12)", color: "var(--teal)", icon: "ti-trending-up" },
  "on-track": { label: "ตรงตามเป้าหมาย", bg: "rgba(37, 99, 235, 0.11)", color: "#2563eb", icon: "ti-circle-check" },
  behind: { label: "ตามหลังแผนเล็กน้อย", bg: "rgba(217, 119, 6, 0.12)", color: "#b45309", icon: "ti-clock-exclamation" },
}

export default function KhatamPlannerModal({ open, onClose, onOpenMushafPage, currentMushafPage }) {
  const [targetDays, setTargetDays] = useState(30)
  const [currentPage, setCurrentPage] = useState(0)
  const [startDate, setStartDate] = useState(() => formatIsoDate(new Date()))
  const [hasSavedPlan, setHasSavedPlan] = useState(false)

  useEffect(() => {
    if (!open) return
    const saved = loadKhatamPlan()
    if (saved) {
      setTargetDays(saved.targetDays)
      setCurrentPage(saved.currentPage)
      setStartDate(saved.startDate)
      setHasSavedPlan(true)
    } else {
      setTargetDays(30)
      setCurrentPage(currentMushafPage ? Math.min(TOTAL_MUSHAF_PAGES, Number(currentMushafPage)) : 0)
      setStartDate(formatIsoDate(new Date()))
      setHasSavedPlan(false)
    }
  }, [open, currentMushafPage])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  const stats = useMemo(
    () => computeKhatamPlan({ targetDays, currentPage, startDate }),
    [targetDays, currentPage, startDate]
  )

  const persistUpdate = (nextDays, nextPage, nextStart = startDate, silent = false) => {
    const clampedPage = Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, Math.round(Number(nextPage) || 0)))
    const clampedDays = Math.max(1, Math.min(365, Math.round(Number(nextDays) || 30)))
    setTargetDays(clampedDays)
    setCurrentPage(clampedPage)
    setStartDate(nextStart)
    saveKhatamPlan({ targetDays: clampedDays, currentPage: clampedPage, startDate: nextStart })
    setHasSavedPlan(true)
    if (!silent) {
      toast.success(`บันทึกแผนอ่านจบอัลกุรอาน (หน้า ${clampedPage}/${TOTAL_MUSHAF_PAGES})`)
    }
  }

  const handleReset = () => {
    resetKhatamPlan()
    const todayIso = formatIsoDate(new Date())
    setTargetDays(30)
    setCurrentPage(0)
    setStartDate(todayIso)
    setHasSavedPlan(false)
    toast.success("เริ่มแผนอ่านจบใหม่เรียบร้อย")
  }

  if (!open) return null

  const badge = STATUS_META[stats.status] || STATUS_META["on-track"]

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="แผนอ่านจบอัลกุรอาน (Khatam Planner)"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100020,
        background: "rgba(15, 23, 20, 0.52)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 500,
          maxHeight: "90vh",
          overflowY: "auto",
          background: "var(--card)",
          border: "0.5px solid var(--br)",
          borderRadius: 22,
          padding: "20px 20px 22px",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.24)",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--teal)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Khatam Planner
            </div>
            <h2 style={{ margin: "2px 0 0", fontSize: 18, fontWeight: 600, color: "var(--text)" }}>
              แผนอ่านจบอัลกุรอาน (604 หน้า)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            style={{
              width: 34,
              height: 34,
              borderRadius: "50%",
              border: "0.5px solid var(--br)",
              background: "var(--bg2)",
              color: "var(--t2)",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <i className="ti ti-x" style={{ fontSize: 17 }} />
          </button>
        </div>

        {/* Progress Overview Card */}
        <div
          style={{
            padding: 16,
            borderRadius: 16,
            background: "var(--bg2)",
            border: "0.5px solid var(--br2)",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 10px",
                borderRadius: 999,
                background: badge.bg,
                color: badge.color,
                fontSize: 11.5,
                fontWeight: 600,
              }}
            >
              <i className={`ti ${badge.icon}`} style={{ fontSize: 14 }} />
              {badge.label}
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", fontFamily: "'IBM Plex Mono', monospace" }}>
              {stats.currentPage} / {stats.totalPages} หน้า ({stats.progressPct}%)
            </span>
          </div>

          <div style={{ height: 8, borderRadius: 999, background: "var(--br2)", overflow: "hidden" }}>
            <div
              style={{
                width: `${stats.progressPct}%`,
                height: "100%",
                borderRadius: 999,
                background: "var(--teal)",
                transition: "width 0.25s ease",
              }}
            />
          </div>

          {/* 3 Balanced Metric Tiles */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            <div style={{ background: "var(--card)", borderRadius: 12, padding: "10px 8px", textAlign: "center", border: "0.5px solid var(--br2)" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--teal)" }}>{stats.pagesPerDay}</div>
              <div style={{ fontSize: 11, color: "var(--t3)" }}>หน้า / วัน</div>
            </div>
            <div style={{ background: "var(--card)", borderRadius: 12, padding: "10px 8px", textAlign: "center", border: "0.5px solid var(--br2)" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)" }}>{stats.pagesPerPrayer}</div>
              <div style={{ fontSize: 11, color: "var(--t3)" }}>หน้า / ละหมาด</div>
            </div>
            <div style={{ background: "var(--card)", borderRadius: 12, padding: "10px 8px", textAlign: "center", border: "0.5px solid var(--br2)" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)" }}>{stats.daysRemaining}</div>
              <div style={{ fontSize: 11, color: "var(--t3)" }}>วันที่เหลือ</div>
            </div>
          </div>
        </div>

        {/* Target Days Presets */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--t2)", marginBottom: 8 }}>
            เลือกเป้าหมายจำนวนวัน
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            {KHATAM_PRESETS.map((preset) => {
              const active = Number(targetDays) === preset.days
              return (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => persistUpdate(preset.days, currentPage, startDate, true)}
                  style={{
                    padding: "10px 8px",
                    borderRadius: 12,
                    border: active ? "1.5px solid var(--teal)" : "0.5px solid var(--br)",
                    background: active ? "var(--teal-bg)" : "var(--card)",
                    color: active ? "var(--teal)" : "var(--text)",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>{preset.label}</span>
                  <span style={{ fontSize: 10.5, color: active ? "var(--teal)" : "var(--t3)", opacity: 0.9 }}>
                    {preset.sub.split(" · ")[0]}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Current Page Updater + Quick Increment */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <label htmlFor="khatam-page-input" style={{ fontSize: 12, fontWeight: 600, color: "var(--t2)" }}>
              อ่านถึงหน้ามุศฮัฟปัจจุบัน (0–604)
            </label>
            {currentMushafPage > 0 && currentMushafPage !== currentPage && (
              <button
                type="button"
                onClick={() => persistUpdate(targetDays, currentMushafPage)}
                style={{
                  border: "none",
                  background: "none",
                  color: "var(--teal)",
                  fontSize: 11.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  padding: 0,
                  fontFamily: "inherit",
                }}
              >
                ใช้หน้ามุศฮัฟปัจจุบัน ({currentMushafPage})
              </button>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              id="khatam-page-input"
              type="number"
              min={0}
              max={TOTAL_MUSHAF_PAGES}
              value={currentPage}
              onChange={(e) => {
                const v = Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, Number(e.target.value) || 0))
                setCurrentPage(v)
              }}
              onBlur={() => persistUpdate(targetDays, currentPage, startDate, true)}
              style={{
                flex: 1,
                height: 40,
                borderRadius: 10,
                border: "1px solid var(--br)",
                background: "var(--bg)",
                color: "var(--text)",
                padding: "0 12px",
                fontSize: 14,
                fontWeight: 600,
                fontFamily: "'IBM Plex Mono', monospace",
              }}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ height: 40, padding: "0 11px", fontSize: 12, borderRadius: 10 }}
              onClick={() => persistUpdate(targetDays, currentPage + 1, startDate, true)}
            >
              +1 หน้า
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ height: 40, padding: "0 11px", fontSize: 12, borderRadius: 10 }}
              onClick={() => persistUpdate(targetDays, currentPage + 4, startDate, true)}
            >
              +4 หน้า
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ height: 40, padding: "0 11px", fontSize: 12, borderRadius: 10 }}
              onClick={() => persistUpdate(targetDays, currentPage + 20, startDate, true)}
            >
              +1 ยุซอ์
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: "grid", gridTemplateColumns: hasSavedPlan ? "auto 1fr" : "1fr", gap: 8, paddingTop: 4 }}>
          {hasSavedPlan && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleReset}
              style={{ height: 42, padding: "0 14px", fontSize: 12.5, borderRadius: 12 }}
            >
              <i className="ti ti-refresh" /> รีเซ็ต
            </button>
          )}
          <button
            type="button"
            className="btn btn-teal"
            onClick={() => {
              persistUpdate(targetDays, currentPage, startDate, false)
              onOpenMushafPage?.(stats.nextPage)
              onClose?.()
            }}
            style={{
              height: 42,
              padding: "0 16px",
              fontSize: 13,
              fontWeight: 600,
              borderRadius: 12,
              justifyContent: "center",
            }}
          >
            <i className="ti ti-book-2" />
            {stats.isCompleted ? "เปิดทบทวนมุศฮัฟ (หน้า 1)" : `เปิดอ่านต่อหน้า ${stats.nextPage} ในมุศฮัฟ`}
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal
}
